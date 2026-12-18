// DiabaAI Offline-First & Lockscreen Push Service Worker
const CACHE_NAME = 'diaba-ai-cache-v6';
const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/favicon.ico'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const assetUrl of APP_SHELL_URLS) {
        try {
          const response = await fetch(assetUrl, { cache: 'reload' });
          if (response && response.ok) {
            await cache.put(assetUrl, response.clone());
          }
        } catch {
          // Continue caching remaining shell assets
        }
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          // Keep current cache and any Workbox / font caches; only remove old diaba-ai-cache-* versions
          if (key.startsWith('diaba-ai-cache-') && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve();
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Helper: fetch with timeout for navigation requests so poor/offline mobile networks fall back quickly to cache
function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Network timeout'));
    }, timeoutMs);

    fetch(request)
      .then((response) => {
        clearTimeout(timer);
        resolve(response);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never intercept non-GET, API routes, or Service Worker scripts themselves
  if (
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/sw.js' ||
    url.pathname === '/push-sw.js' ||
    url.pathname === '/registerSW.js'
  ) {
    return;
  }

  // Allow Google Fonts caching for offline typography
  if (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && (response.status === 200 || response.type === 'opaque')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, clone)).catch(() => {});
          }
          return response;
        });
      })
    );
    return;
  }

  // Only handle same-origin requests beyond this point
  if (url.origin !== self.location.origin) {
    return;
  }

  // Skip Vite dev raw source modules in development
  if (
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.endsWith('.tsx') ||
    url.pathname.endsWith('.ts')
  ) {
    return;
  }

  // 1. HTML Navigation requests (e.g. /, /index.html, /?source=pwa, /?tab=diary):
  // Network-First with fast timeout, caching under '/' and '/index.html', with guaranteed offline fallback ignoring query params
  if (
    event.request.mode === 'navigate' ||
    event.request.destination === 'document' ||
    url.pathname === '/' ||
    url.pathname === '/index.html'
  ) {
    event.respondWith(
      fetchWithTimeout(event.request, 4000)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copyForRoot = networkResponse.clone();
            const copyForIndex = networkResponse.clone();
            const copyForReq = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('/', copyForRoot);
              cache.put('/index.html', copyForIndex);
              cache.put(event.request, copyForReq);
            }).catch(() => {});
          }
          return networkResponse;
        })
        .catch(async () => {
          // Check exact request, then ignoreSearch on '/index.html' and '/' across all caches (including Workbox precache)
          const directMatch = await caches.match(event.request, { ignoreSearch: true });
          if (directMatch) return directMatch;

          const indexMatch = await caches.match('/index.html', { ignoreSearch: true });
          if (indexMatch) return indexMatch;

          const rootMatch = await caches.match('/', { ignoreSearch: true });
          if (rootMatch) return rootMatch;

          return Response.error();
        })
    );
    return;
  }

  // 2. Fingerprinted build assets (/assets/*) -> Cache-First for instant offline startup, with background update
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(event.request, { ignoreSearch: true }).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            }).catch(() => {});
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // 3. All other static assets (manifest, icons, images, fonts, json): Network-First with full cache storage & fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          }).catch(() => {});
        }
        return networkResponse;
      })
      .catch(async () => {
        const cachedResponse = await caches.match(event.request, { ignoreSearch: true });
        if (cachedResponse) return cachedResponse;
        return Response.error();
      })
  );
});

// Import shared Web Push & Lockscreen notification handlers
try {
  importScripts('/push-sw.js');
} catch (err) {
  console.warn('[SW] Inline fallback if importScripts fails:', err);
}
