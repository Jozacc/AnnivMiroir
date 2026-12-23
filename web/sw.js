const scope = self.registration.scope;
const prefix = "anniv-miroir-" + encodeURIComponent(scope) + "-";
const cacheName = prefix + "v3";
const files = ["./", "./style.css", "./runtime.js", "./core.js", "./app.js", "./modules.js", "./manifest.webmanifest",
  "./icon.svg", "./manager-192.png", "./manager-512.png", "./apple-touch-icon-manager-v3.png"].map(p => new URL(p, scope).href);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || !files.includes(event.request.url)) return;
  event.respondWith(fetch(event.request).then(response => {
    if (!response.ok) return response;
    return caches.open(cacheName).then(cache => cache.put(event.request, response.clone()))
      .then(() => response).catch(() => response);
  }).catch(() => caches.match(event.request)));
});
