// Zabanyar service worker: app shell precache + cache-first content (lessons, audio, pictures).
const VERSION = "zy-shell-2026-12-07a";
const CONTENT = "zy-content-v1";
const SHELL = [
  "./", "index.html", "app.css", "manifest.webmanifest",
  "js/app.js", "js/ui.js", "js/i18n.js", "js/store.js", "js/lesson.js", "js/site.js",
  "fonts/vazirmatn-arabic-wght-normal.woff2", "fonts/vazirmatn-latin-wght-normal.woff2", "fonts/vazirmatn-latin-ext-wght-normal.woff2",
  "icons/icon.svg", "icons/icon-192.png", "data/courses.json",
];
self.addEventListener("install", e => {
  // cache: "reload" — never take the app files from the browser's HTTP cache, or a new version could install old files
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("zy-shell-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.includes("/api/")) return;
  const isContent = /\/(audio|img)\//.test(url.pathname);   // file names are content hashes / fixed pictures
  if (isContent) {
    // cache-first: audio and pictures never change for a given name
    e.respondWith(content(req));
    return;
  }
  // app shell + lesson data: network first (fresh when online), cache when offline
  const isData = url.pathname.includes("/data/");
  const net = (req.mode === "navigate" ? fetch(req) : fetch(req, { cache: "no-cache" })).then(res => {   // revalidate with the server (cheap 304) instead of trusting the HTTP cache
    if (res.ok) { const copy = res.clone(); caches.open(isData ? CONTENT : VERSION).then(c => c.put(req, copy)); }
    return res;
  });
  // on slow connections, answer from cache after 4 s (the network copy still refreshes the cache)
  const slow = new Promise(r => setTimeout(r, 4000)).then(() => caches.match(req, { ignoreSearch: true })).then(hit => hit || net);
  e.respondWith(Promise.race([net, slow]).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match("index.html"))));
});
// Audio players (Safari above all) ask for a part of a file ("Range"). A saved file must then be answered with exactly
// that part (status 206); otherwise the recording may not play without internet. On a miss the whole file is fetched
// and kept, because a partial answer cannot be stored.
async function content(req) {
  const range = req.headers.get("range");
  let hit = await caches.match(req, { ignoreSearch: true });
  if (!hit) {
    const res = await fetch(range ? new Request(req.url) : req);
    if (res.status === 200) { const copy = res.clone(); caches.open(CONTENT).then(c => c.put(req.url, copy)).catch(() => {}); }
    hit = res;
  }
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (!m || hit.status !== 200) return hit;
  const buf = await hit.arrayBuffer(); const size = buf.byteLength;
  const start = m[1] === "" ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  const end = m[1] === "" || m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: "Partial Content", headers: {
    "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg", "Content-Range": `bytes ${start}-${end}/${size}`,
    "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes" } });
}
