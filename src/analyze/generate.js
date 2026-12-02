// Génération des flashcards, QCM et CROCS À PARTIR DU SEUL CONTENU DU COURS.
//
// Principes (pour des questions JUSTES) :
//  - chaque réponse est une citation exacte du document, avec sa page / diapositive ;
//  - une rubrique (« Indications : … », « Agent pathogène : … ») est toujours rattachée à son sujet
//    (« Bêta-lactamines : indications ? »), jamais posée seule ;
//  - seules les vraies définitions sont retenues (« X est une substance… », « C'est … » sous « Définition ») ;
//    les phrases du type « Le traitement est le plus souvent… », « X est la molécule la plus prescrite »,
//    « X est une affection fréquente… » sont écartées ;
//  - les QCM ne sont fabriqués que de façons sûres : tableaux du cours, listes opposées
//    (bactéricides / bactériostatiques), définitions, rubriques propres à chaque sujet ;
//  - un contrôle final retire toute question douteuse. Mieux vaut moins de questions que des questions fausses.
import { countWords, normalize, splitSentences, stripBullet, cleanTitle, withoutArticle, BULLET_RE } from './text.js';
import { toBlocks, extractObjectives, OBJ_HEAD } from './analyze.js';
import { analyzeStructure, buildSections, findTables, attributeOf, isGenericTitle, isSkippedTitle, isListIntro, isItem } from './structure.js';

// ------------------------------------------------------------------ outils

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const cite = (loc, quote) => ({ loc, quote });
const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const trimEnd = (s) => String(s).replace(/\s*[;,.]+\s*$/, '').trim();
const STOP = new Set(normalize('les des une un le la du de et en au aux pour par avec sans dans sur chez son ses leur leurs cette ces cet ainsi que qui quoi dont est sont etre avoir plus moins tres principaux principales principale principal differents differentes selon cours chapitre partie').split(' '));
/** Mots significatifs (pour comparer deux textes). */
const sig = (text) => normalize(text).split(' ').filter((w) => w.length >= 4 && !STOP.has(w));
/** Deux textes trop proches pour servir l'un de bonne réponse et l'autre de mauvaise. */
function tooClose(a, b) {
  const na = normalize(a); const nb = normalize(b);
  if (!na || !nb) return true;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const A = new Set(sig(a)); const B = new Set(sig(b));
  if (!A.size || !B.size) return false;
  const inter = [...A].filter((w) => B.has(w)).length;
  return inter / Math.min(A.size, B.size) >= 0.6;
}

