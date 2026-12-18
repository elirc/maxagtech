self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(CACHE)
      // Skip the HTTP cache: a host may serve the unversioned /app.js with a long max-age.
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('farmwise-') && name !== CACHE) await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  // Only same-origin GETs. Cross-origin requests (the weather API) always go to the network.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  // Page loads (any extensionless path, e.g. '/?field=x' or a stale deep link): serve the cached
  // app shell first, like '/', so the app opens offline; use the network only if it is missing.
  if (request.mode === 'navigate' && !/\.[a-z0-9]+$/i.test(url.pathname)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE)
        return (await cache.match('/')) || fetch(request)
      })(),
    )
    return
  }
  if (!FILES.includes(url.pathname)) return
  // Built assets are versioned by the cache name, so cache-first is safe.
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const match = await cache.match(url.pathname)
      return match || fetch(request)
    })(),
  )
})
