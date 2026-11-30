// Passage à 4 matières : les données déjà enregistrées sont déplacées au bon endroit.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import Dexie from 'dexie';

describe('migration vers 4 matières', () => {
  it('déplace pharmacologie, botanique et immunobiologie', async () => {
    const old = new Dexie('medstudy');
    old.version(1).stores({ courses: '++id, subjectId, createdAt', files: 'courseId', items: '++id, courseId, subjectId, type, srs.due',
      attempts: '++id, itemId, date, subjectId, courseId', quizzes: '++id, date, subjectId, courseId, ts', revisions: '++id, courseId, subjectId, date, status',
      goals: '++id, date', settings: 'key', notiflog: 'key' });
    old.version(2).stores({ subtopics: '++id, subjectId, name', courses: '++id, subjectId, createdAt, subtopicId' });
    await old.open();
    await old.courses.bulkAdd([{ title: 'P', subjectId: 'pharma' }, { title: 'B', subjectId: 'bota' }, { title: 'I', subjectId: 'immuno' }, { title: 'S', subjectId: 'semio' }]);
    await old.items.add({ courseId: 2, subjectId: 'bota', type: 'qcm', srs: { due: '2026-01-01' } });
    old.close();

    const { db, listSubtopics } = await import('../src/core/db.js');
    await db.open();
    const courses = await db.courses.toArray();
    const subs = await db.subtopics.toArray();
    const nameOf = (id) => subs.find((t) => t.id === id)?.name;
    expect(courses.map((c) => [c.title, c.subjectId, nameOf(c.subtopicId) ?? null])).toEqual([
      ['P', 'pharmabota', 'Pharmacologie'], ['B', 'pharmabota', 'Botanique'], ['I', 'hib', 'Immunologie'], ['S', 'semio', 'Cardiovasculaire']]);
    expect((await db.items.toArray())[0].subjectId).toBe('pharmabota');
    expect((await listSubtopics('hib')).map((t) => t.name)).toEqual(['Hématologie', 'Immunologie', 'Biochimie']);
    expect((await listSubtopics('parasito')).map((t) => t.name)).toEqual(['Parasitologie', 'Mycologie']);
    expect((await listSubtopics('semio')).map((t) => t.name)).toEqual(['Cardiovasculaire']);
  });
});
