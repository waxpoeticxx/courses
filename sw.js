const CACHE_NAME = 'courses-v1';
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/manifest.json',
  'https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=DM+Sans:ital,wght@0,300;0,400;0,500;1,300&display=swap'
];

// ─── INSTALL: Mettre en cache les assets ───────────────────────────────────
self.addEventListener('install', event => {
  console.log('Service Worker install');
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      console.log('Mise en cache des assets');
      return cache.addAll(ASSETS_TO_CACHE).catch(err => {
        console.warn('Erreur mise en cache:', err);
        // Continuer même si certains assets échouent (ex: fonts)
        return cache.addAll(['/']);
      });
    })
  );
  self.skipWaiting();
});

// ─── ACTIVATE: Nettoyer les anciens caches ─────────────────────────────────
self.addEventListener('activate', event => {
  console.log('Service Worker activate');
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('Suppression ancien cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// ─── FETCH: Stratégie cache-first (offline-first) ──────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignorer les requêtes non-GET
  if (request.method !== 'GET') return;

  // Ignorer les requêtes externes
  if (url.origin !== location.origin) {
    // Mais try de cacher les fonts si possible
    if (request.url.includes('fonts.googleapis.com')) {
      event.respondWith(
        caches.match(request).then(response => {
          if (response) return response;
          return fetch(request).then(res => {
            if (!res || res.status !== 200) return res;
            const cache = caches.open(CACHE_NAME);
            cache.then(c => c.put(request, res.clone()));
            return res;
          }).catch(() => {
            // Offline: retourner un fallback vide
            return new Response('', { status: 500 });
          });
        })
      );
    }
    return;
  }

  // Stratégie: Cache first, fallback network, fallback offline
  event.respondWith(
    caches.match(request).then(response => {
      if (response) {
        return response;
      }
      return fetch(request).then(res => {
        // Ne pas cacher les réponses non-réussies
        if (!res || res.status !== 200) return res;
        
        // Cloner la réponse avant de la cacher
        const resClone = res.clone();
        caches.open(CACHE_NAME).then(cache => {
          cache.put(request, resClone);
        });
        return res;
      }).catch(() => {
        // Offline et pas de cache: retourner la version cachée de /
        return caches.match('/').then(response => {
          return response || new Response('Hors ligne - réessayez quand la connexion revient', {
            status: 503,
            statusText: 'Service Unavailable'
          });
        });
      });
    })
  );
});
