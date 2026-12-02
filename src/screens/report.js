// « Signaler une erreur » pendant une révision : retirer la question ou la corriger soi-même.
import { db } from '../core/db.js';
import { choiceDialog, toast } from '../ui.js';

/** Renvoie 'retiree', 'modifier' ou null (annulé). */
export async function reportItem(item, returnHash = location.hash) {
  const k = await choiceDialog('Cette question te semble incorrecte ?', [
    { key: 'retirer', label: 'Retirer cette question', kind: 'danger' },
    { key: 'modifier', label: 'La corriger moi-même' },
  ], 'Une question retirée ne revient plus dans tes révisions ; tu peux la rétablir depuis la page du cours.');
  if (k === 'retirer') {
    await db.items.update(item.id, { disabled: true, reportedAt: Date.now() });
    item.disabled = true;
    toast('Question retirée de tes révisions.');
    return 'retiree';
  }
  if (k === 'modifier') {
    location.hash = `#/question/${item.id}?retour=${encodeURIComponent(returnHash)}`;
    return 'modifier';
  }
  return null;
}
