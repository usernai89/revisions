// Outils communs aux séances (flashcards, QCM, CROCS) : sélection des éléments.
import { db } from '../core/db.js';
import { todayStr } from '../core/dates.js';
import { isDue } from '../core/srs.js';

/** Éléments d'un type, selon matière(s) / cours et mode ('revision' = programmés aujourd'hui, 'tout', 'arevoir'). */
export async function pickItems(type, { matiere, matieres, cours, sous, mode = 'revision', limitNew = 25 }) {
  const today = todayStr();
  let list = await db.items.where('type').equals(type).toArray();
  list = list.filter((i) => !i.disabled && !i.noAnswer);
  if (cours) list = list.filter((i) => i.courseId === Number(cours));
  else if (sous) {
    const ids = new Set((await db.courses.where('subtopicId').equals(Number(sous)).toArray()).map((c) => c.id));
    list = list.filter((i) => ids.has(i.courseId) || (!i.courseId && i.subtopicId === Number(sous)));
  }
  else if (matiere) list = list.filter((i) => i.subjectId === matiere);
  else if (matieres) { const set = matieres.split(','); list = list.filter((i) => set.includes(i.subjectId)); }
  if (mode === 'arevoir') return list.filter((i) => i.srs.seen > 0 && i.srs.lastGrade !== 2);
  if (mode === 'tout') return list.sort((a, b) => a.srs.due.localeCompare(b.srs.due));
  // Révision du jour : d'abord les anciennes questions dues (difficiles d'abord), puis des nouvelles.
  const due = list.filter((i) => isDue(i.srs, today));
  const old = due.filter((i) => i.srs.seen > 0).sort((a, b) => (a.srs.lastGrade ?? 3) - (b.srs.lastGrade ?? 3) || a.srs.due.localeCompare(b.srs.due));
  const fresh = due.filter((i) => !i.srs.seen).slice(0, limitNew);
  return [...old, ...fresh];
}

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
  if (rest.length && out.length) out.push('<li class="list-item small muted"><b>Sans sous-matière</b></li>');
  rest.forEach((c) => out.push(row(hrefCourse(c.id), c.title, count(c.id))));
  return out.join('');
}

export function scopeLabel({ matiere, matieres, cours, sous }, courses, subjectById, subtopics = []) {
  if (cours) return courses.find((c) => c.id === Number(cours))?.title ?? 'Cours';
  if (sous) return subtopics.find((t) => t.id === Number(sous))?.name ?? 'Sous-matière';
  if (matiere) return subjectById(matiere)?.name;
  if (matieres) return matieres.split(',').map((m) => subjectById(m)?.short).join(', ');
  return 'Toutes les matières';
}
