const CACHE = '__CACHE__'
const FILES = ['__FILES__']

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('casion-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  const { request: r } = e
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return
  // The page itself: newest first, saved copy when offline. Everything else has a hashed name.
  if (r.mode === 'navigate') e.respondWith(fetch(r).catch(() => caches.match('./')))
  else e.respondWith(caches.match(r).then((hit) => hit ?? fetch(r)))
})
