self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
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
  const url = new URL(event.request.url)
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    !FILES.includes(url.pathname)
  )
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const match = await cache.match(url.pathname)
      return match || fetch(event.request)
    })(),
  )
})
