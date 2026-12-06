/* Service Worker de CafeTech v2
 * - Precarga del App Shell y fotos
 * - /api/menu: network first (copia en caché para modo sin conexión)
 * - Vistas del servidor (/producto, /ticket): network first con respaldo en caché
 * - Estáticos: cache first
 * - Push: muestra notificaciones enviadas por el servidor
 * - Background Sync: envía los pedidos guardados sin conexión
 */
importScripts("/js/db.js");

const VERSION = "cafetech-v2.0.0";
const FOTOS = ["c01", "c02", "c03", "c04", "c05", "c06", "f01", "f02", "f03", "f04", "p01", "p02", "p03", "s01", "s02", "s03", "hero"]
  .map((n) => `/img/${n}.jpg`);
const SHELL = [
  "/", "/index.html", "/offline.html", "/creditos.html", "/css/styles.css", "/css/v2.css",
  "/js/db.js", "/js/dispositivo.js", "/js/notificaciones.js", "/js/app.js",
  "/manifest.webmanifest", "/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", ...FOTOS
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function redPrimero(req, respaldo) {
  try {
    const res = await fetch(req);
    if (res.ok) {
      const copia = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copia));
    }
    return res;
  } catch {
    return (await caches.match(req, { ignoreSearch: req.mode === "navigate" && new URL(req.url).pathname === "/" })) ||
      (respaldo && (await caches.match(respaldo))) || caches.match("/offline.html");
  }
}

// Menú remoto: si no hay red responde la copia en caché marcada con un encabezado
async function menuRemoto(req) {
  try {
    const res = await fetch(req);
    if (res.ok) {
      const copia = res.clone();
      caches.open(VERSION).then((c) => c.put("/api/menu", copia));
    }
    return res;
  } catch {
    const copia = await caches.match("/api/menu");
    if (!copia) return new Response(JSON.stringify({ error: "Sin conexión" }), { status: 503, headers: { "Content-Type": "application/json" } });
    const h = new Headers(copia.headers);
    h.set("X-CafeTech-Origen", "cache");
    return new Response(await copia.blob(), { status: 200, headers: h });
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/pedidos")) return;                 // siempre en vivo
  if (url.pathname === "/api/menu") return e.respondWith(menuRemoto(req));
  if (url.pathname.startsWith("/producto/") || url.pathname.startsWith("/ticket/")) return e.respondWith(redPrimero(req));
  if (req.mode === "navigate") return e.respondWith(redPrimero(req, "/index.html"));
  e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => {
    if (res.ok && url.pathname.match(/\.(css|js|png|jpg|svg)$/)) {
      const copia = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copia));
    }
    return res;
  })));
});

/* ---------- Notificaciones push ---------- */
self.addEventListener("push", (e) => {
  let m = { titulo: "CafeTech", cuerpo: "Tienes una novedad." };
  try { m = e.data.json(); } catch { /* texto plano */ }
  e.waitUntil((async () => {
    await self.registration.showNotification(m.titulo, {
      body: m.cuerpo, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png",
      tag: m.tag, renotify: true, vibrate: m.listo ? [300, 100, 300, 100, 300] : [150],
      data: { url: m.url || "/#pedidos" }
    });
    const clientes = await self.clients.matchAll({ type: "window" });
    clientes.forEach((c) => c.postMessage({ tipo: "pedido-listo" }));
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data?.url || "/", location.origin).href;
  e.waitUntil((async () => {
    const clientes = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const abierto = clientes.find((c) => c.url === destino);
    if (abierto) return abierto.focus();
    return self.clients.openWindow(destino);
  })());
});

/* ---------- Background Sync: pedidos hechos sin conexión ---------- */
self.addEventListener("sync", (e) => {
  if (e.tag === "enviar-pedidos") e.waitUntil(enviarPendientes());
});

async function enviarPendientes() {
  const clientes = await self.clients.matchAll({ type: "window" });
  if (clientes.length) {                       // si la app está abierta, ella se encarga
    clientes.forEach((c) => c.postMessage({ tipo: "sincronizar" }));
    return;
  }
  const pendientes = await DB.all("pendientes");
  let enviados = 0;
  for (const pend of pendientes) {
    const r = await fetch("/api/pedidos", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pend.datos)
    });
    if (r.ok) {
      const p = await r.json();
      await DB.put("pedidos", {
        folio: p.folio, token: p.token, ticket: p.ticket, nombre: p.nombre, hora: p.hora, pago: p.pago,
        notas: p.notas, items: p.items, total: p.total, creado: p.creado, estado: p.estado, listoEn: p.listoEn
      });
      await DB.del("pendientes", pend.id);
      enviados++;
    } else if (r.status >= 400 && r.status < 500) {
      await DB.del("pendientes", pend.id);
    } else {
      throw new Error("Servidor no disponible; se reintentará");
    }
  }
  if (enviados) {
    await self.registration.showNotification("Pedidos enviados", {
      body: `${enviados} pedido(s) que hiciste sin conexión ya llegaron a la cafetería.`,
      icon: "/icons/icon-192.png", data: { url: "/#pedidos" }
    });
  }
}
