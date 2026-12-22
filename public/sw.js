// Service worker mínimo: guarda só o visual (arquivos estáticos do app). Dados e login vão sempre à rede.
const CACHE = "sc-estatico-v3";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("sc-estatico-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  const estatico = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
  if (!estatico || req.headers.has("authorization") || url.search) return;
  e.respondWith(
    caches.open(CACHE).then(c => c.match(req)).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && res.type === "basic" && !/private|no-store/i.test(res.headers.get("Cache-Control") ?? "")) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
      return res;
    })),
  );
});
