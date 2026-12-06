// Vista SSR: /ticket/:token -> ticket del pedido con estado y código QR, generado en el servidor
const QRCode = require("qrcode");
const pedido = require("../lib/pedido");
const { query, html, esc, dinero } = require("../lib/http");
const { pagina } = require("../lib/plantilla");

module.exports = async (req, res) => {
  const token = query(req).token;
  const p = pedido.leer(token);
  if (!p) {
    return html(res, 404, pagina({ titulo: "Ticket no válido", descripcion: "", cuerpo:
      `<section class="card"><h1 class="section-title">Ticket no válido</h1><p>El enlace está incompleto o fue modificado.</p><p><a href="/#pedidos">Mis pedidos</a></p></section>` }));
  }
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || "http";
  const qr = await QRCode.toString(`${proto}://${host}/ticket/${token}`, { type: "svg", margin: 1, width: 180, color: { dark: "#2e1c12", light: "#ffffff" } });
  const pasos = ["recibido", "preparacion", "listo"];
  const actual = pasos.indexOf(p.estado.clave);
  const cuerpo = `
    <section class="card ticket">
      <div class="row"><h1>Pedido ${esc(p.folio)}</h1><span class="status st-${p.estado.clave}">${esc(p.estado.texto)}</span></div>
      <ol class="pasos">
        ${["Recibido", "En preparación", "Listo para recoger"].map((t, i) => `<li class="${i <= actual ? "hecho" : ""}">${t}</li>`).join("")}
      </ol>
      <p><b>Recoge:</b> ${esc(p.nombre)} · <b>Hora:</b> ${esc(p.hora)} · <b>Pago:</b> ${esc(p.pago)}</p>
      <table class="tabla">
        <thead><tr><th>Producto</th><th>Cant.</th><th>Importe</th></tr></thead>
        <tbody>${p.items.map((i) => `<tr><td>${esc(i.nombre)}</td><td>${i.cant}</td><td>${dinero(i.subtotal)}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td colspan="2">Total (IVA incluido)</td><td>${dinero(p.total)}</td></tr></tfoot>
      </table>
      ${p.notas ? `<p class="muted">Notas: ${esc(p.notas)}</p>` : ""}
      <div class="qr">${qr}<p class="muted">Muestra este código en la barra para recoger tu pedido.</p></div>
      ${p.estado.clave !== "listo" ? `<p class="muted">Esta página se actualiza sola cada 15 segundos.</p><meta http-equiv="refresh" content="15">` : ""}
    </section>`;
  html(res, 200, pagina({ titulo: `Pedido ${p.folio}`, descripcion: `Ticket del pedido ${p.folio}`, cuerpo }));
};
