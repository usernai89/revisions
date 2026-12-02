// Mise à jour des exercices automatiques avec le générateur actuel.
// - Une question identique (même type, même énoncé) garde ta progression ;
// - les questions que tu as retirées ou modifiées ne sont jamais touchées ;
// - les questions personnelles et celles de l'IA ne sont jamais touchées.
import { db } from './db.js';
import { newSrs } from './srs.js';
import { subjectById } from './subjects.js';
import { generateAll } from '../analyze/generate.js';
import { normalize } from '../analyze/text.js';

/** Version du générateur : quand elle augmente, les exercices automatiques des cours existants sont refaits. */
export const GENERATOR_VERSION = 2;

const keyOf = (it) => `${it.type}|${normalize(it.front || it.prompt || '')}`;
const isAuto = (i) => (i.origin || 'auto') === 'auto';
const isProtected = (i) => i.disabled || i.edited;

// Contenu d'une question (tout sauf la progression) ; « undefined » efface un ancien champ.
const contentOf = (it) => ({
  front: it.front, back: it.back, prompt: it.prompt, options: it.options, multi: it.multi, explanation: it.explanation,
  answerParts: it.answerParts, noAnswer: it.noAnswer || undefined, answerNote: it.answerNote, objective: it.objective ?? undefined,
  source: it.source, table: it.table,
});

export async function regenerateCourse(courseId) {
  const c = await db.courses.get(courseId);
  if (!c) return { added: 0, removed: 0, kept: 0 };
  if (!c.readable || !c.segments?.length) {
    await db.courses.update(courseId, { generator: GENERATOR_VERSION });
    return { added: 0, removed: 0, kept: 0 };
  }
  const subject = subjectById(c.subjectId);
  const gen = generateAll(c.segments, subject.mode, c.title);
  let added = 0; let kept = 0; let removed = 0;
  await db.transaction('rw', db.items, db.courses, async () => {
    const autos = (await db.items.where('courseId').equals(courseId).toArray()).filter(isAuto);
    const protectedKeys = new Set(autos.filter(isProtected).map(keyOf));
    const byKey = new Map(autos.filter((i) => !isProtected(i)).map((i) => [keyOf(i), i]));
    const keep = new Set();
    const now = Date.now();
    for (const it of gen.items) {
      const k = keyOf(it);
      if (protectedKeys.has(k)) continue;
      const old = byKey.get(k);
      if (old && !keep.has(old.id)) {
        await db.items.update(old.id, contentOf(it));
        keep.add(old.id);
        kept++;
      } else {
        await db.items.add({ ...it, origin: 'auto', courseId, subjectId: c.subjectId, srs: newSrs(), createdAt: now });
        added++;
      }
    }
    // Anciennes questions automatiques que le nouveau générateur ne produit plus : retirées.
    const gone = autos.filter((i) => !isProtected(i) && !keep.has(i.id)).map((i) => i.id);
    await db.items.bulkDelete(gone);
    removed = gone.length;
    await db.courses.update(courseId, { objectives: gen.objectives, notions: gen.notions, report: gen.report, generator: GENERATOR_VERSION });
  });
  return { added, removed, kept };
}

/** Met à jour tous les cours faits avec une ancienne version du générateur. */
export async function regenerateOutdated() {
  const outdated = (await db.courses.toArray()).filter((c) => (c.generator ?? 1) < GENERATOR_VERSION);
  let total = 0;
  for (const c of outdated) {
    await regenerateCourse(c.id);
    total++;
  }
  return total;
}
