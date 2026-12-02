// Corriger une question (flashcard, QCM, CROC), la retirer de ses révisions ou la rétablir.
// Une question corrigée ou retirée n'est plus jamais remplacée par le générateur automatique.
import { db } from '../core/db.js';
import { icon, esc, pageHeader, queryParams, toast } from '../ui.js';

const TYPE = { flashcard: 'Flashcard', qcm: 'QCM', croc: 'CROC' };

export async function render(app, id) {
  const it = await db.items.get(id);
  const q = queryParams();
  const back = q.retour ? decodeURIComponent(q.retour) : it?.courseId ? `#/cours/${it.courseId}` : '#/flashcards';
  if (!it) { app.innerHTML = pageHeader('Question introuvable', { back }); return; }
  const course = it.courseId ? await db.courses.get(it.courseId) : null;
  const ta = (idName, value, rows = 3) => `<textarea id="${idName}" rows="${rows}">${esc(value ?? '')}</textarea>`;

  let fields = '';
  if (it.type === 'flashcard') {
    fields = `<label class="field"><span>Recto — question</span>${ta('front', it.front)}</label>
      <label class="field"><span>Verso — réponse</span>${ta('back', it.back, 6)}</label>`;
  } else if (it.type === 'croc') {
    const answer = (it.answerParts || []).flatMap((p) => p.lines).join('\n');
    fields = `<label class="field"><span>Question</span>${ta('prompt', it.prompt)}</label>
      <label class="field"><span>Réponse (une ligne par idée ; reprends le cours)</span>${ta('answer', answer, 10)}</label>`;
  } else {
    const opts = [...(it.options || []), { text: '', correct: false }];
    fields = `<label class="field"><span>Question</span>${ta('prompt', it.prompt)}</label>
      <div class="field"><span style="display:block;font-weight:700;font-size:.9rem;margin-bottom:4px">Propositions (coche les bonnes réponses)</span>
        ${opts.map((o, k) => `<div class="row" style="flex-wrap:nowrap;margin-bottom:8px"><input type="checkbox" class="ok" data-k="${k}" ${o.correct ? 'checked' : ''} aria-label="Bonne réponse" style="width:22px;height:22px;accent-color:var(--ok)">
          <input type="text" class="opt-text" data-k="${k}" value="${esc(o.text)}" placeholder="${o.text ? '' : 'Ajouter une proposition (facultatif)'}"></div>`).join('')}</div>
      <label class="field"><span>Justification (tirée du cours)</span>${ta('explanation', it.explanation, 4)}</label>`;
  }

  app.innerHTML = `${pageHeader(`Corriger : ${TYPE[it.type]}`, { back, sub: course ? esc(course.title) : 'Question personnelle' })}
    ${it.disabled ? `<div class="notice">${icon('alert')}<span>Cette question est <b>retirée</b> de tes révisions.</span></div>` : ''}
    ${it.source?.quote ? `<div class="card soft small" style="margin:12px 0"><b>Passage du cours</b> <span class="src">${icon('file')} ${esc(it.source.loc || '')}</span><p class="quote">${esc(it.source.quote)}</p></div>` : ''}
    <form class="card" id="f">${fields}
      <button class="btn primary block">${icon('check')} Enregistrer la correction</button>
    </form>
    <div class="stack" style="margin-top:12px">
      ${it.disabled ? `<button class="btn ok block" id="restore">${icon('refresh')} Rétablir cette question</button>`
        : `<button class="btn ghost block" id="remove" style="color:var(--danger)">${icon('trash')} Retirer cette question de mes révisions</button>`}
      <a class="btn ghost block" href="${back}">Annuler</a>
    </div>`;

  const val = (k) => app.querySelector(`#${k}`)?.value.trim() ?? '';
  app.querySelector('#f').addEventListener('submit', async (e) => {
    e.preventDefault();
    let update;
    if (it.type === 'flashcard') {
      if (!val('front') || !val('back')) { toast('Remplis le recto et le verso.', 'err'); return; }
      update = { front: val('front'), back: val('back') };
    } else if (it.type === 'croc') {
      const lines = val('answer').split('\n').map((l) => l.trim()).filter(Boolean);
      if (!val('prompt') || !lines.length) { toast('Écris la question et la réponse.', 'err'); return; }
      update = { prompt: val('prompt'), answerParts: [{ loc: it.answerParts?.[0]?.loc || it.source?.loc || 'Correction personnelle', lines }], noAnswer: undefined, answerNote: undefined };
    } else {
      const options = [...app.querySelectorAll('.opt-text')].map((inp) => ({ text: inp.value.trim(), correct: app.querySelector(`.ok[data-k="${inp.dataset.k}"]`).checked })).filter((o) => o.text);
      if (!val('prompt') || options.length < 2) { toast('Il faut une question et au moins deux propositions.', 'err'); return; }
      if (!options.some((o) => o.correct)) { toast('Coche au moins une bonne réponse.', 'err'); return; }
      update = { prompt: val('prompt'), options, multi: options.filter((o) => o.correct).length > 1, explanation: val('explanation') };
    }
    await db.items.update(id, { ...update, edited: true, disabled: undefined });
    toast('Question corrigée.');
    location.hash = back;
  });
  app.querySelector('#remove')?.addEventListener('click', async () => {
    await db.items.update(id, { disabled: true, reportedAt: Date.now() });
    toast('Question retirée de tes révisions.');
    location.hash = back;
  });
  app.querySelector('#restore')?.addEventListener('click', async () => {
    await db.items.update(id, { disabled: undefined });
    toast('Question rétablie.');
    render(app, id);
  });
}
