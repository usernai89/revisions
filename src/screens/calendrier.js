// Calendrier : emploi du temps hebdomadaire et révisions (passées, du jour, à venir).
import { db } from '../core/db.js';
import { todayStr, addDays, weekStart, parseDateStr, longDate, relativeDay, DAY_NAMES } from '../core/dates.js';
import { dayPlan, subjectById, SESSION, WEEK } from '../core/subjects.js';
import { revisionsOverview, completeRevision } from '../core/planning.js';
import { counts } from '../core/queue.js';
import { icon, esc, pageHeader, queryParams, toast } from '../ui.js';

export async function render(app) {
  const q = queryParams();
  const today = todayStr();
  const sel = q.jour || today;
  const start = weekStart(sel);
  const tab = q.liste || 'jour';
  const [allRevs, courses, items] = await Promise.all([db.revisions.toArray(), db.courses.toArray(), db.items.toArray()]);
  const ov = await revisionsOverview(today);
  const cTitle = (id) => courses.find((c) => c.id === id)?.title ?? 'Cours supprimé';
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const plan = dayPlan(sel);
  const revOf = (d) => allRevs.filter((r) => (r.status === 'prevue' ? r.date : r.doneDate) === d);
  // Aujourd'hui : le programme du jour (comme la séance). Autre jour : questions déjà vues prévues ce jour-là.
  const todayC = sel === today ? await counts({ mode: 'jour' }) : null;
  const dueOn = sel > today ? items.filter((i) => !i.noAnswer && !i.disabled && i.srs.seen > 0 && i.srs.due === sel).length : 0;

  const revRow = (r) => {
    const c = courses.find((x) => x.id === r.courseId); const s = subjectById(r.subjectId);
    return `<li class="list-item"><span class="dot" style="background:${s?.color}"></span><a class="grow" style="color:inherit;text-decoration:none" href="#/cours/${r.courseId}">
      <b>${esc(c?.title ?? cTitle(r.courseId))}</b><span class="small muted">${r.label} · ${r.status === 'faite' ? `faite le ${longDate(r.doneDate, false)}` : `${r.date < today ? 'prévue ' : ''}${relativeDay(r.date).toLowerCase()}`}</span></a>
      ${r.status === 'prevue' && r.date <= today ? `<button class="btn sm ok" data-rev="${r.id}">${icon('check')} Fait</button>` : r.status === 'faite' ? icon('check') : ''}</li>`;
  };
  const lists = { retard: ov.overdue, jour: ov.today, avenir: ov.upcoming, passees: ov.done };

  app.innerHTML = `${pageHeader('Calendrier', { sub: `Séances de ${SESSION.label}` })}
    <div class="row between" style="margin-bottom:8px"><button class="icon-btn" data-w="-7" aria-label="Semaine précédente">${icon('back')}</button>
      <b class="small">Semaine du ${longDate(start, false)}</b><button class="icon-btn" data-w="7" aria-label="Semaine suivante">${icon('chevron')}</button></div>
    <div class="week">${days.map((d) => {
      const p = dayPlan(d);
      const hasRev = revOf(d).length;
      return `<button class="day ${d === today ? 'today' : ''} ${d === sel ? 'sel' : ''}" data-day="${d}"><small>${DAY_NAMES[parseDateStr(d).getDay()].slice(0, 3)}</small><b>${parseDateStr(d).getDate()}</b>
        <span class="dots">${p.subjects.map((id) => `<i style="background:${subjectById(id).color}"></i>`).join('')}${hasRev ? '<i style="background:var(--ink)"></i>' : ''}</span></button>`;
    }).join('')}</div>

    <div class="card stack" style="margin-top:12px">
      <div class="row between"><b>${esc(relativeDay(sel, today))}${sel !== today ? '' : ` · ${esc(longDate(sel, false))}`}</b><span class="tag">${plan.kind === 'etude' ? 'Étude' : 'Révisions'}</span></div>
      <p>${esc(plan.label)}</p>
      <p class="small muted">${icon('clock')} ${SESSION.label}${plan.bilan ? ' · bilan hebdomadaire' : ''}</p>
      ${revOf(sel).length ? `<ul class="list">${revOf(sel).map(revRow).join('')}</ul>` : '<p class="small muted">Aucune révision de cours programmée ce jour.</p>'}
      ${todayC ? `<p class="small">Au programme : ${todayC.flashcard} flashcard${todayC.flashcard > 1 ? 's' : ''}${todayC.croc ? ` · ${todayC.croc} CROCS` : ''}${todayC.qcm ? ` · ${todayC.qcm} QCM` : ''}.</p><a class="btn sm primary" href="#/seance">${icon('play')} Ma séance du jour</a>` : ''}
      ${dueOn ? `<p class="small">${dueOn} question${dueOn > 1 ? 's' : ''} déjà vue${dueOn > 1 ? 's' : ''} à réviser ce jour-là (si tout est fait d’ici là).</p>` : ''}
    </div>

    <section style="margin-top:18px"><div class="sec-head"><h2>Mes révisions</h2></div>
      <div class="tabs">${[['retard', `En retard (${ov.overdue.length})`], ['jour', `Aujourd’hui (${ov.today.length})`], ['avenir', `À venir (${ov.upcoming.length})`], ['passees', `Passées (${ov.done.length})`]]
        .map(([k, l]) => `<button class="${k === tab ? 'active' : ''}" data-l="${k}">${l}</button>`).join('')}</div>
      <div class="card">${lists[tab].length ? `<ul class="list">${lists[tab].slice(0, 60).map(revRow).join('')}</ul>` : `<p class="muted small">${tab === 'avenir' && !allRevs.length ? 'Marque un cours comme « étudié » pour programmer ses révisions.' : 'Rien ici.'}</p>`}</div>
    </section>

    <section><div class="sec-head"><h2>Emploi du temps hebdomadaire</h2></div>
      <div class="card"><ul class="list">${[1, 2, 3, 4, 5, 6, 0].map((dow) => {
        const w = WEEK[dow];
        const s = w && subjectById(w.subject);
        const label = w ? (w.sous ? `${w.label} (${s.name})` : w.label) : dow === 6 ? 'Révisions : lundi → mercredi' : 'Révisions : jeudi → vendredi + bilan';
        return `<li class="list-item small"><b style="width:80px">${DAY_NAMES[dow]}</b><span class="grow">${esc(label)}</span>${s ? `<span class="dot" style="background:${s.color}"></span>` : ''}</li>`;
      }).join('')}</ul></div></section>`;

  const nav = (params) => { location.hash = `#/calendrier?${new URLSearchParams({ jour: sel, liste: tab, ...params })}`; };
  app.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => nav({ jour: b.dataset.day })));
  app.querySelectorAll('[data-w]').forEach((b) => b.addEventListener('click', () => nav({ jour: addDays(sel, Number(b.dataset.w)) })));
  app.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => nav({ liste: b.dataset.l })));
  app.querySelectorAll('[data-rev]').forEach((b) => b.addEventListener('click', async () => {
    await completeRevision(Number(b.dataset.rev)); toast('Révision enregistrée.'); render(app);
  }));
}
