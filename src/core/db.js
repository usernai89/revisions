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
db.version(3).stores({}).upgrade(async (tx) => {
  const subs = tx.table('subtopics');
  const builtinId = {};
  for (const s of SUBJECTS) {
    for (const [order, t] of s.subtopics.entries()) {
      builtinId[`${s.id}/${t.name}`] = await subs.add({ subjectId: s.id, name: t.name, builtin: true, order, createdAt: Date.now() });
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

/** Crée les sous-matières prévues (Pharmacologie, Botanique, Hématologie…) si elles n'existent pas encore. */
db.on('ready', async () => {
  for (const s of SUBJECTS) {
    if (!s.subtopics.length) continue;
    const existing = await db.subtopics.where('subjectId').equals(s.id).toArray();
    for (const [order, t] of s.subtopics.entries()) {
      const found = existing.find((x) => x.name.toLowerCase() === t.name.toLowerCase());
      if (!found) await db.subtopics.add({ subjectId: s.id, name: t.name, builtin: true, order, createdAt: Date.now() });
      else if (!found.builtin) await db.subtopics.update(found.id, { builtin: true, order });
    }
  }
});

/** Sous-matières d'une matière : d'abord celles du programme, puis les tiennes. */
export async function listSubtopics(subjectId) {
  return (await db.subtopics.where('subjectId').equals(subjectId).toArray())
    .sort((a, b) => (b.builtin ? 1 : 0) - (a.builtin ? 1 : 0) || (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);
}
export async function addSubtopic(subjectId, name) {
  const clean = name.trim();
  if (!clean) throw new Error('Donne un nom à la sous-matière.');
  const existing = (await listSubtopics(subjectId)).find((t) => t.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing.id;
  return db.subtopics.add({ subjectId, name: clean, createdAt: Date.now() });
}
export async function renameSubtopic(id, name) {
  if (!name.trim()) throw new Error('Donne un nom à la sous-matière.');
  if ((await db.subtopics.get(id))?.builtin) throw new Error('Cette sous-matière fait partie de ton programme : son nom ne change pas.');
  return db.subtopics.update(id, { name: name.trim() });
}
/** Supprime une sous-matière : ses cours restent dans la matière, sans sous-matière. */
export async function deleteSubtopic(id) {
  if ((await db.subtopics.get(id))?.builtin) throw new Error('Cette sous-matière fait partie de ton programme : elle ne peut pas être supprimée.');
  await db.transaction('rw', db.subtopics, db.courses, async () => {
    await db.courses.where('subtopicId').equals(id).modify({ subtopicId: null });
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
