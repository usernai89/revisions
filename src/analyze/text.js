// Outils texte partagés.

/** Puces reconnues : -, •, *, ▪, ◦, ►, →, ✓, Ø, puces Wingdings des PDF, 1., 1), a) … */
export const BULLET_RE = /^\s*(?:[-–—•*▪◦●○►▸→✓■□➢➤✔❖◆◇Ø\uf0b7\uf0a7\uf0d8\uf076\uf0fc\uf0e0\uf06e\uf0a8]|\d{1,2}[.)°]|[a-hA-H]\))\s*(?=\S)/;

/** Lignes parasites : numéros de page, « Page 2/5 », « 3 / 12 »… */
export const NOISE_RE = /^(?:page\s*\d+(?:\s*(?:\/|sur|of)\s*\d+)?|\d{1,3}\s*(?:\/|sur)\s*\d{1,3}|\d{1,3}|-\s*\d{1,3}\s*-)$/i;

/**
 * Numérotation d'un titre : « I. Définition » (niveau 1), « 1. Signes » / « 1.2 … » (niveau 2+),
 * « a) … » (niveau 3). Renvoie { level, title, num } ; level = null si pas de numérotation.
 */
export function headingInfo(text) {
  const t = String(text ?? '').trim();
  let m = t.match(/^([IVXL]{1,6})\s*[.)\-–—]\s*(\p{Lu}.*)$/u); // « V. cholerae » n'est pas un titre numéroté
  if (m) return { level: 1, title: m[2].trim(), num: m[1] };
  m = t.match(/^(\d{1,2}(?:\.\d{1,2}){1,3})\.?\s*[)\-–—]?\s+(\S.*)$/);
  if (m) return { level: Math.min(4, 1 + m[1].split('.').length), title: m[2].trim(), num: m[1] };
  m = t.match(/^(\d{1,2})\s*[.)\-–—°]\s*(\S.*)$/);
  if (m) return { level: 2, title: m[2].trim(), num: m[1] };
  m = t.match(/^([a-hA-H])\s*[.)\-–—]\s+(\S.*)$/);
  if (m && !/^[A-H]\.\s+[a-zà-ÿ]/.test(t)) return { level: 3, title: m[2].trim(), num: m[1] };
  return { level: null, title: t, num: null };
}

/** Part de lettres majuscules d'un texte (0 → 1). */
export function upperRatio(text) {
  const letters = String(text).match(/\p{L}/gu) || [];
  if (!letters.length) return 0;
  return letters.filter((ch) => ch !== ch.toLowerCase() && ch === ch.toUpperCase()).length / letters.length;
}

// Petits mots courants : en majuscules ils ne sont PAS des sigles (contrairement à HTA, VIH, ECG, ORL…).
const COMMON_SHORT = new Set(('de des du la le les et en au aux par pour sur dans un une avec sans ou chez vers sous son sa ses leur plus tres très cas type dose sang foie peau rein reins oeil œil main pied age âge vie acte but due dues ce ces qui que est sont ont lors dont mode voie role rôle os nez cou dos bras gaz eau sel sels fer iode zinc gene gène gras fin bas haut long vrai faux tout tous bon mal non oui pas peu mot taux test cure prix dans elle il ils elles nous vous leurs mes tes nos vos quel quels quoi tels tel lui eux fois trop tant puis car donc mais ni soit voir lieu jour nuit an ans mois semaine heure suite note notes plan rappel aigu aigue aiguë chef zone zones axe axes aire voie voies rôles poids lait miel riz blé mil feu air l d j m n s t c qu lorsqu jusqu puisqu quoiqu').split(' '));

/** « SIGNES CLINIQUES DE L'HTA » → « Signes cliniques de l'HTA » (les sigles restent en majuscules). */
export function sentenceCase(text) {
  const t = String(text ?? '').trim();
  if ((t.match(/\p{L}/gu) || []).length < 4 || upperRatio(t) < 0.7) return t;
  let first = true;
  return t.split(/(\s+|['’\-–—/(),:;.])/).map((w) => {
    if (!/\p{L}/u.test(w)) return w;
    if (/\p{Ll}/u.test(w) && /\p{Lu}/u.test(w.slice(1))) return w; // IgE, pH, HbA1c : écriture d'origine
    const acronym = w.length <= 4 && /^\p{Lu}+$/u.test(w) && !COMMON_SHORT.has(w.toLowerCase());
    let out = acronym ? w : w.toLowerCase();
    if (first) { out = out.charAt(0).toUpperCase() + out.slice(1); first = false; }
    return out;
  }).join('');
}

/** Titre propre : sans numérotation, sans « : » final, en minuscules si tout était en majuscules. */
export function cleanTitle(text) {
  const { title } = headingInfo(stripBullet(String(text ?? '')));
  return sentenceCase(title.replace(/\s*[:：]\s*$/, '').replace(/\s+/g, ' ').trim());
}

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
  const variants = [term, withoutArticle(term)].filter((v) => v.length > 2).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return variants.length ? text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${variants.join('|')})(?![\\p{L}\\p{N}])`, 'giu'), '…') : text;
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
    if (!text || NOISE_RE.test(text)) continue;
    let kind = raw.kind || 'para';
    if (kind === 'para' && BULLET_RE.test(text)) kind = 'bullet';
    const prev = out[out.length - 1];
    const canJoin = prev && kind === 'para' && prev.kind !== 'heading' && !raw.noJoin &&
      /^[a-zàâäéèêëîïôöùûüç(,;]/.test(text) && !/[.!?:;]$/.test(prev.text);
    if (canJoin) prev.text = prev.text.endsWith('-') ? prev.text.slice(0, -1) + text : `${prev.text} ${text}`;
    else {
      const { noJoin, ...extra } = raw;
      out.push({ ...extra, text, kind });
    }
  }
  return out;
}
