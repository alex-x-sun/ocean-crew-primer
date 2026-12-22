// Offline support. At build time vite.config.js replaces the two placeholders below with the
// list of the app's files and a content hash, so the app (lessons, fonts, drawings, the 3D code)
// is saved on the first visit and opens later with no signal at all. The 3D boat models
// (models/*.glb) are not in that list: each is saved the first time it is shown (see `fetch`).
const VERSION = '__SW_VERSION__'
const PRECACHE = self.__PRECACHE__ || []
const CACHE = `crew-primer-${VERSION}`

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PRECACHE.map((p) => new Request(p, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('crew-primer-') && k !== CACHE) await caches.delete(k)
    await self.clients.claim()
    for (const c of await self.clients.matchAll()) c.postMessage({ type: 'offline-ready', version: VERSION })
  })())
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  if (req.mode === 'navigate') {
    // Network first so a new version shows up when online; the cached app when offline.
    e.respondWith((async () => {
      const c = await caches.open(CACHE)
      try {
        const r = await fetch(req)
        if (r.ok) c.put('./index.html', r.clone())
        return r
      } catch {
        return (await c.match('./index.html', { ignoreVary: true })) || (await c.match(req)) || Response.error()
      }
    })())
    return
  }
  // Static files: cache first, then network, and keep a copy. This is also how a boat model is saved
  // the first time it is used. A new build has a new cache name, so nothing stale survives an update.
  e.respondWith((async () => {
    const c = await caches.open(CACHE)
    const hit = await c.match(req, { ignoreSearch: true, ignoreVary: true })
    if (hit) return hit
    const r = await fetch(req)
    if (r.ok) c.put(req, r.clone())
    return r
  })())
})

self.addEventListener('message', (e) => {
  if (e.data === 'status') e.source?.postMessage({ type: 'offline-ready', version: VERSION, files: PRECACHE.length })
})
