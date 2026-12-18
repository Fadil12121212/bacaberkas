const CACHE_NAME = "bacaberkas-v7";

const STATIC_ASSETS = [
  "/",
  "/manifest.json",
  "/icon",
  "/apple-icon",
  "/icon-192",
  "/icon-512",
  "/pdf.worker.min.mjs",
  "/tesseract-worker.min.js",
  "/tessdata/ind.traineddata.gz",
  "/tessdata/eng.traineddata.gz",
  "/tesseract-core/tesseract-core.js",
  "/tesseract-core/tesseract-core.wasm",
  "/tesseract-core/tesseract-core.wasm.js",
  "/tesseract-core/tesseract-core-lstm.js",
  "/tesseract-core/tesseract-core-lstm.wasm",
  "/tesseract-core/tesseract-core-lstm.wasm.js",
  "/tesseract-core/tesseract-core-simd.js",
  "/tesseract-core/tesseract-core-simd.wasm",
  "/tesseract-core/tesseract-core-simd.wasm.js",
  "/tesseract-core/tesseract-core-simd-lstm.js",
  "/tesseract-core/tesseract-core-simd-lstm.wasm",
  "/tesseract-core/tesseract-core-simd-lstm.wasm.js",
  "/tesseract-core/tesseract-core-relaxedsimd.js",
  "/tesseract-core/tesseract-core-relaxedsimd.wasm",
  "/tesseract-core/tesseract-core-relaxedsimd.wasm.js",
  "/tesseract-core/tesseract-core-relaxedsimd-lstm.js",
  "/tesseract-core/tesseract-core-relaxedsimd-lstm.wasm",
  "/tesseract-core/tesseract-core-relaxedsimd-lstm.wasm.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

function isCacheFirstAsset(pathname) {
  return (
    pathname.startsWith("/tessdata/") ||
    pathname.startsWith("/tesseract-core/") ||
    pathname === "/tesseract-worker.min.js" ||
    pathname === "/pdf.worker.min.mjs" ||
    pathname.startsWith("/_next/static/")
  );
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith(".apk")) return;

  if (isCacheFirstAsset(url.pathname)) {
    // Cache-First for OCR, PDF workers, and immutable static chunks
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // Network-First with cache fallback for pages/manifest
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          const shell = await caches.match("/");
          if (shell) return shell;
        }
        return Response.error();
      })
  );
});
