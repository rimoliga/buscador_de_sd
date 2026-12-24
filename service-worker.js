const APP_VERSION = "2026.12.24.1";
const STATIC_CACHE = `radioaficionados-static-${APP_VERSION}`;
const DATA_CACHE = "radioaficionados-data";
const TILE_CACHE = "map-tiles";
const MAX_TILES = 1000;
const STATIC_ASSETS = [
  "/",
  "index.html",
  "script.js",
  "manifest.json",
  "favicon-192x192.png",
  "modules/config.js",
  "modules/dataset.js",
  "modules/escape.js",
  "modules/logbook.js",
  "modules/map.js",
  "modules/pins.js",
  "modules/pwa.js",
  "modules/repeaters.js",
  "modules/search.js",
  "modules/stations.js",
  "modules/tabs.js",
  "modules/ui.js",
  "libs/fflate.min.js",
  "libs/leaflet.min.js",
  "libs/leaflet.min.css",
  "libs/tailwind.min.css",
  "libs/images/marker-icon-2x.png",
  "libs/images/marker-icon.png",
  "libs/images/marker-shadow.png"
];
const DATA_PATHS = [
  "/data/listado_radioaficionados_unificado.json.gz",
  "/data/dataset_metadata.json",
  "/data/repetidoras.json"
];

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(STATIC_CACHE).then(cache =>
      Promise.allSettled(STATIC_ASSETS.map(url =>
        cache.add(new Request(url, { cache: "reload" })).catch(err => console.warn('[SW] Failed to cache:', url, err))
      ))
    )
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => ![STATIC_CACHE, DATA_CACHE, TILE_CACHE].includes(key))
          .map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (
    requestUrl.origin === location.origin &&
    DATA_PATHS.some(path => requestUrl.pathname.endsWith(path))
  ) {
    event.respondWith(handleDataRequest(event));
    return;
  }
  if (requestUrl.hostname.endsWith("tile.openstreetmap.org")) {
    event.respondWith(handleTileRequest(event));
    return;
  }
  // HTML navigation: network-first so users always get the latest markup
  if (event.request.mode === "navigate") {
    event.respondWith(handleNavigation(event));
    return;
  }
  // Static assets (JS, CSS, images): cache-first
  event.respondWith(
    caches.match(event.request).then(response => response || fetch(event.request))
  );
});

async function handleNavigation(event) {
  try {
    const response = await fetch(event.request);
    if (response.ok) {
      // Clonar antes de devolverla. Una sola entrada para cualquier ?q=...
      const copy = response.clone();
      event.waitUntil(caches.open(STATIC_CACHE).then(cache => cache.put("index.html", copy)));
    }
    return response;
  } catch (error) {
    return (await caches.match("index.html")) || Response.error();
  }
}

async function handleTileRequest(event) {
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(cache.put(event.request, copy).then(() => trimCache(cache, MAX_TILES)));
  }
  return response;
}

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - maxEntries)).map(key => cache.delete(key)));
}

// Stale-while-revalidate: responde con lo cacheado y avisa a la página si la
// red trajo algo distinto, recién cuando ya quedó guardado en el cache.
async function handleDataRequest(event) {
  const cache = await caches.open(DATA_CACHE);
  const cachedResponse = await cache.match(event.request);
  if (!cachedResponse) {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(cache.put(event.request, response.clone()));
    return response;
  }
  event.waitUntil(revalidate(event.request, cache, cachedResponse.clone()));
  return cachedResponse;
}

async function revalidate(request, cache, cachedResponse) {
  let response;
  try {
    response = await fetch(request);
  } catch (error) {
    return; // sin conexión: queda lo cacheado
  }
  if (!response.ok) return;
  const changed = await responsesDiffer(cachedResponse, response);
  await cache.put(request, response);
  if (changed) await notifyClients({ type: "DATA_UPDATED", url: request.url });
}

async function responsesDiffer(oldResponse, newResponse) {
  const [oldBuffer, newBuffer] = await Promise.all([
    oldResponse.clone().arrayBuffer(),
    newResponse.clone().arrayBuffer()
  ]);
  if (oldBuffer.byteLength !== newBuffer.byteLength) {
    return true;
  }
  const oldView = new Uint8Array(oldBuffer);
  const newView = new Uint8Array(newBuffer);
  for (let i = 0; i < oldView.length; i += 1) {
    if (oldView[i] !== newView[i]) {
      return true;
    }
  }
  return false;
}

async function notifyClients(message) {
  const clientList = await self.clients.matchAll({ includeUncontrolled: true });
  clientList.forEach(client => client.postMessage(message));
}
