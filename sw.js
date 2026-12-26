// App-Dateien: zuerst Netz (damit Updates ankommen), sonst Speicher. KI-Bibliothek: feste Version, zuerst Speicher.
const APP = "hc-app", KI = "hc-ki";
const DATEIEN = ["./", "index.html", "app.js", "kern.js", "manifest.webmanifest", "icon-192.png"];
self.addEventListener("install", e => { self.skipWaiting(); e.waitUntil(caches.open(APP).then(c => c.addAll(DATEIEN))); });
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.href.startsWith("https://cdn.jsdelivr.net/npm/@mediapipe/"))
    e.respondWith(caches.open(KI).then(async c => {
      const da = await c.match(u.href);
      if (da) return da;
      const r = await fetch(u.href, { mode: "cors", credentials: "omit" });
      if (r.ok) await c.put(u.href, r.clone()).catch(() => {});
      return r;
    }));
  else if (u.origin === location.origin)
    e.respondWith(caches.open(APP).then(async c => {
      try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()).catch(() => {}); return r; }
      catch (f) { const da = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === "navigate" && await c.match("index.html")); if (da) return da; throw f; }
    }));
});
