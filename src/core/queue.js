// File de révision : QUELLES questions présenter, et COMBIEN.
// C'est la seule source pour tous les compteurs (accueil, séance du jour, compteurs de la barre du bas,
// rappels, pages Flashcards / QCM / CROCS, page matière, calendrier) : ils correspondent donc
// toujours exactement à ce que la séance présente.
// Aucun accès au DOM : ce fichier est aussi utilisé par le service worker (rappels).
import { db } from './db.js';
import { todayStr } from './dates.js';
import { isDue } from './srs.js';
import { dayPlan } from './subjects.js';

/** Nouvelles questions présentées au plus par séance. */
export const NEW_PER_SESSION = { flashcard: 25, croc: 15, qcm: 10 };
/** Une série de QCM compte au plus 10 questions. */
export const QCM_SERIES = 10;
/** Durées estimées (minutes) pour la séance du jour. */
export const MINUTES = { flashcard: 0.4, croc: 2, qcm: 1, revision: 15 };

// Ordre : d'abord les questions ratées, puis difficiles, puis les autres ; les plus anciennes d'abord.
const byPriority = (a, b) => (a.srs.lastGrade ?? 3) - (b.srs.lastGrade ?? 3) || a.srs.due.localeCompare(b.srs.due);

/** Filtre « appartient à la sous-matière » : ses cours, et les cartes personnelles rangées dedans. */
async function inSubtopic(subtopicId) {
  const ids = new Set((await db.courses.where('subtopicId').equals(subtopicId).toArray()).map((c) => c.id));
  return (i) => ids.has(i.courseId) || (!i.courseId && i.subtopicId === subtopicId);
}

/**
 * Questions d'un type ('flashcard' | 'qcm' | 'croc') à présenter.
 * Périmètre : cours, sous-matière, matière ou liste de matières (« matieres=a,b »).
 * mode :
 *  - 'jour'     : programme du jour (voir plus bas) ;
 *  - 'revision' : questions déjà vues prévues aujourd'hui + nouvelles du périmètre ;
 *  - 'tout'     : tout le périmètre ;
 *  - 'arevoir'  : questions dont la dernière réponse n'était pas réussie.
 */
export async function pickItems(type, { matiere, matieres, cours, sous, mode = 'revision', limitNew = NEW_PER_SESSION[type] ?? 25, today = todayStr() } = {}) {
  let list = (await db.items.where('type').equals(type).toArray()).filter((i) => !i.disabled && !i.noAnswer);
  if (cours) list = list.filter((i) => i.courseId === Number(cours));
  else if (sous) list = list.filter(await inSubtopic(Number(sous)));
  else if (matiere) list = list.filter((i) => i.subjectId === matiere);
  else if (matieres) { const set = String(matieres).split(','); list = list.filter((i) => set.includes(i.subjectId)); }

  if (mode === 'arevoir') return list.filter((i) => i.srs.seen > 0 && i.srs.lastGrade !== 2).sort(byPriority);
  if (mode === 'tout') return list.sort((a, b) => a.srs.due.localeCompare(b.srs.due));

  let old = list.filter((i) => i.srs.seen > 0 && isDue(i.srs, today));
  let fresh = list.filter((i) => !i.srs.seen);
  if (mode === 'jour') {
    // En semaine : les questions déjà vues de TOUTES les matières reviennent quand elles sont dues
    // (pour ne jamais abandonner les anciens cours) ; les nouvelles viennent de la matière du jour,
    // et de sa sous-matière quand l'emploi du temps en prévoit une (mardi Pharmacologie, mercredi Botanique).
    // Le week-end : seulement les matières révisées ce jour-là.
    const plan = dayPlan(today);
    const ofPlan = (i) => plan.subjects.includes(i.subjectId);
    if (plan.kind === 'revision') old = old.filter(ofPlan);
    fresh = fresh.filter(ofPlan);
    if (plan.sous) {
      const t = (await db.subtopics.where('subjectId').equals(plan.subjects[0]).toArray()).find((x) => x.name === plan.sous);
      if (t) fresh = fresh.filter(await inSubtopic(t.id));
    }
  }
  return [...old.sort(byPriority), ...fresh.slice(0, limitNew)];
}

/** Durée estimée (minutes) d'un programme : questions du jour + révisions de cours. */
export const estimateMinutes = (c, revisions = 0) =>
  Math.round(revisions * MINUTES.revision + c.flashcard * MINUTES.flashcard + c.croc * MINUTES.croc + c.qcm * MINUTES.qcm);

/** Nombre de questions qu'une séance présentera vraiment. */
export async function sessionSize(type, opts = {}) {
  const n = (await pickItems(type, opts)).length;
  return type === 'qcm' ? Math.min(QCM_SERIES, n) : n;
}

/** Les trois compteurs d'un périmètre, calculés comme les séances. */
export async function counts(opts = {}) {
  const [flashcard, croc, qcm] = await Promise.all(['flashcard', 'croc', 'qcm'].map((t) => sessionSize(t, opts)));
  return { flashcard, croc, qcm, total: flashcard + croc + qcm };
}
