// CROCS (questions-réponses) de sémiologie, construits à partir des objectifs pédagogiques.
import { db, listSubtopics } from '../core/db.js';
import { subjectById } from '../core/subjects.js';
import { itemStats, gradeItem } from '../core/planning.js';
import { addItems } from '../core/courses.js';
import { statusLabel, isMastered } from '../core/srs.js';
import { icon, esc, pageHeader, queryParams, empty, toast, plural } from '../ui.js';
import { pickItems, endLabel } from './session.js';
import { reportItem } from './report.js';

const answerHtml = (c) => (c.noAnswer
  ? `<div class="notice">${icon('alert')}<span>${esc(c.answerNote)}</span></div>`
  : c.answerParts.map((p) => `<div>${p.lines.map((l) => `<p>${esc(l)}</p>`).join('')}<span class="src">${icon('file')} ${esc(p.loc)}</span></div>`).join('<hr style="border:0;border-top:1px solid var(--line)">'));

export async function render(app) {
  const q = queryParams();
  if (q.creer) return renderCreate(app, q);
  if (q.mode) return renderSession(app, q);
  return renderList(app, q);
}

async function renderList(app, q) {
  const semio = subjectById('semio');
  let courses = await db.courses.where('subjectId').equals('semio').reverse().sortBy('createdAt');
  if (q.cours) courses = courses.filter((c) => c.id === Number(q.cours));
  const subtopics = await listSubtopics('semio');
  if (q.sous) courses = courses.filter((c) => c.subtopicId === Number(q.sous));
  const currentSub = subtopics.find((t) => String(t.id) === q.sous);
  const shown = new Set(courses.map((c) => c.id));
  const items = (await db.items.where('type').equals('croc').toArray()).filter((i) => !i.disabled && i.subjectId === 'semio' && (!(q.sous || q.cours) || shown.has(i.courseId)));
  const st = itemStats(items.filter((i) => !i.noAnswer));
  const back = q.cours ? `#/cours/${q.cours}` : null;
  const scoped = Boolean(q.cours || q.sous);
  const startN = (await pickItems('croc', scoped ? { cours: q.cours, sous: q.sous, mode: 'revision' } : { mode: 'jour' })).length;

  app.innerHTML = `${pageHeader(q.cours ? `CROCS · ${courses[0]?.title ?? ''}` : currentSub ? `CROCS · ${currentSub.name}` : 'CROCS', { back, sub: `${esc(semio.name)} · questions-réponses tirées de tes objectifs` })}
    ${!q.cours && subtopics.length ? `<div class="tabs subtabs"><button class="${q.sous ? '' : 'active'}" data-sous="">Toutes</button>${subtopics.map((t) => `<button class="${String(t.id) === q.sous ? 'active' : ''}" data-sous="${t.id}">${esc(t.name)}</button>`).join('')}</div>` : ''}
    <div class="stats3" style="margin-bottom:12px"><div class="stat"><b>${st.total}</b><span>CROCS</span></div><div class="stat"><b>${st.mastered}</b><span>maîtrisés</span></div><div class="stat"><b>${st.toReview}</b><span>à revoir</span></div></div>
    <div class="row" style="margin-bottom:14px">
      <a class="btn primary grow" href="#/crocs?${scoped ? `mode=revision${q.cours ? `&cours=${q.cours}` : `&sous=${q.sous}`}` : 'mode=jour'}">${icon('croc')} ${scoped ? 'Réviser ces CROCS' : 'CROCS du jour'} · ${startN}</a>
      <button class="btn soft" id="toggleAll">${icon('eye')} Tout afficher</button>
    </div>
    ${courses.length ? courses.map((c) => {
      const list = items.filter((i) => i.courseId === c.id);
      if (!list.length) return `<div class="card"><b>${esc(c.title)}</b><p class="small muted">Aucun CROCS pour ce cours.</p></div>`;
      const groups = new Map();
      list.forEach((i) => { const k = i.objective || 'Questions sur les parties du cours'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
      return `<section class="card"><div class="row between"><h2 style="margin:0">${esc(c.title)}</h2><a class="btn sm ghost" href="#/crocs?creer=1&cours=${c.id}">${icon('plus')}</a></div>
        ${c.objectives?.length ? '' : '<p class="small muted">Aucun objectif dans ce document : CROCS construits à partir des titres du cours.</p>'}
        ${[...groups].map(([obj, arr]) => `<div class="objective-title">${obj === 'Questions sur les parties du cours' ? esc(obj) : `Objectif : ${esc(obj)}`}</div>
          ${arr.map((i) => `<div class="croc card soft" data-id="${i.id}">
            <div class="row between"><span class="q grow">${esc(i.prompt)}</span><span class="tag ${isMastered(i.srs) ? 'ok' : i.srs.seen ? 'warn' : ''}">${i.noAnswer ? 'non traité' : statusLabel(i.srs)}</span></div>
            <button class="btn sm ghost reveal" style="padding:0;margin-top:6px">${icon('eye')} Afficher la réponse</button>
            <div class="answer hidden">${answerHtml(i)}
              ${i.noAnswer ? `<a class="btn sm soft" style="margin-top:10px" href="#/question/${i.id}?retour=${encodeURIComponent(location.hash)}">${icon('edit')} Rédiger la réponse à partir du cours</a>`
                : `<div class="row" style="margin-top:10px"><button class="btn sm ok" data-g="2">${icon('check')} Maîtrisée</button><button class="btn sm warn" data-g="0">${icon('refresh')} À revoir</button>
                <a class="btn sm ghost" href="#/question/${i.id}?retour=${encodeURIComponent(location.hash)}" aria-label="Corriger cette question">${icon('edit')} Corriger</a></div>`}</div>
          </div>`).join('')}`).join('')}
      </section>`;
    }).join('') : empty('Aucun cours de sémiologie importé.', `<a class="btn primary" href="#/importer?matiere=semio">${icon('upload')} Importer un cours de sémiologie</a>`)}`;

  app.querySelectorAll('[data-sous]').forEach((b) => b.addEventListener('click', () => { location.hash = b.dataset.sous ? `#/crocs?sous=${b.dataset.sous}` : '#/crocs'; }));
  const byId = new Map(items.map((i) => [i.id, i]));
  app.querySelectorAll('.croc').forEach((el) => {
    const ans = el.querySelector('.answer'); const btn = el.querySelector('.reveal');
    btn.addEventListener('click', () => { ans.classList.toggle('hidden'); btn.innerHTML = `${icon('eye')} ${ans.classList.contains('hidden') ? 'Afficher' : 'Masquer'} la réponse`; });
    el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', async () => {
      const item = byId.get(Number(el.dataset.id));
      await gradeItem(item, Number(b.dataset.g));
      toast(Number(b.dataset.g) === 2 ? 'Marquée comme maîtrisée.' : 'À revoir : elle reviendra dans tes prochaines révisions.');
      const tag = el.querySelector('.tag'); tag.textContent = statusLabel(item.srs); tag.className = `tag ${isMastered(item.srs) ? 'ok' : 'warn'}`;
    }));
  });
  let all = false;
  app.querySelector('#toggleAll').addEventListener('click', (e) => {
    all = !all;
    app.querySelectorAll('.croc .answer').forEach((a) => a.classList.toggle('hidden', !all));
    app.querySelectorAll('.croc .reveal').forEach((b) => { b.innerHTML = `${icon('eye')} ${all ? 'Masquer' : 'Afficher'} la réponse`; });
    e.currentTarget.innerHTML = `${icon('eye')} ${all ? 'Tout masquer' : 'Tout afficher'}`;
  });
}

