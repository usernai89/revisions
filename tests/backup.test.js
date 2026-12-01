// Restauration d'une sauvegarde : tout revient, et une ancienne sauvegarde est remise dans l'organisation actuelle.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db, listSubtopics } from '../src/core/db.js';
import { exportAll, importAll } from '../src/core/backup.js';

const asFile = (obj) => new File([JSON.stringify(obj)], 'sauvegarde.json', { type: 'application/json' });
const sub = (subjectId, name) => listSubtopics(subjectId).then((l) => l.find((t) => t.name === name)?.id ?? null);

describe('sauvegarde', () => {
  it('ancienne sauvegarde (5 matières, sans Cardiovasculaire) : remise dans l’organisation actuelle', async () => {
    await db.open();
    await importAll(asFile({
      format: 'medstudy-sauvegarde', version: 1,
      tables: {
        courses: [{ id: 1, title: 'Pharmaco', subjectId: 'pharma' }, { id: 2, title: 'Bota', subjectId: 'bota' }, { id: 3, title: 'Immuno', subjectId: 'immuno' }, { id: 4, title: 'Sémio', subjectId: 'semio' }],
        items: [{ id: 1, courseId: 1, subjectId: 'pharma', type: 'qcm', srs: { due: '2026-01-01' } }, { id: 2, courseId: 0, subjectId: 'semio', type: 'flashcard', srs: { due: '2026-01-01' } }],
        attempts: [{ id: 1, itemId: 1, courseId: 1, subjectId: 'pharma', date: '2026-11-01', grade: 2 }],
        goals: [{ id: 1, date: '2026-11-01', text: 'Objectif', done: true }],
      },
      files: [],
    }));
    const byTitle = Object.fromEntries((await db.courses.toArray()).map((c) => [c.title, [c.subjectId, c.subtopicId]]));
    expect(byTitle.Pharmaco).toEqual(['pharmabota', await sub('pharmabota', 'Pharmacologie')]);
    expect(byTitle.Bota).toEqual(['pharmabota', await sub('pharmabota', 'Botanique')]);
    expect(byTitle.Immuno).toEqual(['hib', await sub('hib', 'Immunologie')]);
    expect(byTitle['Sémio']).toEqual(['semio', await sub('semio', 'Cardiovasculaire')]);
    expect((await db.items.get(1)).subjectId).toBe('pharmabota');
    expect((await db.items.get(2)).subtopicId).toBe(await sub('semio', 'Cardiovasculaire'));
    expect((await db.attempts.get(1)).subjectId).toBe('pharmabota');
    expect(await db.goals.count()).toBe(1);
  });

  it('sauvegarde récente : rien n’est déplacé (un cours de sémiologie laissé dans « Autres cours » y reste)', async () => {
    const cardio = await sub('semio', 'Cardiovasculaire');
    await db.courses.add({ id: 10, title: 'Sémio respiratoire', subjectId: 'semio', subtopicId: null });
    const blob = await exportAll();
    const saved = JSON.parse(await blob.text());
    expect(saved.version).toBe(2);
    await importAll(new File([JSON.stringify(saved)], 'sauvegarde.json'));
    expect((await db.courses.get(10)).subtopicId).toBeNull();
    expect((await db.courses.get(4)).subtopicId).toBe(cardio);
    expect((await listSubtopics('semio')).map((t) => t.name)).toEqual(['Cardiovasculaire']);
  });
});
