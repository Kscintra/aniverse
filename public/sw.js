/* AniVerse service worker — offline básico do app shell.
   Nunca cacheia chamadas de API (AniList/Supabase) nem POST. */
const CACHE = 'aniverse-v2';
const IMG_CACHE = 'aniverse-img-v2';
const MAX_IMAGES = 120;

// Mantém o cache de capas enxuto para não encher o aparelho.
async function trimImages() {
  const cache = await caches.open(IMG_CACHE);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_IMAGES))) {
    await cache.delete(key);
  }
}
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== IMG_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // APIs e dados dinâmicos: sempre rede. (Capas vêm de s4.anilist.co e
  // são imagens: essas entram no cache de imagens logo abaixo.)
  if (request.destination !== 'image' &&
      (url.hostname === 'graphql.anilist.co' || url.hostname.endsWith('supabase.co'))) return;

  // Navegação: rede primeiro, cai para o shell em cache offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Imagens (capas/banners): cache primeiro com limite de itens.
  if (request.destination === 'image') {
    event.respondWith(
      caches.open(IMG_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(request, response.clone());
          trimImages();
        }
        return response;
      })
    );
    return;
  }

  // Arquivos estáticos do próprio site: cache primeiro, atualiza em segundo plano.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
