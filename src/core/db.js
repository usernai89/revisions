// Base de données locale (IndexedDB via Dexie). Fonctionne aussi dans le service worker.
import Dexie from 'dexie';
import { SUBJECTS } from './subjects.js';

export const db = new Dexie('medstudy');

db.version(1).stores({
  courses: '++id, subjectId, createdAt',
  files: 'courseId',
  items: '++id, courseId, subjectId, type, srs.due',
  attempts: '++id, itemId, date, subjectId, courseId',
  quizzes: '++id, date, subjectId, courseId, ts',
  revisions: '++id, courseId, subjectId, date, status',
  goals: '++id, date',
  settings: 'key',
  notiflog: 'key',
});
// Version 2 : sous-matières (créées par l'utilisatrice dans chaque matière).
db.version(2).stores({
  subtopics: '++id, subjectId, name',
  courses: '++id, subjectId, createdAt, subtopicId',
});

// Version 3 : nouvelle organisation en 4 matières.
//   pharmacologie + botanique → « Pharmacologie–Botanique » ; immunobiologie → « Hémato–Immuno–Biochimie ».
// Les données déjà enregistrées sont déplacées dans la bonne matière et la bonne sous-matière.
const MOVED = { pharma: ['pharmabota', 'Pharmacologie'], bota: ['pharmabota', 'Botanique'], immuno: ['hib', 'Immunologie'] };
// Liste figée : une migration doit toujours faire la même chose, même si le programme change ensuite.
const V3_SUBTOPICS = { pharmabota: ['Pharmacologie', 'Botanique'], hib: ['Hématologie', 'Immunologie', 'Biochimie'], parasito: ['Parasitologie', 'Mycologie'] };
db.version(3).stores({}).upgrade(async (tx) => {
  const subs = tx.table('subtopics');
  const builtinId = {};
  for (const [subjectId, names] of Object.entries(V3_SUBTOPICS)) {
    for (const [order, name] of names.entries()) {
      builtinId[`${subjectId}/${name}`] = await subs.add({ subjectId, name, builtin: true, order, createdAt: Date.now() });
    }
  }
  await subs.toCollection().modify((t) => { if (MOVED[t.subjectId]) t.subjectId = MOVED[t.subjectId][0]; });
  await tx.table('courses').toCollection().modify((c) => {
    const m = MOVED[c.subjectId];
    if (!m) return;
    c.subjectId = m[0];
    if (!c.subtopicId) c.subtopicId = builtinId[`${m[0]}/${m[1]}`];
  });
  for (const t of ['items', 'attempts', 'quizzes', 'revisions']) {
    await tx.table(t).toCollection().modify((x) => { if (MOVED[x.subjectId]) x.subjectId = MOVED[x.subjectId][0]; });
  }
});

