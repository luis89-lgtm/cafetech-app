/* CafeTech: lógica principal de la aplicación (vistas generadas en el cliente) */
(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const dinero = (n) => "$" + Number(n).toFixed(2);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LS = { carrito: "cafetech.carrito", nombre: "cafetech.nombre", distancia: "cafetech.distancia", vibrar: "cafetech.vibrar" };
  const VISTAS = ["home", "menu", "carrito", "pedidos", "perfil"];
  const inicioSplash = performance.now();

  const estado = {
    menu: null,            // datos del menú (remotos o copia local)
    origen: "",
    carrito: leerLS(LS.carrito, {}),
    categoria: "Todos",
    busqueda: ""
  };

  function leerLS(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }
  const guardarLS = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  /* ---------------- Utilidades de interfaz ---------------- */
  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function ir(vista) {
    if (!VISTAS.includes(vista)) vista = "home";
    $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + vista));
    $$(".tab").forEach((t) => t.classList.toggle("active", t.dataset.go === vista));
    if (vista === "carrito") renderCarrito();
    if (vista === "pedidos") renderPedidos();
    if (vista === "perfil") renderPerfil();
    window.scrollTo(0, 0);
    history.replaceState(null, "", "#" + vista);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]");
    if (b) { e.preventDefault(); ir(b.dataset.go); }
  });

  /* ---------------- Datos remotos y locales del menú ---------------- */
  async function cargarMenu() {
    const ctrl = new AbortController();
    const limite = setTimeout(() => ctrl.abort(), 5000);
    try {
      const r = await fetch("/api/menu", { signal: ctrl.signal, cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      if (r.headers.get("X-CafeTech-Origen") === "cache") throw new Error("Respuesta desde la caché del SW");
      const datos = await r.json();
      await DB.put("menu", { datos, guardado: new Date().toISOString() }, "actual");
      estado.menu = datos;
      estado.origen = "Servidor (datos remotos)";
    } catch {
      const copia = await DB.get("menu", "actual");
      if (copia) {
        estado.menu = copia.datos;
        estado.origen = `Copia local del ${new Date(copia.guardado).toLocaleString("es-MX")} (sin conexión)`;
      } else {
        estado.menu = { categorias: [], productos: [], promo: null };
        estado.origen = "Sin datos: conéctate a Internet una vez";
      }
    } finally {
      clearTimeout(limite);
    }
  }
  const producto = (id) => estado.menu.productos.find((p) => p.id === id);

  /* ---------------- HOME ---------------- */
  function renderHome() {
    const h = new Date().getHours();
    const nombre = localStorage.getItem(LS.nombre);
    $("#saludo").textContent = (h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches") + (nombre ? `, ${nombre}` : "");
    $("#origen-datos").textContent = estado.origen;
    const promo = estado.menu.promo;
    $("#promo").hidden = !promo;
    if (promo) {
      $("#promo-titulo").textContent = promo.titulo;
      $("#promo-texto").textContent = `${promo.texto} (${promo.dia})`;
      $("#promo-link").hidden = !promo.producto;
      $("#promo-link").href = "/producto/" + promo.producto;
    }
    const d = leerLS(LS.distancia, null);
    if (d) $("#acceso-distancia").textContent = d.texto;
  }

  /* ---------------- MENÚ (render en el cliente) ---------------- */
  function renderCategorias() {
    const cats = ["Todos", ...estado.menu.categorias];
    $("#categories").innerHTML = cats.map((c) =>
      `<button class="chip ${c === estado.categoria ? "active" : ""}" role="tab" aria-selected="${c === estado.categoria}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
  }
  $("#categories").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    estado.categoria = b.dataset.cat;
    renderCategorias();
    renderProductos();
  });
  $("#search").addEventListener("input", (e) => {
    estado.busqueda = e.target.value.trim().toLowerCase();
    renderProductos();
  });

  function renderProductos() {
    const lista = estado.menu.productos.filter((p) =>
      (estado.categoria === "Todos" || p.cat === estado.categoria) &&
      (p.nombre.toLowerCase().includes(estado.busqueda) || p.desc.toLowerCase().includes(estado.busqueda)));
    $("#empty-menu").hidden = lista.length > 0;
    $("#product-list").innerHTML = lista.map((p) => `
      <article class="product">
        <a href="/producto/${p.id}" class="product-link" aria-label="Ver detalle de ${esc(p.nombre)}">
          <img class="product-img" src="${p.img}" alt="${esc(p.nombre)}" width="480" height="360" loading="lazy">
        </a>
        <div class="product-body">
          <h3><a href="/producto/${p.id}">${esc(p.nombre)}</a></h3>
          <p>${esc(p.desc)}</p>
          <div class="product-foot">
            <span class="price">${dinero(p.precio)}</span>
            <button class="btn btn-primary btn-sm" data-add="${p.id}" aria-label="Agregar ${esc(p.nombre)}">Agregar</button>
          </div>
        </div>
      </article>`).join("");
  }
  $("#product-list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (b) agregar(b.dataset.add);
  });

  /* ---------------- CARRITO (datos locales: localStorage) ---------------- */
  function agregar(id) {
    const p = producto(id);
    if (!p) return;
    estado.carrito[id] = Math.min((estado.carrito[id] || 0) + 1, 20);
    guardarCarrito();
    Dispositivo.vibrar(40);
    toast(p.nombre + " agregado al carrito");
  }
  function cambiar(id, cant) {
    if (cant <= 0) delete estado.carrito[id];
    else estado.carrito[id] = Math.min(cant, 20);
    guardarCarrito();
    renderCarrito();
  }
  function guardarCarrito() {
    guardarLS(LS.carrito, estado.carrito);
    const n = Object.values(estado.carrito).reduce((a, b) => a + b, 0);
    $("#cart-badge").textContent = n;
    $("#cart-badge").hidden = n === 0;
  }
  const totalCarrito = () => Object.entries(estado.carrito).reduce((s, [id, q]) => s + (producto(id)?.precio || 0) * q, 0);

  function renderCarrito() {
    const items = Object.entries(estado.carrito).filter(([id]) => producto(id));
    $("#empty-cart").hidden = items.length > 0;
    $("#cart-summary").hidden = items.length === 0;
    $("#cart-items").innerHTML = items.map(([id, q]) => {
      const p = producto(id);
      return `
      <div class="cart-item">
        <img class="ci-img" src="${p.img}" alt="" width="56" height="42">
        <div class="ci-info"><b>${esc(p.nombre)}</b><small>${dinero(p.precio)} c/u</small></div>
        <div class="qty">
          <button class="btn btn-ghost btn-sm" data-dec="${id}" aria-label="Quitar uno de ${esc(p.nombre)}">−</button>
          <span class="qty-n">${q}</span>
          <button class="btn btn-ghost btn-sm" data-inc="${id}" aria-label="Agregar uno de ${esc(p.nombre)}">+</button>
        </div>
        <span class="ci-total">${dinero(p.precio * q)}</span>
      </div>`;
    }).join("");
    const total = totalCarrito();
    $("#subtotal").textContent = dinero(total / 1.16);
    $("#iva").textContent = dinero(total - total / 1.16);
    $("#total").textContent = dinero(total);
    if (!$("#f-name").value) $("#f-name").value = localStorage.getItem(LS.nombre) || "";
    llenarHoras();
  }
  $("#cart-items").addEventListener("click", (e) => {
    const inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]");
    if (inc) cambiar(inc.dataset.inc, estado.carrito[inc.dataset.inc] + 1);
    if (dec) cambiar(dec.dataset.dec, estado.carrito[dec.dataset.dec] - 1);
  });

  function llenarHoras() {
    const sel = $("#f-time");
    const t = new Date(Date.now() + 15 * 60000);
    t.setMinutes(Math.ceil(t.getMinutes() / 15) * 15, 0, 0);
    const ops = [];
    for (; ops.length < 12; t.setMinutes(t.getMinutes() + 15)) {
      if (t.getHours() >= 20 || t.getHours() < 7) break;
      ops.push(String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0"));
    }
    if (!ops.length) ops.push("Mañana 07:15");
    const previo = sel.value;
    sel.innerHTML = ops.map((o) => `<option ${o === previo ? "selected" : ""}>${o}</option>`).join("");
  }

  /* ---------------- PEDIDOS: datos remotos + cola offline ---------------- */
  async function enviarAlServidor(datos) {
    const r = await fetch("/api/pedidos", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...datos, suscripcion: Notificaciones.suscripcion() })
    });
    const res = await r.json();
    if (!r.ok) { const e = new Error(res.error || "Error del servidor"); e.rechazado = true; throw e; }
    return res;
  }

  async function guardarPedido(p) {
    await DB.put("pedidos", {
      folio: p.folio, token: p.token, ticket: p.ticket, nombre: p.nombre, hora: p.hora, pago: p.pago,
      notas: p.notas, items: p.items, total: p.total, creado: p.creado, estado: p.estado, listoEn: p.listoEn
    });
  }

  $("#checkout").addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = $("#form-error");
    const nombre = $("#f-name").value.trim();
    if (nombre.length < 2) { err.textContent = "Escribe el nombre de quien recoge (mínimo 2 letras)."; $("#f-name").focus(); return; }
    if (!Object.keys(estado.carrito).length) { err.textContent = "El carrito está vacío."; return; }
    err.textContent = "";
    localStorage.setItem(LS.nombre, nombre);
    const datos = {
      nombre, hora: $("#f-time").value, pago: $("#f-pay").value, notas: $("#f-notes").value.trim(),
      items: Object.entries(estado.carrito)
    };
    const boton = $("#checkout button[type=submit]");
    boton.disabled = true;
    try {
      if (!navigator.onLine) throw new Error("sin conexión");
      const p = await enviarAlServidor(datos);
      await guardarPedido(p);
      toast(`Pedido ${p.folio} confirmado`);
    } catch (ex) {
      if (ex.rechazado) { err.textContent = ex.message; boton.disabled = false; return; }
      await encolar(datos);
      toast("Sin conexión: el pedido se guardó y se enviará al reconectar");
    }
    boton.disabled = false;
    estado.carrito = {};
    guardarCarrito();
    $("#checkout").reset();
    ir("pedidos");
  });

  // Cola de pedidos sin conexión (IndexedDB) + Background Sync
  async function encolar(datos) {
    const total = datos.items.reduce((s, [id, q]) => s + producto(id).precio * q, 0);
    await DB.put("pendientes", { datos, total, creado: Date.now() });
    try {
      const reg = await navigator.serviceWorker.ready;
      if ("sync" in reg) await reg.sync.register("enviar-pedidos");
    } catch { /* sin Background Sync: se envía con el evento online */ }
  }

  let sincronizando = false;
  async function sincronizar() {
    if (sincronizando || !navigator.onLine) return;
    sincronizando = true;
    try {
      const pendientes = await DB.all("pendientes");
      let enviados = 0;
      for (const pend of pendientes) {
        try {
          const p = await enviarAlServidor(pend.datos);
          await guardarPedido(p);
          await DB.del("pendientes", pend.id);
          enviados++;
        } catch (ex) {
          if (ex.rechazado) await DB.del("pendientes", pend.id);
          else break;
        }
      }
      if (enviados) {
        toast(`${enviados} pedido(s) pendiente(s) enviado(s)`);
        Notificaciones.local("Pedidos enviados", `${enviados} pedido(s) que hiciste sin conexión ya llegaron a la cafetería.`);
        renderPedidos();
      }
    } finally {
      sincronizando = false;
    }
  }

  // Consulta el estado de los pedidos en el servidor
  async function actualizarEstados() {
    if (!navigator.onLine) return;
    const pedidos = await DB.all("pedidos");
    for (const p of pedidos.filter((x) => x.estado.clave !== "listo")) {
      try {
        const r = await fetch("/api/pedidos?token=" + encodeURIComponent(p.token), { cache: "no-store" });
        if (!r.ok) continue;
        const { estado: nuevo } = await r.json();
        if (nuevo.clave !== p.estado.clave) {
          p.estado = nuevo;
          await DB.put("pedidos", p);
          if (nuevo.clave === "listo") {
            Dispositivo.vibrar([200, 100, 200]);
            toast(`Tu pedido ${p.folio} está listo`);
            Notificaciones.local(`Tu pedido ${p.folio} está listo`, "Pasa a recogerlo a la barra.", p.ticket, p.folio);
          }
        }
      } catch { /* se reintenta en la siguiente vuelta */ }
    }
    if ($("#view-pedidos").classList.contains("active")) renderPedidos();
  }

  async function renderPedidos() {
    const [pedidos, pendientes] = await Promise.all([DB.all("pedidos"), DB.all("pendientes")]);
    pedidos.sort((a, b) => b.creado - a.creado);
    const tarjetasPend = pendientes.map((p) => `
      <article class="card order">
        <div class="row"><b>Pedido sin enviar</b><span class="status st-wait">Pendiente de envío</span></div>
        <small>${new Date(p.creado).toLocaleString("es-MX")} · Recoge: ${esc(p.datos.nombre)} · Hora: ${esc(p.datos.hora)}</small>
        <ul>${p.datos.items.map(([id, q]) => `<li><span>${q} × ${esc(producto(id)?.nombre || id)}</span></li>`).join("")}</ul>
        <div class="row total"><span>${esc(p.datos.pago)}</span><span>${dinero(p.total)}</span></div>
      </article>`);
    const tarjetas = pedidos.map((p) => `
      <article class="card order">
        <div class="row"><b>${esc(p.folio)}</b><span class="status st-${p.estado.clave}">${esc(p.estado.texto)}</span></div>
        <small>${new Date(p.creado).toLocaleString("es-MX")} · Recoge: ${esc(p.nombre)} · Hora: ${esc(p.hora)}</small>
        <ul>${p.items.map((i) => `<li><span>${i.cant} × ${esc(i.nombre)}</span><span>${dinero(i.subtotal)}</span></li>`).join("")}</ul>
        <div class="row total"><span>${esc(p.pago)}</span><span>${dinero(p.total)}</span></div>
        <a class="btn btn-ghost btn-sm btn-block" href="${p.ticket}">Ver ticket con código QR</a>
      </article>`);
    $("#orders-list").innerHTML = [...tarjetasPend, ...tarjetas].join("");
    $("#empty-orders").hidden = pedidos.length + pendientes.length > 0;
    const activos = pedidos.filter((p) => p.estado.clave !== "listo").length;
    $("#acceso-pedidos").textContent = pendientes.length ? `${pendientes.length} sin enviar` : activos ? `${activos} en curso` : `${pedidos.length} en total`;
  }

  /* ---------------- PERFIL: cámara, GPS, notificaciones ---------------- */
  async function renderPerfil() {
    $("#p-nombre").value = localStorage.getItem(LS.nombre) || "";
    const foto = await DB.get("perfil", "foto");
    if (foto) $("#avatar").src = foto;
    $("#p-vibrar").checked = localStorage.getItem(LS.vibrar) !== "no";
    const permiso = Notificaciones.permiso();
    $("#notif-estado").textContent = permiso === "granted"
      ? (Notificaciones.suscripcion() ? "Notificaciones push activas." : "Notificaciones locales activas.")
      : permiso === "denied" ? "Las notificaciones están bloqueadas en el navegador." : "Recibe un aviso cuando tu pedido esté listo.";
    const n = Object.values(estado.carrito).reduce((a, b) => a + b, 0);
    $("#dato-carrito").textContent = `${n} producto(s)`;
    $("#dato-pedidos").textContent = await DB.count("pedidos");
    $("#dato-pendientes").textContent = await DB.count("pendientes");
    const copia = await DB.get("menu", "actual");
    $("#dato-menu").textContent = copia ? `${copia.datos.productos.length} productos, ${new Date(copia.guardado).toLocaleString("es-MX")}` : "no";
  }

  $("#p-nombre").addEventListener("change", (e) => {
    localStorage.setItem(LS.nombre, e.target.value.trim());
    renderHome();
  });

  async function guardarFoto(dataUrl) {
    await DB.put("perfil", dataUrl, "foto");
    $("#avatar").src = dataUrl;
    toast("Foto de perfil guardada");
  }
  $("#btn-camara").addEventListener("click", async () => {
    try {
      $("#camara").hidden = false;
      await Dispositivo.abrirCamara($("#video"));
    } catch (e) {
      $("#camara").hidden = true;
      toast(e.name === "NotAllowedError" ? "Permiso de cámara denegado" : e.message || "No se pudo abrir la cámara");
    }
  });
  $("#btn-capturar").addEventListener("click", async () => {
    const foto = Dispositivo.capturar($("#video"));
    Dispositivo.cerrarCamara();
    $("#camara").hidden = true;
    await guardarFoto(foto);
  });
  $("#btn-cerrar-camara").addEventListener("click", () => { Dispositivo.cerrarCamara(); $("#camara").hidden = true; });
  $("#p-archivo").addEventListener("change", async (e) => {
    if (e.target.files[0]) await guardarFoto(await Dispositivo.leerImagen(e.target.files[0]));
  });

  $("#btn-ubicacion").addEventListener("click", async () => {
    $("#distancia").textContent = "Obteniendo ubicación…";
    try {
      const yo = await Dispositivo.ubicacion();
      const m = Dispositivo.distancia(yo, estado.menu.ubicacion);
      const texto = m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;
      const min = Math.max(1, Math.round(m / 80)); // caminando a 80 m/min
      $("#distancia").textContent = `Estás a ${texto} de la cafetería (precisión ±${Math.round(yo.precision)} m). ` +
        (m < 5000 ? `Caminando llegas en unos ${min} min.` : "Pide con anticipación.");
      guardarLS(LS.distancia, { texto: "A " + texto, fecha: Date.now() });
      renderHome();
    } catch (e) {
      $("#distancia").textContent = e.message;
    }
  });

  $("#btn-notif").addEventListener("click", async () => {
    try {
      const r = await Notificaciones.activar();
      toast(r.push === "activo" ? "Notificaciones push activadas" : "Notificaciones activadas");
    } catch (e) { toast(e.message); }
    renderPerfil();
  });
  $("#btn-notif-prueba").addEventListener("click", async () => {
    const ok = await Notificaciones.local("CafeTech", "Así te avisaremos cuando tu pedido esté listo.", "/#pedidos", "prueba");
    if (!ok) toast("Primero activa las notificaciones");
  });
  $("#p-vibrar").addEventListener("change", (e) => {
    localStorage.setItem(LS.vibrar, e.target.checked ? "si" : "no");
    if (e.target.checked) Dispositivo.vibrar(100);
  });

  /* ---------------- Conectividad e instalación ---------------- */
  function actualizarRed() {
    const on = navigator.onLine;
    $("#net-status").textContent = on ? "En línea" : "Sin conexión";
    $("#net-status").className = "pill " + (on ? "pill-online" : "pill-offline");
    if (on) sincronizar().then(actualizarEstados);
  }
  window.addEventListener("online", async () => {
    actualizarRed();
    await cargarMenu();
    renderHome();
  });
  window.addEventListener("offline", actualizarRed);

  let instalar = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); instalar = e; $("#btn-install").hidden = false; });
  $("#btn-install").addEventListener("click", async () => {
    if (!instalar) return;
    instalar.prompt();
    await instalar.userChoice;
    instalar = null;
    $("#btn-install").hidden = true;
  });

  /* ---------------- Service Worker ---------------- */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("SW no registrado:", e));
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (e.data?.tipo === "sincronizar") sincronizar();
      if (e.data?.tipo === "pedido-listo") actualizarEstados();
    });
  }

  /* ---------------- Arranque: splash -> home ---------------- */
  async function iniciar() {
    $("#splash-estado").textContent = "Cargando menú…";
    await cargarMenu();
    $("#splash-estado").textContent = estado.origen.startsWith("Servidor") ? "Menú actualizado" : "Usando datos guardados";
    renderHome();
    renderCategorias();
    renderProductos();
    guardarCarrito();
    await renderPedidos();
    actualizarRed();

    // Producto agregado desde la vista del servidor (/producto/:id)
    const params = new URLSearchParams(location.search);
    if (params.get("agregar")) {
      agregar(params.get("agregar"));
      history.replaceState(null, "", "/#carrito");
    }
    ir(location.hash.slice(1) || "home");

    const espera = Math.max(0, 1400 - (performance.now() - inicioSplash));
    setTimeout(() => {
      $("#splash").classList.add("oculto");
      setTimeout(() => $("#splash").remove(), 400);
    }, espera);
  }
  iniciar();
  setInterval(actualizarEstados, 10000);
})();
