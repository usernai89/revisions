// Import d'un cours : lecture, analyse, enregistrement (fichier original + exercices).
import { db } from './db.js';
import { newSrs } from './srs.js';
import { subjectById } from './subjects.js';
import { extractFile } from '../import/index.js';
import { readability, detectTitle, detectSubject } from '../analyze/analyze.js';
import { generateAll } from '../analyze/generate.js';

/** Étape 1 : lire et analyser le fichier (rien n'est encore enregistré). */
export async function analyzeFile(file, onProgress) {
  const extracted = await extractFile(file, onProgress);
  const read = readability(extracted.segments);
  const { title, from } = detectTitle(extracted.segments, file.name);
  const subject = detectSubject(extracted.segments, title);
  return { file, ...extracted, readable: read, title, titleFrom: from, subject };
}

/**
 * Étape 2 : enregistrer le cours dans la matière choisie.
 * Les exercices sont générés selon la matière : CROCS (sémiologie) ou QCM (autres).
 */
export async function saveCourse(analysis, { title, subjectId, subtopicId = null }) {
  const subject = subjectById(subjectId);
  if (!subject) throw new Error('Choisis une matière.');
  const now = Date.now();
  const gen = analysis.readable.ok
    ? generateAll(analysis.segments, subject.mode, title)
    : { objectives: [], notions: [], items: [], report: { flashcards: 0, qcm: 0, crocs: 0, warnings: [analysis.readable.reason] } };

  const courseId = await db.transaction('rw', db.courses, db.files, db.items, async () => {
    const id = await db.courses.add({
      title: title.trim() || analysis.title, subjectId, subtopicId: subtopicId || null, fileName: analysis.file.name, fileType: analysis.kind,
      fileSize: analysis.file.size, pageCount: analysis.pageCount ?? analysis.segments.length,
      segments: analysis.segments, objectives: gen.objectives, notions: gen.notions,
      report: gen.report, readable: analysis.readable.ok, status: 'importe', studiedAt: null, createdAt: now,
    });
    await db.files.put({ courseId: id, name: analysis.file.name, type: analysis.file.type || mimeOf(analysis.kind), blob: analysis.file });
    await db.items.bulkAdd(gen.items.map((it) => ({ ...it, origin: it.origin || 'auto', courseId: id, subjectId, srs: newSrs(), createdAt: now })));
    return id;
  });
  return { courseId, report: gen.report };
}

/** Ajoute des éléments (IA ou manuels) à un cours. */
export async function addItems(courseId, subjectId, items) {
  const now = Date.now();
  return db.items.bulkAdd(items.map((it) => ({ origin: 'manuel', ...it, courseId, subjectId, srs: newSrs(), createdAt: now })));
}

/** Change la matière d'un cours et régénère ses exercices automatiques selon la nouvelle matière. */
export async function moveCourse(courseId, subjectId) {
  const course = await db.courses.get(courseId);
  const subject = subjectById(subjectId);
  const gen = course.readable ? generateAll(course.segments, subject.mode, course.title) : null;
  await db.transaction('rw', db.courses, db.items, db.revisions, db.attempts, db.quizzes, async () => {
    await db.items.where('courseId').equals(courseId).filter((i) => i.origin === 'auto').delete();
    await db.items.where('courseId').equals(courseId).modify({ subjectId });
    await db.revisions.where('courseId').equals(courseId).modify({ subjectId });
    await db.attempts.where('courseId').equals(courseId).modify({ subjectId });
    await db.quizzes.where('courseId').equals(courseId).modify({ subjectId });
    const update = { subjectId, subtopicId: null }; // les sous-matières sont propres à chaque matière
    if (gen) {
      Object.assign(update, { objectives: gen.objectives, notions: gen.notions, report: gen.report });
      const now = Date.now();
      await db.items.bulkAdd(gen.items.map((it) => ({ ...it, origin: 'auto', courseId, subjectId, srs: newSrs(), createdAt: now })));
    }
    await db.courses.update(courseId, update);
  });
}

function mimeOf(kind) {
  return {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  }[kind];
}