/** « Le paludisme » → « Qu'est-ce que le paludisme ? » ; « Les levures » → « Que sont les levures ? » */
export function askWhat(term) {
  const t = term.trim();
  if (/^(?:un|une)\s/i.test(t)) return `Qu’est-ce qu’${lowerFirst(t)} ?`;
  if (/^(?:le|la)\s/i.test(t) || /^l['’]/i.test(t)) return `Qu’est-ce que ${lowerFirst(t)} ?`;
  if (/^(?:les|des)\s/i.test(t)) return `Que sont ${lowerFirst(t)} ?`;
  return `Définissez : ${t}`;
}
/** Question « Citez » naturelle. */
function citeQuestion(title, context) {
  const tWords = new Set(sig(title).map((w) => w.slice(0, 6)));
  const covered = context && sig(withoutArticle(context)).every((w) => tWords.has(w.slice(0, 6)));
  const ctx = context && !covered ? context : '';
  const generic = isGenericTitle(title) || attributeOf(title)?.exact || countWords(title) <= 2;
  const suffix = generic && ctx ? ` (${ctx})` : '';
  if (/^(?:les|des)\s/i.test(title)) return `Citez ${lowerFirst(title)}${suffix}.`;
  if (/^(?:le|la)\s/i.test(title) || /^l['’]/i.test(title)) return `Selon le cours, que comprend ${lowerFirst(title)}${suffix} ?`;
  return `Citez : ${title}${suffix}`;
}

// ------------------------------------------------------------------ définitions

const PRONOUN = /^(?:il|elle|ils|elles|ce|cela|ceci|c['’]|on|qui|dont|cette|cet|ces|celui|celle|ceux|leur|son|sa|ses|tout|toute|tous|il s['’]agit|chaque|certains?|certaines?|plusieurs|la plupart|ici|aussi)\b/i;
// Sujets trop généraux pour être « définis » par une phrase « X est … ».
const GENERIC_SUBJECTS = new Set(normalize('traitement diagnostic pronostic evolution prise en charge examen examen clinique interrogatoire debut but objectif role risque cause causes consequence complication complications conduite a tenir terrain contexte schema posologie dose duree voie patient malade enfant femme homme sujet resultat resultats reponse question choix premier premiere seul seule principe probleme situation phase etape mecanisme action effet effets mode').split(' ').concat(['prise en charge', 'examen clinique', 'conduite a tenir']));
// Débuts de prédicat qui ne définissent pas (superlatifs, classement, jugement).
const NOT_A_DEFINITION = /^(?:(?:le|la|les|l['’])\s*(?:plus|moins|seul|seule|seuls|seules|même|meme|principal|principale|principaux|principales|premier|première|premiere|premiers|premières|premieres|second|seconde|deuxième|deuxieme|dernier|dernière|derniere|meilleur|meilleure|pire|cause|traitement|molécule|molecule|médicament de|medicament de)\b|(?:un|une)\s+(?:urgence|cause|des|facteur|élément|element|bon|mauvais|très|tres|peu|problème|probleme)\b)/i;
const JUDGEMENT = /\b(?:le|la|les)\s+plus\b|\ble\s+moins\b|\bde\s+(?:choix|r[ée]f[ée]rence|premi[èe]re\s+intention)\b|\bplus\s+(?:fr[ée]quente?s?|souvent|grave)\b/i;
const CHARACTERIZATION = /^(?:un|une|des|le|la|les|l['’])\s*\S+(?:\s+\S+)?\s+(?:fr[ée]quente?s?|rares?|graves?|b[ée]nigne?s?|courante?s?|r[ée]pandue?s?|mortelle?s?|redoutables?|importante?s?|s[ée]v[èe]res?|dangereuse?s?|potentiellement)\b/i;
const DEF_VERB = /^(.{2,70}?)\s+(?:est|sont|est d[ée]fini(?:e|s|es)? (?:comme|par)|correspond(?:ent)? [àa]|d[ée]signe(?:nt)?|se d[ée]finit (?:comme|par)|se d[ée]finissent (?:comme|par)|consiste(?:nt)? (?:en|[àa]))\s+(.+)$/i;
const PRONOUN_DEF = /^(?:c['’]est|il s['’]agit d['’e]|ce sont|elle est|il est|elles sont|ils sont)\s+(.+)$/i;

function cleanTerm(t) {
  return t.replace(/^[«"“]\s*|\s*[»"”]$/g, '').replace(/\s+/g, ' ').trim();
}
function acceptableTerm(term) {
  const n = normalize(withoutArticle(term));
  const w = countWords(term);
  return w >= 1 && w <= 6 && n.length >= 3 && !PRONOUN.test(term) && !GENERIC_SUBJECTS.has(n) && !/\d/.test(term)
    && !/\b(?:de|du|des|et|ou|à|a|en|par|pour|avec|sur|dans)$/i.test(term) && !/[,;:()]/.test(term);
}
function acceptablePredicate(pred) {
  const p = pred.trim();
  // « la plus faible concentration d'antibiotique QUI inhibe… » définit vraiment ; « la molécule la plus prescrite » non.
  const definingSuperlative = /^(?:le|la|les|l['’])\s*(?:plus|moins)\s+\S+\s+\S+.*?\b(?:qui|que|dont|capable)\b/i.test(p.split(/\s+/).slice(0, 15).join(' '));
  if (definingSuperlative) return countWords(p) >= 5 && countWords(p) <= 60 && !/:$/.test(p);
  return countWords(p) >= 4 && countWords(p) <= 60 && !NOT_A_DEFINITION.test(p) && !JUDGEMENT.test(p.split(/\s+/).slice(0, 8).join(' '))
    && !CHARACTERIZATION.test(p) && !/:$/.test(p) && !/\bvoir\b/i.test(p);
}

/** Définitions repérées : { term, predicate, answer, quote, loc, kind } */
export function findDefinitions(blocks, topic) {
  const defs = [];
  const seen = new Set();
  const add = (d) => {
    const k = normalize(withoutArticle(d.term));
    if (!k || seen.has(k)) return;
    seen.add(k);
    defs.push(d);
  };
  blocks.forEach((b, i) => {
    if (b.noise || b.kind === 'heading' || b.kind === 'row' || b.isCourseTitle) return;
    const content = stripBullet(b.text);
    // « C'est … » / « Il s'agit de … » juste sous un titre « Définition » : définition du sujet (titre précis ou cours).
    const underDefinition = normalize(b.section || '').startsWith('definition');
    if (underDefinition) {
      const pm = content.match(PRONOUN_DEF);
      const term = b.context || topic;
      if (pm && term && countWords(term) <= 8 && countWords(pm[1]) >= 4) {
        add({ term: upperFirst(term), predicate: trimEnd(pm[1]), answer: content, quote: content, loc: b.loc, kind: 'pronoun' });
        return;
      }
    }
    // « Définition : … »
    const colonDef = content.match(/^d[ée]finition\s*:\s+(.{12,})$/i);
    if (colonDef && b.context) {
      add({ term: upperFirst(b.context), predicate: trimEnd(colonDef[1]), answer: colonDef[1].trim(), quote: content, loc: b.loc, kind: 'colon' });
      return;
    }
    // « Terme : explication » (terme précis, pas une rubrique comme « Indications »).
    const colon = content.match(/^([^:]{2,60}?)\s*:\s+(.{8,})$/);
    if (colon && !attributeOf(colon[1]) && !isGenericTitle(colon[1])) {
      const term = cleanTerm(colon[1]);
      const expl = colon[2].trim();
      if (acceptableTerm(term) && countWords(expl) >= 4 && !looksLikeInlineList(expl) && !/\|/.test(content)) {
        add({ term, predicate: trimEnd(expl), answer: expl, quote: content, loc: b.loc, kind: 'colon' });
      }
      return;
    }
    // « X est une … » (phrase de définition)
    for (const sentence of splitSentences(content)) {
      const s = sentence.replace(/\s*[.;]$/, '');
      const m = s.match(DEF_VERB);
      if (!m) continue;
      const term = cleanTerm(m[1]);
      const pred = m[2];
      if (!/^(?:un|une|le|la|les|l['’]|des|du|d['’]|en|à|a|par|comme)\s?/i.test(pred)) continue; // « est clinique » n'est pas une définition
      if (!acceptableTerm(term) || !acceptablePredicate(pred)) continue;
      add({ term: upperFirst(term), predicate: trimEnd(pred), answer: sentence, quote: sentence, loc: b.loc, kind: 'sentence' });
    }
  });
  return defs;
}

function looksLikeInlineList(text) {
  const parts = text.split(/\s*[,;]\s*|\s+et\s+/).filter(Boolean);
  return parts.length >= 3 && parts.every((p) => countWords(p) <= 5);
}

// ------------------------------------------------------------------ rubriques (« Indications : … »)

/** Faits « rubrique : valeur » rattachés à leur sujet : { key, label, qcm, context, value, loc, quote } */
export function findFacts(blocks) {
  const facts = [];
  blocks.forEach((b) => {
    if (b.noise || b.kind === 'heading' || b.kind === 'row' || b.isCourseTitle) return;
    const m = stripBullet(b.text).match(/^([^:]{2,50}?)\s*:\s+(.{2,})$/);
    if (!m) return;
    const attr = attributeOf(m[1]);
    if (!attr?.exact || attr.key === 'definition' || !b.context) return;
    if (normalize(b.context) === normalize(m[1])) return;
    facts.push({ key: attr.key, qcm: attr.qcm, label: cleanTitle(m[1]), context: b.context, value: trimEnd(m[2]), loc: b.loc, quote: stripBullet(b.text) });
  });
  return facts;
}

// ------------------------------------------------------------------ listes

/** Listes : une introduction (titre ou ligne finissant par « : ») suivie d'au moins 2 éléments. */
export function findLists(blocks) {
  const lists = [];
  for (let i = 0; i < blocks.length; i++) {
    const intro = blocks[i];
    if (intro.noise || !isListIntro(intro) || intro.isCourseTitle) continue;
    const items = [];
    let j = i + 1;
    while (j < blocks.length && items.length < 15) {
      const x = blocks[j];
      if (x.noise) { j++; continue; }
      if (!isItem(x) || x.kind === 'heading') break;
      items.push({ text: trimEnd(stripBullet(x.text)), loc: x.loc });
      j++;
    }
    const clean = items.filter((it) => it.text && countWords(it.text) <= 25);
    if (clean.length < 2) continue;
    const title = cleanTitle(intro.kind === 'heading' ? intro.title || intro.text : intro.text)
      .replace(/\s+(?:sont(?:\s+les\s+suivant(?:e)?s)?|est|comprennent|comprend|incluent|regroupent|peuvent [êe]tre)$/i, '').trim();
    const avgWords = clean.reduce((n, it) => n + countWords(it.text), 0) / clean.length;
    const sentences = clean.filter((it) => /[.!?]$/.test(it.text) || countWords(it.text) > 12).length;
    // Des lignes « Rubrique : valeur » ne forment pas une liste à citer (ce sont des faits, déjà en flashcards).
    const factLines = clean.filter((it) => /^[^:]{2,50}:\s+\S/.test(it.text) && attributeOf(it.text.split(':')[0])).length;
    if (factLines >= clean.length / 2) { i = j - 1; continue; }
    if (!title || isSkippedTitle(title) || avgWords > 10 || sentences > clean.length / 2) { i = j - 1; continue; }
    if (/d[ée]finitions?$/i.test(title)) { i = j - 1; continue; }
    lists.push({ title, intro, context: intro.context, section: intro.section, items: clean, loc: intro.loc, quote: `${stripBullet(intro.text)} ${clean.map((x) => x.text).join(' ; ')}` });
    i = j - 1;
  }
  return lists;
}

/** Deux listes opposées (« Antibiotiques bactéricides » / « Antibiotiques bactériostatiques »). */
function contrasting(a, b) {
  const A = sig(a.title); const B = sig(b.title);
  if (!A.length || !B.length) return false;
  const shared = A.filter((w) => B.includes(w));
  const onlyA = A.filter((w) => !B.includes(w)); const onlyB = B.filter((w) => !A.includes(w));
  const sameTitleOtherSubject = normalize(a.title) === normalize(b.title) && a.context && b.context && normalize(a.context) !== normalize(b.context);
  const titleContrast = shared.length >= 1 && onlyA.length >= 1 && onlyB.length >= 1 && onlyA.length <= 2 && onlyB.length <= 2;
  if (!titleContrast && !sameTitleOtherSubject) return false;
  // Aucun élément commun ou presque identique entre les deux listes.
  return a.items.every((x) => b.items.every((y) => !tooClose(x.text, y.text)));
}
const listLabel = (l) => (normalize(l.title) === normalize(l.context || '') || !l.context || !(isGenericTitle(l.title) || attributeOf(l.title)?.exact) ? l.title : `${l.title} (${l.context})`);

// ------------------------------------------------------------------ flashcards

function makeFlashcards(defs, facts, lists, tables) {
  const cards = [];
  for (const d of defs) cards.push({ type: 'flashcard', front: askWhat(d.term), back: d.answer, source: cite(d.loc, d.quote) });
  for (const f of facts) cards.push({ type: 'flashcard', front: `${f.context} : ${lowerFirst(f.label)} ?`, back: f.value, source: cite(f.loc, f.quote) });
  for (const l of lists) {
    cards.push({ type: 'flashcard', front: citeQuestion(l.title, l.context), back: l.items.map((it) => `• ${it.text}`).join('\n'), source: cite(l.loc, l.quote) });
  }
  for (const t of tables) {
    for (const row of t.body.slice(0, 25)) {
      t.header.slice(1).forEach((h, c) => {
        const v = row[c + 1];
        if (v) cards.push({ type: 'flashcard', front: `« ${row[0]} » : ${lowerFirst(h)} ?`, back: v, source: cite(t.loc, row.filter(Boolean).join(' | ')), table: true });
      });
    }
  }
  return cards;
}

// ------------------------------------------------------------------ QCM

function makeQcm(defs, facts, lists, tables) {
  const qcm = [];
  // 1) Tableaux : la bonne case + des cases de la même colonne (autres lignes).
  for (const t of tables) {
    t.header.slice(1).forEach((h, c) => {
      const col = c + 1;
      for (const row of t.body) {
        const value = row[col];
        if (!value) continue;
        const others = [...new Map(t.body.filter((r) => r !== row && r[col] && !tooClose(r[col], value)).map((r) => [normalize(r[col]), r[col]])).values()];
        if (others.length < 2) continue;
        const wrong = shuffle(others).slice(0, 3);
        qcm.push({
          type: 'qcm', multi: false,
          prompt: `Selon le tableau du cours, quelle proposition correspond à « ${h} » pour « ${row[0]} » ?`,
          options: shuffle([{ text: value, correct: true }, ...wrong.map((x) => ({ text: x, correct: false }))]),
          explanation: `Dans le tableau du cours : ${row[0]} — ${h} : ${value}.`,
          source: cite(t.loc, row.filter(Boolean).join(' | ')),
        });
      }
    });
  }
  // 2) Listes opposées : quels éléments relèvent de A (et non de B) ?
  const used = new Set();
  lists.forEach((a, ia) => {
    lists.forEach((b, ib) => {
      if (ia === ib || used.has(`${ia}-${ib}`) || !contrasting(a, b)) return;
      used.add(`${ia}-${ib}`);
      const right = shuffle(a.items).slice(0, Math.min(3, a.items.length));
      const wrong = shuffle(b.items).slice(0, Math.min(3, b.items.length, 6 - right.length));
      if (right.length < 1 || wrong.length < 1 || right.length + wrong.length < 3) return;
      qcm.push({
        type: 'qcm', multi: right.length > 1,
        prompt: `D’après le cours, lesquelles de ces propositions sont citées dans « ${listLabel(a)} » (et non dans « ${listLabel(b)} ») ?`,
        options: shuffle([...right.map((x) => ({ text: x.text, correct: true })), ...wrong.map((x) => ({ text: x.text, correct: false }))]),
        explanation: `Le cours classe dans « ${listLabel(a)} » : ${a.items.map((x) => x.text).join(' ; ')}. Et dans « ${listLabel(b)} » : ${b.items.map((x) => x.text).join(' ; ')}.`,
        source: cite(a.loc, a.quote),
      });
    });
  });
  // 3) Définitions : la bonne définition parmi d'autres définitions du même cours.
  const ds = defs.filter((d) => countWords(d.predicate) >= 4 && d.predicate.length <= 260);
  if (ds.length >= 4) {
    for (const d of ds) {
      const others = shuffle(ds.filter((x) => x !== d && !tooClose(x.predicate, d.predicate))).slice(0, 3);
      if (others.length < 3) continue;
      qcm.push({
        type: 'qcm', multi: false,
        prompt: `Selon le cours, ${lowerFirst(askWhat(d.term).replace(/^Définissez : (.+)$/, 'quelle est la définition de « $1 » ?'))}`,
        options: shuffle([{ text: upperFirst(d.predicate), correct: true }, ...others.map((o) => ({ text: upperFirst(o.predicate), correct: false }))]),
        explanation: `Le cours indique : « ${d.quote} »`,
        source: cite(d.loc, d.quote),
      });
    }
    // Sens inverse : quel terme correspond à cette définition ? (seulement si la définition ne contient pas le terme)
    for (const d of shuffle(ds).slice(0, 12)) {
      const termWords = sig(withoutArticle(d.term));
      const predWords = new Set(sig(d.predicate));
      if (!termWords.length || termWords.some((w) => predWords.has(w))) continue;
      const others = shuffle(ds.filter((x) => normalize(x.term) !== normalize(d.term) && !tooClose(x.term, d.term))).slice(0, 3);
      if (others.length < 3) continue;
      qcm.push({
        type: 'qcm', multi: false,
        prompt: `Selon le cours, quel terme correspond à cette définition : « ${upperFirst(d.predicate)} » ?`,
        options: shuffle([{ text: withoutArticle(d.term), correct: true }, ...others.map((o) => ({ text: withoutArticle(o.term), correct: false }))]),
        explanation: `Le cours indique : « ${d.quote} »`,
        source: cite(d.loc, d.quote),
      });
    }
  }
  // 4) Rubriques propres à chaque sujet (agent pathogène, famille, mécanisme d'action…) sur au moins 3 sujets.
  const byKey = new Map();
  facts.filter((f) => f.qcm).forEach((f) => { if (!byKey.has(f.key)) byKey.set(f.key, []); byKey.get(f.key).push(f); });
  for (const group of byKey.values()) {
    const contexts = new Set(group.map((f) => normalize(f.context)));
    if (contexts.size < 3) continue;
    for (const f of group) {
      const others = [...new Map(group.filter((x) => normalize(x.context) !== normalize(f.context) && !tooClose(x.value, f.value)).map((x) => [normalize(x.value), x.value])).values()];
      if (others.length < 2) continue;
      qcm.push({
        type: 'qcm', multi: false,
        prompt: `Selon le cours, quelle proposition correspond à « ${f.label} » pour « ${f.context} » ?`,
        options: shuffle([{ text: f.value, correct: true }, ...shuffle(others).slice(0, 3).map((x) => ({ text: x, correct: false }))]),
        explanation: `Le cours indique pour ${f.context} : « ${f.quote} »`,
        source: cite(f.loc, f.quote),
      });
    }
  }
  return qcm;
}

// ------------------------------------------------------------------ CROCS (sémiologie)

const VERBS = {
  decrire: 'Décrivez', citer: 'Citez', definir: 'Définissez', expliquer: 'Expliquez', enumerer: 'Énumérez',
  identifier: 'Identifiez', reconnaitre: 'Comment reconnaître', preciser: 'Précisez', analyser: 'Analysez',
  interpreter: 'Comment interpréter', rechercher: 'Comment rechercher', examiner: 'Comment examiner',
  differencier: 'Différenciez', distinguer: 'Distinguez', indiquer: 'Indiquez', realiser: 'Comment réaliser',
  enoncer: 'Énoncez', lister: 'Listez', nommer: 'Nommez', classer: 'Classez', justifier: 'Justifiez',
  comparer: 'Comparez', etablir: 'Comment établir', poser: 'Comment poser', mener: 'Comment mener',
  conduire: 'Comment conduire', faire: 'Comment faire', comprendre: 'Expliquez', presenter: 'Présentez',
  rapporter: 'Rapportez', situer: 'Situez', evaluer: 'Comment évaluer', apprecier: 'Comment apprécier',
  connaitre: 'Que dit le cours sur', savoir: 'Que dit le cours sur', reperer: 'Comment repérer',
  orienter: 'Comment orienter', suspecter: 'Quand suspecter', evoquer: 'Quand évoquer', diagnostiquer: 'Comment diagnostiquer',
};
const VERB_STEMS = new Set(Object.keys(VERBS).map((v) => v.slice(0, 6)));

/** « Décrire les signes de X » → « Décrivez les signes de X. » */
export function objectiveToQuestion(obj) {
  const words = obj.split(/\s+/);
  const verb = normalize(words[0]);
  const rest = words.slice(1).join(' ').replace(/[.;:]$/, '');
  const head = VERBS[verb];
  if (!head) return `Selon le cours : ${obj.replace(/[.;:]$/, '')} ?`;
  return `${head} ${rest}${/^(Comment|Quand|Que)/.test(head) ? ' ?' : '.'}`;
}

// Synonymes fréquents entre objectifs et titres du cours.
const SYNONYMS = [
  ['famill', 'classi', 'classe'], ['signes', 'cliniq', 'sympto', 'manife'], ['examen', 'paracl', 'bilan'],
  ['traite', 'therap', 'priseen'], ['contam', 'transm'], ['agent', 'germe', 'etiolo', 'causes'],
  ['mecani', 'physio'], ['compli', 'evolut'], ['defini', 'notion'],
];
const stem = (w) => w.slice(0, 6);
function keywordsOf(text) {
  const groups = [];
  for (const w of sig(text)) {
    const s = stem(w);
    if (VERB_STEMS.has(s)) continue;
    const syn = SYNONYMS.find((g) => g.includes(s));
    const group = syn ? new Set(syn) : new Set([s]);
    if (!groups.some((g) => [...g].some((x) => group.has(x)))) groups.push(group);
  }
  return groups;
}
const stemsOf = (text) => new Set(sig(text).map(stem));
const hits = (groups, stems) => groups.filter((g) => [...g].some((x) => stems.has(x))).length;

const lineText = (b) => (b.kind === 'heading' ? `## ${b.title || b.text}` : b.kind === 'row' ? b.cells.filter(Boolean).join(' | ')
  : (b.kind === 'bullet' || BULLET_RE.test(b.text)) && !/^•/.test(b.text) ? `• ${stripBullet(b.text)}` : b.text);
function groupByLoc(lines) {
  const parts = [];
  for (const l of lines) {
    const last = parts[parts.length - 1];
    const text = typeof l === 'string' ? l : lineText(l);
    const loc = typeof l === 'string' ? '' : l.loc;
    if (last && last.loc === loc) last.lines.push(text);
    else parts.push({ loc, lines: [text] });
  }
  return parts;
}

function answerForObjective(obj, blocks, sections, lists, defs, excluded) {
  const groups = keywordsOf(obj);
  if (!groups.length) return null;
  const verb = normalize(obj.split(/\s+/)[0]);
  // 1) « Définir X » : la définition de X dans le cours.
  if (verb === 'definir') {
    const d = defs.find((x) => { const t = keywordsOf(withoutArticle(x.term)); return t.length && hits(groups, new Set(t.flatMap((g) => [...g]))) >= Math.min(t.length, groups.length); });
    if (d) return { parts: [{ loc: d.loc, lines: [d.quote] }] };
  }
  // 2) La partie (ou la liste) du cours dont le titre correspond le mieux.
  const candidates = [
    ...sections.filter((s) => !s.skip).map((s) => ({ title: s.title, level: s.level, lines: s.lines.slice(0, 45), head: { loc: s.loc, title: s.title }, body: s.lines.slice(0, 20).map(lineText).join(' '), section: true })),
    ...lists.map((l) => ({ title: l.title, level: 9, lines: l.items.map((it) => ({ kind: 'bullet', text: `• ${it.text}`, loc: it.loc })), head: { loc: l.loc, title: l.title }, body: l.items.map((x) => x.text).join(' ') })),
  ];
  let best = null;
  for (const c of candidates) {
    const th = hits(groups, stemsOf(c.title));
    if (!th) continue;
    const bh = Math.min(3, hits(groups, stemsOf(c.body)));
    const score = 3 * th + bh;
    const ratio = th / groups.length;
    if (ratio < 0.34 && score < 5) continue;
    if (!best || score > best.score || (score === best.score && c.level > best.c.level)) best = { c, score };
  }
  if (best) {
    const { c } = best;
    // Mots de l'objectif absents du titre : on se concentre sur les lignes qui en parlent (« mode de contamination »).
    const missing = groups.filter((g) => ![...g].some((x) => stemsOf(c.title).has(x)));
    if (missing.length) {
      const focus = c.lines.filter((l) => hits(missing, stemsOf(l.text)) === missing.length && l.kind !== 'heading');
      if (focus.length && focus.length <= 4) return { parts: groupByLoc([{ loc: c.head.loc, kind: 'heading', title: c.head.title, text: c.head.title }, ...focus]) };
    }
    const truncated = c.lines.length >= 45;
    const parts = groupByLoc([{ loc: c.head.loc, kind: 'heading', title: c.head.title, text: c.head.title }, ...c.lines]);
    if (truncated) parts.push({ loc: '', lines: ['(La suite de cette partie est dans le cours.)'] });
    // Listes contenues dans cette partie : questions complémentaires « Citez … ».
    const inner = c.section ? lists.filter((l) => c.lines.includes(l.intro) && !tooClose(withoutArticle(l.title), withoutArticle(c.title))) : [];
    return { parts, inner };
  }
  // 3) Sinon, une ligne du cours qui contient presque tous les mots de l'objectif.
  const strong = blocks.map((b, i) => ({ b, i, h: excluded.has(i) || b.noise || b.kind === 'heading' ? 0 : hits(groups, stemsOf(b.text)) }))
    .filter((x) => x.h >= 2 && x.h / groups.length >= 0.7);
  if (strong.length && strong.length <= 4) return { parts: groupByLoc(strong.map((x) => x.b)) };
  return null;
}

function makeCrocs(blocks, objectives, excluded, defs, lists, sections) {
  const crocs = [];
  if (objectives.length) {
    for (const o of objectives) {
      const ans = answerForObjective(o.text, blocks, sections, lists, defs, excluded);
      if (!ans) {
        crocs.push({ type: 'croc', objective: o.text, prompt: objectiveToQuestion(o.text), answerParts: [], noAnswer: true,
          answerNote: 'Le cours ne contient pas de passage qui traite clairement de cet objectif. Aucune réponse n’a été inventée : tu peux rédiger la réponse à partir du cours (bouton « Modifier »).', source: cite(o.loc, o.text) });
        continue;
      }
      crocs.push({ type: 'croc', objective: o.text, prompt: objectiveToQuestion(o.text), answerParts: ans.parts, source: cite(ans.parts[0].loc, ans.parts[0].lines[0].replace(/^## /, '')) });
      for (const l of (ans.inner || []).slice(0, 2)) {
        crocs.push({ type: 'croc', objective: o.text, prompt: citeQuestion(l.title, l.context), answerParts: [{ loc: l.loc, lines: l.items.map((x) => `• ${x.text}`) }], source: cite(l.loc, l.quote) });
      }
    }
    const seen = new Set();
    return crocs.filter((c) => { const k = normalize(c.prompt); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 80);
  }
  // Sans objectifs : une question par partie du cours.
  for (const s of sections.filter((x) => !x.skip && x.lines.filter((l) => l.kind !== 'heading').length >= 2).slice(0, 30)) {
    const label = isGenericTitle(s.title) && s.context && normalize(s.context) !== normalize(s.title) ? `${s.title} (${s.context})` : s.title;
    crocs.push({ type: 'croc', objective: null, prompt: `Que dit le cours sur : « ${label} » ?`, answerParts: groupByLoc(s.lines.slice(0, 30)), source: cite(s.loc, s.title) });
  }
  const seen = new Set();
  return crocs.filter((c) => { const k = normalize(c.prompt); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 80);
}

// ------------------------------------------------------------------ contrôle qualité

const NOISE_IN_TEXT = /^(?:page\s*\d+(?:\s*\/\s*\d+)?|\d{1,3})$/i;
export function qualityCheck(item) {
  if (item.type === 'flashcard') {
    const f = item.front || ''; const b = item.back || '';
    return f.length >= 8 && f.length <= 220 && b.trim().length >= 2 && normalize(f) !== normalize(b) && !f.includes('…') && !NOISE_IN_TEXT.test(b.trim());
  }
  if (item.type === 'qcm') {
    const opts = item.options || [];
    const keys = opts.map((o) => normalize(o.text));
    return item.prompt && opts.length >= 3 && opts.length <= 6 && new Set(keys).size === keys.length && keys.every((k) => k.length >= 2)
      && opts.some((o) => o.correct) && opts.some((o) => !o.correct) && opts.every((o) => o.text.length <= 320 && !/:\s*$/.test(o.text));
  }
  if (item.type === 'croc') {
    if (item.noAnswer) return true;
    const lines = (item.answerParts || []).flatMap((p) => p.lines).filter((l) => !/^## /.test(l));
    return item.prompt && lines.length >= 1 && !lines.every((l) => NOISE_IN_TEXT.test(l.trim()));
  }
  return false;
}

// ------------------------------------------------------------------ point d'entrée

/**
 * Analyse complète + génération. mode = 'crocs' (sémiologie) ou 'qcm' (autres matières).
 * Renvoie { objectives, notions, items, report }
 */
export function generateAll(segments, mode, title = '') {
  const blocks = toBlocks(segments);
  const { topic } = analyzeStructure(blocks, title);
  const { objectives, usedIdx } = extractObjectives(blocks);
  const excluded = new Set(usedIdx);
  // Les lignes de la partie « Plan » ou « Objectifs » ne sont pas du contenu.
  const content = blocks.filter((b, i) => !excluded.has(i) && !b.noise && !isSkippedTitle(b.section || '') || (b.kind === 'heading' && !excluded.has(i)));
  const sections = buildSections(blocks, excluded);
  const defs = findDefinitions(content, topic);
  const facts = findFacts(content);
  const lists = findLists(content);
  const tables = findTables(blocks.filter((b) => !b.noise));

  const flashcards = makeFlashcards(defs, facts, lists, tables).filter(qualityCheck);
  const qcm = mode === 'qcm' ? makeQcm(defs, facts, lists, tables).filter(qualityCheck) : [];
  const crocs = mode === 'crocs' ? makeCrocs(blocks, objectives, excluded, defs, lists, sections).filter(qualityCheck) : [];

  // Pas deux fois la même question.
  const dedupe = (arr, key) => { const seen = new Set(); return arr.filter((x) => { const k = normalize(key(x)); if (seen.has(k)) return false; seen.add(k); return true; }); };
  const items = [...dedupe(flashcards, (x) => x.front).slice(0, 150), ...dedupe(qcm, (x) => x.prompt).slice(0, 80), ...crocs];

  const notions = [];
  const seenN = new Set();
  const addNotion = (text, loc) => { const k = normalize(text); if (k && !seenN.has(k) && countWords(text) <= 12) { seenN.add(k); notions.push({ text, loc }); } };
  blocks.filter((b) => b.kind === 'heading' && !b.noise && !b.isCourseTitle && !isGenericTitle(b.title) && !isSkippedTitle(b.title) && !OBJ_HEAD.test(b.text)).forEach((b) => addNotion(b.title, b.loc));
  defs.forEach((d) => addNotion(withoutArticle(d.term), d.loc));

  const warnings = [];
  if (!objectives.length) warnings.push('Aucun objectif pédagogique n’a été trouvé dans ce document.' + (mode === 'crocs' ? ' Les CROCS ont été construits à partir des parties du cours.' : ''));
  if (!flashcards.length) warnings.push('Aucune définition, liste, rubrique ni tableau exploitable n’a été repéré : aucune flashcard automatique. Tu peux en créer manuellement.');
  if (mode === 'qcm' && !items.some((i) => i.type === 'qcm')) warnings.push('Le cours ne contient pas assez de définitions, de tableaux ou de listes comparables pour fabriquer des QCM fiables sans sortir du cours.');
  const noAns = crocs.filter((c) => c.noAnswer).length;
  if (noAns) warnings.push(`${noAns} objectif${noAns > 1 ? 's' : ''} sans passage correspondant clairement dans le cours (signalé${noAns > 1 ? 's' : ''}, sans réponse inventée).`);
  return {
    objectives: objectives.map(({ text, loc }) => ({ text, loc })),
    notions: notions.slice(0, 80),
    items,
    report: {
      flashcards: items.filter((i) => i.type === 'flashcard').length,
      qcm: items.filter((i) => i.type === 'qcm').length,
      crocs: crocs.length,
      definitions: defs.length, lists: lists.length, tables: tables.length, facts: facts.length, warnings,
    },
  };
}

export { BULLET_RE };