async function renderSession(app, q) {
  const daily = q.mode === 'jour' && !q.cours && !q.sous;
  const queue = await pickItems('croc', daily ? { mode: 'jour' } : { ...q, matiere: q.cours || q.sous ? undefined : 'semio' });
  const back = q.retour === 'seance' ? '#/seance' : q.cours ? `#/crocs?cours=${q.cours}` : q.sous ? `#/crocs?sous=${q.sous}` : '#/crocs';
  const heading = daily ? 'CROCS du jour' : 'CROCS à réviser';
  const total = queue.length;
  let mastered = 0; let review = 0;
  if (!total) { app.innerHTML = `${pageHeader(heading, { back })}${empty('Aucun CROCS au programme aujourd’hui ici.', `<a class="btn soft" href="${back}">${q.retour === 'seance' ? 'Retour à ma séance' : 'Voir tous les CROCS'}</a>`)}`; return; }
  const draw = () => {
    if (!queue.length) {
      app.innerHTML = `${pageHeader('Séance terminée', { back })}<div class="card stack"><div class="grid2"><div class="stat"><b>${mastered}</b><span>maîtrisées</span></div><div class="stat"><b>${review}</b><span>à revoir</span></div></div>
        <p class="small muted">Les questions à revoir sont programmées pour tes prochaines révisions.</p><a class="btn primary block" href="${back}">${endLabel(q)}</a></div>`;
      return;
    }
    const c = queue[0];
    app.innerHTML = `${pageHeader(heading, { back, sub: plural(queue.length, 'question restante', 'questions restantes') })}
      <div class="card croc stack">
        ${c.objective ? `<div class="objective-title" style="margin-top:0">Objectif : ${esc(c.objective)}</div>` : ''}
        <p class="q" style="font-size:1.08rem">${esc(c.prompt)}</p>
        <p class="small muted">Réponds dans ta tête ou à l’écrit, puis affiche la réponse du cours.</p>
        <button class="btn primary block" id="show">${icon('eye')} Afficher la réponse</button>
        <div class="answer hidden" id="ans">${answerHtml(c)}</div>
        <div class="grid2 hidden" id="grade"><button class="btn warn" data-g="0">${icon('refresh')} À revoir</button><button class="btn ok" data-g="2">${icon('check')} Maîtrisée</button></div>
        <div class="row" style="justify-content:center"><button class="btn sm ghost report" id="report">${icon('alert')} Signaler une erreur</button></div>
      </div>`;
    app.querySelector('#report').addEventListener('click', async () => {
      if ((await reportItem(c)) === 'retiree') { queue.shift(); draw(); }
    });
    app.querySelector('#show').addEventListener('click', (e) => { e.target.closest('button').classList.add('hidden'); app.querySelector('#ans').classList.remove('hidden'); app.querySelector('#grade').classList.remove('hidden'); });
    app.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', async () => {
      const g = Number(b.dataset.g);
      const item = queue.shift();
      await gradeItem(item, g);
      if (g === 2) mastered++; else { review++; queue.splice(Math.min(4, queue.length), 0, item); }
      draw();
    }));
  };
  draw();
}

