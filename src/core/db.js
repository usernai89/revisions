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
