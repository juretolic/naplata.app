// Aplikacija se otvara iz memorije telefona (radi i bez interneta), a nova verzija
// se u pozadini skine i vidi kod idućeg otvaranja. Podaci o klijentima nisu ovdje.
const MEMORIJA = "naplata";
const SVE = ["./", "style.css", "app.js", "logika.js", "vendor/preact-htm.js", "manifest.webmanifest",
  "ikone/ikona-180.png", "ikone/ikona-192.png",
  ...[500, 700].flatMap((w) => [`fonts/barlow-latin-${w}-normal.woff2`, `fonts/barlow-latin-ext-${w}-normal.woff2`])];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(MEMORIJA).then((c) => c.addAll(SVE.map((u) => new Request(u, { cache: "reload" })))));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(MEMORIJA);
    const staro = await c.match(e.request, { ignoreSearch: true });
    const novo = fetch(e.request.url, { cache: "no-cache" }).then(async (r) => {
      if (r.ok) await c.put(e.request.url, r.clone());
      return r;
    });
    if (!staro) return novo;
    e.waitUntil(novo.catch(() => {}));
    return staro;
  })());
});