// Version 4 : sous-matière « Cardiovasculaire » en sémiologie.
// Tout ce qui se trouvait en sémiologie sans sous-matière y est rangé : les cours (avec leurs flashcards,
// CROCS, résultats et révisions) et les cartes personnelles sans cours.
const sameName = (a, b) => normName(a) === normName(b);
function normName(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
db.version(4).stores({}).upgrade(async (tx) => {
  const subs = tx.table('subtopics');
  const semioSubs = await subs.where('subjectId').equals('semio').toArray();
  const existing = semioSubs.find((t) => sameName(t.name, 'Cardiovasculaire'));
  let cardioId;
  if (existing) {
    cardioId = existing.id;
    await subs.update(existing.id, { name: 'Cardiovasculaire', builtin: true, order: 0 });
  } else {
    cardioId = await subs.add({ subjectId: 'semio', name: 'Cardiovasculaire', builtin: true, order: 0, createdAt: Date.now() });
  }
  const valid = new Set([...semioSubs.map((t) => t.id), cardioId]);
  await tx.table('courses').where('subjectId').equals('semio')
    .modify((c) => { if (!c.subtopicId || !valid.has(c.subtopicId)) c.subtopicId = cardioId; });
  await tx.table('items').where('subjectId').equals('semio')
    .modify((i) => { if (!i.courseId && (!i.subtopicId || !valid.has(i.subtopicId))) i.subtopicId = cardioId; });
});

/** Crée les sous-matières du programme (Cardiovasculaire, Pharmacologie, Botanique…) si elles n'existent pas encore. */
export async function ensureProgramSubtopics() {
  for (const s of SUBJECTS) {
    if (!s.subtopics.length) continue;
    const existing = await db.subtopics.where('subjectId').equals(s.id).toArray();
    for (const [order, t] of s.subtopics.entries()) {
      const found = existing.find((x) => sameName(x.name, t.name));
      if (!found) await db.subtopics.add({ subjectId: s.id, name: t.name, builtin: true, order, createdAt: Date.now() });
      else if (!found.builtin) await db.subtopics.update(found.id, { builtin: true, order });
    }
  }
}
db.on('ready', ensureProgramSubtopics);

/**
 * Après la restauration d'une sauvegarde : remet les données dans l'organisation actuelle,
 * exactement comme la mise à jour automatique de l'appli (versions 3 et 4 de la base) :
 *  - anciennes matières (pharmacologie, botanique, immunobiologie) → nouvelles matières et sous-matières ;
 *  - sous-matières du programme recréées si besoin ;
 *  - sauvegarde d'avant la sous-matière « Cardiovasculaire » : la sémiologie non rangée y est rangée.
 */
export async function normalizeRestored() {
  const semioSubs = await db.subtopics.where('subjectId').equals('semio').toArray();
  const beforeCardio = !semioSubs.some((t) => t.builtin && sameName(t.name, 'Cardiovasculaire'));
  await db.subtopics.toCollection().modify((t) => { if (MOVED[t.subjectId]) t.subjectId = MOVED[t.subjectId][0]; });
  await ensureProgramSubtopics();
  const builtinId = async (subjectId, name) => (await db.subtopics.where('subjectId').equals(subjectId).toArray()).find((t) => sameName(t.name, name))?.id ?? null;
  for (const c of await db.courses.filter((x) => Boolean(MOVED[x.subjectId])).toArray()) {
    const [subjectId, name] = MOVED[c.subjectId];
    await db.courses.update(c.id, { subjectId, subtopicId: c.subtopicId || (await builtinId(subjectId, name)) });
  }
  for (const t of ['items', 'attempts', 'quizzes', 'revisions']) {
    await db.table(t).toCollection().modify((x) => { if (MOVED[x.subjectId]) x.subjectId = MOVED[x.subjectId][0]; });
  }
  if (beforeCardio) {
    const cardioId = await builtinId('semio', 'Cardiovasculaire');
    const valid = new Set((await db.subtopics.where('subjectId').equals('semio').toArray()).map((t) => t.id));
    await db.courses.where('subjectId').equals('semio').modify((c) => { if (!c.subtopicId || !valid.has(c.subtopicId)) c.subtopicId = cardioId; });
    await db.items.where('subjectId').equals('semio').modify((i) => { if (!i.courseId && (!i.subtopicId || !valid.has(i.subtopicId))) i.subtopicId = cardioId; });
  }
}

/** Sous-matières d'une matière : d'abord celles du programme, puis les tiennes. */
export async function listSubtopics(subjectId) {
  return (await db.subtopics.where('subjectId').equals(subjectId).toArray())
    .sort((a, b) => (b.builtin ? 1 : 0) - (a.builtin ? 1 : 0) || (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);
}
export async function addSubtopic(subjectId, name) {
  const clean = name.trim();
  if (!clean) throw new Error('Donne un nom à la sous-matière.');
  const existing = (await listSubtopics(subjectId)).find((t) => sameName(t.name, clean));
  if (existing) return existing.id;
  return db.subtopics.add({ subjectId, name: clean, createdAt: Date.now() });
}
export async function renameSubtopic(id, name) {
  if (!name.trim()) throw new Error('Donne un nom à la sous-matière.');
  if ((await db.subtopics.get(id))?.builtin) throw new Error('Cette sous-matière fait partie de ton programme : son nom ne change pas.');
  return db.subtopics.update(id, { name: name.trim() });
}
/** Supprime une sous-matière : ses cours (et cartes personnelles) restent dans la matière, sans sous-matière. */
export async function deleteSubtopic(id) {
  if ((await db.subtopics.get(id))?.builtin) throw new Error('Cette sous-matière fait partie de ton programme : elle ne peut pas être supprimée.');
  await db.transaction('rw', db.subtopics, db.courses, db.items, async () => {
    await db.courses.where('subtopicId').equals(id).modify({ subtopicId: null });
    await db.items.filter((i) => i.subtopicId === id).modify({ subtopicId: null });
    await db.subtopics.delete(id);
  });
}

export async function getSetting(key, fallback) {
  const row = await db.settings.get(key);
  return row ? row.value : fallback;
}
export function setSetting(key, value) {
  return db.settings.put({ key, value });
}

/** Supprime un cours et tout ce qui en dépend. */
export async function deleteCourse(courseId) {
  await db.transaction('rw', [db.courses, db.files, db.items, db.attempts, db.revisions, db.quizzes], async () => {
    await db.items.where('courseId').equals(courseId).delete();
    await db.attempts.where('courseId').equals(courseId).delete();
    await db.revisions.where('courseId').equals(courseId).delete();
    await db.quizzes.where('courseId').equals(courseId).delete();
    await db.files.delete(courseId);
    await db.courses.delete(courseId);
  });
}
