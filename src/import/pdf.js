// Extraction d'un PDF page par page (pdf.js), avec repérage des titres par la taille de police.
import { cleanLines, upperRatio, countWords, headingInfo, BULLET_RE } from '../analyze/text.js';

async function loadPdfjs() {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs;
}

/** pdfjsLib peut être fourni (tests automatiques) ; sinon pdf.js est chargé à la demande. */
export async function extractPdf(data, onProgress = () => {}, pdfjsLib = null) {
  const pdfjs = pdfjsLib || (await loadPdfjs());

  let pdf;
  try {
    pdf = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  } catch (e) {
    if (e?.name === 'PasswordException') throw new Error('Ce PDF est protégé par un mot de passe : impossible de le lire.');
    throw new Error('Ce fichier PDF est endommagé ou illisible.');
  }

  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    onProgress(n, pdf.numPages);
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    pages.push(itemsToLines(content.items));
  }

  // Taille de police la plus fréquente = texte normal ; nettement plus grand = titre.
  const sizes = pages.flat().flatMap((l) => Array(Math.max(1, l.text.length)).fill(Math.round(l.size)));
  const body = mode(sizes) || 10;

  // En-têtes / pieds de page répétés sur plus de la moitié des pages : on les retire.
  const counts = new Map();
  pages.forEach((lines) => new Set(lines.map((l) => l.text.trim())).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1)));
  const repeated = pdf.numPages >= 4 ? new Set([...counts].filter(([t, c]) => c > pdf.numPages / 2 && t.length < 90).map(([t]) => t)) : new Set();

  // Niveaux des titres : la plus grande taille de police = niveau 1, la suivante = niveau 2…
  const headingSizes = [...new Set(pages.flat().filter((l) => l.size >= body * 1.18).map((l) => Math.round(l.size)))].sort((a, b) => b - a);
  const isHeading = (l) => {
    const t = l.text.trim();
    const words = countWords(t);
    if (words > 16 || /[.;,]$/.test(t)) return false;
    if (l.size >= body * 1.18) return true;
    if (BULLET_RE.test(t) && !headingInfo(t).level) return false;
    // Titres en MAJUSCULES ou numérotés en chiffres romains (« II. SIGNES CLINIQUES »), même à taille normale.
    return (upperRatio(t) >= 0.75 && words >= 2 && t.replace(/[^\p{L}]/gu, '').length >= 6) || (headingInfo(t).level === 1 && words <= 12);
  };
  const segments = pages.map((lines, i) => ({
    loc: `Page ${i + 1}`,
    lines: cleanLines(lines
      .filter((l) => !repeated.has(l.text.trim()))
      .map((l) => (isHeading(l)
        ? { text: l.text, kind: 'heading', level: l.size >= body * 1.18 ? Math.min(3, headingSizes.indexOf(Math.round(l.size)) + 1) : undefined }
        : { text: l.text, kind: 'para' }))),
  }));
  return { segments, pageCount: pdf.numPages };
}

function mode(arr) {
  const m = new Map();
  let best = null; let n = 0;
  for (const v of arr) {
    const c = (m.get(v) || 0) + 1; m.set(v, c);
    if (c > n) { n = c; best = v; }
  }
  return best;
}

/** Regroupe les morceaux de texte de pdf.js en lignes (même hauteur sur la page). */
function itemsToLines(items) {
  const lines = [];
  let cur = null;
  for (const it of items) {
    if (!('str' in it)) continue;
    const y = it.transform[5];
    const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 0;
    if (!cur || Math.abs(y - cur.y) > Math.max(2, size * 0.4)) {
      if (cur && cur.text.trim()) lines.push(cur);
      cur = { y, text: '', size: 0 };
    }
    cur.text += it.str;
    if (it.str.trim()) cur.size = Math.max(cur.size, size);
    if (it.hasEOL) {
      if (cur.text.trim()) lines.push(cur);
      cur = null;
    }
  }
  if (cur && cur.text.trim()) lines.push(cur);
  return lines;
}
