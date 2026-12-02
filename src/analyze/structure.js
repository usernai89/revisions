// Structure d'un cours : titres et niveaux, parties, contexte de chaque ligne, tableaux, lignes parasites.
// C'est sur cette structure que les questions sont construites (generate.js).
import { BULLET_RE, headingInfo, cleanTitle, countWords, normalize, upperRatio } from './text.js';

/** Titres « génériques » : ils ne disent pas DE QUOI on parle (on cherche alors le contexte au-dessus). */
const GENERIC_TITLES = new Set([
  'introduction', 'generalites', 'generalite', 'definition', 'definitions', 'plan', 'sommaire', 'objectif', 'objectifs',
  'objectifs pedagogiques', 'objectifs specifiques', 'objectif general', 'objectifs generaux', 'objectifs d apprentissage',
  'conclusion', 'conclusions', 'rappel', 'rappels', 'historique', 'bibliographie', 'references', 'reference', 'suite',
  'resume', 'a retenir', 'points essentiels', 'points cles', 'cas clinique', 'cas cliniques', 'exercice', 'exercices',
  'questions', 'annexe', 'annexes', 'tableau', 'tableau recapitulatif', 'recapitulatif', 'synthese', 'notes', 'remerciements',
  'interet', 'interets', 'interet de la question', 'epidemiologie', 'clinique', 'etude clinique', 'diagnostic', 'traitement',
  'evolution', 'complications', 'pronostic', 'prise en charge', 'conduite a tenir', 'physiopathologie', 'etiologies',
  'classification', 'biologie', 'paraclinique', 'examens complementaires', 'prevention', 'prophylaxie',
]);
/** Titres à ignorer complètement pour les questions (pas de contenu de cours). */
const SKIP_TITLES = new Set([
  'plan', 'sommaire', 'objectif', 'objectifs', 'objectifs pedagogiques', 'objectifs specifiques', 'objectif general',
  'objectifs generaux', 'objectifs d apprentissage', 'bibliographie', 'references', 'reference', 'remerciements', 'annexe', 'annexes',
  'questions', 'exercice', 'exercices', 'introduction', 'conclusion', 'conclusions', 'interet', 'interets', 'interet de la question',
]);

/**
 * « Attributs » : rubriques qui ne veulent rien dire sans leur sujet (« Indications : … » de QUEL médicament ?).
 * qcm = valeur propre à chaque sujet : on peut s'en servir comme mauvaise réponse pour un autre sujet sans risque.
 */
const ATTRIBUTES = [
  ['agent pathogene', true], ['agents pathogenes', true], ['agent causal', true], ['agents causals', true], ['agent responsable', true],
  ['germe', true], ['germes', true], ['vecteur', true], ['vecteurs', true], ['hote definitif', true], ['hote intermediaire', true],
  ['hotes', true], ['hote', true], ['reservoir', true], ['reservoirs', true], ['mode de contamination', true],
  ['modes de contamination', true], ['mode de transmission', true], ['modes de transmission', true], ['transmission', true],
  ['contamination', true], ['localisation', true], ['habitat', true], ['classe', true], ['classe therapeutique', true],
  ['famille', true], ['famille chimique', true], ['famille botanique', true], ['mecanisme d action', true], ['mode d action', true],
  ['mecanismes d action', true], ['nom latin', true], ['nom scientifique', true], ['partie utilisee', true],
  ['parties utilisees', true], ['origine', true], ['incubation', true], ['periode d incubation', true], ['duree d incubation', true],
  ['repartition geographique', false], ['epidemiologie', false], ['cycle', false], ['cycle evolutif', false], ['cycle parasitaire', false],
  ['morphologie', false], ['description', false], ['caracteres', false], ['caracteristiques', false], ['diagnostic', false],
  ['diagnostic positif', false], ['diagnostic differentiel', false], ['diagnostic biologique', false], ['diagnostic parasitologique', false],
  ['traitement', false], ['traitements', false], ['traitement curatif', false], ['prophylaxie', false], ['prevention', false],
  ['evolution', false], ['pronostic', false], ['complications', false], ['complication', false], ['signes', false],
  ['signes cliniques', false], ['signes fonctionnels', false], ['signes physiques', false], ['signes generaux', false],
  ['signes biologiques', false], ['signes paracliniques', false], ['symptomes', false], ['clinique', false],
  ['examens complementaires', false], ['biologie', false], ['imagerie', false], ['etiologies', false], ['etiologie', false],
  ['causes', false], ['facteurs de risque', false], ['facteurs favorisants', false], ['physiopathologie', false], ['mecanisme', false],
  ['mecanismes', false], ['indication', false], ['indications', false], ['contre indication', false], ['contre indications', false],
  ['effets indesirables', false], ['effet indesirable', false], ['effets secondaires', false], ['toxicite', false], ['posologie', false],
  ['posologies', false], ['dose', false], ['doses', false], ['voie d administration', false], ['voies d administration', false],
  ['pharmacocinetique', false], ['pharmacodynamie', false], ['interactions', false], ['interactions medicamenteuses', false],
  ['precautions', false], ['precautions d emploi', false], ['presentation', false], ['presentations', false], ['spectre', false],
  ['spectre d activite', false], ['surdosage', false], ['antidote', false], ['composition', false], ['principes actifs', false],
  ['principe actif', false], ['drogue', false], ['usage', false], ['usages', false], ['utilisation', false], ['utilisations', false],
  ['proprietes', false], ['proprietes pharmacologiques', false], ['nom commun', false], ['nom vernaculaire', false], ['structure', false],
  ['role', false], ['roles', false], ['fonction', false], ['fonctions', false], ['definition', false], ['classification', false],
  ['formes cliniques', false], ['terrain', false], ['frequence', false], ['prevalence', false], ['incidence', false],
].sort((a, b) => b[0].length - a[0].length);

