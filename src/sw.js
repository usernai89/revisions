// Service worker : hors ligne (mise en cache de l'appli) + rappels Android.
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { clientsClaim } from 'workbox-core';
import { pendingSlots, sendSlot } from './core/reminders.js';

self.skipWaiting();
clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
// /budget/ est une autre appli (Mon Budget) avec son propre service worker : on ne l'intercepte pas.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/\/budget(\/|$)/] }));

async function checkReminders() {
  for (const slot of await pendingSlots(new Date())) await sendSlot(self.registration, slot);
}

// Synchronisation périodique (Chrome Android, appli installée) : Chrome réveille
// le service worker de temps en temps, même appli fermée ; on envoie alors les rappels dus.
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'medstudy-rappels') event.waitUntil(checkReminders());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'check-reminders') event.waitUntil(checkReminders());
});

// Un appui sur la notification ouvre l'appli à la bonne page.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = event.notification.data?.href || '#/accueil';
  const url = new URL(`./${href}`, self.registration.scope).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) { await c.focus(); c.navigate?.(url); return; }
    }
    await self.clients.openWindow(url);
  })());
});

// Notifications « push » d'un serveur (non utilisé pour l'instant, prêt si un serveur est ajouté).
self.addEventListener('push', (event) => {
  const data = event.data?.json?.() ?? {};
  event.waitUntil(self.registration.showNotification(data.title || 'MedStudy', { body: data.body || '', icon: 'icons/icon-192.png', data: { href: data.href } }));
});
