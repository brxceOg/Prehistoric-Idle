const CACHE = "prehistoric-idle-shell-v6";
const CORE = ["./", "./index.html", "./styles.css", "./manifest.webmanifest", "./src/main.js", "./src/world.js", "./src/camera.js", "./src/renderer.js", "./src/storage.js", "./src/assets.js", "./IMG_1654.jpeg", "./IMG_1658.jpeg", "./IMG_1659.jpeg", "./IMG_1662.jpeg"];
self.addEventListener("install", event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE))); self.skipWaiting(); });
self.addEventListener("activate", event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))); self.clients.claim(); });
self.addEventListener("fetch", event => {
 if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
 event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
  if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put(event.request, copy)); }
  return response;
 })));
});
