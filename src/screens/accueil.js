// Accueil : le tableau de bord du jour (programme, séance, objectifs, progression).
import { db, getSetting, listSubtopics } from '../core/db.js';
import { todayStr, longDate, relativeDay } from '../core/dates.js';
import { dayPlan, nextSessions, subjectById, SUBJECTS, SESSION, daysLabel } from '../core/subjects.js';
import { buildReminders, revisionsOverview, goalStats, completeRevision, itemStats } from '../core/planning.js';
import { counts, estimateMinutes } from '../core/queue.js';
import { icon, esc, ring, ecg, plural, toast } from '../ui.js';

/** « Séance dans 3 h 12 », « Séance en cours · encore 1 h 05 ». */
export function sessionCountdown(now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  const start = 20 * 60 + 30;
  const fmt = (d) => (d >= 60 ? `${Math.floor(d / 60)} h ${String(d % 60).padStart(2, '0')}` : `${d} min`);
  if (m < start) return { state: 'avant', text: `Séance dans ${fmt(start - m)}` };
  return { state: 'pendant', text: `Séance en cours · encore ${fmt(24 * 60 - m)}` };
}

const localDate = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export async function render(app) {
  const today = todayStr();
  const name = await getSetting('prenom', 'Iss');
  const plan = dayPlan(today);
  const subject = subjectById(plan.subjects[0]);
  const h = new Date().getHours();
  const greet = h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
  const countdown = sessionCountdown();

  const [reminders, rev, goals, c, recent, items, allCourses] = await Promise.all([
    buildReminders(), revisionsOverview(today), goalStats(today), counts({ mode: 'jour' }),
    db.courses.orderBy('createdAt').reverse().limit(4).toArray(), db.items.toArray(), db.courses.toArray(),
  ]);
  const revs = [...rev.overdue, ...rev.today];
  const revCourses = new Map((await Promise.all(revs.map((r) => db.courses.get(r.courseId)))).filter(Boolean).map((x) => [x.id, x]));
  const minutes = estimateMinutes(c, revs.length);
  const daySub = plan.sous ? (await listSubtopics(subject.id)).find((t) => t.name === plan.sous) : null;
  const importHref = plan.kind === 'etude' ? `#/importer?matiere=${subject.id}${daySub ? `&sous=${daySub.id}` : ''}` : '#/importer';
  const ex = plan.subjects.includes('semio') || c.croc ? [['croc', 'CROCS', '#/crocs?mode=jour', c.croc]] : [];
  if (plan.subjects.some((id) => subjectById(id).mode === 'qcm') || c.qcm) ex.push(['qcm', 'QCM', '#/qcm?mode=jour', c.qcm]);

  app.innerHTML = `
  <section class="monitor ecg-paper hero-day" style="--c:${subject.deep}">
    <span class="eyebrow">${esc(longDate(today))}</span>
    <h1>${greet}, ${esc(name)}</h1>
    <div class="monitor-top" style="margin:12px 0 0">
      <span class="strip-ico">${icon(plan.kind === 'etude' ? subject.icon : 'refresh')}</span>
      <div class="grow"><small class="muted">${plan.kind === 'etude' ? 'Matière du jour' : 'Programme du jour'}</small>
        <b class="day-label">${esc(plan.label)}</b>
        <small class="muted">${plan.sous ? `${esc(subject.name)} · ` : ''}${SESSION.label}</small></div>
    </div>
    <p class="countdown ${countdown.state}">${icon('clock')} ${countdown.text}${minutes ? ` · programme ≈ ${minutes} min` : ''}</p>
  </section>
  <div style="--c:${subject.deep};--c2:${subject.color}">
    <a class="btn start block" href="#/seance">${icon('play')} Ma séance du jour · ${plural(c.total, 'question')}</a>
  </div>
  <div class="grid2" style="margin:10px 0 22px">
    <a class="btn soft" href="${importHref}">${icon('upload')} Importer</a>
    <a class="btn soft" href="#/objectifs">${icon('target')} Objectifs · ${goals.done}/${goals.total}</a>
  </div>

  <section>
    <div class="sec-head"><h2>Au programme aujourd’hui</h2><a href="#/seance">Voir la séance</a></div>
    <div class="card"><ul class="list">
      <li class="list-item"><span class="strip-ico sm" style="--c:${subject.deep}">${icon('book')}</span>
        <span class="grow"><b>Révisions de cours</b><span class="muted small">${revs.length ? `${plural(revs.length, 'cours', 'cours')}${rev.overdue.length ? ` · ${rev.overdue.length} en retard` : ''}` : 'Aucune prévue aujourd’hui'}</span></span>
        ${revs.length ? '' : '<span class="tag ok">à jour</span>'}</li>
      ${revs.map((r) => {
        const co = revCourses.get(r.courseId);
        if (!co) return '';
        return `<li class="list-item small" style="padding-left:52px"><a class="grow" style="color:inherit;text-decoration:none" href="#/cours/${co.id}"><b>${esc(co.title)}</b>
          <span class="muted">${r.label} · ${r.date < today ? `<span class="tag danger">en retard (${relativeDay(r.date).toLowerCase()})</span>` : 'aujourd’hui'}</span></a>
          <button class="btn sm ok" data-rev="${r.id}">${icon('check')} Fait</button></li>`;
      }).join('')}
      <li><a class="list-item" href="#/flashcards?mode=jour"><span class="strip-ico sm" style="--c:${subject.deep}">${icon('cards')}</span>
        <span class="grow"><b>Flashcards</b><span class="muted small">${c.flashcard ? plural(c.flashcard, 'carte') : 'Rien au programme'}</span></span>${icon('chevron')}</a></li>
      ${ex.map(([, label, href, n]) => `<li><a class="list-item" href="${href}"><span class="strip-ico sm" style="--c:${subject.deep}">${icon(label === 'QCM' ? 'quiz' : 'croc')}</span>
        <span class="grow"><b>${label}</b><span class="muted small">${n ? plural(n, 'question') : 'Rien au programme'}</span></span>${icon('chevron')}</a></li>`).join('')}
    </ul>
    <p class="small muted" style="margin-top:8px">Les anciennes questions reviennent quand elles sont dues, avant les nouvelles${plan.kind === 'etude' ? ` de ${esc(plan.label.toLowerCase())}` : ''}.</p></div>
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
        <p class="muted small">${goals.total ? plural(goals.notDone, 'objectif restant', 'objectifs restants') : 'Fixe-toi des objectifs précis pour la séance.'}</p>
        ${goals.goals.slice(0, 4).map((g) => `<label class="goal ${g.done ? 'done' : ''}" style="padding:4px 0"><input type="checkbox" data-goal="${g.id}" ${g.done ? 'checked' : ''}><span>${esc(g.text)}</span></label>`).join('')}
        ${!goals.total ? `<a class="btn sm soft" href="#/objectifs">${icon('plus')} Ajouter un objectif</a>` : ''}
      </div>
    </div>
  </section>

  ${plan.bilan ? `<section><a class="card row" style="text-decoration:none;color:inherit" href="#/objectifs?vue=semaine">${icon('chart')}<span class="grow"><b>Bilan hebdomadaire</b><span class="muted small">Dimanche : fais le point sur ta semaine.</span></span>${icon('chevron')}</a></section>` : ''}

  <section>
    <div class="sec-head"><h2>Prochaines séances</h2><a href="#/calendrier">Calendrier</a></div>
    <div class="card"><ul class="list">${nextSessions(3, today).map((p) => `
      <li class="list-item"><span class="grow"><b>${relativeDay(p.date)}</b><span class="muted small">${esc(p.label)} · ${SESSION.label}</span></span>
      ${p.subjects.map((id) => `<span class="dot" style="background:${subjectById(id).color}"></span>`).join('')}</li>`).join('')}</ul></div>
  </section>

  <section>
    <div class="sec-head"><h2>Cours récents</h2><a href="#/importer">${icon('plus')} Importer</a></div>
    ${recent.length ? `<div class="card"><ul class="list">${recent.map((co) => `
      <li><a class="list-item" href="#/cours/${co.id}"><span class="dot" style="background:${subjectById(co.subjectId).color}"></span>
      <span class="grow"><b>${esc(co.title)}</b><span class="muted small">${esc(subjectById(co.subjectId).short)} · ${relativeDay(localDate(co.createdAt))}</span></span>${icon('chevron')}</a></li>`).join('')}</ul></div>`
      : `<div class="empty"><p>Aucun cours importé pour l’instant.</p><a class="btn primary" href="#/importer">${icon('upload')} Importer mon premier cours</a></div>`}
  </section>

  <section>
    <div class="sec-head"><h2>Ma progression</h2><a href="#/matieres">Matières</a></div>
    ${SUBJECTS.map((s) => {
      const st = itemStats(items.filter((i) => i.subjectId === s.id));
      const nC = allCourses.filter((x) => x.subjectId === s.id).length;
      return `<a class="lead" style="--c:${s.deep}" href="#/matiere/${s.id}">
        <span class="lead-tile ecg-paper">${ecg([{ value: st.percent / 100 }], { width: 64, height: 40, labels: false, animate: false })}</span>
        <span class="grow"><b>${esc(s.name)}</b><small>${esc(daysLabel(s.id))} · ${plural(nC, 'cours', 'cours')} · ${st.mastered}/${st.total} maîtrisées</small></span>
        <span class="lead-pct">${st.percent}<i>%</i></span>${icon('chevron')}</a>`;
    }).join('')}
    <p class="small muted" style="margin-top:8px">Une notion compte comme maîtrisée après deux réussites à des jours différents, jamais au simple import.</p>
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
