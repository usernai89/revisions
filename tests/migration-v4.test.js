// Version 4 : tout ce qui était en sémiologie sans sous-matière est rangé dans « Cardiovasculaire ».
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import Dexie from 'dexie';

describe('migration : sémiologie → Cardiovasculaire', () => {
  it('range les cours et cartes de sémiologie sans sous-matière, sans toucher au reste', async () => {
    const old = new Dexie('medstudy');
    old.version(1).stores({ courses: '++id, subjectId, createdAt', files: 'courseId', items: '++id, courseId, subjectId, type, srs.due',
      attempts: '++id, itemId, date, subjectId, courseId', quizzes: '++id, date, subjectId, courseId, ts', revisions: '++id, courseId, subjectId, date, status',
      goals: '++id, date', settings: 'key', notiflog: 'key' });
    old.version(2).stores({ subtopics: '++id, subjectId, name', courses: '++id, subjectId, createdAt, subtopicId' });
    old.version(3).stores({});
    await old.open();
    const respi = await old.subtopics.add({ subjectId: 'semio', name: 'Respiratoire', createdAt: 1 });
    // Sous-matière déjà créée à la main avec une autre écriture : elle doit être réutilisée, pas doublée.
    const cardioPerso = await old.subtopics.add({ subjectId: 'semio', name: 'cardio-vasculaire', createdAt: 2 });
    const pharmaco = await old.subtopics.add({ subjectId: 'pharmabota', name: 'Pharmacologie', builtin: true, order: 0, createdAt: 3 });
    await old.courses.bulkAdd([
      { title: 'Semio sans sous-matière', subjectId: 'semio' },
      { title: 'Semio respiratoire', subjectId: 'semio', subtopicId: respi },
      { title: 'Semio sous-matière supprimée', subjectId: 'semio', subtopicId: 999 },
      { title: 'Pharmaco', subjectId: 'pharmabota', subtopicId: pharmaco },
      { title: 'Botanique sans sous-matière', subjectId: 'pharmabota' },
    ]);
    await old.items.bulkAdd([
      { courseId: 0, subjectId: 'semio', type: 'flashcard', front: 'Carte perso', srs: { due: '2026-01-01' } },
      { courseId: 1, subjectId: 'semio', type: 'croc', prompt: 'CROC du cours', srs: { due: '2026-01-01' } },
      { courseId: 0, subjectId: 'pharmabota', type: 'flashcard', front: 'Carte perso pharmaco', srs: { due: '2026-01-01' } },
    ]);
    old.close();

    const { db, listSubtopics } = await import('../src/core/db.js');
    await db.open();
    const semioSubs = await listSubtopics('semio');
    expect(semioSubs.map((t) => [t.name, !!t.builtin])).toEqual([['Cardiovasculaire', true], ['Respiratoire', false]]);
    const cardio = semioSubs[0];
    expect(cardio.id).toBe(cardioPerso);

    const byTitle = Object.fromEntries((await db.courses.toArray()).map((c) => [c.title, c.subtopicId ?? null]));
    expect(byTitle).toEqual({
      'Semio sans sous-matière': cardio.id,
      'Semio respiratoire': respi,
      'Semio sous-matière supprimée': cardio.id,
      Pharmaco: pharmaco,
      'Botanique sans sous-matière': null,
    });
    const items = await db.items.toArray();
    expect(items.find((i) => i.front === 'Carte perso').subtopicId).toBe(cardio.id);
    expect(items.find((i) => i.prompt === 'CROC du cours').subtopicId).toBeUndefined(); // suit son cours
    expect(items.find((i) => i.front === 'Carte perso pharmaco').subtopicId).toBeUndefined();
  });
});
