// Génération des flashcards, QCM et CROCS À PARTIR DU SEUL CONTENU DU COURS.
// Chaque réponse est une citation exacte du document, avec sa page / diapositive.
import { BULLET_RE, countWords, normalize, splitSentences, stripBullet, maskTerm, withoutArticle } from './text.js';
import { toBlocks, extractObjectives, extractNotions, OBJ_HEAD } from './analyze.js';

const NOT_TERMS = /^(exemples?|ex|remarques?|nb|n\.b|note|attention|rappel|d[ée]finition|source|sources|figure|fig|tableau|page|chapitre|partie|objectifs?|plan|introduction|conclusion|r[ée]sum[ée]|question|r[ée]ponse|cas|[àa] retenir|important|bibliographie|r[ée]f[ée]rences?|auteurs?|date|dur[ée]e|lieu|pr|dr)$/i;
const DEF_VERBS = /^(.{2,80}?)\s+(est|sont)\s+((?:un|une|le|la|l['’]|les|des|du|l['’]ensemble|caract[ée]ris[ée]e?s? par)\b.*)$|^(.{2,80}?)\s+(correspond(?:ent)? [àa]|d[ée]signe(?:nt)?|se d[ée]fini(?:t|ssent) (?:comme|par)|consiste(?:nt)? (?:en|[àa])|repr[ée]sente(?:nt)?|signifie(?:nt)?)\s+(.+)$/i;
const PRONOUN = /^(il|elle|ils|elles|ce|cela|ceci|c['’]|on|qui|dont|cette|cet|ces|celui|celle|leur|son|sa|ses|tout|toute|il s['’]agit)\b/i;

