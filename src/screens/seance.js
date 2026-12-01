// Ma séance du jour : tout ce qu'il y a à faire ce soir, dans l'ordre, avec une durée estimée.
// Chaque étape renvoie ici quand elle est terminée (paramètre « retour=seance »).
import { db, listSubtopics } from '../core/db.js';
import { todayStr, longDate } from '../core/dates.js';
import { dayPlan, subjectById, SESSION } from '../core/subjects.js';
import { revisionsOverview, goalStats, completeRevision } from '../core/planning.js';
import { counts, estimateMinutes } from '../core/queue.js';
import { icon, esc, pageHeader, vital, plural, toast, ecg } from '../ui.js';

export async function render(app) {
  const today = todayStr();
  const plan = dayPlan(today);
  const [c, rev, goals, courses] = await Promise.all([counts({ mode: 'jour' }), revisionsOverview(today), goalStats(today), db.courses.toArray()]);
  const revs = [...rev.overdue, ...rev.today];
  const courseOf = (id) => courses.find((x) => x.id === id);
  const subject = subjectById(plan.subjects[0]);

  // Étude du jour (en semaine) : la matière, et la sous-matière quand l'emploi du temps en prévoit une.
  let study = null;
  if (plan.kind === 'etude') {
    const sub = plan.sous ? (await listSubtopics(subject.id)).find((t) => t.name === plan.sous) : null;
    const scope = courses.filter((x) => x.subjectId === subject.id && (!sub || x.subtopicId === sub.id));
    const notStudied = scope.filter((x) => x.status !== 'etudie').length;
    const q = `matiere=${subject.id}${sub ? `&sous=${sub.id}` : ''}`;
    study = {
      href: scope.length ? `#/matiere/${subject.id}${sub ? `?sous=${sub.id}` : ''}` : `#/importer?${q}`,
      cta: scope.length ? 'Ouvrir' : 'Importer un cours',
      detail: scope.length ? `${plural(scope.length, 'cours', 'cours')} · ${notStudied ? `${notStudied} pas encore étudié${notStudied > 1 ? 's' : ''}` : 'tous étudiés'}` : 'Aucun cours importé pour l’instant.',
      done: scope.length > 0 && notStudied === 0,
    };
  }

  const steps = [];
  steps.push({
    key: 'revisions', short: 'Cours', title: 'Révisions de cours', done: revs.length === 0,
    detail: revs.length ? `${plural(revs.length, 'cours', 'cours')} à revoir${rev.overdue.length ? `, dont ${rev.overdue.length} en retard` : ' aujourd’hui'}` : 'Aucune révision de cours prévue aujourd’hui.',
    extra: revs.length ? `<ul class="list step-list">${revs.map((r) => {
      const co = courseOf(r.courseId);
      return co ? `<li class="list-item small"><a class="grow" style="color:inherit;text-decoration:none" href="#/cours/${co.id}"><b>${esc(co.title)}</b><span class="muted">${r.label}${r.date < today ? ' · en retard' : ''}</span></a><button class="btn sm ok" data-rev="${r.id}">${icon('check')} Fait</button></li>` : '';
    }).join('')}</ul>` : '',
  });
  steps.push({ key: 'cartes', short: 'Cartes', title: 'Flashcards du jour', done: c.flashcard === 0, count: c.flashcard,
    detail: c.flashcard ? `${plural(c.flashcard, 'carte')} : anciennes à réviser, puis nouvelles` : 'Rien au programme.', href: '#/flashcards?mode=jour&retour=seance', cta: 'Démarrer' });
  if (c.croc || plan.subjects.includes('semio')) {
    steps.push({ key: 'crocs', short: 'CROCS', title: 'CROCS du jour', done: c.croc === 0, count: c.croc,
      detail: c.croc ? `${plural(c.croc, 'question')} de sémiologie` : 'Rien au programme.', href: '#/crocs?mode=jour&retour=seance', cta: 'Démarrer' });
  }
  if (c.qcm || plan.subjects.some((id) => subjectById(id).mode === 'qcm')) {
    steps.push({ key: 'qcm', short: 'QCM', title: 'QCM du jour', done: c.qcm === 0, count: c.qcm,
      detail: c.qcm ? `Une série de ${plural(c.qcm, 'question')}, avec correction` : 'Rien au programme.', href: '#/qcm?mode=jour&retour=seance', cta: 'Démarrer' });
  }
  if (study) steps.push({ key: 'etude', short: 'Étude', title: `Étude du jour : ${plan.label}`, done: study.done, detail: study.detail, href: study.href, cta: study.cta });
  if (plan.bilan) steps.push({ key: 'bilan', short: 'Bilan', title: 'Bilan de la semaine', done: false, detail: 'Fais le point sur tes objectifs et tes résultats.', href: '#/objectifs?vue=semaine', cta: 'Voir' });
  steps.push({ key: 'objectifs', short: 'Objectifs', title: 'Objectifs du jour', done: goals.total > 0 && goals.notDone === 0,
    detail: goals.total ? `${goals.done} réalisé${goals.done > 1 ? 's' : ''} sur ${goals.total}` : 'Aucun objectif noté : fixe-toi un cap pour la soirée.', href: '#/objectifs', cta: goals.total ? 'Voir' : 'Ajouter' });

  const minutes = estimateMinutes(c, revs.length);
  const doneSteps = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done && s.href);

  app.innerHTML = `${pageHeader('Ma séance du jour', { back: '#/accueil', sub: `${esc(longDate(today))} · ${SESSION.label}` })}
    <section class="monitor ecg-paper" style="--c:${subject.deep}">
      <div class="monitor-top"><span class="strip-ico">${icon(subject.icon)}</span>
        <div class="grow"><span class="eyebrow">${plan.kind === 'etude' ? 'Matière du jour' : 'Journée de révisions'}</span>
          <h1>${esc(plan.label)}</h1>
          ${plan.sous ? `<p class="small muted" style="margin:2px 0 0">${esc(subject.name)}</p>` : ''}</div></div>
      <div class="vitals">${vital('Questions', c.total)}${vital('Durée', `≈ ${minutes}`, 'min')}${vital('Étapes', doneSteps, `/${steps.length}`)}</div>
      <div class="ecg-wrap">${ecg(steps.map((s) => ({ value: s.done ? 1 : 0, label: s.short })), { title: `${doneSteps} étapes sur ${steps.length} terminées` })}</div>
      <p class="legend">Chaque battement est une étape : il s’amplifie quand elle est terminée.${minutes > 210 ? ' Programme chargé ce soir : commence par les révisions en retard.' : ''}</p>
    </section>
    ${next ? `<div style="--c:${subject.deep};--c2:${subject.color}"><a class="btn start block" href="${next.href}">${icon('play')} ${next.key === 'etude' || next.key === 'objectifs' || next.key === 'bilan' ? esc(next.title) : `Continuer : ${esc(next.title)}${next.count ? ` · ${next.count}` : ''}`}</a></div>`
      : `<div class="notice ok">${icon('check')}<span><b>Séance terminée.</b> Tout ce qui était prévu aujourd’hui est fait. Bravo !</span></div>`}
    <ol class="steps">
      ${steps.map((s, k) => `<li class="step ${s.done ? 'done' : ''} ${s === next ? 'current' : ''}">
        <span class="step-num" aria-hidden="true">${s.done ? icon('check') : k + 1}</span>
        <div class="grow">
          <div class="row between"><b>${esc(s.title)}</b>${s.href && !s.done ? `<a class="btn sm ${s === next ? 'primary' : 'soft'}" href="${s.href}">${esc(s.cta)}</a>` : s.done ? '<span class="tag ok">fait</span>' : ''}</div>
          <p class="small muted">${esc(s.detail)}</p>${s.extra || ''}
        </div></li>`).join('')}
    </ol>`;

  app.querySelectorAll('[data-rev]').forEach((b) => b.addEventListener('click', async () => {
    await completeRevision(Number(b.dataset.rev));
    toast('Révision enregistrée. La suivante est programmée.');
    render(app);
  }));
}
