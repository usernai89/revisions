// Analyse d'un cours extrait : lisibilité, titre, matière, objectifs, notions.
// Rien n'est inventé : tout provient des lignes du document.
import { SUBJECTS } from '../core/subjects.js';
import { BULLET_RE, countWords, normalize, stripBullet, looksLikeTitle, sentenceCase } from './text.js';
import { titleFromFileName } from '../import/index.js';

/** Aplati les passages en blocs { text, kind, loc, seg, idx }. */
export function toBlocks(segments) {
  const blocks = [];
  segments.forEach((s, seg) => s.lines.forEach((l, idx) => blocks.push({ ...l, loc: s.loc, seg, idx })));
  return blocks;
}

/** Le texte est-il exploitable ? (PDF scanné, fichier vide, caractères illisibles…) */
export function readability(segments) {
  const text = segments.flatMap((s) => s.lines.map((l) => l.text)).join(' ');
  const letters = (text.match(/[A-Za-zÀ-ÿ]/g) || []).length;
  const words = countWords(text);
  const realWords = (text.match(/[A-Za-zÀ-ÿ]{3,}/g) || []).length;
  if (words < 40 || letters < 200) {
    return { ok: false, reason: 'Le document ne contient presque pas de texte lisible (il s’agit peut-être d’un document scanné ou composé d’images). Aucun exercice n’a été fabriqué.' };
  }
  if (letters / text.length < 0.5 || realWords / words < 0.4) {
    return { ok: false, reason: 'Le texte extrait est illisible (caractères corrompus ou police non standard). Aucun exercice n’a été fabriqué pour éviter des erreurs.' };
  }
  return { ok: true, words };
}

const TITLE_NOISE = /universit|facult|ann[ée]e (universitaire|acad)|licence|semestre|^l\s?3\b|^s\s?5\b|^pr\.?\s|^dr\.?\s|professeur|docteur|d[ée]partement|^ufr\b|^cours\s*n?°?\s*\d*$|^plan$|^sommaire$|^objectifs?/i;

export function detectTitle(segments, fileName) {
  const first = segments.slice(0, 2).flatMap((s) => s.lines).slice(0, 12);
  const candidates = first.filter((l) => {
    const w = countWords(l.text);
    return w >= 2 && w <= 18 && !TITLE_NOISE.test(l.text.trim()) && !BULLET_RE.test(l.text) && /[A-Za-zÀ-ÿ]{3}/.test(l.text);
  });
  const heading = candidates.find((l) => l.kind === 'heading');
  const pick = heading || candidates.find((l) => looksLikeTitle(l.text));
  if (pick) return { title: sentenceCase(pick.text.replace(/\s*:$/, '').trim()), from: 'document' };
  return { title: titleFromFileName(fileName), from: 'fichier' };
}

/**
 * Matière (et sous-matière) la plus probable, d'après des mots-clés présents dans le texte.
 * Renvoie { id, subtopic, confidence: 'sure'|'incertaine'|'aucune', scores }.
 */
export function detectSubject(segments, title = '') {
  const text = ` ${normalize(`${title} ${title} ${segments.flatMap((s) => s.lines.map((l) => l.text)).join(' ')}`)} `;
  const normTitle = normalize(title);
  const scoreOf = (keywords, name) => {
    let score = 0;
    for (const k of keywords) score += Math.min(8, (text.match(new RegExp(`\\b${normalize(k)}s?\\b`, 'g')) || []).length);
    if (name && normTitle.includes(normalize(name).split(' ')[0])) score += 10;
    return score;
  };
  // Une « unité » = une sous-matière, ou la matière elle-même quand elle a ses propres mots-clés
  // (la sémiologie a des mots-clés généraux en plus de ceux de « Cardiovasculaire »).
  const units = SUBJECTS.flatMap((s) => [
    ...(s.keywords ? [{ id: s.id, subtopic: null, score: scoreOf(s.keywords, s.short) }] : []),
    ...s.subtopics.map((t) => ({ id: s.id, subtopic: t.name, score: scoreOf(t.keywords, t.name) })),
  ]).sort((a, b) => b.score - a.score);
  const scores = SUBJECTS.map((s) => ({ id: s.id, score: units.filter((u) => u.id === s.id).reduce((n, u) => n + u.score, 0) }))
    .sort((a, b) => b.score - a.score);
  const [a] = units;
  const rival = units.find((u) => u.id !== a.id) ?? { score: 0 };
  let confidence = 'aucune';
  if (a.score >= 4 && a.score >= rival.score * 1.8) confidence = 'sure';
  else if (a.score >= 2) confidence = 'incertaine';
  // Sous-matière proposée seulement si elle se distingue des autres sous-matières de la même matière.
  const [best, second = { score: 0 }] = units.filter((u) => u.id === a.id && u.subtopic);
  const subtopic = best && best.score >= 3 && best.score >= second.score * 1.5 ? best.subtopic : null;
  return { id: a.score ? a.id : null, subtopic, confidence, scores };
}

