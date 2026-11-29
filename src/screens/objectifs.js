// Objectifs quotidiens + bilan du jour et de la semaine.
import { db } from '../core/db.js';
import { todayStr, addDays, longDate, DAY_NAMES, parseDateStr } from '../core/dates.js';
import { goalStats, weekReport } from '../core/planning.js';
import { dayPlan, subjectById } from '../core/subjects.js';
import { icon, esc, pageHeader, ring, bar, queryParams, toast, plural, confirmDialog } from '../ui.js';

const SUGGESTIONS = ['Terminer un chapitre de pharmacologie', 'Apprendre 30 flashcards', 'Réviser deux cours de botanique',
  'Répondre à 20 QCM', 'Terminer les CROCS d’un cours de sémiologie', 'Relire le cours du jour', 'Faire les révisions programmées'];

export async function render(app) {
  const q = queryParams();
  const date = q.date || todayStr();
  const view = q.vue || 'jour';
  const today = todayStr();

  const head = `${pageHeader('Objectifs', { sub: 'Tes objectifs de travail, jour après jour' })}
    <div class="tabs"><button class="${view === 'jour' ? 'active' : ''}" data-v="jour">Jour</button><button class="${view === 'semaine' ? 'active' : ''}" data-v="semaine">Bilan de la semaine</button></div>`;

  if (view === 'semaine') {
    const r = await weekReport(date);
    app.innerHTML = `${head}
      <div class="row between" style="margin-bottom:10px"><button class="icon-btn" data-w="-7" aria-label="Semaine précédente">${icon('back')}</button>
        <b>Semaine du ${longDate(r.start, false)}</b><button class="icon-btn" data-w="7" aria-label="Semaine suivante">${icon('chevron')}</button></div>
      <div class="card row">${ring(r.percent, 76)}<div class="grow"><b>${r.done} objectif${r.done > 1 ? 's' : ''} réalisé${r.done > 1 ? 's' : ''} sur ${r.total}</b>
        <p class="small muted">${plural(r.notDone, 'non réalisé', 'non réalisés')} · ${r.answers} réponses (${r.answers ? Math.round((r.success / r.answers) * 100) : 0} % de réussite) · ${plural(r.quizzes, 'série de QCM', 'séries de QCM')} · ${plural(r.revisionsDone, 'révision de cours', 'révisions de cours')}</p></div></div>
      <div class="card"><h3>Jour par jour</h3><ul class="list">${r.days.map((d) => `<li class="list-item"><span style="width:84px" class="small"><b>${DAY_NAMES[parseDateStr(d.date).getDay()]}</b></span>
        <span class="grow">${bar(d.percent, d.percent >= 80 ? 'var(--ok)' : d.percent >= 50 ? 'var(--warn)' : 'var(--danger)')}</span><span class="small muted" style="width:64px;text-align:right">${d.total ? `${d.done}/${d.total}` : '—'}</span></li>`).join('')}</ul></div>
      <div class="card"><h3>Par matière</h3><ul class="list">${r.bySubject.map((s) => `<li class="list-item small"><span class="dot" style="background:${s.subject.color}"></span><span class="grow"><b>${esc(s.subject.short)}</b>
        <span class="muted">${s.answers ? `${s.answers} réponses · ${Math.round((s.success / s.answers) * 100)} % réussies` : 'pas de révision'}${s.avgPercent !== null ? ` · QCM ${s.avgPercent} %` : ''}</span></span></li>`).join('')}</ul></div>`;
    app.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/objectifs?vue=semaine&date=${addDays(r.start, Number(b.dataset.w))}`; }));
  } else {
    const st = await goalStats(date);
    const plan = dayPlan(date);
    const yesterday = await goalStats(addDays(date, -1));
    app.innerHTML = `${head}
      <div class="row between" style="margin-bottom:10px"><button class="icon-btn" data-d="-1" aria-label="Jour précédent">${icon('back')}</button>
        <b>${date === today ? 'Aujourd’hui' : esc(longDate(date, false))}</b><button class="icon-btn" data-d="1" aria-label="Jour suivant">${icon('chevron')}</button></div>
      <p class="small muted" style="text-align:center;margin-top:-6px">${esc(plan.label)} · 20h30 – 00h00</p>
      <div class="card row">${ring(st.percent, 76)}<div class="grow"><b>Bilan de la journée</b>
        <p class="small">${st.done} réalisé${st.done > 1 ? 's' : ''} · ${st.notDone} non réalisé${st.notDone > 1 ? 's' : ''} · ${st.percent} %</p>
        <p class="small muted">${!st.total ? 'Aucun objectif noté.' : st.percent === 100 ? 'Tous les objectifs sont atteints. Bravo !' : st.percent >= 50 ? 'Belle progression, continue.' : 'Il reste du travail : courage !'}</p></div></div>
      <form class="card" id="add"><label class="field" style="margin-bottom:8px"><span>Nouvel objectif</span><input type="text" id="txt" placeholder="Ex. : Apprendre 30 flashcards" maxlength="140"></label>
        <div class="suggest" style="margin-bottom:10px">${SUGGESTIONS.map((s) => `<button type="button" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
        <button class="btn primary block">${icon('plus')} Ajouter</button></form>
      <div class="card">${st.goals.length ? `<ul class="list">${st.goals.map((g) => `<li class="goal ${g.done ? 'done' : ''}"><input type="checkbox" data-id="${g.id}" ${g.done ? 'checked' : ''} aria-label="Terminé"><span class="grow">${esc(g.text)}</span>
        <button class="icon-btn" data-del="${g.id}" aria-label="Supprimer">${icon('trash')}</button></li>`).join('')}</ul>` : '<p class="muted small">Aucun objectif pour ce jour.</p>'}</div>
      ${yesterday.notDone && date === today && !st.goals.some((g) => yesterday.goals.some((y) => y.id === g.from)) ? `<div class="notice">${icon('alert')}<div><b>${plural(yesterday.notDone, 'objectif non terminé', 'objectifs non terminés')} hier.</b><p><button class="btn sm soft" id="carry">Les reporter à aujourd’hui</button></p></div></div>` : ''}`;

    const go = (d) => { location.hash = `#/objectifs?date=${d}`; };
    app.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => go(addDays(date, Number(b.dataset.d)))));
    app.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { app.querySelector('#txt').value = b.dataset.s; app.querySelector('#txt').focus(); }));
    app.querySelector('#add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = app.querySelector('#txt').value.trim();
      if (!text) { toast('Écris ton objectif.', 'err'); return; }
      await db.goals.add({ date, text, done: false, doneAt: null, createdAt: Date.now() });
      render(app);
    });
    app.querySelectorAll('[data-id]').forEach((cb) => cb.addEventListener('change', async () => {
      await db.goals.update(Number(cb.dataset.id), { done: cb.checked, doneAt: cb.checked ? Date.now() : null });
      render(app);
    }));
    app.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmDialog('Supprimer cet objectif ?', { ok: 'Supprimer', danger: true }))) return;
      await db.goals.delete(Number(b.dataset.del)); render(app);
    }));
    app.querySelector('#carry')?.addEventListener('click', async () => {
      const prev = yesterday.goals.filter((g) => !g.done);
      await db.goals.bulkAdd(prev.map((g) => ({ date, text: g.text, done: false, doneAt: null, createdAt: Date.now(), from: g.id })));
      toast(`${plural(prev.length, 'objectif reporté', 'objectifs reportés')}.`);
      render(app);
    });
  }
  app.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/objectifs?vue=${b.dataset.v}${q.date ? `&date=${q.date}` : ''}`; }));
}
export { subjectById };
