const CACHE = "craghold-shell-v136";
const CORE = ["./", "./index.html", "./styles.css", "./manifest.webmanifest", "./CB689641-AFD3-4AFC-88D6-6522C2E47207.png", "./IMG_1762.png", "./src/main.js", "./src/time.js", "./src/world.js", "./src/camera.js", "./src/renderer.js", "./src/lighting.js", "./src/storage.js", "./src/assets.js", "./src/villagers.js", "./IMG_1658.jpeg", "./Gemini_Generated_Image_6ec33fd7c10e14e1.jpeg", "./IMG_1659.jpeg", "./IMG_1662.jpeg", "./IMG_1671.jpeg", "./IMG_1672.jpeg", "./IMG_1673.jpeg", "./IMG_1670.jpeg", "./IMG_1674.jpeg", "./IMG_1690.jpeg", "./IMG_1753.jpeg", "./IMG_1766.jpeg", "./IMG_1767.jpeg"];
self.addEventListener("install", event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE))); self.skipWaiting(); });
self.addEventListener("activate", event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))); self.clients.claim(); });
self.addEventListener("fetch", event => {
 if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
 event.respondWith((async () => {
  const cache = await caches.open(CACHE);
  try {
   const response = await fetch(event.request, { cache: "no-store" });
   if (response.ok) await cache.put(event.request, response.clone());
   return response;
  } catch (error) {
   const cached = await caches.match(event.request);
   if (cached) return cached;
   throw error;
  }
 })());
});
