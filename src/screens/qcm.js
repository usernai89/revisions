// QCM : pharmacologie, botanique, immunobiologie, parasitologie–mycologie.
import { db } from '../core/db.js';
import { SUBJECTS, subjectById } from '../core/subjects.js';
import { itemStats, gradeItem } from '../core/planning.js';
import { todayStr, longDate } from '../core/dates.js';
import { icon, esc, pageHeader, queryParams, empty, sourceTag, shuffled, plural } from '../ui.js';
import { pickItems, scopeLabel, groupedCourseLinks, backFrom, endLabel } from './session.js';
import { QCM_SERIES } from '../core/queue.js';
import { reportItem } from './report.js';

const QCM_SUBJECTS = SUBJECTS.filter((s) => s.mode === 'qcm');

export async function render(app) {
  const q = queryParams();
  if (q.correction) return renderCorrection(app, Number(q.correction));
  if (q.matiere === 'semio') {
    app.innerHTML = `${pageHeader('QCM', { back: '#/qcm' })}<div class="notice info">${icon('croc')}<span>La sémiologie médicale et chirurgicale se travaille uniquement avec les CROCS.</span></div><a class="btn primary block" style="margin-top:12px" href="#/crocs">Ouvrir les CROCS</a>`;
    return;
  }
  if (q.matiere || q.matieres || q.cours || q.mode) return renderSession(app, q);
  return renderHome(app);
}

async function renderHome(app) {
  const [items, courses, quizzes, subtopics, todayQueue, perSubject] = await Promise.all([
    db.items.where('type').equals('qcm').filter((i) => !i.disabled).toArray(), db.courses.toArray(), db.quizzes.orderBy('ts').reverse().toArray(), db.subtopics.toArray(),
    pickItems('qcm', { mode: 'jour' }),
    Promise.all(QCM_SUBJECTS.map((s) => pickItems('qcm', { matiere: s.id, mode: 'revision' }))),
  ]);
  const series = (list) => Math.min(QCM_SERIES, list.length);
  const last = quizzes.slice(0, 12).reverse();
  app.innerHTML = `${pageHeader('QCM', { sub: 'Générés à partir de tes cours, avec correction justifiée' })}
    <a class="btn primary block" style="margin-bottom:14px" href="#/qcm?mode=jour">${icon('quiz')} Série du jour · ${series(todayQueue)} question${series(todayQueue) > 1 ? 's' : ''}</a>
    ${QCM_SUBJECTS.map((s, k) => {
      const st = itemStats(items.filter((i) => i.subjectId === s.id));
      const cs = courses.filter((c) => c.subjectId === s.id && items.some((i) => i.courseId === c.id));
      return `<div class="card" style="border-left:5px solid ${s.color}">
        <div class="row between"><b>${esc(s.name)}</b><span class="small muted">${st.total} QCM · ${st.mastered} maîtrisés</span></div>
        ${st.total ? `<div class="row" style="margin-top:10px"><a class="btn sm primary" href="#/qcm?matiere=${s.id}&mode=revision">Série · ${series(perSubject[k])}</a><a class="btn sm soft" href="#/qcm?matiere=${s.id}&mode=tout&n=20">20 questions</a>${st.toReview ? `<a class="btn sm warn" href="#/qcm?matiere=${s.id}&mode=arevoir">${st.toReview} à revoir</a>` : ''}</div>
        ${cs.length ? `<details style="margin-top:6px"><summary class="small">Par sous-matière et par cours</summary><ul class="list">${groupedCourseLinks({
          courses: cs, subtopics: subtopics.filter((t) => t.subjectId === s.id), esc, icon,
          count: (cid) => items.filter((i) => i.courseId === cid).length,
          hrefSous: (tid) => `#/qcm?sous=${tid}&mode=tout&n=20`, hrefCourse: (cid) => `#/qcm?cours=${cid}&mode=tout&n=50`,
        })}</ul></details>` : ''}`
          : '<p class="small muted">Aucun QCM : importe un cours de cette matière.</p>'}
      </div>`;
    }).join('')}
    <section style="margin-top:20px"><div class="sec-head"><h2>Mon évolution</h2></div>
    ${last.length ? `<div class="card"><div class="row" style="align-items:flex-end;gap:6px;height:110px">${last.map((x) => `<div style="flex:1;text-align:center"><div style="height:${Math.max(4, x.percent * 0.8)}px;background:${subjectById(x.subjectId)?.color || 'var(--primary)'};border-radius:6px 6px 2px 2px"></div><span class="small muted">${x.note20}</span></div>`).join('')}</div><p class="small muted">Notes sur 20 de tes dernières séries.</p></div>` : ''}
    <div class="card"><h3>Historique des résultats</h3>${quizzes.length ? `<ul class="list">${quizzes.slice(0, 40).map((x) => `<li><a class="list-item" href="#/qcm?correction=${x.id}"><span class="dot" style="background:${subjectById(x.subjectId)?.color}"></span><span class="grow"><b>${x.correct}/${x.total} · ${x.note20}/20</b><span class="muted small">${longDate(x.date, false)} · ${esc(x.label)}</span></span><span class="tag ${x.percent >= 70 ? 'ok' : x.percent >= 50 ? 'warn' : 'danger'}">${x.percent} %</span>${icon('chevron')}</a></li>`).join('')}</ul>` : '<p class="muted small">Aucune série terminée.</p>'}</div></section>`;
}

