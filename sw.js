// Ancienne adresse GitHub Pages : ce service worker remplace celui de l'ancien outil installé,
// se retire tout seul, vide les caches et recharge les pages ouvertes (qui partent alors vers app.lintel.be).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  })());
});
