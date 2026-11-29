// Mes matières : les cinq matières du semestre.
import { SUBJECTS, subjectById } from '../core/subjects.js';
import { subjectProgress } from '../core/planning.js';
import { db } from '../core/db.js';
import { DAY_NAMES } from '../core/dates.js';
import { icon, esc, pageHeader, bar } from '../ui.js';

export async function render(app) {
  const progress = await subjectProgress();
  const subtopics = await db.subtopics.toArray();
  const subs = (id) => subtopics.filter((t) => t.subjectId === id).map((t) => t.name);
  app.innerHTML = `${pageHeader('Mes matières', { sub: 'Licence 3 – Semestre 5' })}
  ${progress.map((p) => `
    <a class="subject-tile" style="--c:${p.subject.color}" href="#/matiere/${p.subject.id}">
      <span class="grow">
        <b>${esc(p.subject.name)}</b>
        <span class="muted small">${DAY_NAMES[p.subject.day]} · ${p.courses} cours · ${p.subject.mode === 'crocs' ? 'CROCS' : 'QCM'} et flashcards</span>
        ${subs(p.subject.id).length ? `<span class="small" style="display:block;margin-top:4px">${subs(p.subject.id).map((n) => `<span class="tag">${esc(n)}</span>`).join(' ')}</span>` : ''}
        <span style="display:block;margin-top:8px">${bar(p.percent, p.subject.color)}</span>
        <span class="small muted">${p.total ? `${p.mastered} notion${p.mastered > 1 ? 's' : ''} maîtrisée${p.mastered > 1 ? 's' : ''} · ${p.toReview} à revoir` : 'Pas encore d’exercices'}</span>
      </span>${icon('chevron')}
    </a>`).join('')}
  <a class="btn primary block" style="margin-top:16px" href="#/importer">${icon('upload')} Importer un cours</a>`;
}
export { SUBJECTS, subjectById };