async function renderSession(app, q) {
  const mode = q.mode || 'tout';
  const n = Number(q.n) || QCM_SERIES;
  const courses = await db.courses.toArray();
  let pool = await pickItems('qcm', { ...q, mode, limitNew: n });
  if (mode === 'tout') pool = shuffled(pool);
  const series = pool.slice(0, n);
  const label = scopeLabel(q, courses, subjectById, await db.subtopics.toArray());
  const back = backFrom(q, '#/qcm');
  if (!series.length) {
    app.innerHTML = `${pageHeader('QCM', { back, sub: esc(label) })}${empty(mode === 'revision' || mode === 'jour' ? 'Aucun QCM au programme aujourd’hui ici.' : 'Aucun QCM disponible ici.', `<a class="btn soft" href="${back}">${q.retour === 'seance' ? 'Retour à ma séance' : 'Retour'}</a>`)}`;
    return;
  }
  const details = [];
  let i = 0;

  const drawQuestion = () => {
    const item = series[i];
    const options = shuffled(item.options);
    const c = courses.find((x) => x.id === item.courseId);
    app.innerHTML = `${pageHeader(`Question ${i + 1} / ${series.length}`, { back, sub: esc(label) })}
      <div class="progress-line" style="margin-bottom:12px"><span style="width:${Math.round((i / series.length) * 100)}%"></span></div>
      <div class="card stack">
        <span class="small muted">${esc(c?.title || '')}</span>
        <p style="font-weight:800;font-size:1.05rem">${esc(item.prompt)}</p>
        <p class="small muted">Une ou plusieurs réponses justes.</p>
        <div id="opts">${options.map((o, k) => `<label class="opt" data-k="${k}"><input type="checkbox" value="${k}"><span>${esc(o.text)}</span></label>`).join('')}</div>
        <div id="after"><button class="btn primary block" id="validate">Valider</button></div>
        <div class="row" style="justify-content:center"><button class="btn sm ghost report" id="report">${icon('alert')} Signaler une erreur</button></div>
      </div>`;
    app.querySelector('#report').addEventListener('click', async () => {
      if ((await reportItem(item)) !== 'retiree') return;
      // Question retirée : elle ne compte pas dans le score.
      const k = details.findIndex((d) => d.itemId === item.id);
      if (k >= 0) details.splice(k, 1);
      series.splice(i, 1);
      if (i < series.length) drawQuestion(); else if (details.length) await finish(); else location.hash = back;
    });
    app.querySelectorAll('.opt input').forEach((cb) => cb.addEventListener('change', () => cb.closest('.opt').classList.toggle('sel', cb.checked)));
    app.querySelector('#validate').addEventListener('click', async () => {
      const selected = [...app.querySelectorAll('.opt input')].filter((x) => x.checked).map((x) => Number(x.value));
      if (!selected.length) { app.querySelector('#validate').textContent = 'Coche au moins une réponse'; return; }
      const ok = options.every((o, k) => o.correct === selected.includes(k));
      app.querySelectorAll('.opt').forEach((el, k) => {
        el.querySelector('input').disabled = true;
        const o = options[k]; const sel = selected.includes(k);
        el.classList.remove('sel');
        if (o.correct && sel) el.classList.add('good');
        else if (!o.correct && sel) el.classList.add('bad');
        else if (o.correct) el.classList.add('missed');
      });
      await gradeItem(item, ok ? 2 : 0);
      details.push({ itemId: item.id, prompt: item.prompt, options, selected, ok, explanation: item.explanation, source: item.source });
      app.querySelector('#after').innerHTML = `
        <div class="notice ${ok ? 'ok' : 'err'}">${icon(ok ? 'check' : 'x')}<b>${ok ? 'Bonne réponse' : 'Réponse incorrecte'}</b></div>
        <div class="explain"><b>Correction</b><p>${esc(item.explanation)}</p>${sourceTag(item.source)}</div>
        <button class="btn primary block" id="next" style="margin-top:12px">${i + 1 < series.length ? 'Question suivante' : 'Voir mon score'}</button>`;
      app.querySelector('#next').addEventListener('click', async () => { i++; if (i < series.length) drawQuestion(); else await finish(); });
    });
  };

  const finish = async () => {
    const correct = details.filter((d) => d.ok).length;
    const percent = Math.round((correct / details.length) * 100);
    const note20 = Math.round((correct / details.length) * 200) / 10;
    const subjectId = q.cours ? courses.find((c) => c.id === Number(q.cours))?.subjectId : q.matiere || q.sous && series[0]?.subjectId || (new Set(series.map((s) => s.subjectId)).size === 1 ? series[0].subjectId : null);
    const id = await db.quizzes.add({ date: todayStr(), ts: Date.now(), subjectId, courseId: q.cours ? Number(q.cours) : null, label, total: details.length, correct, percent, note20, details });
    app.innerHTML = `${pageHeader('Score final', { back, sub: esc(label) })}
      <div class="card stack" style="text-align:center">
        <p style="font-family:var(--display);font-size:2.6rem;margin:0">${String(note20).replace('.', ',')}<span class="muted" style="font-size:1.2rem"> / 20</span></p>
        <p><b>${correct} bonne${correct > 1 ? 's' : ''} réponse${correct > 1 ? 's' : ''} sur ${details.length}</b> · ${percent} %</p>
        <p class="small muted">Les questions ratées reviendront dès demain dans tes révisions.</p>
        <a class="btn primary block" href="#/qcm?correction=${id}">Revoir la correction</a>
        <button class="btn soft block" id="again">${icon('refresh')} Refaire une série</button>
        <a class="btn ghost block" href="${back}">${q.retour === 'seance' ? 'Retour à ma séance' : 'Retour'}</a>
      </div>`;
    app.querySelector('#again').addEventListener('click', () => renderSession(app, q));
  };
  drawQuestion();
}

