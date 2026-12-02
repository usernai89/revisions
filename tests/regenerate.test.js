// Mise à jour des exercices d'un cours déjà importé avec le nouveau générateur.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/core/db.js';
import { regenerateOutdated, regenerateCourse, GENERATOR_VERSION } from '../src/core/regenerate.js';
import { newSrs } from '../src/core/srs.js';

const segments = [
  { loc: 'Diapositive 1', lines: [{ text: 'LES ANTIBIOTIQUES', kind: 'heading' }] },
  { loc: 'Diapositive 2', lines: [
    { text: 'II. DÉFINITION', kind: 'heading' },
    { text: 'Un antibiotique est une substance d’origine naturelle ou synthétique capable de tuer les bactéries.', kind: 'para' },
    { text: 'La CMI est la plus faible concentration d’antibiotique qui inhibe la croissance bactérienne visible.', kind: 'para' },
    { text: 'Le traitement est le plus souvent probabiliste.', kind: 'para' },
  ] },
];
const progress = { ...newSrs('2026-11-01'), seen: 2, reps: 2, lastGrade: 2, interval: 7, due: '2026-12-20' };

describe('mise à jour des exercices automatiques', () => {
  it('garde la progression, retire les questions fausses, respecte tes corrections', async () => {
    await db.open();
    const courseId = await db.courses.add({ title: 'Les antibiotiques', subjectId: 'pharmabota', readable: true, segments, createdAt: 1 });
    const add = (o) => db.items.add({ courseId, subjectId: 'pharmabota', srs: newSrs('2026-11-01'), ...o });
    const kept = await add({ type: 'flashcard', origin: 'auto', front: 'Qu’est-ce qu’un antibiotique ?', back: 'ancien verso', srs: progress });
    const wrong = await add({ type: 'flashcard', origin: 'auto', front: 'Définissez : Le traitement', back: 'Le traitement est le plus souvent probabiliste.' });
    const retiree = await add({ type: 'flashcard', origin: 'auto', front: 'Définissez : La CMI', back: '…', disabled: true });
    const retireeMemeQuestion = await add({ type: 'flashcard', origin: 'auto', front: 'Qu’est-ce que la CMI ?', back: '…', disabled: true });
    const corrigee = await add({ type: 'flashcard', origin: 'auto', front: 'Définissez : Un antibiotique', back: 'ma correction', edited: true });
    const perso = await add({ type: 'flashcard', origin: 'manuel', front: 'Ma question', back: 'Ma réponse' });

    expect(await regenerateOutdated()).toBe(1);
    const c = await db.courses.get(courseId);
    expect(c.generator).toBe(GENERATOR_VERSION);

    const k = await db.items.get(kept);
    expect(k.srs.reps).toBe(2); // progression conservée
    expect(k.back).toContain('substance d’origine naturelle'); // contenu mis à jour
    expect(await db.items.get(wrong)).toBeUndefined(); // fausse question retirée
    expect((await db.items.get(retiree)).disabled).toBe(true);
    expect((await db.items.get(corrigee)).back).toBe('ma correction');
    expect((await db.items.get(perso)).front).toBe('Ma question');
    // La question retirée par toi n'est pas recréée en double.
    const cmi = (await db.items.where('courseId').equals(courseId).toArray()).filter((i) => i.front === 'Qu’est-ce que la CMI ?');
    expect(cmi.map((i) => i.id)).toEqual([retireeMemeQuestion]);

    // Relancer ne change rien (pas de doublons) ; un cours à jour n'est pas refait.
    const before = await db.items.count();
    await regenerateCourse(courseId);
    expect(await db.items.count()).toBe(before);
    expect(await regenerateOutdated()).toBe(0);
  });
});
