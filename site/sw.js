// Service worker: mostra i promemoria inviati dal campionato.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let p = {};
  try { const j = e.data ? e.data.json() : {}; p = j.data || j.notification || j; } catch (x) { p = { body: e.data && e.data.text() }; }
  const title = p.title || 'Campionato CT Palagiano';
  e.waitUntil(self.registration.showNotification(title, {
    body: p.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: p.tag || undefined,
    data: { link: p.link || './' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.link || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