/** Rubrique d'une ligne « Rubrique : valeur » ; exact = la rubrique seule (sans « des aminosides »…). */
export function attributeOf(text) {
  const n = normalize(cleanTitle(text));
  for (const [key, qcm] of ATTRIBUTES) {
    if (n === key) return { key, qcm, exact: true };
    if (n.startsWith(`${key} `)) return { key, qcm, exact: false, rest: n.slice(key.length + 1) };
  }
  return null;
}

export const isGenericTitle = (title) => {
  const n = normalize(title);
  return GENERIC_TITLES.has(n) || attributeOf(title)?.exact === true;
};
export const isSkippedTitle = (title) => SKIP_TITLES.has(normalize(title));

// Lignes de la page de titre (université, faculté, professeur, année) : jamais utilisées pour des questions.
const TITLE_PAGE_NOISE = /universit|facult[ée]|ann[ée]e (?:universitaire|acad)|^pr\.?\s|^dr\.?\s|professeur|docteur|d[ée]partement|^ufr\b|^service\b|^chu\b|^fmpo?\b|licence\s*\d|semestre\s*\d|^l\s?\d\b|^s\s?\d\b|^\d{4}\s*[-–/]\s*\d{4}$/i;

/** Sujet du cours tiré de son titre : « Sémiologie de l'insuffisance cardiaque » → « l'insuffisance cardiaque ». */
export function courseTopic(title) {
  const t = cleanTitle(title)
    .replace(/^(?:cours|chapitre|le[çc]on|module|ue|td|tp)\s*(?:n°\s*)?\d*\s*[:\-–—.]?\s*/i, '')
    .replace(/^(?:la\s+)?(?:s[ée]miologie|pharmacologie|physiopathologie|g[ée]n[ée]ralit[ée]s(?:\s+sur)?|[ée]tude|introduction(?:\s+[àa])?|notions?(?:\s+sur)?)\s+(de\s+la\s+|de\s+l['’]|du\s+|des\s+|de\s+|d['’])?/i,
      (_, prep = '') => ({ 'de la ': 'la ', "de l'": "l'", 'de l’': 'l’', 'du ': 'le ', 'des ': 'les ' }[prep.toLowerCase()] ?? ''))
    .trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

/**
 * Enrichit les blocs du cours :
 *  - noise   : ligne parasite (page de titre) ;
 *  - kind 'heading' + level pour les titres (y compris les sous-titres numérotés « 1. Bêta-lactamines ») ;
 *  - title   : titre propre (sans numérotation, en minuscules si tout en majuscules) ;
 *  - context : de quoi parle la ligne (titre précis le plus proche, sinon le sujet du cours).
 */
export function analyzeStructure(blocks, courseTitle = '') {
  const topic = courseTopic(courseTitle);
  const firstSeg = blocks.length ? blocks[0].seg : 0;
  for (const b of blocks) {
    if (b.seg === firstSeg && TITLE_PAGE_NOISE.test(b.text.trim())) b.noise = true;
    if (courseTitle && normalize(b.text) === normalize(courseTitle)) b.isCourseTitle = true;
  }
  // Sous-titres numérotés dans le corps : « 1. Bêta-lactamines » suivi de son contenu (et non d'un autre « 2. … »).
  const SYMBOL_BULLET = /^\s*[-–—•*▪◦●○►▸→✓■□➢➤✔❖◆◇Ø\uf0b7\uf0a7\uf0d8\uf076\uf0fc\uf0e0\uf06e\uf0a8]\s*/;
  const bare = (t) => String(t).replace(SYMBOL_BULLET, '');
  const numLevel = (b) => (b && b.kind !== 'heading' ? headingInfo(bare(b.text)).level : null);
  blocks.forEach((b, i) => {
    if (b.kind === 'heading' || b.kind === 'row' || b.noise) return;
    const hi = headingInfo(bare(b.text));
    if (!hi.level || countWords(hi.title) > 8 || /[.;,:]$/.test(hi.title)) return;
    if (numLevel(blocks[i + 1]) === hi.level || numLevel(blocks[i - 1]) === hi.level) return; // c'est une liste numérotée
    if (!blocks[i + 1] || blocks[i + 1].kind === 'heading') return; // rien dessous
    b.kind = 'heading';
    b.text = bare(b.text);
    b.level = hi.level;
    b.promoted = true;
  });
  // Niveaux et titres propres
  for (const b of blocks) {
    if (b.kind !== 'heading') continue;
    const hi = headingInfo(b.text);
    b.level = hi.level ?? b.level ?? 1;
    b.title = cleanTitle(b.text);
  }
  // Contexte : pile des titres ouverts.
  const stack = [];
  for (const b of blocks) {
    if (b.kind === 'heading' && !b.noise && !b.isCourseTitle) {
      while (stack.length && stack[stack.length - 1].level >= b.level) stack.pop();
      stack.push({ level: b.level, title: b.title, generic: isGenericTitle(b.title) || isSkippedTitle(b.title) });
      b.parents = stack.slice(0, -1).map((x) => x.title);
    }
    const specific = [...stack].reverse().find((x) => !x.generic);
    b.context = specific ? specific.title : topic;
    b.section = stack.length ? stack[stack.length - 1].title : '';
  }
  return { blocks, topic };
}

/**
 * Parties du cours : un titre et tout ce qui suit jusqu'au prochain titre de même niveau ou de niveau supérieur.
 * Les diapositives « (suite) » de même titre sont regroupées.
 */
export function buildSections(blocks, excluded = new Set()) {
  const bare = (t) => normalize(t).replace(/\bsuite\b/g, '').trim();
  const heads = blocks.map((b, i) => ({ b, i })).filter(({ b, i }) => b.kind === 'heading' && !b.noise && !b.isCourseTitle && !excluded.has(i));
  const sections = [];
  heads.forEach(({ b, i }, k) => {
    if (k > 0 && bare(heads[k - 1].b.title) === bare(b.title) && heads[k - 1].b.level === b.level) return; // suite d'une partie
    let end = blocks.length;
    for (const h of heads.slice(k + 1)) {
      if (h.b.level <= b.level && bare(h.b.title) !== bare(b.title)) { end = h.i; break; }
    }
    const lines = [];
    for (let j = i + 1; j < end; j++) {
      const x = blocks[j];
      if (x.noise || excluded.has(j) || x.isCourseTitle) continue;
      if (x.kind === 'heading' && bare(x.title) === bare(b.title)) continue; // titre « (suite) »
      lines.push(x);
    }
    if (lines.length) sections.push({ title: b.title, level: b.level, loc: b.loc, start: i, end, lines, context: b.context, skip: isSkippedTitle(b.title) });
  });
  return sections;
}

/** Tableaux : lignes « row » consécutives du même tableau ; la première ligne sert d'en-tête si elle en a l'air. */
export function findTables(blocks) {
  const tables = [];
  let cur = null;
  blocks.forEach((b) => {
    if (b.kind !== 'row') { cur = null; return; }
    if (!cur || cur.id !== b.table) {
      cur = { id: b.table, rows: [], loc: b.loc, context: b.context };
      tables.push(cur);
    }
    cur.rows.push(b.cells.map((c) => String(c ?? '').trim()));
  });
  return tables.map((t) => {
    const cols = Math.max(...t.rows.map((r) => r.length));
    const [head, ...body] = t.rows;
    const headerOk = t.rows.length >= 3 && cols >= 2 && head.length === cols
      && head.every((c) => c && countWords(c) <= 6 && !/^\d+([.,]\d+)?$/.test(c));
    return { ...t, cols, header: headerOk ? head.map((c) => cleanTitle(c)) : null, body: headerOk ? body.filter((r) => r[0]) : [] };
  }).filter((t) => t.header && t.body.length >= 2);
}

/** Ligne qui ressemble à une introduction de liste (« Les signes sont : »). */
export const isListIntro = (b) => b && b.kind !== 'row' && (b.kind === 'heading' || /:\s*$/.test(b.text)) && countWords(b.text) <= 18;
/** Élément de liste. */
export const isItem = (b) => b && !b.noise && (b.kind === 'bullet' || BULLET_RE.test(b.text)) && !/:\s*$/.test(b.text);
export { upperRatio };