const OBJ_HEAD = /^(?:les\s+)?objectifs?(?:\s+(?:p[ée]dagogiques?|sp[ée]cifiques?|g[ée]n[ée]raux|g[ée]n[ée]ral|du cours|de la le[çc]on|d['’]apprentissage|d['’]enseignement|interm[ée]diaires?))*\s*:?\s*$/i;
const OBJ_INTRO = /(?:à|a) la fin de (?:ce|cet|cette) (?:cours|enseignement|chapitre|le[çc]on)|l['’][ée]tudiant(?:e)? (?:doit|devra) [êe]tre capable|vous (?:devez|devrez) [êe]tre capables?|[êe]tre capable de\s*:?$/i;
const OBJ_INLINE = /^objectifs?\s*(?:g[ée]n[ée]ral|sp[ée]cifiques?|p[ée]dagogiques?|n°\s*\d+|\d+)?\s*[:.\-–]\s*(.{8,})$/i;
const INFINITIVE = /^(?:d['’]\s*|de\s+)?([A-Za-zÀ-ÿ]+(?:er|ir|re|oir))\b/;

export function isInfinitiveStart(text) {
  const m = stripBullet(text).match(INFINITIVE);
  return !!m && !/^(?:entre|contre|outre|notre|votre|autre|leur|pour|sur|par|plusieurs|premier|dernier|chair|hier|fer|air|soir|loir|cancer|ulcer)$/i.test(m[1]);
}

/** Objectifs pédagogiques présents dans le document. */
export function extractObjectives(blocks) {
  const out = [];
  const seen = new Set();
  const add = (text, b) => {
    const t = stripBullet(text).replace(/^(?:d['’]\s*|de\s+)/i, '').replace(/\s*[;.]$/, '').trim();
    const t2 = t.charAt(0).toUpperCase() + t.slice(1);
    const key = normalize(t2);
    if (countWords(t2) < 2 || seen.has(key)) return;
    seen.add(key);
    out.push({ text: t2, loc: b.loc, idx: out.length });
  };
  const used = new Set();
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const inline = b.text.match(OBJ_INLINE);
    if (inline) { add(inline[1], b); used.add(i); continue; }
    const stripped = stripBullet(b.text);
    if (OBJ_HEAD.test(stripped) || OBJ_INTRO.test(stripped)) {
      used.add(i);
      let j = i + 1;
      // Une phrase d'introduction peut suivre le titre « Objectifs ».
      if (blocks[j] && OBJ_INTRO.test(blocks[j].text)) { used.add(j); j++; }
      let taken = 0;
      while (j < blocks.length && taken < 25) {
        const n = blocks[j];
        const bullet = BULLET_RE.test(n.text) || n.kind === 'bullet';
        if (bullet || isInfinitiveStart(n.text)) {
          if (OBJ_HEAD.test(stripBullet(n.text))) break;
          add(n.text, n); used.add(j); taken++; j++;
        } else break;
      }
    }
  }
  return { objectives: out, usedIdx: used };
}

/** Notions importantes : titres du cours + termes définis. */
export function extractNotions(blocks, definitions = []) {
  const notions = [];
  const seen = new Set();
  const add = (text, loc) => {
    const key = normalize(text);
    if (!key || seen.has(key) || countWords(text) > 12) return;
    seen.add(key);
    notions.push({ text, loc });
  };
  blocks.filter((b) => b.kind === 'heading' && !OBJ_HEAD.test(b.text) && !TITLE_NOISE.test(b.text)).forEach((b) => add(b.text.replace(/\s*:$/, ''), b.loc));
  definitions.forEach((d) => add(d.term, d.loc));
  return notions.slice(0, 80);
}

export { OBJ_HEAD };
