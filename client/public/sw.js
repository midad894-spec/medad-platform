const CACHE_NAME = "medad-shell-v4";
const APP_SHELL = ["/", "/manifest.webmanifest", "/icons/medad-192.png", "/icons/medad-512.png"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).catch(() => undefined));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const request = event.request;
  // احصل دائمًا على HTML وملفات التطبيق الحالية حتى لا تشير إلى حزم محذوفة.
  if (request.mode === "navigate" || request.destination === "script" || request.destination === "style") {
    event.respondWith(fetch(request, { cache: "no-store" }).catch(() => caches.match(request).then(cached => cached || caches.match("/"))));
    return;
  }
  if (request.destination === "audio" || request.destination === "video") {
    event.respondWith(caches.open("medad-media-v1").then(cache => cache.match(request, { ignoreVary: true }).then(cached => cached || cache.match(new Request(request.url), { ignoreVary: true })).then(cached => cached || fetch(request))));
    return;
  }
  event.respondWith(fetch(request).catch(() => caches.match(request)));
});
