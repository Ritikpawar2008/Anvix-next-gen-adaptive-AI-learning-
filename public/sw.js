const name = 'anvix-shell-1';
const files = ['/offline.html', '/anvix-192.png', '/anvix-512.png'];
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(name).then((c) => c.addAll(files))),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const id of await caches.keys())
        if (id.startsWith('anvix-shell-') && id !== name) await caches.delete(id);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const req = e.request,
    url = new URL(req.url);
  if (
    req.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    req.headers.has('authorization')
  )
    return;
  if (req.mode === 'navigate')
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html', { cacheName: name })));
  else if (files.includes(url.pathname) && !url.search)
    e.respondWith(caches.match(req, { cacheName: name }).then((r) => r || fetch(req)));
});
self.addEventListener('push', (event) => {
  const { body, path, tag } = event.data.json();
  event.waitUntil(
    self.registration.showNotification('ANVIX', { body, icon: '/anvix-192.png', tag, data: path }),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const dest = new URL(e.notification.data, self.location.origin);
  if (
    dest.origin === self.location.origin &&
    ['/dashboard', '/practice', '/profile', '/mentor'].includes(dest.pathname)
  )
    e.waitUntil(self.clients.openWindow(dest.href));
});
