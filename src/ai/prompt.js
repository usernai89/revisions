// Génération FACULTATIVE par IA (Claude) — consigne stricte + vérification.
// Toute question dont la citation ou la réponse ne se retrouve pas dans le cours est rejetée.
import { normalize } from '../analyze/text.js';

const S = (props, req = Object.keys(props)) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const str = { type: 'string' };
export const SCHEMA = S({
  flashcards: { type: 'array', items: S({ front: str, back: str, quote: str, location: str }) },
  qcm: { type: 'array', items: S({ prompt: str, options: { type: 'array', items: S({ text: str, correct: { type: 'boolean' } }) }, explanation: str, quote: str, location: str }) },
  crocs: { type: 'array', items: S({ objective: str, prompt: str, answer: str, quote: str, location: str }) },
});

export function courseAsText(segments) {
  return segments.map((s) => `[${s.loc}]\n${s.lines.map((l) => l.text).join('\n')}`).join('\n\n');
}

export function buildPrompt({ title, subjectName, mode, objectives, segments, count }) {
  const system = [
    'Tu prépares des exercices de révision pour une étudiante en médecine (Licence 3), en français.',
    'RÈGLE ABSOLUE : tu utilises EXCLUSIVEMENT le contenu du cours fourni. Tu n’ajoutes aucune connaissance extérieure, tu ne complètes pas le cours, tu n’inventes rien.',
    'Les réponses reprennent les formulations du cours (citations exactes ou très proches), sans modifier les écrits des professeurs.',
    'Pour chaque élément, "quote" est une citation EXACTE et continue du cours (copiée mot pour mot, au moins 8 mots) qui justifie la réponse, et "location" est le repère entre crochets qui la précède (ex. « Page 3 », « Diapositive 5 »).',
    'Si une information n’est pas dans le cours, ne crée pas l’élément.',
  ].join(' ');
  const tasks = mode === 'crocs'
    ? `Matière : sémiologie → AUCUN QCM ("qcm": []). Écris des CROCS (questions à réponse rédigée) élaborés à partir des objectifs pédagogiques : pour chaque objectif, 1 à 3 questions pertinentes, avec une réponse détaillée composée des passages du cours. Indique l’objectif concerné dans "objective". Ajoute aussi jusqu’à ${count} flashcards.`
    : `Écris jusqu’à ${count} QCM (4 ou 5 propositions, une ou plusieurs justes ; les propositions fausses doivent être clairement fausses d’après le cours) avec une justification fondée sur le cours, et jusqu’à ${count} flashcards. "crocs": [].`;
  const user = `Cours : ${title}\nMatière : ${subjectName}\nObjectifs pédagogiques repérés : ${objectives.length ? objectives.map((o) => `\n- ${o.text}`).join('') : 'aucun'}\n\n${tasks}\n\nTexte du cours :\n"""\n${courseAsText(segments)}\n"""`;
  return { system, user };
}

const trigrams = (t) => {
  const w = normalize(t).split(' ').filter(Boolean);
  const out = [];
  for (let i = 0; i + 2 < w.length; i++) out.push(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return out;
};
/** Part des groupes de 3 mots du texte qui figurent dans le cours. */
export function coverage(text, docNorm) {
  const g = trigrams(text);
  if (!g.length) return docNorm.includes(normalize(text)) ? 1 : 0;
  return g.filter((x) => docNorm.includes(x)).length / g.length;
}
export function quoteFound(quote, docNorm) {
  const q = normalize(quote);
  return q.split(' ').length >= 5 && docNorm.includes(q);
}

/** Vérifie la réponse de l'IA ; renvoie { items, rejected } au format de l'appli. */
export function verifyAiItems(data, segments, mode) {
  const docNorm = normalize(segments.flatMap((s) => s.lines.map((l) => l.text)).join(' '));
  const locs = new Set(segments.map((s) => s.loc));
  const items = [];
  let rejected = 0;
  const loc = (l) => (locs.has(String(l).replace(/[[\]]/g, '').trim()) ? String(l).replace(/[[\]]/g, '').trim() : 'Cours');
  for (const f of data?.flashcards ?? []) {
    if (f.front && f.back && quoteFound(f.quote, docNorm) && coverage(f.back, docNorm) >= 0.6) {
      items.push({ type: 'flashcard', origin: 'ia', front: f.front.trim(), back: f.back.trim(), source: { loc: loc(f.location), quote: f.quote } });
    } else rejected++;
  }
  if (mode === 'qcm') {
    for (const q of data?.qcm ?? []) {
      const options = (q.options ?? []).filter((o) => o.text?.trim());
      const ok = q.prompt && options.length >= 3 && options.some((o) => o.correct) && quoteFound(q.quote, docNorm) &&
        options.filter((o) => o.correct).every((o) => coverage(o.text, docNorm) >= 0.5 || docNorm.includes(normalize(o.text)));
      if (ok) {
        items.push({ type: 'qcm', origin: 'ia', prompt: q.prompt.trim(), multi: options.filter((o) => o.correct).length > 1,
          options: options.map((o) => ({ text: o.text.trim(), correct: !!o.correct })), explanation: `${q.explanation?.trim() || ''} Le cours indique : « ${q.quote} »`.trim(),
          source: { loc: loc(q.location), quote: q.quote } });
      } else rejected++;
    }
  }
  if (mode === 'crocs') {
    for (const c of data?.crocs ?? []) {
      if (c.prompt && c.answer && quoteFound(c.quote, docNorm) && coverage(c.answer, docNorm) >= 0.6) {
        items.push({ type: 'croc', origin: 'ia', objective: c.objective || null, prompt: c.prompt.trim(),
          answerParts: [{ loc: loc(c.location), lines: c.answer.split('\n').map((l) => l.trim()).filter(Boolean) }], source: { loc: loc(c.location), quote: c.quote } });
      } else rejected++;
    }
  }
  return { items, rejected };
}

export function parseAiJson(text) {
  const cleaned = String(text ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(cleaned); } catch { throw new Error('L’IA n’a pas répondu dans le format attendu. Réessaie.'); }
}
