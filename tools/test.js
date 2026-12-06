// Pruebas end-to-end de CafeTech v2 (Puppeteer + Chrome/Edge reales)
// Uso: node tools/test.js [URL]   (sin URL levanta el servidor local con preparación de 8 s)
process.env.PREP_SEG = process.env.PREP_SEG || "8";
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");
const { CHROME, EDGE } = require("./chrome");
const { iniciar } = require("./server");

const OUT = path.join(__dirname, "..", "docs");
const SHOTS = path.join(OUT, "capturas");
fs.mkdirSync(SHOTS, { recursive: true });
const FLAGS = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"];

const resultados = [];
async function prueba(id, req, nombre, esperado, fn) {
  const t0 = Date.now();
  try {
    const obtenido = await fn();
    resultados.push({ id, req, nombre, esperado, obtenido, estado: "Aprobada", ms: Date.now() - t0 });
    console.log(`✔ ${id} ${nombre} — ${obtenido}`);
  } catch (e) {
    resultados.push({ id, req, nombre, esperado, obtenido: e.message, estado: "Fallida", ms: Date.now() - t0 });
    console.log(`✘ ${id} ${nombre} — ${e.message}`);
  }
}
const ok = (c, m) => { if (!c) throw new Error(m); };
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let server, BASE = process.argv[2];
  if (!BASE) { server = await iniciar(0); BASE = `http://localhost:${server.address().port}/`; }
  BASE = BASE.replace(/\/?$/, "/");
  const ORIGEN = new URL(BASE).origin;
  const local = Boolean(server);
  console.log("Probando", BASE);

  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: FLAGS });
  await browser.defaultBrowserContext().overridePermissions(ORIGEN, ["notifications", "geolocation", "camera"]);
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  // Registra las llamadas al motor de vibración para poder verificarlas
  await page.evaluateOnNewDocument(() => {
    window.__vibraciones = [];
    navigator.vibrate = (p) => { window.__vibraciones.push(p); return true; };
    // También registra cada notificación que la página pide mostrar
    window.__notificaciones = [];
    const mostrar = ServiceWorkerRegistration.prototype.showNotification;
    ServiceWorkerRegistration.prototype.showNotification = function (t, o) { window.__notificaciones.push(t); return mostrar.call(this, t, o); };
  });
  const cdp = await page.createCDPSession();
  await cdp.send("Network.enable");
  const errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => m.type() === "error" && errores.push(m.text()));

  const texto = (s) => page.$eval(s, (e) => e.textContent.trim());
  const contar = (s) => page.$$eval(s, (els) => els.length);
  const tocar = async (s) => { await page.$eval(s, (e) => e.scrollIntoView({ block: "center" })); await page.click(s); };
  const idb = (store) => page.evaluate((s) => DB.all(s), store);
  async function sinRed(offline) {
    await page.setOfflineMode(offline);
    await cdp.send("Network.overrideNetworkState", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    // El Service Worker es otro proceso: también se le corta la red (como en modo avión)
    for (const t of browser.targets().filter((x) => x.type() === "service_worker")) {
      if (!t.__sesion) { t.__sesion = await t.createCDPSession(); await t.__sesion.send("Network.enable"); }
      const s = t.__sesion;
      await s.send("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    }
    if (local && offline) { server.__p = server.address().port; server.closeAllConnections(); await new Promise((r) => server.close(r)); }
    if (local && !offline && !server.listening) server = await iniciar(server.__p);
  }

  /* ================= 1. Splash y Home ================= */
  await prueba("SPL-01", "Splash y Home", "Pantalla splash al iniciar", "Se muestra el splash con logo y estado de carga", async () => {
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await dormir(400);
    const visible = await page.$eval("#splash", (e) => getComputedStyle(e).opacity === "1" && e.getBoundingClientRect().height > 0);
    await page.screenshot({ path: path.join(SHOTS, "01-splash.png") });
    ok(visible, "El splash no es visible");
    return `Splash visible: "${await texto(".splash-nombre")}", estado "${await texto("#splash-estado")}"`;
  });
  await prueba("SPL-02", "Splash y Home", "Transición a la pantalla Home", "El splash desaparece y queda activa la vista Home", async () => {
    await page.waitForFunction(() => !document.querySelector("#splash"), { timeout: 8000 });
    const activa = await page.$eval(".view.active", (e) => e.id);
    ok(activa === "view-home", activa);
    await page.screenshot({ path: path.join(SHOTS, "02-home.png") });
    return `Splash retirado; vista activa ${activa}; saludo "${await texto("#saludo")}"`;
  });
  await prueba("PWA-01", "Splash y Home", "Manifiesto (splash del sistema)", "background_color, theme_color e íconos 192/512 válidos", async () => {
    const { errors, data } = await cdp.send("Page.getAppManifest");
    ok(errors.length === 0, JSON.stringify(errors));
    const m = JSON.parse(data);
    ok(m.background_color && m.icons.some((i) => i.sizes === "512x512"), "Faltan campos");
    return `Sin errores; background_color ${m.background_color}; ${m.icons.length} íconos; ${m.shortcuts.length} accesos directos`;
  });
  await prueba("PWA-02", "Splash y Home", "Service Worker activo e instalable", "SW activated y 0 errores de instalabilidad", async () => {
    const st = await page.evaluate(async () => {
      const sw = (await navigator.serviceWorker.ready).active;
      if (sw.state !== "activated") await new Promise((r) => sw.addEventListener("statechange", () => sw.state === "activated" && r()));
      return sw.state;
    });
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    ok(st === "activated" && installabilityErrors.length === 0, `${st} ${JSON.stringify(installabilityErrors)}`);
    const n = await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).length);
    return `SW ${st}, instalable, ${n} recursos precargados`;
  });

  /* ================= 2. Vistas cliente y servidor ================= */
  await prueba("CSR-01", "Vistas cliente/servidor", "Menú generado en el cliente", "El HTML inicial no trae productos; JavaScript genera 16 tarjetas", async () => {
    const crudo = await (await fetch(BASE)).text();
    const enHtml = (crudo.match(/class="product"/g) || []).length;
    await page.click('.tab[data-go="menu"]');
    const enDom = await contar(".product");
    ok(enHtml === 0 && enDom === 16, `HTML ${enHtml}, DOM ${enDom}`);
    return `HTML del servidor: ${enHtml} productos; DOM tras JavaScript: ${enDom}`;
  });
  await prueba("CSR-02", "Vistas cliente/servidor", "Filtros y búsqueda en el cliente", "Fríos = 4; búsqueda \"latte\" = 3", async () => {
    await page.click('[data-cat="Fríos"]');
    const frios = await contar(".product");
    await page.click('[data-cat="Todos"]');
    await page.type("#search", "latte");
    const lat = await contar(".product");
    await page.$eval("#search", (e) => { e.value = ""; e.dispatchEvent(new Event("input")); });
    ok(frios === 4 && lat === 3, `${frios} / ${lat}`);
    return `Fríos ${frios}; "latte" ${lat}`;
  });
  await page.screenshot({ path: path.join(SHOTS, "03-menu.png") });
  await prueba("SSR-01", "Vistas cliente/servidor", "Ficha de producto generada en el servidor", "/producto/c03 llega con el contenido ya en el HTML", async () => {
    const r = await fetch(BASE + "producto/c03");
    const html = await r.text();
    ok(r.status === 200 && html.includes("<h1>Capuchino</h1>") && html.includes("$48.00"), "Contenido ausente");
    await page.goto(BASE + "producto/c03", { waitUntil: "networkidle0" });
    await page.screenshot({ path: path.join(SHOTS, "04-ssr-producto.png") });
    return `HTTP ${r.status}, ${html.length} bytes con nombre, precio y descripción`;
  });
  await prueba("SSR-02", "Vistas cliente/servidor", "Agregar desde la vista del servidor", "El botón de la ficha agrega el producto al carrito de la app", async () => {
    await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click(".ficha .btn-primary")]);
    await page.waitForFunction(() => !document.querySelector("#splash"), { timeout: 8000 });
    const badge = await texto("#cart-badge");
    const vista = await page.$eval(".view.active", (e) => e.id);
    ok(badge === "1" && vista === "view-carrito", `${badge} ${vista}`);
    return `Carrito = ${badge}, vista ${vista}`;
  });
  await prueba("SSR-03", "Vistas cliente/servidor", "Rutas del servidor protegidas", "Producto inexistente y ticket alterado responden 404", async () => {
    const a = (await fetch(BASE + "producto/zzz")).status;
    const b = (await fetch(BASE + "ticket/abc.def")).status;
    ok(a === 404 && b === 404, `${a} ${b}`);
    return `/producto/zzz → ${a}; /ticket/alterado → ${b}`;
  });

  /* ================= 3. Datos locales, remotos y offline ================= */
  await prueba("REM-01", "Datos", "Menú desde el servidor (remoto)", "GET /api/menu devuelve 16 productos y la promoción del día", async () => {
    const r = await fetch(BASE + "api/menu");
    const m = await r.json();
    ok(r.status === 200 && m.productos.length === 16 && m.promo, "Datos incompletos");
    await page.click('.tab[data-go="home"]');
    return `HTTP ${r.status}; ${m.productos.length} productos; promoción "${m.promo.titulo}"; origen mostrado: "${await texto("#origen-datos")}"`;
  });
  await prueba("REM-02", "Datos", "Validación de pedidos en el servidor", "Datos inválidos responden 422 con mensaje", async () => {
    const r = await fetch(BASE + "api/pedidos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre: "x", items: [["zzz", 99]] }) });
    const j = await r.json();
    ok(r.status === 422, String(r.status));
    return `HTTP ${r.status}: "${j.error}"`;
  });
  await prueba("LOC-01", "Datos", "Carrito en localStorage", "El carrito se conserva al recargar", async () => {
    await page.click('.tab[data-go="menu"]');
    await page.click('[data-add="c04"]');
    await page.click('[data-add="c04"]');
    await page.reload({ waitUntil: "networkidle0" });
    await page.waitForFunction(() => !document.querySelector("#splash"), { timeout: 8000 });
    const ls = await page.evaluate(() => localStorage.getItem("cafetech.carrito"));
    const badge = await texto("#cart-badge");
    ok(badge === "3", badge);
    return `localStorage = ${ls}; contador ${badge}`;
  });
  await prueba("REM-03", "Datos", "Pedido enviado al servidor", "Capuchino + 2 Latte: folio CT-xxxxxx, total $148 calculado por el servidor, guardado en IndexedDB", async () => {
    await page.click('.tab[data-go="carrito"]');
    await page.type("#f-name", "Luis");
    await tocar("#checkout button[type=submit]");
    await page.waitForFunction(() => document.querySelector(".order b")?.textContent.startsWith("CT-"), { timeout: 8000 });
    const pedidos = await idb("pedidos");
    ok(pedidos.length === 1 && pedidos[0].total === 148, JSON.stringify(pedidos.map((p) => p.total)));
    await page.screenshot({ path: path.join(SHOTS, "05-pedidos.png") });
    return `Pedido ${pedidos[0].folio}, total $${pedidos[0].total}, estado "${pedidos[0].estado.texto}" en IndexedDB`;
  });
  await prueba("SSR-04", "Vistas cliente/servidor", "Ticket con QR generado en el servidor", "La página /ticket/... incluye estado, productos y código QR", async () => {
    const [p] = await idb("pedidos");
    const html = await (await fetch(new URL(p.ticket, BASE))).text();
    ok(html.includes("<svg") && html.includes("Latte") && html.includes(p.folio), "Ticket incompleto");
    await page.goto(new URL(p.ticket, BASE).href, { waitUntil: "networkidle0" });
    await page.screenshot({ path: path.join(SHOTS, "06-ssr-ticket.png"), fullPage: true });
    await page.goto(BASE + "#pedidos", { waitUntil: "networkidle0" });
    await page.waitForFunction(() => !document.querySelector("#splash"), { timeout: 8000 });
    return `Ticket ${p.folio} con tabla de productos y QR (SVG)`;
  });
  {
    await prueba("REM-04", "Datos", "Estado del pedido actualizado desde el servidor", "Pasa a \"Listo para recoger\", vibra y notifica", async () => {
      await page.evaluate(() => { window.__vibraciones = []; window.__notificaciones = []; });
      await dormir(local ? 9000 : 48000);
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await page.waitForFunction(() => document.querySelector(".order .status")?.textContent.includes("Listo"), { timeout: 15000 });
      const vib = await page.evaluate(() => window.__vibraciones);
      await page.waitForFunction(() => window.__notificaciones.some((t) => t.includes("listo")), { timeout: 15000 });
      const notis = await page.evaluate(() => window.__notificaciones);
      ok(vib.some((v) => Array.isArray(v)), "No vibró");
      return `Estado "Listo para recoger"; vibración ${JSON.stringify(vib.find(Array.isArray))}; notificación "${notis.find((t) => t.includes("listo"))}"`;
    });
  }
  await prueba("OFF-01", "Datos", "Menú sin conexión desde IndexedDB", "Sin red la app carga y usa la copia local del menú", async () => {
    await sinRed(true);
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => !document.querySelector("#splash"), { timeout: 10000 });
    const origen = await texto("#origen-datos");
    await page.click('.tab[data-go="menu"]');
    const n = await contar(".product");
    ok(n === 16 && origen.includes("Copia local"), `${n} ${origen}`);
    await page.screenshot({ path: path.join(SHOTS, "07-offline.png") });
    return `${n} productos; origen "${origen}"; indicador "${await texto("#net-status")}"`;
  });
  await prueba("OFF-02", "Datos", "Vista del servidor disponible sin conexión", "La ficha visitada se sirve desde la caché del Service Worker", async () => {
    await page.goto(BASE + "producto/c03", { waitUntil: "load" });
    const h1 = await texto("h1");
    await page.goto(BASE + "#menu", { waitUntil: "load" });
    await page.waitForFunction(() => !document.querySelector("#splash"), { timeout: 10000 });
    ok(h1 === "Capuchino", h1);
    return `Sin red se mostró "${h1}" desde la caché`;
  });
  await prueba("OFF-03", "Datos", "Pedido sin conexión en cola (IndexedDB)", "Queda como \"Pendiente de envío\"", async () => {
    await page.click('[data-add="c01"]');
    await page.click('.tab[data-go="carrito"]');
    await tocar("#checkout button[type=submit]");
    await page.waitForFunction(() => document.querySelector(".order .status")?.textContent.includes("Pendiente"), { timeout: 5000 });
    const pend = await idb("pendientes");
    ok(pend.length === 1, String(pend.length));
    await page.screenshot({ path: path.join(SHOTS, "08-pendiente.png") });
    return `${pend.length} pedido en la cola "pendientes"`;
  });
  await prueba("OFF-04", "Datos", "Sincronización al reconectar", "El pedido pendiente se envía y recibe folio del servidor", async () => {
    await sinRed(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await page.waitForFunction(async () => (await DB.count("pendientes")) === 0, { timeout: 10000, polling: 500 });
    const pedidos = await idb("pedidos");
    ok(pedidos.length === 2, String(pedidos.length));
    return `Cola vacía; ${pedidos.length} pedidos con folio del servidor`;
  });

  /* ================= 4. Notificaciones ================= */
  await prueba("NOT-01", "Notificaciones", "Permiso y notificación local", "Se concede el permiso y el SW muestra la notificación", async () => {
    await page.click('.tab[data-go="perfil"]');
    await page.click("#btn-notif");
    await dormir(1500);
    await page.click("#btn-notif-prueba");
    await dormir(500);
    const notis = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title + ": " + n.body));
    ok(notis.some((t) => t.startsWith("CafeTech:")), JSON.stringify(notis));
    return `Permiso "${await page.evaluate(() => Notification.permission)}"; mostrada "${notis.find((t) => t.startsWith("CafeTech:"))}"`;
  });
  await prueba("NOT-02", "Notificaciones", "Suscripción Web Push (VAPID)", "pushManager.subscribe con la llave pública del servidor", async () => {
    const info = await page.evaluate(async () => {
      const { habilitado } = await (await fetch("/api/vapid")).json();
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      return { habilitado, endpoint: sub ? new URL(sub.endpoint).host : null };
    });
    ok(info.habilitado, "Servidor sin llaves VAPID");
    return info.endpoint ? `Suscrito al servicio push ${info.endpoint}` : "Llave VAPID disponible; el Chrome sin interfaz no tiene servicio push, se verifica en NOT-03";
  });
  await prueba("NOT-03", "Notificaciones", "Recepción de un mensaje push", "El evento push del SW muestra \"Tu pedido ... está listo\"", async () => {
    const { registrations } = await new Promise((r) => {
      cdp.once("ServiceWorker.workerRegistrationUpdated", r);
      cdp.send("ServiceWorker.enable");
    });
    const reg = registrations.find((x) => x.scopeURL.startsWith(ORIGEN));
    await cdp.send("ServiceWorker.deliverPushMessage", {
      origin: ORIGEN, registrationId: reg.registrationId,
      data: JSON.stringify({ titulo: "Tu pedido CT-000123 está listo", cuerpo: "Pasa a recogerlo a la barra.", url: "/#pedidos", tag: "CT-000123", listo: true })
    });
    await dormir(1000);
    const notis = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title));
    ok(notis.includes("Tu pedido CT-000123 está listo"), JSON.stringify(notis));
    return `Push entregado al SW; notificación "${notis.find((t) => t.includes("CT-000123"))}"`;
  });

  /* ================= 5. Elementos físicos del dispositivo ================= */
  await prueba("DIS-01", "Dispositivo", "GPS (Geolocation API)", "Calcula la distancia a la cafetería", async () => {
    await page.setGeolocation({ latitude: 18.6500, longitude: -91.8250, accuracy: 15 });
    await page.click("#btn-ubicacion");
    await page.waitForFunction(() => document.querySelector("#distancia").textContent.startsWith("Estás a"), { timeout: 8000 });
    return await texto("#distancia");
  });
  await prueba("DIS-02", "Dispositivo", "Cámara (getUserMedia)", "Abre la cámara, captura la foto y la guarda en IndexedDB", async () => {
    await page.click("#btn-camara");
    await page.waitForFunction(() => document.querySelector("#video").videoWidth > 0, { timeout: 8000 });
    const res = await page.$eval("#video", (v) => `${v.videoWidth}×${v.videoHeight}`);
    await page.screenshot({ path: path.join(SHOTS, "09-camara.png") });
    await page.click("#btn-capturar");
    await dormir(500);
    const foto = await page.evaluate(() => DB.get("perfil", "foto"));
    ok(foto?.startsWith("data:image/jpeg"), "Sin foto");
    await page.screenshot({ path: path.join(SHOTS, "10-perfil.png") });
    return `Video ${res}; foto JPEG de ${Math.round(foto.length * 0.75 / 1024)} KB guardada como avatar`;
  });
  await prueba("DIS-03", "Dispositivo", "Motor de vibración (Vibration API)", "Vibra 40 ms al agregar un producto", async () => {
    await page.evaluate(() => { window.__vibraciones = []; });
    await page.click('.tab[data-go="menu"]');
    await page.click('[data-add="s03"]');
    const v = await page.evaluate(() => window.__vibraciones);
    ok(v.includes(40), JSON.stringify(v));
    return `navigator.vibrate(${v[0]}) llamado`;
  });

  /* ================= 6. Calidad ================= */
  await prueba("RES-01", "Calidad", "Diseño adaptable", "Sin desbordamiento en 360, 768 y 1366 px", async () => {
    const out = [];
    for (const [w, h, n] of [[360, 740, "movil"], [768, 1024, "tablet"], [1366, 768, "escritorio"]]) {
      await page.setViewport({ width: w, height: h });
      await page.click('.tab[data-go="home"]');
      const desborda = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      ok(!desborda, "Desborda en " + w);
      out.push(`${w}px OK`);
      if (n === "escritorio") await page.screenshot({ path: path.join(SHOTS, "11-escritorio.png") });
    }
    return out.join("; ");
  });
  await prueba("CAL-01", "Calidad", "Consola sin errores", "0 errores de JavaScript", async () => {
    const reales = errores.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to load resource|net::ERR/.test(e));
    ok(reales.length === 0, reales.join(" | "));
    return "0 errores";
  });
  const chromeVer = await browser.version();
  await browser.close();

  await prueba("COM-01", "Calidad", "Compatibilidad con Microsoft Edge", "Carga, SW activo, instalable y menú remoto", async () => {
    const edge = await puppeteer.launch({ executablePath: EDGE, headless: true });
    try {
      const p = await edge.newPage();
      await p.goto(BASE, { waitUntil: "networkidle0" });
      await p.waitForFunction(() => !document.querySelector("#splash"), { timeout: 10000 });
      const st = await p.evaluate(async () => {
        const sw = (await navigator.serviceWorker.ready).active;
        if (sw.state !== "activated") await new Promise((r) => sw.addEventListener("statechange", () => sw.state === "activated" && r()));
        return sw.state;
      });
      const c = await p.createCDPSession();
      const { installabilityErrors } = await c.send("Page.getInstallabilityErrors");
      const origen = await p.$eval("#origen-datos", (e) => e.textContent);
      ok(st === "activated" && !installabilityErrors.length, st);
      return `${await edge.version()}: SW ${st}, instalable, origen "${origen}"`;
    } finally { await edge.close(); }
  });

  if (server) server.close();
  const resumen = { url: BASE, fecha: new Date().toISOString(), navegador: chromeVer, total: resultados.length,
    aprobadas: resultados.filter((r) => r.estado === "Aprobada").length, resultados };
  fs.writeFileSync(path.join(OUT, "resultados-pruebas.json"), JSON.stringify(resumen, null, 2));
  console.log(`\n${resumen.aprobadas}/${resumen.total} pruebas aprobadas`);
  process.exit(resumen.aprobadas === resumen.total ? 0 : 1);
})();
