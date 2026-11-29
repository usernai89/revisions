// Dates locales au format "AAAA-MM-JJ" (pas de souci de fuseau horaire).

export function toDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
export const todayStr = () => toDateStr(new Date());

export function parseDateStr(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function addDays(dateStr, days) {
  const date = parseDateStr(dateStr);
  date.setDate(date.getDate() + days);
  return toDateStr(date);
}
export function daysBetween(a, b) {
  return Math.round((parseDateStr(b) - parseDateStr(a)) / 86400000);
}
/** Lundi de la semaine contenant la date. */
export function weekStart(dateStr) {
  const d = parseDateStr(dateStr);
  const offset = (d.getDay() + 6) % 7; // lundi = 0
  return addDays(dateStr, -offset);
}
export const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function dayOfWeek(dateStr) {
  return parseDateStr(dateStr).getDay();
}
/** "lundi 3 novembre 2026" */
export function longDate(dateStr, withYear = true) {
  const d = parseDateStr(dateStr);
  return `${DAY_NAMES[d.getDay()].toLowerCase()} ${d.getDate()}${d.getDate() === 1 ? 'er' : ''} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}
/** "3 nov." */
const SHORT_MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export function shortDate(dateStr) {
  const d = parseDateStr(dateStr);
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}
/** "Aujourd'hui", "Demain", "Hier", ou "lundi 3 novembre" */
export function relativeDay(dateStr, today = todayStr()) {
  const diff = daysBetween(today, dateStr);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  if (diff === -1) return 'Hier';
  return longDate(dateStr, false);
}
