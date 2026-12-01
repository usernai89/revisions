// Révisions programmées des cours, progression et contenu des rappels.
// Aucun accès au DOM : ce fichier est aussi utilisé par le service worker.
import { db } from './db.js';
import { todayStr, addDays, weekStart, daysBetween } from './dates.js';
import { SUBJECTS, dayPlan, nextSessions, subjectById } from './subjects.js';
import { isMastered, needsReview, isDue, applyGrade } from './srs.js';
import { counts } from './queue.js';

/** Étapes de révision d'un cours après son apprentissage (en jours). */
export const REVISION_STEPS = [1, 3, 7, 14, 30];

/** Marque un cours comme étudié aujourd'hui et programme ses révisions J+1 … J+30. */
export async function markCourseStudied(courseId, today = todayStr()) {
  const course = await db.courses.get(courseId);
  if (!course) return;
  await db.transaction('rw', db.courses, db.revisions, async () => {
    await db.revisions.where('courseId').equals(courseId).filter((r) => r.status === 'prevue').delete();
    await db.courses.update(courseId, { status: 'etudie', studiedAt: today });
    await db.revisions.bulkAdd(REVISION_STEPS.map((n, i) => ({
      courseId, subjectId: course.subjectId, step: i, label: `J+${n}`, offset: n,
      date: addDays(today, n), status: 'prevue', doneDate: null,
    })));
  });
}

/**
 * Termine une révision de cours. Les révisions suivantes sont recalculées
 * à partir du jour où la révision a réellement été faite (un retard ne casse rien).
 */
export async function completeRevision(revisionId, today = todayStr()) {
  const rev = await db.revisions.get(revisionId);
  if (!rev || rev.status === 'faite') return;
  await db.transaction('rw', db.revisions, async () => {
    await db.revisions.update(revisionId, { status: 'faite', doneDate: today });
    const later = (await db.revisions.where('courseId').equals(rev.courseId).toArray())
      .filter((r) => r.status === 'prevue' && r.step > rev.step);
    for (const r of later) {
      await db.revisions.update(r.id, { date: addDays(today, r.offset - rev.offset) });
    }
  });
}

/** Enregistre une réponse sur un élément (flashcard, QCM, CROC) et met à jour sa programmation. */
export async function gradeItem(item, grade, today = todayStr()) {
  const srs = applyGrade(item.srs, grade, today);
  await db.items.update(item.id, { srs });
  await db.attempts.add({
    itemId: item.id, subjectId: item.subjectId, courseId: item.courseId, type: item.type,
    grade, date: today, ts: Date.now(),
  });
  item.srs = srs;
  return srs;
}

/**
 * Nombre de jours travaillés sur les `days` derniers jours (aujourd'hui compris).
 * Compte TOUTES les formes de travail : réponses (flashcards, QCM, CROCS), révisions de cours faites,
 * cours marqués « étudié », et (sans filtre de matière) objectifs cochés.
 * filter = { courseIds?: Set, subjectId?: string, attempts?: [] (déjà filtrées) }
 */
export async function activityDays({ courseIds = null, subjectId = null, attempts = null } = {}, days = 7, today = todayStr()) {
  const from = addDays(today, -(days - 1));
  const inRange = (d) => d && d >= from && d <= today;
  const inScope = (x) => (!courseIds || courseIds.has(x.courseId)) && (!subjectId || x.subjectId === subjectId);
  const dates = new Set();
  const att = attempts ?? (await db.attempts.where('date').between(from, today, true, true).toArray()).filter(inScope);
  att.forEach((a) => inRange(a.date) && dates.add(a.date));
  (await db.revisions.toArray()).filter((r) => r.status === 'faite' && inRange(r.doneDate) && inScope(r)).forEach((r) => dates.add(r.doneDate));
  (await db.courses.toArray()).filter((c) => inRange(c.studiedAt) && (!courseIds || courseIds.has(c.id)) && (!subjectId || c.subjectId === subjectId))
    .forEach((c) => dates.add(c.studiedAt));
  if (!courseIds && !subjectId) {
    (await db.goals.toArray()).filter((g) => g.done && g.doneAt).forEach((g) => {
      const d = new Date(g.doneAt);
      const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (inRange(ds)) dates.add(ds);
    });
  }
  return dates.size;
}

