// Répétition espacée (inspirée de SM-2), simple et prévisible.
// grade : 0 = je ne savais pas / à revoir, 1 = difficile, 2 = je savais / maîtrisé.
import { addDays, todayStr } from './dates.js';

export function newSrs(today = todayStr()) {
  return { ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today, lastGrade: null, lastReview: null, seen: 0 };
}

export function applyGrade(srs, grade, today = todayStr()) {
  const alreadyToday = srs?.lastReview === today; // déjà révisée aujourd'hui ?
  const s = { ...newSrs(today), ...srs };
  s.seen += 1;
  s.lastGrade = grade;
  s.lastReview = today;
  if (grade === 0) {
    s.reps = 0;
    s.lapses += 1;
    s.interval = 1;
    s.ease = Math.max(1.3, s.ease - 0.2);
  } else if (grade === 1) {
    s.interval = Math.max(1, Math.round((s.interval || 1) * 1.2));
    s.ease = Math.max(1.3, s.ease - 0.15);
  } else if (alreadyToday && s.reps > 0) {
    // Deuxième réussite le même jour : elle ne compte pas comme une étape de plus.
    // La maîtrise exige des réussites ESPACÉES (on garde l'intervalle déjà prévu).
  } else {
    s.reps += 1;
    if (s.reps === 1) s.interval = 3;
    else if (s.reps === 2) s.interval = 7;
    else s.interval = Math.round(s.interval * s.ease);
    s.ease = Math.min(3, s.ease + 0.05);
  }
  s.due = addDays(today, s.interval);
  return s;
}

/** Une notion est « maîtrisée » après au moins deux succès d'affilée (intervalle ≥ 7 jours). */
export function isMastered(srs) {
  return !!srs && srs.reps >= 2 && srs.lastGrade === 2;
}
/** « À revoir » : déjà vue et dernier résultat non réussi. */
export function needsReview(srs) {
  return !!srs && srs.seen > 0 && srs.lastGrade !== 2;
}
export function isDue(srs, today = todayStr()) {
  return !!srs && srs.due <= today;
}
export function statusLabel(srs) {
  if (!srs || !srs.seen) return 'Nouveau';
  if (isMastered(srs)) return 'Maîtrisé';
  if (needsReview(srs)) return 'À revoir';
  return 'En cours';
}
