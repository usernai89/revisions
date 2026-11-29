// Notifications côté appli : autorisation, rappels programmés, cloche.
import { registerSW } from 'virtual:pwa-register';
import { db, getSetting, setSetting } from './core/db.js';
import { getReminderSettings, pendingSlots, upcomingSlots, sendSlot } from './core/reminders.js';
import { buildReminders } from './core/planning.js';
import { todayStr } from './core/dates.js';

let timers = [];

export const notifSupported = () => 'Notification' in window && 'serviceWorker' in navigator;
export const permission = () => (notifSupported() ? Notification.permission : 'unsupported');

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.ready;
}

export function initNotifications() {
  try { registerSW({ immediate: true }); } catch (e) { console.warn('Service worker non enregistré', e); }
  checkNow();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkNow(); });
}

/** Envoie les rappels en retard, programme ceux d'aujourd'hui, enregistre la synchro périodique. */
export async function checkNow() {
  timers.forEach(clearTimeout);
  timers = [];
  refreshBell();
  const settings = await getReminderSettings();
  if (!settings.enabled || permission() !== 'granted') return;
  const reg = await registration();
  if (!reg) return;
  for (const slot of await pendingSlots()) await sendSlot(reg, slot);
  for (const { slot, delay } of await upcomingSlots()) {
    if (delay < 2 ** 31 - 1) timers.push(setTimeout(() => sendSlot(reg, slot).then(refreshBell), delay + 500));
  }
  await registerPeriodic(reg);
}

async function registerPeriodic(reg) {
  if (!('periodicSync' in reg)) return 'indisponible';
  try {
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (status.state !== 'granted') return 'refusee';
    await reg.periodicSync.register('medstudy-rappels', { minInterval: 60 * 60 * 1000 });
    return 'active';
  } catch {
    return 'indisponible';
  }
}

/** État technique de la synchronisation en arrière-plan (affiché dans la page Notifications). */
export async function backgroundStatus() {
  const reg = await registration();
  if (!reg || !('periodicSync' in reg)) return 'indisponible';
  try {
    const tags = await reg.periodicSync.getTags();
    if (tags.includes('medstudy-rappels')) return 'active';
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
    return status.state === 'granted' ? 'inactive' : 'refusee';
  } catch {
    return 'indisponible';
  }
}

export async function enableNotifications() {
  if (!notifSupported()) throw new Error('Ce navigateur ne permet pas les notifications.');
  const result = await Notification.requestPermission();
  const s = await getReminderSettings();
  s.enabled = result === 'granted';
  await setSetting('reminders', s);
  await checkNow();
  return result;
}

export async function saveReminderSettings(s) {
  await setSetting('reminders', s);
  await checkNow();
}

export async function testNotification() {
  const reg = await registration();
  if (!reg) throw new Error('Service worker indisponible (ouvre l’application depuis son adresse HTTPS).');
  await reg.showNotification('MedStudy de Iss Boly', {
    body: 'Les notifications fonctionnent. Tes rappels arriveront ici.', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png',
    tag: 'medstudy-test', lang: 'fr', data: { href: '#/notifications' },
  });
}

/** Rappels non lus = pastille rouge sur la cloche. */
export async function refreshBell() {
  const bell = document.getElementById('bell');
  if (!bell) return;
  const list = await buildReminders();
  const seen = new Set(await getSetting('seenReminders', []));
  const unseen = list.filter((r) => !seen.has(r.key)).length;
  bell.querySelector('.badge')?.remove();
  if (unseen) bell.insertAdjacentHTML('beforeend', `<span class="badge">${unseen}</span>`);
}

export async function markRemindersSeen(keys) {
  const today = todayStr();
  const old = (await getSetting('seenReminders', [])).filter((k) => k.startsWith(today));
  await setSetting('seenReminders', [...new Set([...old, ...keys])]);
  refreshBell();
}

export { db };
