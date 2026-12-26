const CACHE_NAME = "ourspace-shell-v3";
const APP_SHELL = [
  "./",
  "./auth.html",
  "./index.html",
  "./chat.html",
  "./diary.html",
  "./play.html",
  "./memories.html",
  "./settings.html",
  "./offline.html",
  "./manifest.webmanifest",
  "./auth.css",
  "./style.css",
  "./pages.css",
  "./chat.css",
  "./auth.js",
  "./app.js",
  "./page-common.js",
  "./pwa.js",
  "./chat.js",
  "./diary.js",
  "./play.js",
  "./memories.js",
  "./settings.js",
  "./supabase-client.js",
  "./icons/ourspace.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("ourspace-shell-") && key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Never intercept Supabase, storage, auth API, or other cross-origin data.
  if (url.pathname.includes("/rest/") || url.pathname.includes("/auth/") || url.pathname.includes("/storage/")) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) || (await caches.match("./offline.html"));
      }
    })());
    return;
  }

  const isStaticAsset = /\.(?:css|js|svg|webmanifest)$/.test(url.pathname);
  if (isStaticAsset) {
    // Network-first keeps deployed fixes from being trapped behind an old cached bundle.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request, { cache: "no-cache" });
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        const cached = await caches.match(request);
        if (cached) return cached;
        throw new Error("Ourspace asset unavailable offline: " + request.url);
      }
    })());
  }
});