/** Statistiques d'une liste d'éléments. */
export function itemStats(items, today = todayStr()) {
  const usable = items.filter((i) => !i.disabled);
  const mastered = usable.filter((i) => isMastered(i.srs)).length;
  const toReview = usable.filter((i) => needsReview(i.srs)).length;
  const seen = usable.filter((i) => i.srs?.seen > 0).length;
  const due = usable.filter((i) => isDue(i.srs, today)).length;
  const total = usable.length;
  return { total, mastered, toReview, seen, due, unseen: total - seen, percent: total ? Math.round((mastered / total) * 100) : 0 };
}

/** Révisions de cours : passées, du jour (y compris en retard) et à venir. */
export async function revisionsOverview(today = todayStr()) {
  const all = await db.revisions.toArray();
  const byDate = (a, b) => a.date.localeCompare(b.date);
  return {
    overdue: all.filter((r) => r.status === 'prevue' && r.date < today).sort(byDate),
    today: all.filter((r) => r.status === 'prevue' && r.date === today),
    upcoming: all.filter((r) => r.status === 'prevue' && r.date > today).sort(byDate),
    done: all.filter((r) => r.status === 'faite').sort((a, b) => b.doneDate.localeCompare(a.doneDate)),
  };
}

/** Objectifs d'une journée. */
export async function goalStats(date) {
  const goals = await db.goals.where('date').equals(date).toArray();
  const done = goals.filter((g) => g.done).length;
  return { date, goals, total: goals.length, done, notDone: goals.length - done, percent: goals.length ? Math.round((done / goals.length) * 100) : 0 };
}

/** Bilan d'une semaine (lundi → dimanche). */
export async function weekReport(anyDate = todayStr()) {
  const start = weekStart(anyDate);
  const end = addDays(start, 6);
  const days = [];
  for (let i = 0; i < 7; i++) days.push(await goalStats(addDays(start, i)));
  const attempts = await db.attempts.where('date').between(start, end, true, true).toArray();
  const quizzes = await db.quizzes.where('date').between(start, end, true, true).toArray();
  const revs = (await db.revisions.toArray()).filter((r) => r.doneDate && r.doneDate >= start && r.doneDate <= end);
  const total = days.reduce((n, d) => n + d.total, 0);
  const done = days.reduce((n, d) => n + d.done, 0);
  const bySubject = SUBJECTS.map((s) => {
    const a = attempts.filter((x) => x.subjectId === s.id);
    const q = quizzes.filter((x) => x.subjectId === s.id);
    return {
      subject: s, answers: a.length, success: a.filter((x) => x.grade === 2).length,
      quizzes: q.length, avgPercent: q.length ? Math.round(q.reduce((n, x) => n + x.percent, 0) / q.length) : null,
    };
  });
  return {
    start, end, days, total, done, notDone: total - done, percent: total ? Math.round((done / total) * 100) : 0,
    answers: attempts.length, success: attempts.filter((x) => x.grade === 2).length,
    quizzes: quizzes.length, revisionsDone: revs.length, bySubject,
  };
}

/**
 * Liste des rappels à afficher (cloche + notifications Android).
 * Chaque rappel : { key, kind, title, body, href, level: 'info'|'alerte' }
 */