async function renderCorrection(app, id) {
  const x = await db.quizzes.get(id);
  if (!x) { location.hash = '#/qcm'; return; }
  app.innerHTML = `${pageHeader('Correction', { back: '#/qcm', sub: `${longDate(x.date, false)} · ${esc(x.label)} · ${x.correct}/${x.total} (${String(x.note20).replace('.', ',')}/20)` })}
    ${x.details.map((d, n) => `<div class="card stack"><div class="row between"><b>Question ${n + 1}</b><span class="tag ${d.ok ? 'ok' : 'danger'}">${d.ok ? 'juste' : 'faux'}</span></div>
      <p style="font-weight:700">${esc(d.prompt)}</p>
      <div>${d.options.map((o, k) => `<div class="opt ${o.correct && d.selected.includes(k) ? 'good' : !o.correct && d.selected.includes(k) ? 'bad' : o.correct ? 'missed' : ''}"><span>${d.selected.includes(k) ? '☑' : '☐'}</span><span>${esc(o.text)}${o.correct ? ' <b>(juste)</b>' : ''}</span></div>`).join('')}</div>
      <div class="explain small">${esc(d.explanation)}<br>${sourceTag(d.source)}</div></div>`).join('')}
    <p class="small muted">${plural(x.total - x.correct, 'erreur')} · les questions ratées sont reprogrammées automatiquement.</p>`;
}
