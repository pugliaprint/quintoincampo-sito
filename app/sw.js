// Tabellino: service worker minimo. Serve a rendere l'app installabile e ad aprirla anche con rete lenta.
// Pagine e file dell'app: prima la rete, se manca si usa la copia salvata. Supabase non passa mai dalla cache.
const CACHE = "tabellino-v29";
const BASE = ["./", "index.html", "app.css?v=29", "app.js?v=29", "card.js?v=14", "config.js?v=1", "img/icona-192.png", "../font/bc-900i.woff2", "../font/barlow-600.woff2"];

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

// ---------- notifiche sul telefono ----------
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch (er) { d = { testo: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titolo || "Tabellino", {
    body: d.testo || "", icon: "img/icona-192.png", badge: "img/icona-192.png", tag: d.tag || "tabellino", renotify: true, data: { link: d.link || "#/" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL("./" + (e.notification.data && e.notification.data.link || "#/"), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cl) => {
    for (const c of cl) { if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
