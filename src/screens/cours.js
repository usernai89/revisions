// Page d'un cours : apprentissage, révisions programmées, lecture, document original, exercices.
import { db, deleteCourse, getSetting, listSubtopics, addSubtopic } from '../core/db.js';
import { SUBJECTS, subjectById } from '../core/subjects.js';
import { itemStats, markCourseStudied, completeRevision } from '../core/planning.js';
import { moveCourse, addItems } from '../core/courses.js';
import { regenerateCourse } from '../core/regenerate.js';
import { statusLabel } from '../core/srs.js';
import { longDate, relativeDay, todayStr, shortDate } from '../core/dates.js';
import { icon, esc, pageHeader, subjectChip, confirmDialog, toast, queryParams, plural, promptDialog, ecg, vital } from '../ui.js';
import { pickItems, sessionSize } from '../core/queue.js';
import { statusTag, localDate } from './matiere.js';

export async function render(app, id) {
  const c = await db.courses.get(id);
  if (!c) { app.innerHTML = `${pageHeader('Cours introuvable', { back: '#/matieres' })}`; return; }
  const s = subjectById(c.subjectId);
  if (queryParams().vue === 'lecture') return renderReader(app, c, s);

  const [items, revs, file, ai, subtopics] = await Promise.all([
    db.items.where('courseId').equals(id).toArray(),
    db.revisions.where('courseId').equals(id).sortBy('step'),
    db.files.get(id),
    getSetting('ai', null),
    listSubtopics(c.subjectId),
  ]);
  const sub = subtopics.find((t) => t.id === c.subtopicId);
  const st = itemStats(items);
  const today = todayStr();
  const ex = s.mode === 'crocs' ? 'croc' : 'qcm';
  const exLabel = s.mode === 'crocs' ? 'CROCS' : 'QCM';
  const byType = (t) => items.filter((i) => i.type === t && !i.disabled);
  const removedItems = items.filter((i) => i.disabled);
  const editHref = (i) => `#/question/${i.id}?retour=${encodeURIComponent(`#/cours/${id}`)}`;
  const [dueCards, nEx] = await Promise.all([pickItems('flashcard', { cours: id, mode: 'revision' }), sessionSize(ex, { cours: id, mode: 'revision' })]);
  const nextRev = revs.filter((r) => r.status === 'prevue').sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextVital = c.status !== 'etudie' ? vital('Prochaine révision', '—', 'à planifier')
    : nextRev ? vital('Prochaine révision', nextRev.label, ` · ${nextRev.date <= today ? (nextRev.date < today ? 'en retard' : 'aujourd’hui') : shortDate(nextRev.date)}`)
    : vital('Révisions', '✓', 'terminées');
  const stOf = (t) => itemStats(byType(t));

  app.innerHTML = `${pageHeader(c.title, { back: `#/matiere/${s.id}${sub ? `?sous=${sub.id}` : ''}`, sub: `${subjectChip(s)}${sub ? ` <span class="tag">${esc(sub.name)}</span>` : ''} ${statusTag(c, st)}` })}
  <section class="monitor ecg-paper" style="--c:${s.deep}">
    <p class="small muted" style="margin:0 0 10px">${esc(c.fileName)} · ${c.pageCount} ${c.fileType === 'pptx' ? 'diapositive' : c.fileType === 'pdf' ? 'page' : 'partie'}${c.pageCount > 1 ? 's' : ''} · importé le ${longDate(localDate(c.createdAt), false)}</p>
    <div class="vitals">${vital('Maîtrise', st.percent, '%')}${vital('À revoir', st.toReview)}${nextVital}</div>
    <div class="ecg-wrap">${ecg([{ value: stOf('flashcard').percent / 100, label: 'Flashcards' }, { value: stOf(ex).percent / 100, label: exLabel }], { title: `${st.mastered} questions maîtrisées sur ${st.total}` })}</div>
    <p class="legend">${st.mastered}/${st.total} questions maîtrisées. Les battements montrent les flashcards et les ${exLabel} du cours : plus ils sont amples, plus c’est maîtrisé.</p>
  </section>
  <div style="--c:${s.deep};--c2:${s.color}">${dueCards.length
    ? `<a class="btn start block" href="#/flashcards?cours=${id}&mode=revision">${icon('play')} Réviser ce cours · ${plural(dueCards.length, 'carte')}</a>`
    : nEx ? `<a class="btn start block" href="#/${ex === 'croc' ? 'crocs' : 'qcm'}?cours=${id}&mode=revision">${icon('play')} Réviser ce cours · ${nEx} ${exLabel}</a>` : ''}</div>
  <section class="card stack" style="margin-top:10px">
    <div class="grid2">
      <a class="btn soft" href="#/flashcards?cours=${id}&mode=tout">${icon('cards')} Flashcards · ${byType('flashcard').length}</a>
      <a class="btn soft" href="#/${ex === 'croc' ? 'crocs' : 'qcm'}?cours=${id}">${icon(ex === 'croc' ? 'croc' : 'quiz')} ${exLabel} · ${byType(ex).length}</a>
      <a class="btn soft" href="#/cours/${id}?vue=lecture">${icon('eye')} Lire le cours</a>
      ${file ? `<button class="btn soft" id="orig" title="Ouvrir le document original">${icon('file')} Fichier ${esc(String(c.fileType || '').toUpperCase())}</button>` : '<span></span>'}
    </div>
  </section>

  <section>
    <div class="sec-head"><h2>Apprentissage et révisions</h2></div>
    <div class="card stack">
      ${c.status !== 'etudie' ? `<p class="small">Quand tu as appris ce cours, indique-le : ses révisions seront programmées à J+1, J+3, J+7, J+14 et J+30.</p>
        <button class="btn primary block" id="studied">${icon('check')} J’ai étudié ce cours aujourd’hui</button>`
        : `<p class="small">Étudié le ${longDate(c.studiedAt, false)}.</p>
        <ul class="list">${revs.map((r) => `<li class="list-item"><span class="tag ${r.status === 'faite' ? 'ok' : r.date < today ? 'danger' : ''}">${r.label}</span>
          <span class="grow small">${r.status === 'faite' ? `faite le ${longDate(r.doneDate, false)}` : `${r.date < today ? 'en retard · ' : ''}${relativeDay(r.date)}`}</span>
          ${r.status === 'prevue' && r.date <= today ? `<button class="btn sm ok" data-rev="${r.id}">${icon('check')} Fait</button>` : ''}</li>`).join('')}</ul>
        <button class="btn ghost sm" id="studied">${icon('refresh')} Je l’ai réétudié aujourd’hui (reprogrammer)</button>`}
    </div>
  </section>

  ${c.report?.warnings?.length ? `<section class="stack">${c.report.warnings.map((w) => `<div class="notice">${icon('alert')}<span>${esc(w)}</span></div>`).join('')}</section>` : ''}

  <section>
    <div class="sec-head"><h2>Objectifs pédagogiques</h2></div>
    <div class="card">${c.objectives?.length ? `<ol class="small" style="padding-left:20px;margin:0">${c.objectives.map((o) => `<li>${esc(o.text)} <span class="src">${esc(o.loc)}</span></li>`).join('')}</ol>` : '<p class="muted small">Aucun objectif pédagogique n’est présent dans ce document.</p>'}</div>
  </section>

  <section>
    <div class="sec-head"><h2>Notions importantes</h2></div>
    <div class="card">${c.notions?.length ? `<div class="row" style="gap:6px">${c.notions.slice(0, 60).map((n) => `<span class="tag" title="${esc(n.loc)}">${esc(n.text)}</span>`).join('')}</div>` : '<p class="muted small">Aucune notion repérée automatiquement.</p>'}</div>
  </section>

  <section>
    <div class="sec-head"><h2>Exercices du cours</h2></div>
    <div class="card stack">
      ${['flashcard', ex].map((t) => {
        const list = byType(t);
        const lbl = t === 'flashcard' ? 'Flashcards' : exLabel;
        return `<details><summary>${lbl} (${list.length})</summary>${list.length ? `<ul class="list">${list.map((i) => `
          <li class="list-item small"><span class="grow">${esc(i.front || i.prompt)}${i.noAnswer ? ' <span class="tag warn">non traité dans le cours</span>' : ''} <span class="tag">${statusLabel(i.srs)}</span>${i.origin === 'ia' ? ' <span class="tag">IA vérifiée</span>' : i.origin === 'manuel' ? ' <span class="tag">perso</span>' : ''}${i.edited ? ' <span class="tag ok">corrigée</span>' : ''}</span>
          <a class="icon-btn" href="${editHref(i)}" aria-label="Corriger">${icon('edit')}</a>
          <button class="icon-btn" data-del="${i.id}" aria-label="Supprimer">${icon('trash')}</button></li>`).join('')}</ul>` : '<p class="muted small">Aucun.</p>'}</details>`;
      }).join('')}
      ${removedItems.length ? `<details><summary>Questions retirées (${removedItems.length})</summary><ul class="list">${removedItems.map((i) => `
          <li class="list-item small"><span class="grow muted">${esc(i.front || i.prompt)}</span><button class="btn sm soft" data-restore="${i.id}">${icon('refresh')} Rétablir</button></li>`).join('')}</ul></details>` : ''}
      ${c.readable ? `<button class="btn soft block" id="regen">${icon('refresh')} Refaire les exercices automatiques</button>
        <p class="small muted">Avec le générateur le plus récent. Ta progression est gardée pour les questions identiques ; tes corrections et les questions que tu as retirées sont respectées.</p>` : ''}
      ${ai?.enabled && ai?.apiKey && c.readable ? `<button class="btn soft block" id="ai">${icon('sparkle')} Compléter avec l’IA (à partir du cours uniquement)</button><p class="small muted" id="aimsg">Nécessite Internet. Chaque question est vérifiée : sa citation doit figurer mot pour mot dans le cours, sinon elle est rejetée.</p>` : ''}
    </div>
  </section>

  <section>
    <div class="sec-head"><h2>Gestion</h2></div>
    <div class="card stack">
      <label class="field"><span>Sous-matière</span><select id="sub"><option value="">Aucune</option>${subtopics.map((t) => `<option value="${t.id}" ${t.id === c.subtopicId ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}<option value="__new">＋ Nouvelle sous-matière…</option></select></label>
      <label class="field"><span>Matière du cours</span><select id="move">${SUBJECTS.map((x) => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <button class="btn danger block" id="del">${icon('trash')} Supprimer ce cours</button>
    </div>
  </section>`;

  app.querySelector('#studied')?.addEventListener('click', async () => {
    await markCourseStudied(id);
    toast('Révisions programmées : J+1, J+3, J+7, J+14, J+30.');
    render(app, id);
  });
  app.querySelectorAll('[data-rev]').forEach((b) => b.addEventListener('click', async () => {
    await completeRevision(Number(b.dataset.rev));
    toast('Révision enregistrée.');
    render(app, id);
  }));
  app.querySelector('#orig')?.addEventListener('click', () => openOriginal(file));
  app.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', async () => {
    await db.items.update(Number(b.dataset.restore), { disabled: undefined });
    toast('Question rétablie.');
    render(app, id);
  }));
  app.querySelector('#regen')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    const r = await regenerateCourse(id);
    toast(`Exercices refaits : ${r.kept} gardés, ${r.added} nouveaux, ${r.removed} retirés.`);
    render(app, id);
  });
  app.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmDialog('Supprimer cet exercice ?', { ok: 'Supprimer', danger: true }))) return;
    await db.items.delete(Number(b.dataset.del));
    render(app, id);
  }));
  app.querySelector('#sub').addEventListener('change', async (e) => {
    let value = e.target.value ? Number(e.target.value) : null;
    if (e.target.value === '__new') {
      const name = await promptDialog(`Nouvelle sous-matière (${s.short})`);
      if (!name) { e.target.value = c.subtopicId ?? ''; return; }
      value = await addSubtopic(s.id, name);
    }
    await db.courses.update(id, { subtopicId: value });
    toast('Sous-matière enregistrée.');
    render(app, id);
  });
  app.querySelector('#move').addEventListener('change', async (e) => {
    const to = subjectById(e.target.value);
    if (!(await confirmDialog(`Déplacer ce cours vers « ${to.name} » ? Les exercices automatiques seront refaits selon cette matière (${to.mode === 'crocs' ? 'CROCS' : 'QCM'}).`))) { e.target.value = s.id; return; }
    await moveCourse(id, to.id);
    toast('Cours déplacé.');
    render(app, id);
  });
  app.querySelector('#del').addEventListener('click', async () => {
    if (!(await confirmDialog('Supprimer définitivement ce cours, son document et ses résultats ?', { ok: 'Supprimer', danger: true }))) return;
    await deleteCourse(id);
    toast('Cours supprimé.');
    location.hash = `#/matiere/${s.id}`;
  });
  app.querySelector('#ai')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    const msg = app.querySelector('#aimsg');
    msg.textContent = 'Génération en cours… (cela peut prendre une à deux minutes)';
    try {
      const { generateWithClaude } = await import('../ai/claude.js');
      const res = await generateWithClaude({ apiKey: ai.apiKey, model: ai.model, course: c, subjectName: s.name, mode: s.mode, count: ai.count || 15 });
      if (res.items.length) await addItems(id, s.id, res.items);
      toast(`${plural(res.items.length, 'exercice ajouté', 'exercices ajoutés')}${res.rejected ? `, ${res.rejected} rejeté${res.rejected > 1 ? 's' : ''} (hors du cours)` : ''}.`);
      render(app, id);
    } catch (err) {
      msg.textContent = `Échec : ${err.message}`;
      e.target.disabled = false;
    }
  });
}

function openOriginal(file) {
  const url = URL.createObjectURL(file.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  if (file.type === 'application/pdf') a.target = '_blank';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function renderReader(app, c, s) {
  app.innerHTML = `${pageHeader(c.title, { back: `#/cours/${c.id}`, sub: `Texte extrait du document · ${esc(s.short)}` })}
    <div class="card reader">${c.segments.map((seg) => `<h3>${esc(seg.loc)}</h3>${seg.lines.map((l) => `<p class="l-${l.kind}">${esc(l.text)}</p>`).join('')}`).join('') || '<p class="muted">Aucun texte n’a pu être extrait.</p>'}</div>`;
}
