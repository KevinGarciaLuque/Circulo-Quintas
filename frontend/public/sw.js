// Permite usar la app sin internet
const CACHE = "quintas-v6";
const DRUMS = ["kick", "snare", "stick", "hat", "crash", "guiroLong", "guiroShort", "congaHigh", "congaLow", "kick808", "kickUrban", "clap", "snareUrban", "hatUrban", "hatOpen"];
const SAMPLES = [
  ...Array.from({ length: 17 }, (_, i) => `/samples/piano/${36 + i * 3}.mp3`),
  ...DRUMS.map((name) => `/samples/drums/${name}.mp3`),
  ...Array.from({ length: 15 }, (_, i) => `/samples/guitar/${39 + i * 3}.mp3`),
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Los archivos compilados cambian de nombre en cada versión: se leen de la página
      const html = await (await fetch("/", { cache: "reload" })).text();
      const assets = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll(["/", ...assets, ...SAMPLES, "/afinador/guitarra.webp", "/afinador/ukelele.webp"]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => n.startsWith("quintas-") && n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  // El ensayo en vivo nunca se guarda: siempre va al servidor
  if (new URL(request.url).pathname.startsWith("/api/")) return;
  const { pathname } = new URL(request.url);
  if (request.mode === "navigate" && pathname !== "/") return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (request.mode === "navigate") {
        // La página se pide primero a la red para recibir actualizaciones
        try {
          const response = await fetch(request);
          if (response.ok) cache.put("/", response.clone());
          return response;
        } catch {
          return cache.match("/");
        }
      }
      const saved = await cache.match(request);
      if (saved) return saved;
      const response = await fetch(request);
      if (response.ok) cache.put(request, response.clone());
      return response;
    })()
  );
});
