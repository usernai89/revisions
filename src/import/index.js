// Choisit le bon extracteur selon le type de fichier.
import { extractPdf } from './pdf.js';
import { extractDocx } from './docx.js';
import { extractPptx } from './pptx.js';

export const ACCEPTED_FILES = [
  '.pdf', 'application/pdf',
  '.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
].join(',');

export function fileKind(name) {
  const ext = String(name).split('.').pop().toLowerCase();
  if (['pdf', 'docx', 'pptx'].includes(ext)) return ext;
  if (ext === 'doc' || ext === 'ppt') throw new Error(`Les anciens fichiers .${ext} ne peuvent pas être lus. Enregistre-le au format .${ext}x depuis Word ou PowerPoint, puis importe-le à nouveau.`);
  throw new Error(`Le format .${ext} n'est pas pris en charge. Formats acceptés : PDF, Word (.docx), PowerPoint (.pptx).`);
}

/** Lit un fichier et renvoie { kind, segments:[{loc, lines:[{text, kind}]}], pageCount }. */
export async function extractFile(file, onProgress) {
  const kind = fileKind(file.name);
  const data = await file.arrayBuffer();
  if (!data.byteLength) throw new Error('Le fichier est vide.');
  const res = kind === 'pdf' ? await extractPdf(data, onProgress)
    : kind === 'docx' ? await extractDocx(data)
    : await extractPptx(data, onProgress);
  return { kind, ...res };
}

export function titleFromFileName(name) {
  return name.replace(/\.(pdf|docx|pptx)$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
}