export async function buildReminders(now = new Date()) {
  const today = todayStr();
  const plan = dayPlan(today);
  const out = [];
  const names = plan.subjects.map((id) => subjectById(id).name).join(', ');

  out.push({
    key: `${today}:jour`, kind: 'jour', level: 'info',
    title: plan.kind === 'etude' ? `Matière du jour : ${plan.label}` : 'Journée de révisions',
    body: plan.kind === 'etude'
      ? `Séance de travail de 20h30 à 00h00.`
      : `${plan.label}. Séance de 20h30 à 00h00.`,
    href: '#/accueil',
  });

  const rev = await revisionsOverview(today);
  if (rev.overdue.length) {
    out.push({
      key: `${today}:retard`, kind: 'retard', level: 'alerte',
      title: `${rev.overdue.length} révision${rev.overdue.length > 1 ? 's' : ''} en retard`,
      body: await courseTitles(rev.overdue), href: '#/calendrier',
    });
  }
  if (rev.today.length) {
    out.push({
      key: `${today}:cours`, kind: 'cours', level: 'info',
      title: `${rev.today.length} cours à réviser aujourd'hui`,
      body: await courseTitles(rev.today), href: '#/calendrier',
    });
  }

  const c = await counts({ mode: 'jour' });
  if (c.total) {
    const parts = [c.flashcard && `${c.flashcard} flashcard${c.flashcard > 1 ? 's' : ''}`, c.croc && `${c.croc} CROCS`, c.qcm && `${c.qcm} QCM`].filter(Boolean);
    out.push({
      key: `${today}:cartes`, kind: 'cartes', level: 'info',
      title: `${c.total} question${c.total > 1 ? 's' : ''} au programme aujourd’hui`,
      body: `${parts.join(' · ')} : anciennes questions à réviser et nouvelles de la matière du jour.`, href: '#/seance',
    });
  }

  const g = await goalStats(today);
  if (!g.total) {
    out.push({ key: `${today}:objectifs-vide`, kind: 'objectifs', level: 'info',
      title: 'Aucun objectif fixé pour aujourd’hui', body: 'Ajoute tes objectifs de travail de la soirée.', href: '#/objectifs' });
  } else if (g.notDone) {
    out.push({ key: `${today}:objectifs`, kind: 'objectifs', level: now.getHours() >= 23 ? 'alerte' : 'info',
      title: `${g.notDone} objectif${g.notDone > 1 ? 's' : ''} non terminé${g.notDone > 1 ? 's' : ''}`,
      body: g.goals.filter((x) => !x.done).map((x) => x.text).slice(0, 3).join(' · '), href: '#/objectifs' });
  }

  const yesterday = addDays(today, -1);
  const gy = await goalStats(yesterday);
  if (gy.notDone) {
    out.push({ key: `${today}:hier`, kind: 'objectifs', level: 'alerte',
      title: `${gy.notDone} tâche${gy.notDone > 1 ? 's' : ''} non terminée${gy.notDone > 1 ? 's' : ''} hier`,
      body: 'Tu peux les reporter à aujourd’hui depuis la page Objectifs.', href: '#/objectifs' });
  }

  const [next] = nextSessions(1, today);
  out.push({ key: `${today}:suivante`, kind: 'seance', level: 'info',
    title: `Demain : ${next.kind === 'etude' ? next.label : 'révisions'}`,
    body: next.kind === 'etude' ? 'Séance de 20h30 à 00h00.' : next.label, href: '#/calendrier' });

  if (plan.bilan) {
    out.push({ key: `${today}:bilan`, kind: 'bilan', level: 'info',
      title: 'Bilan hebdomadaire disponible', body: 'Fais le point sur ta semaine de travail.', href: '#/objectifs' });
  }
  return out;
}

async function courseTitles(revs) {
  const titles = [];
  for (const r of revs.slice(0, 3)) {
    const c = await db.courses.get(r.courseId);
    if (c) titles.push(c.title);
  }
  return titles.join(' · ') + (revs.length > 3 ? '…' : '');
}

/** Résumé court utilisé par une notification Android. */
export async function notificationFor(slot, now = new Date()) {
  const list = await buildReminders(now);
  const plan = dayPlan(todayStr());
  const alerts = list.filter((r) => r.level === 'alerte');
  if (slot === 'seance') {
    const parts = [];
    const rev = list.find((r) => r.kind === 'cours');
    const cards = list.find((r) => r.kind === 'cartes');
    if (rev) parts.push(rev.title);
    if (cards) parts.push(cards.title);
    alerts.filter((a) => a.kind === 'retard').forEach((a) => parts.push(a.title));
    return {
      title: plan.kind === 'etude' ? `Ce soir : ${plan.label}` : 'Ce soir : révisions',
      body: `Séance 20h30 – 00h00. ${parts.join(' · ') || (plan.kind === 'etude' ? 'Bon travail !' : plan.label)}`,
      href: '#/accueil',
    };
  }
  if (slot === 'objectifs') {
    const g = await goalStats(todayStr());
    if (!g.total) return { title: 'Objectifs du jour', body: 'Aucun objectif noté aujourd’hui.', href: '#/objectifs' };
    return {
      title: `Objectifs : ${g.done}/${g.total} réalisés (${g.percent} %)`,
      body: g.notDone ? `Il reste : ${g.goals.filter((x) => !x.done).map((x) => x.text).slice(0, 3).join(' · ')}` : 'Tous tes objectifs sont atteints. Bravo !',
      href: '#/objectifs',
    };
  }
  // matin
  return {
    title: plan.kind === 'etude' ? `Aujourd’hui : ${plan.label}` : 'Aujourd’hui : révisions',
    body: [list.find((r) => r.kind === 'retard')?.title, list.find((r) => r.kind === 'cours')?.title].filter(Boolean).join(' · ') || 'Séance prévue de 20h30 à 00h00.',
    href: '#/accueil',
  };
}

export { daysBetween };
