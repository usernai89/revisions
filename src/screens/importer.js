// Importer un cours (PDF, DOCX, PPTX) depuis le téléphone.
import { SUBJECTS, subjectById } from '../core/subjects.js';
import { listSubtopics, addSubtopic } from '../core/db.js';
import { analyzeFile, saveCourse } from '../core/courses.js';
import { generateAll } from '../analyze/generate.js';
import { ACCEPTED_FILES } from '../import/index.js';
import { icon, esc, pageHeader, queryParams, toast } from '../ui.js';

let busy = false;

export async function render(app) {
  const preset = queryParams().matiere;
  const presetSous = queryParams().sous;
  app.innerHTML = `${pageHeader('Importer un cours', { back: preset ? `#/matiere/${preset}${presetSous ? `?sous=${presetSous}` : ''}` : '#/matieres', sub: 'PDF, Word (.docx) ou PowerPoint (.pptx)' })}
    <label class="dropzone" id="dz">${icon('upload')}<span>Choisir un fichier sur le téléphone</span>
      <span class="small" style="font-weight:600">Le fichier est lu et analysé directement sur ton téléphone.</span>
      <input type="file" id="file" accept="${ACCEPTED_FILES}"></label>
    <div id="out" style="margin-top:16px"></div>
    <div class="card soft small" style="margin-top:16px">
      <b>Comment ça marche ?</b>
      <p>MedStudy lit le texte de ton cours, repère son titre, sa matière, ses objectifs pédagogiques et ses notions, puis prépare des flashcards et des ${'QCM'} (ou des CROCS en sémiologie).</p>
      <p>Toutes les réponses sont des citations de ton cours, avec la page ou la diapositive. Rien n’est inventé : si une information manque, c’est indiqué.</p>
      <p>Les documents scannés (images sans texte) ne peuvent pas être lus : dans ce cas, aucun exercice n’est fabriqué.</p>
    </div>`;

  const out = app.querySelector('#out');
  app.querySelector('#file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || busy) return;
    busy = true;
    out.innerHTML = `<div class="card stack"><b>${esc(file.name)}</b><p class="muted small" id="pg">Lecture du fichier…</p><div class="progress-line"><span id="pl" style="width:5%"></span></div></div>`;
    let analysis;
    try {
      analysis = await analyzeFile(file, (n, total) => {
        const pg = out.querySelector('#pg'); const pl = out.querySelector('#pl');
        if (pg) pg.textContent = `Lecture : ${file.name.toLowerCase().endsWith('.pptx') ? 'diapositive' : 'page'} ${n} sur ${total}…`;
        if (pl) pl.style.width = `${Math.round((n / total) * 100)}%`;
      });
    } catch (err) {
      console.warn(err);
      out.innerHTML = `<div class="notice err">${icon('alert')}<div><b>Échec de l’import.</b><p>${esc(err.message || 'Le fichier n’a pas pu être lu.')}</p><p class="small">Aucun exercice n’a été fabriqué.</p></div></div>`;
      busy = false;
      return;
    }
    busy = false;
    showReview(out, analysis, preset, presetSous);
  });
}

function showReview(out, a, preset, presetSous) {
  const det = a.subject;
  const detected = det.id ? subjectById(det.id) : null;
  const initial = preset || (det.confidence !== 'aucune' ? det.id : '');
  const units = a.kind === 'pptx' ? 'diapositive' : a.kind === 'pdf' ? 'page' : 'partie';
  const n = a.segments.length;

  let detMsg = '';
  const subTxt = det.subtopic ? ` · sous-matière probable : <b>${esc(det.subtopic)}</b>` : '';
  if (det.confidence === 'sure') detMsg = `<div class="notice ok">${icon('check')}<span>Matière reconnue : <b>${esc(detected.name)}</b>${subTxt}.</span></div>`;
  else if (det.confidence === 'incertaine') detMsg = `<div class="notice">${icon('alert')}<span>Matière incertaine. Matière probable : <b>${esc(detected.name)}</b>${subTxt}. Vérifie ou choisis la bonne matière.</span></div>`;
  else detMsg = `<div class="notice">${icon('alert')}<span>La matière n’a pas pu être identifiée : choisis-la ci-dessous.</span></div>`;
  if (preset && det.confidence === 'sure' && det.id !== preset) {
    detMsg += `<div class="notice">${icon('alert')}<span>Tu importes dans <b>${esc(subjectById(preset).short)}</b>, mais ce cours ressemble à de la <b>${esc(detected.short)}</b>. Vérifie la matière.</span></div>`;
  }

  out.innerHTML = `<div class="card stack">
    ${a.readable.ok ? `<div class="notice ok">${icon('check')}<span>Fichier lu : ${n} ${units}${n > 1 ? 's' : ''}, ${a.readable.words} mots.</span></div>`
      : `<div class="notice err">${icon('alert')}<div><b>Contenu illisible</b><p>${esc(a.readable.reason)}</p></div></div>`}
    <label class="field"><span>Titre du cours</span><input type="text" id="title" value="${esc(a.title)}"></label>
    <p class="small muted" style="margin-top:-8px">${a.titleFrom === 'document' ? 'Titre trouvé dans le document (modifiable).' : 'Aucun titre clair dans le document : titre tiré du nom du fichier.'}</p>
    ${a.readable.ok ? detMsg : ''}
    <label class="field"><span>Matière</span><select id="subject"><option value="">— Choisir la matière —</option>
      ${SUBJECTS.map((s) => `<option value="${s.id}" ${s.id === initial ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
    <label class="field" id="subWrap"><span>Sous-matière</span><select id="sub"></select></label>
    <label class="field hidden" id="newWrap"><span>Nom de la nouvelle sous-matière</span><input type="text" id="newSub" maxlength="80" placeholder="Ex. : Cardiologie"></label>
    <div id="preview"></div>
    <div class="row">
      <button class="btn primary grow" id="save">${icon('check')} ${a.readable.ok ? 'Enregistrer le cours' : 'Conserver uniquement le document'}</button>
      <button class="btn ghost" id="cancel">Annuler</button>
    </div></div>`;

  const sel = out.querySelector('#subject');
  const preview = () => {
    const box = out.querySelector('#preview');
    if (!a.readable.ok) { box.innerHTML = '<p class="small muted">Le document original sera conservé, sans exercice.</p>'; return; }
    const s = subjectById(sel.value);
    if (!s) { box.innerHTML = ''; return; }
    const g = generateAll(a.segments, s.mode, out.querySelector('#title').value);
    box.innerHTML = `<div class="card soft small stack">
      <b>Ce qui sera créé à partir du cours</b>
      <p>${g.report.flashcards} flashcard${g.report.flashcards > 1 ? 's' : ''} · ${s.mode === 'crocs' ? `${g.report.crocs} CROCS` : `${g.report.qcm} QCM`} · ${g.notions.length} notion${g.notions.length > 1 ? 's' : ''} repérée${g.notions.length > 1 ? 's' : ''}</p>
      ${g.objectives.length ? `<details><summary>${g.objectives.length} objectif${g.objectives.length > 1 ? 's' : ''} pédagogique${g.objectives.length > 1 ? 's' : ''} trouvé${g.objectives.length > 1 ? 's' : ''}</summary><ol style="padding-left:20px">${g.objectives.map((o) => `<li>${esc(o.text)} <span class="src">${esc(o.loc)}</span></li>`).join('')}</ol></details>` : ''}
      ${g.report.warnings.map((w) => `<div class="notice">${icon('alert')}<span>${esc(w)}</span></div>`).join('')}
    </div>`;
  };
  const subSel = out.querySelector('#sub');
  const fillSub = async () => {
    const list = sel.value ? await listSubtopics(sel.value) : [];
    out.querySelector('#subWrap').classList.toggle('hidden', !sel.value);
    // Présélection : la sous-matière d'où vient l'import, sinon celle reconnue dans le cours.
    const wanted = sel.value === preset && presetSous ? list.find((t) => String(t.id) === presetSous)
      : sel.value === det.id && det.subtopic ? list.find((t) => t.name === det.subtopic) : null;
    subSel.innerHTML = `<option value="">Aucune (directement dans la matière)</option>${list.map((t) => `<option value="${t.id}" ${t === wanted ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}<option value="__new">＋ Nouvelle sous-matière…</option>`;
    out.querySelector('#newWrap').classList.add('hidden');
  };
  subSel.addEventListener('change', () => {
    const isNew = subSel.value === '__new';
    out.querySelector('#newWrap').classList.toggle('hidden', !isNew);
    if (isNew) out.querySelector('#newSub').focus();
  });
  sel.addEventListener('change', () => { preview(); fillSub(); });
  preview();
  fillSub();

  out.querySelector('#cancel').addEventListener('click', () => { out.innerHTML = ''; });
  out.querySelector('#save').addEventListener('click', async (e) => {
    if (!sel.value) { toast('Choisis d’abord la matière du cours.', 'err'); sel.focus(); return; }
    e.target.disabled = true;
    try {
      let subtopicId = subSel.value ? Number(subSel.value) : null;
      if (subSel.value === '__new') {
        const name = out.querySelector('#newSub').value.trim();
        if (!name) { toast('Écris le nom de la nouvelle sous-matière.', 'err'); e.target.disabled = false; return; }
        subtopicId = await addSubtopic(sel.value, name);
      }
      const { courseId } = await saveCourse(a, { title: out.querySelector('#title').value, subjectId: sel.value, subtopicId });
      toast('Cours enregistré.');
      location.hash = `#/cours/${courseId}`;
    } catch (err) {
      console.error(err);
      toast(`Enregistrement impossible : ${err.message}`, 'err');
      e.target.disabled = false;
    }
  });
}
