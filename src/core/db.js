// Base de données locale (IndexedDB via Dexie). Fonctionne aussi dans le service worker.
import Dexie from 'dexie';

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

/** Sous-matières d'une matière, dans l'ordre de création. */
export async function listSubtopics(subjectId) {
  return (await db.subtopics.where('subjectId').equals(subjectId).toArray()).sort((a, b) => (a.order ?? a.id) - (b.order ?? b.id));
}
export async function addSubtopic(subjectId, name) {
  const clean = name.trim();
  if (!clean) throw new Error('Donne un nom à la sous-matière.');
  const existing = (await listSubtopics(subjectId)).find((t) => t.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing.id;
  return db.subtopics.add({ subjectId, name: clean, createdAt: Date.now() });
}
export function renameSubtopic(id, name) {
  if (!name.trim()) throw new Error('Donne un nom à la sous-matière.');
  return db.subtopics.update(id, { name: name.trim() });
}
/** Supprime une sous-matière : ses cours restent dans la matière, sans sous-matière. */
export async function deleteSubtopic(id) {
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
