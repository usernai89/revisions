// Outils texte partagés.

/** Puces reconnues : -, •, *, ▪, ◦, ►, →, ✓, puces Wingdings des PDF, 1., 1), a) … */
export const BULLET_RE = /^\s*(?:[-–•*▪◦●○►▸→✓■□➢➤✔]|\d{1,2}[.)°]|[a-hA-H][).])\s*(?=\S)/;

export const countWords = (t) => (String(t).match(/\S+/g) || []).length;

/** minuscules, sans accents, sans ponctuation — pour comparer des textes. */
export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function splitSentences(line) {
  const parts = line.split(/(?<=[.!?…])\s+(?=[A-ZÀÂÉÈÊÎÔÙÛÇ0-9«"(])/);
  const out = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (prev && /\b(?:ex|cf|Dr|Pr|etc|env|vs|fig|p|vol|n°|M|Mme|sp|spp|var|subsp)\.$/i.test(prev)) out[out.length - 1] = `${prev} ${part}`;
    else if (part.trim()) out.push(part.trim());
  }
  return out;
}

export function looksLikeTitle(line) {
  const w = countWords(line);
  return w > 0 && w <= 10 && !/[.,;!?]$/.test(line) && !BULLET_RE.test(line) && /[A-Za-zÀ-ÿ]/.test(line);
}

export function escapeHtml(str) {
  return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function withoutArticle(term) {
  const bare = term.replace(/^(?:(?:les|le|la|une|un|des)\s+|l['’]\s*)/i, '');
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

export function maskTerm(text, term) {
  const variants = [term, withoutArticle(term)].filter((v) => v.length > 2).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return variants.length ? text.replace(new RegExp(variants.join('|'), 'gi'), '…') : text;
}

/** Retire la puce d'une ligne. */
export const stripBullet = (l) => l.replace(BULLET_RE, '').trim();

/**
 * Nettoie une liste de lignes { text, kind } d'un même passage :
 * espaces, lignes coupées au milieu d'une phrase (PDF), numéros de page isolés.
 */
export function cleanLines(lines) {
  const out = [];
  for (const raw of lines) {
    const text = String(raw.text ?? '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').trim();
    if (!text || /^\d{1,3}$/.test(text) || /^page \d+( \/ \d+| sur \d+)?$/i.test(text)) continue;
    let kind = raw.kind || 'para';
    if (kind === 'para' && BULLET_RE.test(text)) kind = 'bullet';
    const prev = out[out.length - 1];
    const canJoin = prev && kind === 'para' && prev.kind !== 'heading' && !raw.noJoin &&
      /^[a-zàâäéèêëîïôöùûüç(,;]/.test(text) && !/[.!?:;]$/.test(prev.text);
    if (canJoin) prev.text = prev.text.endsWith('-') ? prev.text.slice(0, -1) + text : `${prev.text} ${text}`;
    else out.push({ text, kind });
  }
  return out;
}
