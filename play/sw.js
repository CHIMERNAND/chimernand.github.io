// Keeps the website version playable without internet (bots only). scripts/pack-web-site.mjs fills in VERSION and FILES
// and puts this file at the top of the packed site. The newest files always win: the saved copy is used only when the
// network fails or takes more than four seconds. Other sites (online tables) are never touched.
const VERSION = "4b6ea6d7f3f5", FILES = ["euchre/app.js","euchre/engine.js","euchre/index.html","euchre/net.js","index.html","site/favicon-48.png","site/icon-180.png","site/icon-192.png","site/icon-512.png","site/manifest.webmanifest","site/site.css","site/site.js","vendor/README.md","vendor/qrcode-LICENSE.txt","vendor/qrcode.js","vendor/supabase-LICENSE.txt","vendor/supabase.js"];
const CACHE = "kitchen-table-" + VERSION;
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(names => Promise.all(names.filter(n => n.startsWith("kitchen-table-") && n !== CACHE).map(n => caches.delete(n))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  const key = url.origin + url.pathname.replace(/\/$/, "/index.html"); // the same page with or without ?code=
  const saved = () => caches.open(CACHE).then(c => c.match(key));
  const fresh = fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return r;
  });
  const slow = new Promise(done => setTimeout(done, 4000)).then(saved).then(r => r || fresh);
  e.respondWith(Promise.race([fresh.catch(() => saved().then(r => r || Response.error())), slow]));
});
