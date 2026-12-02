// Extraction d'un Word (.docx) avec mammoth : titres, paragraphes, listes, tableaux.
// Le document est découpé en parties, une par titre (pour citer « Partie … »).
import { cleanLines, upperRatio, countWords, BULLET_RE } from '../analyze/text.js';

export async function extractDocx(data) {
  const mammoth = (await import('mammoth')).default;
  let html;
  try {
    ({ value: html } = await mammoth.convertToHtml({ arrayBuffer: data }));
  } catch (e) {
    console.error(e);
    throw new Error('Ce fichier Word est endommagé ou illisible.');
  }
  return { segments: htmlToSegments(html) };
}

export function htmlToSegments(html) {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  const segments = [];
  let tableId = 0;
  let cur = { loc: 'Début du document', lines: [] };
  const push = (text, kind) => cur.lines.push({ text, kind });
  const newSection = (title) => {
    if (cur.lines.length) segments.push(cur);
    const short = title.length > 60 ? `${title.slice(0, 57)}…` : title;
    cur = { loc: `Partie « ${short} »`, lines: [] };
  };

  const walk = (node) => {
    for (const el of node.children) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        for (const li of el.children) {
          const own = [...li.childNodes].filter((n) => !['UL', 'OL'].includes(n.nodeName)).map((n) => n.textContent).join('').trim();
          if (own) push(`- ${own}`, 'bullet');
          walk(li);
        }
      } else if (tag === 'table') {
        tableId += 1;
        for (const tr of el.querySelectorAll('tr')) {
          const cells = [...tr.children].map((td) => td.textContent.replace(/\s+/g, ' ').trim());
          if (cells.some(Boolean)) cur.lines.push({ text: cells.filter(Boolean).join(' | '), kind: 'row', cells, table: `w${tableId}`, noJoin: true });
        }
      } else if (/^h[1-6]$/.test(tag)) {
        const text = el.textContent.trim();
        if (text) { newSection(text); cur.lines.push({ text, kind: 'heading', level: Number(tag[1]) }); }
      } else if (tag === 'p') {
        const text = el.textContent.trim();
        if (!text) continue;
        // Paragraphe court entièrement en gras = titre.
        const strong = el.querySelector('strong');
        const isBoldTitle = strong && strong.textContent.trim() === text && text.split(/\s+/).length <= 12 && !/[.;]$/.test(text);
        // Paragraphe court entièrement en MAJUSCULES (« II. ASCARIDIOSE ») = titre aussi.
        const isUpperTitle = upperRatio(text) >= 0.75 && countWords(text) >= 1 && countWords(text) <= 12 && !/[.;]$/.test(text) && !BULLET_RE.test(text) && text.replace(/[^\p{L}]/gu, '').length >= 4;
        if (isBoldTitle || isUpperTitle) { newSection(text); push(text, 'heading'); } else push(text, 'para');
      } else {
        walk(el);
      }
    }
  };
  walk(doc.body);
  if (cur.lines.length) segments.push(cur);
  return segments.map((s) => ({ ...s, lines: cleanLines(s.lines) }));
}
