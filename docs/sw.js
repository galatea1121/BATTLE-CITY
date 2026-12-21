const prefix = "battle-city-record:" + self.registration.scope + ":";
const CACHE = prefix + "1.0.4",
  assets = [
    "./",
    "index.html",
    "style.css",
    "arena.webp",
    "drive-config.js",
    "theme.js",
    "manifest.webmanifest",
    "brand.webp","maskable.png","center.html",
    "icon192.png",
    "icon512.png",
    "core.js",
    "app.js",
    "data.js",
    "records.js",
    "sync.js",
    "studio.js",
    "peer.js",
    "qr-code.js",
    "qr-read.js",
    "vision.js",
    "maker.js",
    "render.js",
    "compat.js",
  ];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(assets.map((url) => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.method !== "GET" ||
    !assets.some(
      (a) => new URL(a, self.registration.scope).href === e.request.url,
    )
  )
    return;
  if (e.request.url === new URL("drive-config.js", self.registration.scope).href) {
    // Apply a new deployment's public client ID even when the main bundle is cached.
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(e.request, {cache: "no-store"});
        if (response.ok && !response.redirected && response.headers.get("Content-Type")?.includes("javascript")) {
          await cache.put(e.request, response.clone());
          return response;
        }
      } catch {
        // Offline launch uses the last known client configuration.
      }
      return (await cache.match(e.request)) || new Response("", {headers: {"Content-Type":"text/javascript"}});
    })());
    return;
  }
  e.respondWith(
    caches.open(CACHE).then((cache) => cache.match(e.request)).then((r) => r || fetch(e.request)),
  );
});
