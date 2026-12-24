const CACHE_VERSION = 'omni-tune-v5'
const PRECACHE_URLS = [
  '/',
  '/Muse.png',
  '/manifest.webmanifest',
  '/runtime-config.js',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') {
    return
  }

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) {
    return
  }

  // Never intercept API, audio streaming/proxy, downloads or byte-range requests.
  if (
    url.pathname.startsWith('/api') ||
    url.pathname.startsWith('/downloads') ||
    url.pathname.startsWith('/audio') ||
    request.headers.has('range')
  ) {
    return
  }

  // Navigations: network-first, fall back to cached shell (offline).
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE_VERSION).then((cache) => cache.put('/', copy)).catch(() => undefined)
          }
          return response
        })
        .catch(() => caches.match('/').then((cached) => cached || Response.error()))
    )
    return
  }

  // Always network-first for runtime config and the worker itself.
  if (url.pathname === '/runtime-config.js' || url.pathname === '/sw.js') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(request).then((cached) => cached || Response.error())
      )
    )
    return
  }

  // Static build assets: cache-first, then network with cache fill.
  if (url.pathname.startsWith('/assets/') || /\.(?:png|svg|webp|woff2?|css|js)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached
        }
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy)).catch(() => undefined)
          }
          return response
        })
      })
    )
  }
})
