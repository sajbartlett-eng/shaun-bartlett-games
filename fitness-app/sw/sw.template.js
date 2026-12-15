// Service worker template. The build replaces the two placeholders below and writes dist/sw.js.
// BUILD_ID changes whenever any built file changes, so every release gets its own cache
// and the old one is deleted. That is what makes updates actually reach an installed phone.
const BUILD_ID = '__BUILD_ID__';
const SHELL = 'shell-' + BUILD_ID;
const IMAGES = 'images-v1'; // exercise pictures, kept across releases
const MAX_IMAGES = 400;
const PRECACHE = __PRECACHE__;
const IMAGE_HOST = 'raw.githubusercontent.com';
const INDEX = new URL('index.html', self.registration.scope).href;

self.addEventListener('install', (event) => {
  // Do not skipWaiting here: the page offers "Update now" so a session is never reloaded under him.
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

async function networkFirstPage(request) {
  const cache = await caches.open(SHELL);
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 4000); // slow signal: use the saved copy
    const res = await fetch(request, { signal: ctl.signal });
    clearTimeout(timer);
    if (res.ok) cache.put(INDEX, res.clone());
    return res;
  } catch {
    return (await cache.match(INDEX)) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function imageFirst(request) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(request.url);
  if (hit) return hit;
  try {
    // cors mode gives a readable response, not an opaque one that eats storage quota
    const res = await fetch(new Request(request.url, { mode: 'cors' }));
    if (res.ok) {
      await cache.put(request.url, res.clone());
      const keys = await cache.keys();
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_IMAGES))) await cache.delete(k);
    }
    return res;
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === IMAGE_HOST) return void event.respondWith(imageFirst(req));
  if (url.origin !== self.location.origin) return; // GitHub sync and anything else: straight to the network
  if (url.pathname.endsWith('.mp4')) return; // demo videos stream from the network (range requests do not suit the cache)
  if (req.mode === 'navigate') return void event.respondWith(networkFirstPage(req));
  event.respondWith(cacheFirst(req));
});
