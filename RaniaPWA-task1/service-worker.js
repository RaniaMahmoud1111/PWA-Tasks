const CACHE_NAME = 'MyCaches';
const urlsToCache = [
  '/index.html',
  '/CSS/main.css',
  '/JS/main.js',
  '/page1.html',
  '/offline.html',
  '/404.html',
  '/manifest-and-icons/manifest.json'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(urlsToCache);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(event.request.url);
  const isNavigation = event.request.mode === 'navigate';
  const isPrecachedAsset = urlsToCache.some((cachedUrl) => {
    const normalized = cachedUrl.startsWith('/') ? cachedUrl : `/${cachedUrl}`;
    return event.request.url.endsWith(normalized);
  });

  if (isNavigation) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse.status === 404) {
            return caches.match('/404.html');
          }
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then((cacheResponse) => {
            return cacheResponse || caches.match('/offline.html');
          });
        })
    );
    return;
  }

  if (isPrecachedAsset) {
    event.respondWith(
      caches.match(event.request).then((cacheResponse) => {
        if (cacheResponse) {
          return cacheResponse;
        }
        return fetch(event.request)
          .then((networkResponse) => {
            if (!networkResponse || networkResponse.status !== 200) {
              return networkResponse;
            }
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
            return networkResponse;
          })
          .catch(() => caches.match('/offline.html'));
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then((cacheResponse) => {
          return cacheResponse || caches.match('/offline.html');
        });
      })
  );
});
