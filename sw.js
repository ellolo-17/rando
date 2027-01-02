const V = "appli-20270102093930",
  F = ["./", "index.html", "manifest.webmanifest", "icone-180.png", "icone-512.png"];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(V)
      .then((c) => c.addAll(F.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) => Promise.all(k.filter((x) => x.startsWith("appli-") && x !== V).map((x) => caches.delete(x))))
      .then(() => self.clients.claim()),
  ),
);
/* appli : version en ligne d'abord, copie locale sans réseau ; carte : copie locale d'abord */
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.origin === location.origin)
    e.respondWith(
      fetch(e.request.url, { cache: "no-cache" })
        .then((r) => {
          if (r.ok) {
            const c = r.clone();
            caches.open(V).then((k) => k.put(e.request.mode === "navigate" ? "index.html" : u.origin + u.pathname, c));
          }
          return r;
        })
        .catch(() =>
          caches
            .open(V)
            .then((k) => k.match(e.request.mode === "navigate" ? "index.html" : u.origin + u.pathname))
            .then((r) => r || caches.match("index.html")),
        ),
    );
  else if (u.host === "data.geopf.fr" && (u.pathname === "/wmts" || u.search.includes("PLANIGNV2")))
    e.respondWith(
      caches.match(e.request.url).then(
        (r) =>
          r ||
          fetch(e.request).then((r) => {
            if (r.ok && r.type !== "opaque") {
              const c = r.clone();
              caches.open("cartes-vues").then(async (k) => {
                await k.put(e.request.url, c);
                if (Math.random() < 0.02) {
                  const l = await k.keys();
                  for (const x of l.slice(0, Math.max(0, l.length - 1500))) k.delete(x);
                }
              });
            }
            return r;
          }),
      ),
    );
});
