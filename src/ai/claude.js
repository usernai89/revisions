// Appel à Claude (Anthropic) avec la clé personnelle saisie dans les réglages.
// La clé reste sur le téléphone ; le texte du cours est envoyé à Anthropic à chaque génération.
import { SCHEMA, buildPrompt, parseAiJson, verifyAiItems } from './prompt.js';

export const DEFAULT_MODEL = 'claude-opus-5-5';
const FALLBACK_MODELS = ['claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-2', 'claude-fable-5-1', 'claude-sonnet-5-5'];

export async function generateWithClaude({ apiKey, model, course, subjectName, mode, count = 15 }) {
  if (!apiKey) throw new Error('Ajoute ta clé API dans les réglages pour utiliser l’IA.');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const chosen = model || DEFAULT_MODEL;
  const { system, user } = buildPrompt({ title: course.title, subjectName, mode, objectives: course.objectives ?? [], segments: course.segments, count });

  let response;
  try {
    const stream = client.beta.messages.stream({
      model: chosen,
      max_tokens: 64000,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      ...(FALLBACK_MODELS.includes(chosen) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    });
    response = await stream.finalMessage();
  } catch (error) {
    throw new Error(explainError(error, Anthropic));
  }
  if (response.stop_reason === 'refusal') throw new Error('L’IA a refusé de traiter ce cours.');
  if (response.stop_reason === 'max_tokens') throw new Error('Réponse trop longue, coupée. Réessaie avec moins de questions.');
  const text = response.content.find((b) => b.type === 'text')?.text;
  return verifyAiItems(parseAiJson(text), course.segments, mode);
}

function explainError(error, Anthropic) {
  if (error instanceof Anthropic.AuthenticationError) return 'Clé API refusée. Vérifie-la dans les réglages.';
  if (error instanceof Anthropic.PermissionDeniedError) return 'Cette clé n’a pas accès à ce modèle.';
  if (error instanceof Anthropic.NotFoundError) return 'Modèle introuvable. Vérifie son nom dans les réglages.';
  if (error instanceof Anthropic.RateLimitError) return 'Trop de demandes ou crédit épuisé. Réessaie plus tard.';
  if (error instanceof Anthropic.BadRequestError) return `Demande refusée par le service : ${error.message}`;
  if (error instanceof Anthropic.APIConnectionError) return 'Pas de connexion Internet (l’IA nécessite une connexion).';
  if (error instanceof Anthropic.APIError) return `Erreur du service (${error.status ?? '?'}). Réessaie plus tard.`;
  return error?.message || 'Erreur inconnue.';
}
