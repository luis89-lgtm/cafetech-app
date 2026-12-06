// Pedidos: validación, cálculo del total en el servidor y token firmado (HMAC).
// El token guarda los datos del pedido, así el servidor puede mostrar el ticket
// sin base de datos y nadie puede alterar precios ni estados.
const crypto = require("crypto");
const { producto } = require("./catalogo");

const SECRET = process.env.TICKET_SECRET || "cafetech-desarrollo";
const PREP_SEG = Number(process.env.PREP_SEG || 45); // tiempo de preparación (demo)

const b64 = (s) => Buffer.from(s).toString("base64url");
const firma = (data) => crypto.createHmac("sha256", SECRET).update(data).digest("base64url").slice(0, 22);

function validar(body) {
  const errores = [];
  const nombre = String(body.nombre || "").trim();
  if (nombre.length < 2 || nombre.length > 40) errores.push("El nombre debe tener entre 2 y 40 caracteres.");
  if (!Array.isArray(body.items) || !body.items.length) errores.push("El pedido no tiene productos.");
  const items = (body.items || []).map(([id, cant]) => [String(id), Math.trunc(Number(cant))]);
  for (const [id, cant] of items) {
    if (!producto(id)) errores.push(`Producto desconocido: ${id}`);
    if (!(cant >= 1 && cant <= 20)) errores.push(`Cantidad inválida para ${id}`);
  }
  const pago = ["Efectivo en caja", "Tarjeta en caja"].includes(body.pago) ? body.pago : "Efectivo en caja";
  return { errores, datos: { nombre, items, pago, hora: String(body.hora || "").slice(0, 20), notas: String(body.notas || "").slice(0, 80) } };
}

function crear(datos) {
  const creado = Date.now();
  const folio = "CT-" + String(creado).slice(-6);
  const payload = { f: folio, n: datos.nombre, h: datos.hora, p: datos.pago, o: datos.notas, i: datos.items, c: creado };
  const data = b64(JSON.stringify(payload));
  return { token: `${data}.${firma(data)}`, ...detalle(payload) };
}

function leer(token) {
  const [data, sig] = String(token || "").split(".");
  if (!data || !sig || firma(data) !== sig) return null;
  try { return detalle(JSON.parse(Buffer.from(data, "base64url").toString())); } catch { return null; }
}

function estado(creado) {
  const seg = (Date.now() - creado) / 1000;
  if (seg < PREP_SEG * 0.25) return { clave: "recibido", texto: "Recibido" };
  if (seg < PREP_SEG) return { clave: "preparacion", texto: "En preparación" };
  return { clave: "listo", texto: "Listo para recoger" };
}

function detalle(p) {
  const items = p.i.map(([id, cant]) => {
    const pr = producto(id);
    return { id, nombre: pr.nombre, cant, precio: pr.precio, subtotal: pr.precio * cant };
  });
  return {
    folio: p.f, nombre: p.n, hora: p.h, pago: p.p, notas: p.o, items,
    total: items.reduce((s, i) => s + i.subtotal, 0), creado: p.c,
    estado: estado(p.c), listoEn: new Date(p.c + PREP_SEG * 1000).toISOString()
  };
}

module.exports = { validar, crear, leer, PREP_SEG };
