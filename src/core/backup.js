// Sauvegarde complète (cours, documents originaux, exercices, résultats, objectifs) dans un fichier .json.
import { db, normalizeRestored } from './db.js';

const TABLES = ['subtopics', 'courses', 'items', 'attempts', 'quizzes', 'revisions', 'goals', 'notiflog'];
export const BACKUP_FORMAT = 'medstudy-sauvegarde';

const blobToDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});
async function dataUrlToBlob(url) {
  return (await fetch(url)).blob();
}

export async function exportAll() {
  const data = { format: BACKUP_FORMAT, version: 2, date: new Date().toISOString(), tables: {} };
  for (const t of TABLES) data.tables[t] = await db[t].toArray();
  data.tables.settings = (await db.settings.toArray()).map((s) => (s.key === 'ai' ? { key: 'ai', value: { ...s.value, apiKey: '' } } : s));
  data.files = [];
  for (const f of await db.files.toArray()) data.files.push({ courseId: f.courseId, name: f.name, type: f.type, data: await blobToDataUrl(f.blob) });
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

export async function importAll(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('Ce fichier n’est pas une sauvegarde MedStudy valide.'); }
  if (data?.format !== BACKUP_FORMAT) throw new Error('Ce fichier n’est pas une sauvegarde MedStudy.');
  const files = [];
  for (const f of data.files || []) files.push({ courseId: f.courseId, name: f.name, type: f.type, blob: new File([await dataUrlToBlob(f.data)], f.name, { type: f.type }) });
  const aiKey = (await db.settings.get('ai'))?.value?.apiKey || '';
  await db.transaction('rw', [...TABLES, 'settings', 'files'].map((t) => db[t]), async () => {
    for (const t of [...TABLES, 'settings', 'files']) await db[t].clear();
    for (const t of TABLES) if (data.tables[t]) await db[t].bulkAdd(data.tables[t]);
    for (const s of data.tables.settings || []) await db.settings.put(s.key === 'ai' ? { key: 'ai', value: { ...s.value, apiKey: aiKey } } : s);
    await db.files.bulkAdd(files);
  });
  // Une sauvegarde faite avec une version plus ancienne de l'appli est remise dans l'organisation actuelle.
  await normalizeRestored();
}
