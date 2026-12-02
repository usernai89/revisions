// Flashcards : révision (recto / verso), classement par matière et par cours, création manuelle.
import { db, listSubtopics } from '../core/db.js';
import { SUBJECTS, subjectById } from '../core/subjects.js';
import { itemStats, gradeItem } from '../core/planning.js';
import { addItems } from '../core/courses.js';
import { icon, esc, pageHeader, queryParams, toast, empty, sourceTag, plural } from '../ui.js';
import { pickItems, scopeLabel, groupedCourseLinks, backFrom, endLabel } from './session.js';
import { reportItem } from './report.js';

export async function render(app) {
  const q = queryParams();
  if (q.creer) return renderCreate(app, q);
  if (q.matiere || q.matieres || q.cours || q.mode) return renderSession(app, q);
  return renderHome(app);
}

async function renderHome(app) {
  const [items, courses, subtopics, todayQueue, perSubject] = await Promise.all([
    db.items.where('type').equals('flashcard').filter((i) => !i.disabled).toArray(), db.courses.toArray(), db.subtopics.toArray(),
    pickItems('flashcard', { mode: 'jour' }),
    Promise.all(SUBJECTS.map((s) => pickItems('flashcard', { matiere: s.id, mode: 'revision' }))),
  ]);
  app.innerHTML = `${pageHeader('Flashcards', { sub: 'Recto : question · Verso : réponse du cours' })}
    <div class="row" style="margin-bottom:14px"><a class="btn primary grow" href="#/flashcards?mode=jour">${icon('cards')} Cartes du jour · ${todayQueue.length}</a>
    <a class="btn soft" href="#/flashcards?creer=1">${icon('plus')} Créer</a></div>
    ${SUBJECTS.map((s, k) => {
      const list = items.filter((i) => i.subjectId === s.id);
      const st = itemStats(list);
      const cs = courses.filter((c) => c.subjectId === s.id);
      return `<div class="card" style="border-left:5px solid ${s.color}">
        <div class="row between"><b>${esc(s.name)}</b><span class="small muted">${st.total} cartes · ${st.mastered} maîtrisée${st.mastered > 1 ? 's' : ''}</span></div>
        ${st.total ? `<div class="row" style="margin-top:10px"><a class="btn sm primary" href="#/flashcards?matiere=${s.id}&mode=revision">Réviser · ${perSubject[k].length}</a><a class="btn sm soft" href="#/flashcards?matiere=${s.id}&mode=tout">Toutes</a>${st.toReview ? `<a class="btn sm warn" href="#/flashcards?matiere=${s.id}&mode=arevoir">${st.toReview} à revoir</a>` : ''}</div>
        <details style="margin-top:6px"><summary class="small">Par sous-matière et par cours</summary><ul class="list">${groupedCourseLinks({
          courses: cs, subtopics: subtopics.filter((t) => t.subjectId === s.id), esc, icon,
          count: (cid) => list.filter((i) => i.courseId === cid).length,
          extra: (tid) => list.filter((i) => !i.courseId && i.subtopicId === tid).length,
          hrefSous: (tid) => `#/flashcards?sous=${tid}&mode=tout`, hrefCourse: (cid) => `#/flashcards?cours=${cid}&mode=tout`,
        })}${list.some((i) => !i.courseId && !i.subtopicId) ? `<li class="list-item small muted">${plural(list.filter((i) => !i.courseId && !i.subtopicId).length, 'carte personnelle', 'cartes personnelles')} (sans cours ni sous-matière)</li>` : ''}</ul></details>` : '<p class="small muted">Aucune carte : importe un cours ou crée une carte.</p>'}
      </div>`;
    }).join('')}`;
}

async function renderSession(app, q) {
  const mode = q.mode || 'tout';
  const [courses, queue] = await Promise.all([db.courses.toArray(), pickItems('flashcard', { ...q, mode })]);
  const title = scopeLabel(q, courses, subjectById, await db.subtopics.toArray());
  const back = backFrom(q, '#/flashcards');
  const total = queue.length;
  const results = { 0: 0, 1: 0, 2: 0 };
  let flipped = false;

  if (!total) {
    app.innerHTML = `${pageHeader('Flashcards', { back, sub: esc(title) })}${empty(mode === 'revision' || mode === 'jour' ? 'Aucune carte au programme aujourd’hui ici. Bravo !' : 'Aucune carte ici.', `<a class="btn soft" href="#/flashcards?creer=1${q.matiere ? `&matiere=${q.matiere}` : ''}${q.sous ? `&sous=${q.sous}` : ''}">${icon('plus')} Créer une flashcard</a>`)}`;
    return;
  }

  const draw = () => {
    if (!queue.length) {
      app.innerHTML = `${pageHeader('Séance terminée', { back, sub: esc(title) })}
        <div class="card stack"><div class="stats3"><div class="stat"><b>${results[2]}</b><span>je savais</span></div><div class="stat"><b>${results[1]}</b><span>difficiles</span></div><div class="stat"><b>${results[0]}</b><span>à revoir</span></div></div>
        <p class="small muted">Les cartes difficiles et non sues reviendront dans tes prochaines révisions.</p>
        <a class="btn primary block" href="${back}">${endLabel(q)}</a></div>`;
      return;
    }
    const card = queue[0];
    const c = courses.find((x) => x.id === card.courseId);
    flipped = false;
    app.innerHTML = `${pageHeader('Flashcards', { back, sub: `${esc(title)} · ${plural(queue.length, 'carte restante', 'cartes restantes')}` })}
      <div class="progress-line" style="margin-bottom:10px"><span style="width:${Math.round(((results[0] + results[1] + results[2]) / (total + results[0])) * 100)}%"></span></div>
      <div class="flash" id="flash" role="button" aria-label="Retourner la carte" tabindex="0"><div class="flash-inner">
        <div class="face front"><span class="lbl">Recto · question</span><div class="content">${esc(card.front)}</div><span class="small muted">${esc(c?.title || 'Carte personnelle')}</span></div>
        <div class="face back"><span class="lbl">Verso · réponse</span><div class="content">${esc(card.back)}</div>${sourceTag(card.source)}</div>
      </div></div>
      <div id="actions"><button class="btn primary block" id="flip">${icon('flip')} Retourner la carte</button></div>
      <div class="row" style="justify-content:center;margin-top:8px"><button class="btn sm ghost report" id="report">${icon('alert')} Signaler une erreur</button></div>`;
    const flipCard = () => {
      flipped = !flipped;
      app.querySelector('#flash').classList.toggle('flipped', flipped);
      if (flipped) {
        app.querySelector('#actions').innerHTML = `<p class="small muted" style="text-align:center">Connaissais-tu la réponse ?</p><div class="grade3">
          <button class="btn danger" data-g="0">${icon('x')} Je ne savais pas</button><button class="btn warn" data-g="1">Difficile</button><button class="btn ok" data-g="2">${icon('check')} Je savais</button></div>`;
        app.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => grade(Number(b.dataset.g))));
      }
    };
    app.querySelector('#flash').addEventListener('click', flipCard);
    app.querySelector('#flip').addEventListener('click', flipCard);
    app.querySelector('#report').addEventListener('click', async () => {
      if ((await reportItem(card)) === 'retiree') { queue.shift(); draw(); }
    });
  };

  const grade = async (g) => {
    const card = queue.shift();
    results[g]++;
    await gradeItem(card, g);
    // Une carte non sue réapparaît un peu plus loin dans la même séance.
    if (g === 0) queue.splice(Math.min(3, queue.length), 0, card);
    draw();
  };
  draw();
}

async function renderCreate(app, q) {
  const courses = await db.courses.toArray();
  const preset = q.matiere || '';
  app.innerHTML = `${pageHeader('Créer une flashcard', { back: '#/flashcards' })}
    <form class="card" id="f">
      <label class="field"><span>Matière</span><select id="s" required><option value="">— Choisir —</option>${SUBJECTS.map((s) => `<option value="${s.id}" ${s.id === preset ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Cours (facultatif)</span><select id="c"></select></label>
      <label class="field" id="subWrap"><span>Sous-matière (facultatif)</span><select id="sub"></select></label>
      <label class="field"><span>Recto — question</span><textarea id="front" required></textarea></label>
      <label class="field"><span>Verso — réponse</span><textarea id="back" required></textarea></label>
      <label class="field"><span>Source (facultatif, ex. « Page 4 »)</span><input type="text" id="loc"></label>
      <button class="btn primary block">${icon('check')} Enregistrer la carte</button>
    </form>`;
  const sSel = app.querySelector('#s'); const cSel = app.querySelector('#c'); const subSel = app.querySelector('#sub');
  // Une carte rattachée à un cours suit la sous-matière du cours ; une carte personnelle peut être rangée directement.
  const toggleSub = () => app.querySelector('#subWrap').classList.toggle('hidden', !sSel.value || !!cSel.value);
  const fill = async () => {
    cSel.innerHTML = `<option value="">Sans cours (carte personnelle)</option>${courses.filter((c) => c.subjectId === sSel.value).map((c) => `<option value="${c.id}" ${String(c.id) === q.cours ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}`;
    const subs = sSel.value ? await listSubtopics(sSel.value) : [];
    subSel.innerHTML = `<option value="">Aucune</option>${subs.map((t) => `<option value="${t.id}" ${String(t.id) === q.sous ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}`;
    toggleSub();
  };
  sSel.addEventListener('change', fill); cSel.addEventListener('change', toggleSub); fill();
  app.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const front = app.querySelector('#front').value.trim(); const back = app.querySelector('#back').value.trim();
    if (!sSel.value || !front || !back) { toast('Remplis la matière, le recto et le verso.', 'err'); return; }
    const loc = app.querySelector('#loc').value.trim();
    const card = { type: 'flashcard', origin: 'manuel', front, back, source: loc ? { loc, quote: '' } : null };
    if (!cSel.value && subSel.value) card.subtopicId = Number(subSel.value);
    await addItems(cSel.value ? Number(cSel.value) : 0, sSel.value, [card]);
    toast('Flashcard enregistrée.');
    app.querySelector('#front').value = ''; app.querySelector('#back').value = ''; app.querySelector('#front').focus();
  });
}
