// Tabellino: service worker minimo. Serve a rendere l'app installabile e ad aprirla anche con rete lenta.
// Pagine e file dell'app: prima la rete, se manca si usa la copia salvata. Supabase non passa mai dalla cache.
const CACHE = "tabellino-v9";
const BASE = ["./", "index.html", "app.css?v=9", "app.js?v=9", "card.js?v=7", "config.js?v=1", "img/icona-192.png", "../font/bc-900i.woff2", "../font/barlow-600.woff2"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  // no-cache: chiede sempre al server se il file è cambiato (mai copie vecchie della cache del browser)
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match("./"))));
});
