// Outils communs aux séances (flashcards, QCM, CROCS).
// La sélection des questions est dans core/queue.js (même logique pour les séances et les compteurs).
export { pickItems } from '../core/queue.js';

/**
 * Liste « par sous-matière et par cours » (pages Flashcards, QCM) :
 * chaque sous-matière a son lien de révision, suivie de ses cours.
 */
export function groupedCourseLinks({ courses, subtopics, count, extra = () => 0, hrefSous, hrefCourse, esc, icon }) {
  const row = (href, label, n, strong) => `<li><a class="list-item small" href="${href}"><span class="grow">${strong ? `<b>${esc(label)}</b>` : esc(label)}</span><span class="muted">${n}</span>${icon('chevron')}</a></li>`;
  const withItems = courses.filter((c) => count(c.id) > 0);
  const out = [];
  for (const t of subtopics) {
    const cs = withItems.filter((c) => c.subtopicId === t.id);
    const own = extra(t.id); // cartes personnelles rangées directement dans la sous-matière
    if (!cs.length && !own) continue;
    out.push(row(hrefSous(t.id), `▸ ${t.name}`, cs.reduce((n, c) => n + count(c.id), 0) + own, true));
    cs.forEach((c) => out.push(row(hrefCourse(c.id), `   ${c.title}`, count(c.id))));
  }
  const rest = withItems.filter((c) => !subtopics.some((t) => t.id === c.subtopicId));
  if (rest.length && out.length) out.push('<li class="list-item small muted"><b>Autres cours</b></li>');
  rest.forEach((c) => out.push(row(hrefCourse(c.id), c.title, count(c.id))));
  return out.join('');
}

/** Où revenir à la fin d'une séance : la séance du jour, le cours ou la sous-matière d'origine. */
export function backFrom(q, fallback) {
  if (q.retour === 'seance') return '#/seance';
  if (q.cours) return `#/cours/${q.cours}`;
  if (q.sous && q.matiere) return `#/matiere/${q.matiere}?sous=${q.sous}`;
  return fallback;
}
/** Libellé du bouton de fin de séance. */
export const endLabel = (q) => (q.retour === 'seance' ? 'Retour à ma séance' : 'Terminer');

export function scopeLabel({ matiere, matieres, cours, sous, mode }, courses, subjectById, subtopics = []) {
  if (mode === 'jour' && !cours && !sous && !matiere && !matieres) return 'Programme du jour';
  if (cours) return courses.find((c) => c.id === Number(cours))?.title ?? 'Cours';
  if (sous) return subtopics.find((t) => t.id === Number(sous))?.name ?? 'Sous-matière';
  if (matiere) return subjectById(matiere)?.name;
  if (matieres) return matieres.split(',').map((m) => subjectById(m)?.short).join(', ');
  return 'Toutes les matières';
}
