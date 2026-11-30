// Accueil : tableau de bord du jour.
import { db, getSetting, listSubtopics } from '../core/db.js';
import { todayStr, longDate, relativeDay } from '../core/dates.js';
import { dayPlan, nextSessions, subjectById, SESSION } from '../core/subjects.js';
import { buildReminders, revisionsOverview, goalStats, subjectProgress, dueItems, completeRevision } from '../core/planning.js';
import { icon, esc, ring, bar, subjectChip, plural, toast } from '../ui.js';

export async function render(app) {
  const today = todayStr();
  const name = await getSetting('prenom', 'Iss');
  const plan = dayPlan(today);
  const h = new Date().getHours();
  const greet = h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
  const nowMin = h * 60 + new Date().getMinutes();
  const inSession = nowMin >= 20 * 60 + 30;

  const [reminders, rev, goals, progress, courses] = await Promise.all([
    buildReminders(), revisionsOverview(today), goalStats(today), subjectProgress(today),
    db.courses.orderBy('createdAt').reverse().limit(4).toArray(),
  ]);
  const scope = plan.subjects;
  const dueAll = await dueItems({ subjectIds: plan.kind === 'revision' ? scope : undefined, includeNew: plan.kind === 'revision' });
  const newToday = plan.kind === 'etude' ? await dueItems({ subjectIds: scope }) : [];
  const count = (list, t) => list.filter((i) => i.type === t).length;
  const subjParam = plan.kind === 'revision' ? `&matieres=${scope.join(',')}` : '';
  const todaysRevs = [...rev.overdue, ...rev.today];
  const revCourses = await Promise.all(todaysRevs.map((r) => db.courses.get(r.courseId)));

  const daySub = plan.sous ? (await listSubtopics(scope[0])).find((t) => t.name === plan.sous) : null;
  const sousQ = daySub ? `sous=${daySub.id}` : '';
  const startHref = plan.kind === 'etude' ? `#/matiere/${scope[0]}${sousQ ? `?${sousQ}` : ''}` : `#/flashcards?mode=revision${subjParam}`;

  app.innerHTML = `
  <section class="hero">
    <p class="small">${esc(longDate(today))}</p>
    <h1>${greet}, ${esc(name)}</h1>
    <div class="today-subject">
      <span class="small">${plan.kind === 'etude' ? 'Matière du jour' : 'Programme du jour'}</span>
      <b>${esc(plan.label)}</b>${plan.sous ? `<span class="small">${esc(subjectById(scope[0]).name)}</span><br>` : ''}
      <span class="small">${icon('clock')} Séance ${SESSION.label}${inSession ? ' · <b style="display:inline;font-family:inherit">en cours</b>' : ''}</span>
    </div>
    <div class="row" style="margin-top:12px">
      <a class="btn" style="background:var(--surface);color:var(--primary);border:0" href="${startHref}">${icon('star')} Commencer la séance</a>
      <a class="btn" style="background:transparent;color:inherit;border-color:currentColor" href="#/importer${plan.kind === 'etude' ? `?matiere=${scope[0]}${sousQ ? `&${sousQ}` : ''}` : ''}">${icon('upload')} Importer</a>
    </div>
  </section>

  <section>
    <div class="sec-head"><h2>Notifications</h2><a href="#/notifications">Tout voir</a></div>
    <div class="card"><ul class="list">${reminders.slice(0, 3).map((r) => `
      <li><a class="list-item" href="${r.href}">${icon(r.level === 'alerte' ? 'alert' : 'bell')}
        <span class="grow"><b>${esc(r.title)}</b><span class="muted small">${esc(r.body)}</span></span>${icon('chevron')}</a></li>`).join('')}
    </ul></div>
  </section>

  <section>
    <div class="sec-head"><h2>Objectifs du jour</h2><a href="#/objectifs">Gérer</a></div>
    <div class="card row">
      ${ring(goals.percent)}
      <div class="grow">
        <b>${goals.total ? `${goals.done} réalisé${goals.done > 1 ? 's' : ''} sur ${goals.total}` : 'Aucun objectif pour aujourd’hui'}</b>
        <p class="muted small">${goals.total ? `${plural(goals.notDone, 'objectif restant', 'objectifs restants')}` : 'Fixe-toi des objectifs précis pour la séance.'}</p>
        ${goals.goals.slice(0, 4).map((g) => `<label class="goal ${g.done ? 'done' : ''}" style="padding:4px 0"><input type="checkbox" data-goal="${g.id}" ${g.done ? 'checked' : ''}><span>${esc(g.text)}</span></label>`).join('')}
        ${!goals.total ? '<a class="btn sm soft" href="#/objectifs">' + icon('plus') + ' Ajouter un objectif</a>' : ''}
      </div>
    </div>
  </section>

  <section>
    <div class="sec-head"><h2>Révisions à effectuer</h2><a href="#/calendrier">Calendrier</a></div>
    <div class="card stack">
      ${todaysRevs.length ? `<ul class="list">${todaysRevs.map((r, i) => {
        const c = revCourses[i];
        if (!c) return '';
        const s = subjectById(c.subjectId);
        return `<li class="list-item"><span class="dot" style="background:${s.color}"></span>
          <a class="grow" style="color:inherit;text-decoration:none" href="#/cours/${c.id}"><b>${esc(c.title)}</b>
          <span class="small ${r.date < today ? '' : 'muted'}">${r.label} · ${r.date < today ? `<span class="tag danger">en retard (${relativeDay(r.date).toLowerCase()})</span>` : 'aujourd’hui'}</span></a>
          <button class="btn sm ok" data-rev="${r.id}">${icon('check')} Fait</button></li>`;
      }).join('')}</ul>` : '<p class="muted">Aucun cours à réviser aujourd’hui.</p>'}
      <div class="grid2">
        <a class="btn soft" href="#/flashcards?mode=revision${subjParam}">${icon('cards')} ${count(dueAll, 'flashcard')} flashcard${count(dueAll, 'flashcard') > 1 ? 's' : ''}</a>
        ${plan.kind === 'revision' && !scope.includes('semio') ? '' : `<a class="btn soft" href="#/crocs?mode=revision">${icon('croc')} ${count(dueAll, 'croc')} CROCS</a>`}
        ${plan.kind === 'revision' && scope.length === 1 && scope[0] === 'semio' ? '' : `<a class="btn soft" href="#/qcm?mode=revision${subjParam}">${icon('quiz')} ${count(dueAll, 'qcm')} QCM</a>`}
      </div>
      ${plan.kind === 'etude' && newToday.length ? `<p class="small muted">Nouveau en ${esc(subjectById(scope[0]).short)} : ${count(newToday, 'flashcard')} flashcards, ${subjectById(scope[0]).mode === 'crocs' ? `${count(newToday, 'croc')} CROCS` : `${count(newToday, 'qcm')} QCM`}.</p>` : ''}
      <p class="small muted">Les questions difficiles et les CROCS non maîtrisés reviennent automatiquement, en plus des nouveaux cours.</p>
    </div>
  </section>

  ${plan.bilan ? `<section><a class="card row" style="text-decoration:none;color:inherit" href="#/objectifs?vue=semaine">${icon('chart')}<span class="grow"><b>Bilan hebdomadaire</b><span class="muted small">Dimanche : fais le point sur ta semaine.</span></span>${icon('chevron')}</a></section>` : ''}

  <section>
    <div class="sec-head"><h2>Prochaines séances</h2></div>
    <div class="card"><ul class="list">${nextSessions(3, today).map((p) => `
      <li class="list-item"><span class="grow"><b>${relativeDay(p.date)}</b><span class="muted small">${esc(p.kind === 'etude' ? p.label : p.label)} · ${SESSION.label}</span></span>
      ${p.subjects.map((id) => `<span class="dot" style="background:${subjectById(id).color}"></span>`).join('')}</li>`).join('')}</ul></div>
  </section>

  <section>
    <div class="sec-head"><h2>Cours récents</h2><a href="#/importer">${icon('plus')} Importer</a></div>
    ${courses.length ? `<div class="card"><ul class="list">${courses.map((c) => `
      <li><a class="list-item" href="#/cours/${c.id}"><span class="dot" style="background:${subjectById(c.subjectId).color}"></span>
      <span class="grow"><b>${esc(c.title)}</b><span class="muted small">${esc(subjectById(c.subjectId).short)} · ${relativeDay(toLocal(c.createdAt))}</span></span>${icon('chevron')}</a></li>`).join('')}</ul></div>`
      : `<div class="empty"><p>Aucun cours importé pour l’instant.</p><a class="btn primary" href="#/importer">${icon('upload')} Importer mon premier cours</a></div>`}
  </section>

  <section>
    <div class="sec-head"><h2>Ma progression</h2><a href="#/matieres">Matières</a></div>
    <div class="card stack">${progress.map((p) => `
      <a href="#/matiere/${p.subject.id}" style="display:block;color:inherit;text-decoration:none">
        <div class="row between"><span class="row" style="gap:8px"><span class="dot" style="background:${p.subject.color}"></span><b class="small">${esc(p.subject.short)}</b></span>
        <span class="small muted">${p.total ? `${p.mastered}/${p.total} maîtrisées · ${p.percent} %` : 'aucun exercice'}</span></div>
        ${bar(p.percent, p.subject.color)}</a>`).join('')}
      <p class="small muted">Une notion compte comme maîtrisée après deux réussites espacées, jamais au simple import.</p>
    </div>
  </section>`;

  app.querySelectorAll('[data-goal]').forEach((cb) => cb.addEventListener('change', async () => {
    await db.goals.update(Number(cb.dataset.goal), { done: cb.checked, doneAt: cb.checked ? Date.now() : null });
    render(app);
  }));
  app.querySelectorAll('[data-rev]').forEach((b) => b.addEventListener('click', async () => {
    await completeRevision(Number(b.dataset.rev));
    toast('Révision enregistrée. La suivante est programmée.');
    render(app);
  }));
}

function toLocal(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export { subjectChip };
