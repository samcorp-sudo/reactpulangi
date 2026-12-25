const CACHE_NAME = 'react-pulangi-member-v2';
const APP_SHELL = ['/members.html', '/manifest.webmanifest', '/react-icon-192.png', '/react-icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    requestUrl.origin !== self.location.origin ||
    requestUrl.pathname.startsWith('/api/')
  ) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/members.html')));
    return;
  }

  let cacheWrite = Promise.resolve();
  const responsePromise = caches.match(event.request).then((cached) => {
    if (cached) return cached;
    return fetch(event.request).then((response) => {
      if (response.ok) {
        const responseToCache = response.clone();
        cacheWrite = caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(event.request, responseToCache));
      }
      return response;
    });
  });
  event.respondWith(responsePromise);
  event.waitUntil(
    responsePromise
      .then(
        () => cacheWrite,
        () => undefined,
      )
      .catch((error) => {
        console.error('Could not cache the response.', error);
      }),
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text() || '' }; }
  const title = payload.title || 'REACT Philippines update';
  const options = {
    body: payload.body || 'A new member announcement is available.',
    icon: '/react-icon-192.png',
    badge: '/react-icon-192.png',
    tag: payload.tag || 'react-pulangi-announcement',
    data: { url: payload.url || '/members.html' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/members.html', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => client.url === target);
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  }));
});
