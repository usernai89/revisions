// Réglages des rappels et choix du rappel à envoyer (utilisé par l'appli ET le service worker).
import { db, getSetting } from './db.js';
import { todayStr } from './dates.js';
import { notificationFor } from './planning.js';

export const DEFAULT_REMINDERS = {
  enabled: false,
  slots: {
    matin: { on: false, time: '08:00', label: 'Rappel du matin (programme du jour)' },
    seance: { on: true, time: '20:15', label: 'Avant la séance (matière, cours à réviser, retards)' },
    objectifs: { on: true, time: '23:30', label: 'Point sur les objectifs du jour' },
  },
};

export async function getReminderSettings() {
  const saved = await getSetting('reminders', null);
  const base = structuredClone(DEFAULT_REMINDERS);
  if (!saved) return base;
  base.enabled = !!saved.enabled;
  for (const k of Object.keys(base.slots)) Object.assign(base.slots[k], saved.slots?.[k] ?? {});
  return base;
}

const minutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Rappels dont l'heure est passée aujourd'hui et qui n'ont pas encore été envoyés.
 * On ne rattrape pas un rappel plus de 3 heures après son heure (il serait inutile).
 */
export async function pendingSlots(now = new Date()) {
  const settings = await getReminderSettings();
  if (!settings.enabled) return [];
  const today = todayStr();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const out = [];
  for (const [slot, cfg] of Object.entries(settings.slots)) {
    if (!cfg.on) continue;
    const t = minutes(cfg.time);
    if (nowMin >= t && nowMin - t <= 180 && !(await db.notiflog.get(`${today}:${slot}`))) out.push(slot);
  }
  return out;
}

/** Délai (ms) jusqu'aux prochains rappels d'aujourd'hui. */
export async function upcomingSlots(now = new Date()) {
  const settings = await getReminderSettings();
  if (!settings.enabled) return [];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return Object.entries(settings.slots)
    .filter(([, c]) => c.on && minutes(c.time) > nowMin)
    .map(([slot, c]) => ({ slot, delay: (minutes(c.time) * 60 - (nowMin * 60 + now.getSeconds())) * 1000 }));
}

/** Envoie un rappel via le service worker (registration.showNotification) et le note comme envoyé. */
export async function sendSlot(registration, slot, now = new Date()) {
  const key = `${todayStr()}:${slot}`;
  if (await db.notiflog.get(key)) return false;
  await db.notiflog.put({ key, ts: Date.now() });
  const n = await notificationFor(slot, now);
  await registration.showNotification(n.title, {
    body: n.body,
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    tag: `medstudy-${slot}`,
    lang: 'fr',
    data: { href: n.href },
  });
  return true;
}
