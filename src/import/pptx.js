// Extraction d'un PowerPoint (.pptx) diapositive par diapositive (+ notes du présentateur).
import { cleanLines, upperRatio, countWords } from '../analyze/text.js';

let tableCount = 0;

const tags = (el, name) => [...el.getElementsByTagName(name)];
const slideNumber = (p) => Number(p.match(/slide(\d+)\.xml$/)[1]);

export async function extractPptx(data, onProgress = () => {}) {
  const JSZip = (await import('jszip')).default;
  let zip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error('Ce fichier PowerPoint est endommagé ou illisible.');
  }
  // Ordre réel des diapositives (presentation.xml), sinon ordre des numéros.
  let paths = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a, b) => slideNumber(a) - slideNumber(b));
  try {
    const pres = await zip.file('ppt/presentation.xml')?.async('string');
    const rels = await zip.file('ppt/_rels/presentation.xml.rels')?.async('string');
    if (pres && rels) {
      const relDoc = new DOMParser().parseFromString(rels, 'application/xml');
      const map = new Map(tags(relDoc, 'Relationship').map((r) => [r.getAttribute('Id'), `ppt/${r.getAttribute('Target').replace(/^\/?ppt\//, '')}`]));
      const ids = tags(new DOMParser().parseFromString(pres, 'application/xml'), 'p:sldId').map((s) => s.getAttribute('r:id'));
      const ordered = ids.map((id) => map.get(id)).filter((p) => p && zip.file(p));
      if (ordered.length) paths = ordered;
    }
  } catch { /* ordre par défaut */ }

  const segments = [];
  for (let i = 0; i < paths.length; i++) {
    onProgress(i + 1, paths.length);
    const n = slideNumber(paths[i]);
    const lines = slideToLines(await zip.file(paths[i]).async('string'));
    const notes = zip.file(`ppt/notesSlides/notesSlide${n}.xml`);
    if (notes) lines.push(...notesToLines(await notes.async('string')));
    segments.push({ loc: `Diapositive ${i + 1}`, lines: cleanLines(lines) });
  }
  return { segments: segments.filter((s) => s.lines.length), pageCount: paths.length };
}

const paragraphText = (p) => tags(p, 'a:t').map((t) => t.textContent).join('').trim();

export function slideToLines(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const title = [];
  const body = [];
  for (const shape of [...tags(doc, 'p:sp'), ...tags(doc, 'p:graphicFrame')]) {
    const ph = tags(shape, 'p:ph')[0];
    const phType = ph?.getAttribute('type') ?? (ph ? 'body' : null);
    if (['sldNum', 'dt', 'ftr', 'hdr'].includes(phType)) continue;
    const isTitle = phType === 'title' || phType === 'ctrTitle';
    if (shape.tagName === 'p:graphicFrame') {
      tableCount += 1;
      for (const tr of tags(shape, 'a:tr')) {
        const cells = tags(tr, 'a:tc').map((tc) => tags(tc, 'a:p').map(paragraphText).join(' ').replace(/\s+/g, ' ').trim());
        if (cells.some(Boolean)) body.push({ text: cells.filter(Boolean).join(' | '), kind: 'row', cells, table: `p${tableCount}`, noJoin: true });
      }
      continue;
    }
    for (const p of tags(shape, 'a:p')) {
      const text = paragraphText(p);
      if (!text) continue;
      if (isTitle) { title.push(text); continue; }
      const noBullet = tags(p, 'a:buNone').length > 0;
      const hasBullet = tags(p, 'a:buChar').length > 0 || tags(p, 'a:buAutoNum').length > 0;
      const bullet = hasBullet || ((phType === 'body' || phType === 'obj') && !noBullet);
      // Ligne courte en MAJUSCULES dans le corps (« SIGNES FONCTIONNELS : ») = sous-titre.
      if (upperRatio(text) >= 0.75 && countWords(text) >= 2 && countWords(text) <= 10 && !/[.;]$/.test(text)) {
        body.push({ text, kind: 'heading', level: 2, noJoin: true });
        continue;
      }
      body.push({ text: bullet ? `- ${text}` : text, kind: bullet ? 'bullet' : 'para', noJoin: true });
    }
  }
  const lines = [];
  if (title.length) lines.push({ text: title.join(' '), kind: 'heading' });
  return lines.concat(body);
}

function notesToLines(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const out = [];
  for (const shape of tags(doc, 'p:sp')) {
    if (tags(shape, 'p:ph')[0]?.getAttribute('type') !== 'body') continue;
    for (const p of tags(shape, 'a:p')) {
      const t = paragraphText(p);
      if (t) out.push({ text: t, kind: 'para' });
    }
  }
  return out;
}
