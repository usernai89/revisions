// File de révision : le programme du jour suit l'emploi du temps, et les compteurs = les séances.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { db, listSubtopics } from '../src/core/db.js';
import { pickItems, counts, QCM_SERIES } from '../src/core/queue.js';
import { newSrs } from '../src/core/srs.js';

// Dates : lundi 30 nov., mardi 1er déc., mercredi 2, samedi 5, dimanche 6 décembre 2026.
const LUN = '2026-11-30'; const MAR = '2026-12-01'; const MER = '2026-12-02'; const SAM = '2026-12-05'; const DIM = '2026-12-06';
const fresh = () => newSrs('2026-11-20');
const dueSeen = () => ({ ...newSrs('2026-11-20'), seen: 1, reps: 1, lastGrade: 2, interval: 3, due: '2026-11-25', lastReview: '2026-11-22' });
const later = () => ({ ...dueSeen(), due: '2027-01-01' });

beforeAll(async () => {
  await db.open();
  const sub = async (subject, name) => (await listSubtopics(subject)).find((t) => t.name === name).id;
  const ids = {};
  for (const [key, subjectId, subName] of [['semio', 'semio', 'Cardiovasculaire'], ['pharmaco', 'pharmabota', 'Pharmacologie'], ['bota', 'pharmabota', 'Botanique'], ['hemato', 'hib', 'Hématologie'], ['palu', 'parasito', 'Parasitologie']]) {
    ids[key] = await db.courses.add({ title: key, subjectId, subtopicId: await sub(subjectId, subName), createdAt: 1 });
  }
  const add = (course, subjectId, type, srs, n = 1) => db.items.bulkAdd(Array.from({ length: n }, () => ({ courseId: ids[course], subjectId, type, srs: srs() })));
  await add('semio', 'semio', 'flashcard', fresh, 2);
  await add('semio', 'semio', 'flashcard', dueSeen, 1);
  await add('semio', 'semio', 'croc', fresh, 3);
  await add('pharmaco', 'pharmabota', 'flashcard', fresh, 4);
  await add('pharmaco', 'pharmabota', 'qcm', fresh, 14);
  await add('bota', 'pharmabota', 'flashcard', fresh, 5);
  await add('bota', 'pharmabota', 'flashcard', dueSeen, 1);
  await add('hemato', 'hib', 'flashcard', dueSeen, 2);
  await add('hemato', 'hib', 'flashcard', later, 3);
  await add('palu', 'parasito', 'flashcard', fresh, 6);
});

describe('programme du jour', () => {
  it('mardi : anciennes questions de toutes les matières + nouvelles de Pharmacologie seulement', async () => {
    const q = await pickItems('flashcard', { mode: 'jour', today: MAR });
    const subjects = q.map((i) => `${i.subjectId}:${i.srs.seen ? 'ancienne' : 'nouvelle'}`);
    expect(subjects.filter((x) => x.endsWith('ancienne')).length).toBe(4); // semio 1, bota 1, hemato 2
    expect(q.filter((i) => !i.srs.seen).length).toBe(4); // les 4 nouvelles de pharmacologie, pas celles de botanique
    expect(q.slice(0, 4).every((i) => i.srs.seen)).toBe(true); // les anciennes passent d'abord
  });
  it('mercredi : nouvelles de Botanique seulement', async () => {
    const q = await pickItems('flashcard', { mode: 'jour', today: MER });
    expect(q.filter((i) => !i.srs.seen).length).toBe(5);
  });
  it('lundi : nouveaux CROCS de sémiologie ; mardi : aucun nouveau CROCS', async () => {
    expect((await pickItems('croc', { mode: 'jour', today: LUN })).length).toBe(3);
    expect((await pickItems('croc', { mode: 'jour', today: MAR })).length).toBe(0);
  });
  it('samedi : seulement sémiologie et pharmacologie–botanique (anciennes et nouvelles)', async () => {
    const q = await pickItems('flashcard', { mode: 'jour', today: SAM });
    expect(new Set(q.map((i) => i.subjectId))).toEqual(new Set(['semio', 'pharmabota']));
    expect(q.length).toBe(2 + 1 + 4 + 5 + 1);
  });
  it('dimanche : hémato–immuno–biochimie et parasitologie–mycologie', async () => {
    const q = await pickItems('flashcard', { mode: 'jour', today: DIM });
    expect(new Set(q.map((i) => i.subjectId))).toEqual(new Set(['hib', 'parasito']));
    expect(q.length).toBe(2 + 6); // les 3 cartes prévues plus tard n'y sont pas
  });
});

describe('compteurs = séances', () => {
  it('une série de QCM compte au plus 10 questions', async () => {
    const c = await counts({ mode: 'jour', today: MAR });
    expect(c.qcm).toBe(QCM_SERIES);
    expect(c.flashcard).toBe((await pickItems('flashcard', { mode: 'jour', today: MAR })).length);
    expect(c.total).toBe(c.flashcard + c.croc + c.qcm);
  });
  it('périmètre sous-matière', async () => {
    const t = (await listSubtopics('pharmabota')).find((x) => x.name === 'Botanique');
    const q = await pickItems('flashcard', { sous: t.id, mode: 'revision', today: MAR });
    expect(q.length).toBe(6);
  });
});
