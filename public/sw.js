// Service worker: offline shell cache for the BTCL MMSI portal (Firestore/Auth always go to the network)
const CACHE = "mmsi-shell-v2";
const CORE = ["/", "/offline.html", "/css/base.css", "/css/dash.css", "/css/appform.css", "/js/shared/layout.js", "/js/shared/i18n-bn.js", "/js/shared/qr.js", "/js/vendor/qrcode.js", "/assets/gov.png", "/assets/btcl.png", "/assets/favicon-64.png", "/assets/icon-192.png", "/assets/icon-512.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE).catch(function () {}); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (res) { const copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); return res; }).catch(function () { return caches.match("/offline.html"); }));
    return;
  }
  // Network first for scripts/styles/pages so a new deploy is picked up immediately; cache is the offline fallback.
  // Images and fonts are cache-first (they rarely change).
  const isStatic = /\.(png|jpg|jpeg|gif|svg|webp|ico|woff2?|ttf)$/i.test(url.pathname) || url.pathname.indexOf("/assets/") === 0;
  if (isStatic) {
    e.respondWith(caches.match(req).then(function (cached) {
      const fresh = fetch(req).then(function (res) { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); } return res; }).catch(function () { return cached; });
      return cached || fresh;
    }));
    return;
  }
  e.respondWith(fetch(req).then(function (res) { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); } return res; }).catch(function () { return caches.match(req); }));
});
