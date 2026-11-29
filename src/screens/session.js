// Outils communs aux séances (flashcards, QCM, CROCS) : sélection des éléments.
import { db } from '../core/db.js';
import { todayStr } from '../core/dates.js';
import { isDue } from '../core/srs.js';

/** Éléments d'un type, selon matière(s) / cours et mode ('revision' = programmés aujourd'hui, 'tout', 'arevoir'). */
export async function pickItems(type, { matiere, matieres, cours, mode = 'revision', limitNew = 25 }) {
  const today = todayStr();
  let list = await db.items.where('type').equals(type).toArray();
  list = list.filter((i) => !i.disabled && !i.noAnswer);
  if (cours) list = list.filter((i) => i.courseId === Number(cours));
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

export function scopeLabel({ matiere, matieres, cours }, courses, subjectById) {
  if (cours) return courses.find((c) => c.id === Number(cours))?.title ?? 'Cours';
  if (matiere) return subjectById(matiere)?.name;
  if (matieres) return matieres.split(',').map((m) => subjectById(m)?.short).join(', ');
  return 'Toutes les matières';
}