/** Définitions repérées : { term, answer, quote, loc } */
export function findDefinitions(blocks, title = '') {
  const defs = [];
  const seen = new Set();
  const add = (d) => {
    const k = normalize(d.term);
    if (!k || seen.has(k)) return;
    seen.add(k);
    defs.push(d);
  };
  for (const b of blocks) {
    if (b.kind === 'heading' || (title && normalize(b.text) === normalize(title))) continue;
    const content = stripBullet(b.text);
    const colon = content.match(/^([^:]{2,60}?)\s*:\s+(.{8,})$/);
    if (colon) {
      const term = colon[1].trim();
      const w = countWords(term);
      if (w >= 1 && w <= 6 && !NOT_TERMS.test(term) && countWords(colon[2]) >= 4 && !/\|/.test(content)) {
        add({ term, answer: colon[2].trim(), quote: b.text, loc: b.loc, kind: 'colon' });
        continue;
      }
    }
    for (const sentence of splitSentences(content)) {
      const s = sentence.replace(/[.;]$/, '');
      const onParle = s.match(/^On parle (?:de |d['’])(.{2,60}?)\s+(lorsqu(?:e\s+|['’])|quand\s+|si\s+|en cas de\s+)(.+)$/i);
      if (onParle) { add({ term: onParle[1], answer: sentence, quote: sentence, loc: b.loc, kind: 'onparle' }); continue; }
      const onAppelle = s.match(/^On (?:appelle|nomme|d[ée]signe par)\s+(.{2,60}?)\s*,?\s+(l['’]|le |la |les |un |une |des )(.+)$/i);
      if (onAppelle) { add({ term: onAppelle[1], answer: sentence, quote: sentence, loc: b.loc, kind: 'sentence' }); continue; }
      const def = s.match(DEF_VERBS);
      if (def) {
        const term = (def[1] || def[4]).trim();
        if (countWords(term) <= 7 && !PRONOUN.test(term) && countWords(s) >= 5) add({ term, answer: sentence, quote: sentence, loc: b.loc, kind: 'sentence' });
      }
    }
  }
  return defs;
}

/** Listes : un titre (ou une ligne finissant par « : ») suivi d'au moins 2 puces. */
export function findLists(blocks) {
  const lists = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const head = stripBullet(b.text);
    const isIntro = (b.kind === 'heading' || /:\s*$/.test(b.text)) && countWords(head) <= 18 && !OBJ_HEAD.test(head);
    if (!isIntro) continue;
    const items = [];
    let j = i + 1;
    while (j < blocks.length && (blocks[j].kind === 'bullet' || BULLET_RE.test(blocks[j].text)) && items.length < 15) {
      if (blocks[j].seg !== b.seg && blocks[j].kind !== 'bullet') break;
      items.push({ text: stripBullet(blocks[j].text), loc: blocks[j].loc });
      j++;
    }
    const clean = items.filter((it) => countWords(it.text) >= 1 && it.text.length <= 220);
    const avgWords = clean.reduce((n, it) => n + countWords(it.text), 0) / (clean.length || 1);
    const listTitle = head.replace(/\s*:\s*$/, '').replace(/\s+(?:sont(?: les suivant(?:e)?s)?|est|comprennent|comprend|incluent|regroupent)$/i, '').trim();
    // Une suite de phrases (définitions…) n'est pas une liste à citer.
    if (clean.length >= 2 && avgWords <= 9 && !/d[ée]finitions?$/i.test(listTitle) && !NOT_TERMS.test(listTitle)) {
      lists.push({ title: listTitle, rawTitle: head, items: clean, loc: b.loc, startIdx: i });
      i = j - 1;
    }
  }
  return lists;
}

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const pickOthers = (pool, exclude, n) => shuffle(pool.filter((x) => !exclude(x))).slice(0, n);
const cite = (loc, quote) => ({ loc, quote });

// ---------- Flashcards ----------
export function makeFlashcards(defs, lists) {
  const cards = [];
  for (const d of defs) {
    cards.push({ type: 'flashcard', front: `Définissez : ${d.term}`, back: d.answer, source: cite(d.loc, d.quote) });
  }
  for (const l of lists) {
    const front = /\?$/.test(l.title) ? l.title : `Citez : ${l.title}`;
    cards.push({ type: 'flashcard', front, back: l.items.map((it) => `• ${it.text}`).join('\n'), source: cite(l.loc, `${l.rawTitle} ${l.items.map((x) => x.text).join(' ; ')}`) });
  }
  return cards.slice(0, 120);
}

// ---------- QCM (pharmacologie, botanique, immunobiologie, parasitologie–mycologie) ----------
export function makeQcm(defs, lists) {
  const qcm = [];
  const sentenceDefs = defs.map((d) => ({ ...d, masked: d.kind === 'colon' ? d.answer : maskTerm(d.answer, d.term) }))
    .filter((d) => d.masked.length >= 15 && d.masked.length <= 320);

  if (sentenceDefs.length >= 4) {
    for (const d of sentenceDefs) {
      const others = pickOthers(sentenceDefs, (x) => x === d || normalize(x.masked) === normalize(d.masked), 3);
      if (others.length < 3) continue;
      qcm.push({
        type: 'qcm', multi: false,
        prompt: `Selon le cours, quelle proposition correspond à : « ${withoutArticle(d.term)} » ?`,
        options: shuffle([{ text: d.masked, correct: true }, ...others.map((o) => ({ text: o.masked, correct: false }))]),
        explanation: `Le cours indique : « ${d.quote} »`,
        source: cite(d.loc, d.quote),
      });
    }
    for (const d of shuffle(sentenceDefs).slice(0, 15)) {
      const others = pickOthers(sentenceDefs, (x) => normalize(x.term) === normalize(d.term), 3);
      if (others.length < 3) continue;
      qcm.push({
        type: 'qcm', multi: false,
        prompt: `Selon le cours, de quelle notion s’agit-il ? « ${d.masked} »`,
        options: shuffle([{ text: withoutArticle(d.term), correct: true }, ...others.map((o) => ({ text: withoutArticle(o.term), correct: false }))]),
        explanation: `Le cours indique : « ${d.quote} »`,
        source: cite(d.loc, d.quote),
      });
    }
  }

  const allItems = lists.flatMap((l) => l.items.map((it) => ({ ...it, list: l })));
  for (const l of lists) {
    if (l.items.length < 2) continue;
    const inList = new Set(l.items.map((x) => normalize(x.text)));
    const distractors = pickOthers(allItems, (x) => x.list === l || inList.has(normalize(x.text)) || x.text.length > 160, 5);
    if (distractors.length < 2) continue;
    const nCorrect = 1 + Math.floor(Math.random() * Math.min(4, l.items.length));
    const correct = shuffle(l.items).slice(0, nCorrect);
    const wrong = distractors.slice(0, 5 - correct.length);
    qcm.push({
      type: 'qcm', multi: true,
      prompt: `Selon le cours, parmi les propositions suivantes, lesquelles sont citées dans : « ${l.title} » ?`,
      options: shuffle([...correct.map((x) => ({ text: x.text, correct: true })), ...wrong.map((x) => ({ text: x.text, correct: false, from: x.list.title }))]),
      explanation: `Dans « ${l.title} » (${l.loc}), le cours cite : ${l.items.map((x) => x.text).join(' ; ')}.` +
        (wrong.length ? ` Les autres propositions appartiennent à d’autres parties du cours (${[...new Set(wrong.map((w) => `« ${w.list.title} »`))].join(', ')}).` : ''),
      source: cite(l.loc, `${l.rawTitle} ${l.items.map((x) => x.text).join(' ; ')}`),
    });
  }
  return qcm.slice(0, 60);
}

// ---------- CROCS (sémiologie) ----------
const STOP = new Set(normalize('les des une un le la du de et en au aux pour par avec sans dans sur chez son ses leur leurs cette ces cet ainsi que qui quoi dont est sont etre avoir plus moins tres principaux principales principale principal differents differentes savoir connaitre selon chez patient cours chapitre').split(' '));
const stem = (w) => w.slice(0, 6);
const keywords = (text) => normalize(text).split(' ').filter((w) => w.length >= 4 && !STOP.has(w)).map(stem);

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

/** « Décrire les signes de X » → « Décrivez les signes de X. » */
export function objectiveToQuestion(obj) {
  const words = obj.split(/\s+/);
  const verb = normalize(words[0]);
  const rest = words.slice(1).join(' ').replace(/[.;:]$/, '');
  const head = VERBS[verb];
  if (!head) return `Selon le cours : ${obj.replace(/[.;:]$/, '')} ?`;
  const interrogative = /^(Comment|Quand|Que)/.test(head);
  return `${head} ${rest}${interrogative ? ' ?' : '.'}`;
}

function sectionsFromHeadings(blocks, excluded, title = '') {
  const sections = [];
  let cur = null;
  blocks.forEach((b, i) => {
    if (excluded.has(i)) return;
    if (b.kind === 'heading' && title && normalize(b.text) === normalize(title)) { if (cur && cur.lines.length) sections.push(cur); cur = null; return; }
    if (b.kind === 'heading') {
      if (cur && cur.lines.length) sections.push(cur);
      cur = { title: b.text.replace(/\s*:$/, ''), loc: b.loc, lines: [], start: i };
    } else if (cur) {
      if (cur.lines.length < 40) cur.lines.push(b);
    }
  });
  if (cur && cur.lines.length) sections.push(cur);
  // Diapositives « (suite) » : on regroupe les sections de même titre qui se suivent.
  const merged = [];
  for (const s of sections) {
    const prev = merged[merged.length - 1];
    if (prev && normalize(prev.title.replace(/\(suite\)|suite/gi, '')) === normalize(s.title.replace(/\(suite\)|suite/gi, ''))) prev.lines.push(...s.lines);
    else merged.push({ ...s, lines: [...s.lines] });
  }
  return merged;
}

/** Regroupe des lignes par page / diapositive pour afficher les sources. */
function groupByLoc(lines) {
  const parts = [];
  for (const l of lines) {
    const last = parts[parts.length - 1];
    if (last && last.loc === l.loc) last.lines.push(l.text);
    else parts.push({ loc: l.loc, lines: [l.text] });
  }
  return parts;
}

export function answerForObjective(obj, blocks, sections, excluded, defs = []) {
  const kw = [...new Set(keywords(obj).filter((k) => !Object.keys(VERBS).map(stem).includes(k)))];
  if (!kw.length) return null;
  // « Définir X » : la définition de X présente dans le cours.
  if (/^d[ée]finir\b/i.test(obj)) {
    const d = defs.find((x) => { const t = keywords(x.term); return t.length && t.every((k) => kw.includes(k)); });
    if (d) return { parts: [{ loc: d.loc, lines: [d.quote] }], via: 'definition' };
  }
  const score = (text) => {
    const words = new Set(keywords(text));
    return kw.filter((k) => words.has(k)).length;
  };
  // 1) Une section dont le titre correspond à l'objectif.
  let best = null;
  for (const s of sections) {
    const sc = score(s.title);
    const ratio = sc / kw.length;
    if (sc >= 1 && ratio >= 0.34 && (!best || sc > best.sc)) best = { s, sc };
  }
  if (best) {
    const lines = best.s.lines.slice(0, 25);
    return { parts: groupByLoc([{ text: best.s.title, loc: best.s.loc }, ...lines]), via: 'section', section: best.s };
  }
  // 2) Sinon, les lignes du cours qui partagent le plus de mots-clés avec l'objectif.
  const need = Math.max(2, Math.ceil(kw.length / 2));
  const scored = blocks.map((b, i) => ({ b, i, sc: excluded.has(i) ? 0 : score(b.text) })).filter((x) => x.sc >= Math.min(need, kw.length));
  if (!scored.length) return null;
  const top = scored.sort((a, b) => b.sc - a.sc).slice(0, 6).sort((a, b) => a.i - b.i);
  // On ajoute les puces qui suivent directement une ligne retenue (souvent la réponse).
  const idx = new Set();
  for (const t of top) {
    idx.add(t.i);
    for (let j = t.i + 1; j < blocks.length && j <= t.i + 8 && (blocks[j].kind === 'bullet' || BULLET_RE.test(blocks[j].text)); j++) if (!excluded.has(j)) idx.add(j);
  }
  return { parts: groupByLoc([...idx].sort((a, b) => a - b).map((i) => blocks[i])), via: 'lignes' };
}

const overlap = (a, b) => { const ka = new Set(keywords(a)); const kb = keywords(b); return kb.length ? kb.filter((k) => ka.has(k)).length / kb.length : 0; };

export function makeCrocs(blocks, objectives, excluded, defs, lists, title = '') {
  const crocs = [];
  const sections = sectionsFromHeadings(blocks, excluded, title);
  // Les lignes de la page de titre (titre du cours, université…) ne servent jamais de réponse.
  if (title) blocks.forEach((b, i) => { if (normalize(b.text) === normalize(title)) excluded.add(i); });
  if (objectives.length) {
    for (const o of objectives) {
      const ans = answerForObjective(o.text, blocks, sections, excluded, defs);
      if (!ans) {
        crocs.push({ type: 'croc', objective: o.text, prompt: objectiveToQuestion(o.text), answerParts: [], noAnswer: true,
          answerNote: 'Le cours ne contient pas de passage qui traite clairement de cet objectif. Aucune réponse n’a été inventée.', source: cite(o.loc, o.text) });
        continue;
      }
      crocs.push({ type: 'croc', objective: o.text, prompt: objectiveToQuestion(o.text), answerParts: ans.parts, source: cite(ans.parts[0].loc, ans.parts[0].lines[0]) });
      // Questions complémentaires tirées de la partie du cours correspondant à l'objectif.
      if (ans.section) {
        const inSection = (loc) => ans.parts.some((p) => p.loc === loc);
        const secTexts = new Set(ans.section.lines.map((l) => normalize(l.text)));
        lists.filter((l) => inSection(l.loc) && l.items.some((it) => secTexts.has(normalize(it.text))) && normalize(l.title) !== normalize(ans.section.title) && overlap(l.title, o.text) < 0.6).slice(0, 2)
          .forEach((l) => crocs.push({ type: 'croc', objective: o.text, prompt: `Citez : ${l.title}`, answerParts: [{ loc: l.loc, lines: l.items.map((x) => `• ${x.text}`) }], source: cite(l.loc, l.title) }));
        defs.filter((d) => secTexts.has(normalize(d.quote)) || ans.section.lines.some((l) => l.text.includes(d.quote))).slice(0, 2)
          .forEach((d) => crocs.push({ type: 'croc', objective: o.text, prompt: `Définissez : ${d.term}`, answerParts: [{ loc: d.loc, lines: [d.answer] }], source: cite(d.loc, d.quote) }));
      }
    }
  } else {
    for (const s of sections.filter((x) => x.lines.length >= 2).slice(0, 30)) {
      crocs.push({ type: 'croc', objective: null, prompt: `Que dit le cours sur : « ${s.title} » ?`,
        answerParts: groupByLoc(s.lines.slice(0, 25)), source: cite(s.loc, s.title) });
    }
  }
  // Pas de doublons de question.
  const seen = new Set();
  return crocs.filter((c) => { const k = normalize(c.prompt); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 80);
}

/**
 * Analyse complète + génération. mode = 'crocs' (sémiologie) ou 'qcm' (autres matières).
 * Renvoie { objectives, notions, items, report }
 */
export function generateAll(segments, mode, title = '') {
  const blocks = toBlocks(segments);
  const { objectives, usedIdx } = extractObjectives(blocks);
  const contentBlocks = blocks.filter((_, i) => !usedIdx.has(i));
  const defs = findDefinitions(contentBlocks, title);
  const lists = findLists(contentBlocks);
  const notions = extractNotions(contentBlocks, defs);
  const flashcards = makeFlashcards(defs, lists);
  const qcm = mode === 'qcm' ? makeQcm(defs, lists) : [];
  const crocs = mode === 'crocs' ? makeCrocs(blocks, objectives, new Set(usedIdx), defs, lists, title) : [];
  const warnings = [];
  if (!objectives.length) warnings.push('Aucun objectif pédagogique n’a été trouvé dans ce document.' + (mode === 'crocs' ? ' Les CROCS ont été construits à partir des titres du cours.' : ''));
  if (!flashcards.length) warnings.push('Aucune définition ni liste structurée n’a été repérée : aucune flashcard automatique. Tu peux en créer manuellement.');
  if (mode === 'qcm' && !qcm.length) warnings.push('Le cours ne contient pas assez de définitions ou de listes pour fabriquer des QCM fiables sans sortir du cours.');
  const noAns = crocs.filter((c) => c.noAnswer).length;
  if (noAns) warnings.push(`${noAns} objectif${noAns > 1 ? 's' : ''} sans passage correspondant clairement dans le cours (signalé${noAns > 1 ? 's' : ''}, sans réponse inventée).`);
  return {
    objectives: objectives.map(({ text, loc }) => ({ text, loc })),
    notions,
    items: [...flashcards, ...qcm, ...crocs],
    report: { flashcards: flashcards.length, qcm: qcm.length, crocs: crocs.length, definitions: defs.length, lists: lists.length, warnings },
  };
}
