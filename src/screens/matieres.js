// Mes matières : une « couverture de cahier » par matière, avec ses sous-matières et sa progression.
import { SUBJECTS, subjectById, daysLabel } from '../core/subjects.js';
import { subjectProgress } from '../core/planning.js';
import { db } from '../core/db.js';
import { icon, esc, pageHeader } from '../ui.js';

export async function render(app) {
  const [progress, subtopics] = await Promise.all([subjectProgress(), db.subtopics.toArray()]);
  const nSubs = (id) => subtopics.filter((t) => t.subjectId === id).length;
  app.innerHTML = `${pageHeader('Mes matières', { sub: 'Licence 3 – Semestre 5' })}
  <div class="books">
    ${progress.map((p) => {
      const s = p.subject;
      const n = nSubs(s.id);
      return `<a class="book" style="--bg:${s.deep}" href="#/matiere/${s.id}" aria-label="${esc(s.name)}">
        <span class="book-top"><span class="eyebrow">Matière${n ? ` · ${n} sous-matière${n > 1 ? 's' : ''}` : ''}</span>${icon('chevron')}</span>
        <span class="book-icon">${icon(s.icon)}</span>
        <span class="book-plate"><b class="book-name">${esc(s.name)}</b><small>${esc(daysLabel(s.id))}</small></span>
        <span class="book-foot"><span class="book-pill">${p.courses} cours</span><b>${p.percent} %</b></span>
        <span class="goldbar"><span style="width:${p.percent}%"></span></span>
      </a>`;
    }).join('')}
    <a class="book add" href="#/importer">${icon('upload')}<b>Importer un cours</b><small>PDF, Word ou PowerPoint</small></a>
  </div>
  <p class="small muted" style="margin-top:12px">Le pourcentage indique les notions réellement maîtrisées (deux réussites espacées), jamais les cours simplement importés.</p>`;
}
export { SUBJECTS, subjectById };