async function renderCreate(app, q) {
  const courses = await db.courses.where('subjectId').equals('semio').toArray();
  app.innerHTML = `${pageHeader('Ajouter un CROC', { back: '#/crocs' })}
    <form class="card" id="f">
      <label class="field"><span>Cours de sémiologie</span><select id="c" required>${courses.map((c) => `<option value="${c.id}" ${String(c.id) === q.cours ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>
      <label class="field"><span>Objectif concerné (facultatif)</span><select id="o"></select></label>
      <label class="field"><span>Question</span><textarea id="qq" required></textarea></label>
      <label class="field"><span>Réponse (reprends le cours)</span><textarea id="a" required style="min-height:140px"></textarea></label>
      <label class="field"><span>Source (ex. « Page 4 »)</span><input type="text" id="loc"></label>
      <button class="btn primary block">${icon('check')} Enregistrer</button></form>`;
  const cSel = app.querySelector('#c'); const oSel = app.querySelector('#o');
  const fill = () => { const c = courses.find((x) => x.id === Number(cSel.value)); oSel.innerHTML = `<option value="">Aucun</option>${(c?.objectives || []).map((o) => `<option>${esc(o.text)}</option>`).join('')}`; };
  cSel.addEventListener('change', fill); fill();
  app.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!cSel.value) { toast('Importe d’abord un cours de sémiologie.', 'err'); return; }
    const loc = app.querySelector('#loc').value.trim() || 'Ajout personnel';
    await addItems(Number(cSel.value), 'semio', [{ type: 'croc', origin: 'manuel', objective: oSel.value || null, prompt: app.querySelector('#qq').value.trim(),
      answerParts: [{ loc, lines: app.querySelector('#a').value.split('\n').map((l) => l.trim()).filter(Boolean) }], source: { loc, quote: '' } }]);
    toast('CROC enregistré.');
    location.hash = `#/crocs?cours=${cSel.value}`;
  });
}
