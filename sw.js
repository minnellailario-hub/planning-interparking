'use strict';
// Service worker de la version web : permet d'installer le planning comme une application.
// Toujours la version en ligne d'abord (mises à jour immédiates) ; la copie locale ne sert que hors connexion.
const CACHE = 'planning-20261204210419';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // Supabase, ESPN : jamais en cache
  e.respondWith((async () => {
    try {
      const fresh = await fetch(e.request, { cache: 'no-store' });
      if (fresh.ok) (await caches.open(CACHE)).put(e.request, fresh.clone());
      return fresh;
    } catch {
      return (await caches.match(e.request)) || Response.error();
    }
  })());
});

// Notifications sur le téléphone : affichage (même quand l'outil est fermé) puis ouverture sur la bonne page.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Lintel', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Lintel', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
    data: { url: d.url || self.registration.scope, kind: d.kind || '' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { url, kind } = e.notification.data || {};
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // L'outil est déjà ouvert : on le met devant et il ouvre la page de l'alerte.
    const target = url ? new URL(url) : null;
    const w = wins.find(c => target && new URL(c.url).pathname === target.pathname) || wins[0];
    if (w) { await w.focus(); w.postMessage({ notif: kind }); return; }
    await self.clients.openWindow(url || self.registration.scope);
  })());
});
