// POST /api/pedidos -> registra un pedido y programa las notificaciones push
// GET  /api/pedidos?token=... -> estado actual del pedido
const pedido = require("../lib/pedido");
const push = require("../lib/push");
const { query, leerJson, json } = require("../lib/http");

let waitUntil = (p) => p; // fuera de Vercel la promesa simplemente sigue corriendo
try { ({ waitUntil } = require("@vercel/functions")); } catch { /* entorno local */ }

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async (req, res) => {
  if (req.method === "GET") {
    const p = pedido.leer(query(req).token);
    if (!p) return json(res, 404, { error: "Pedido no encontrado" });
    return json(res, 200, { folio: p.folio, estado: p.estado, listoEn: p.listoEn });
  }
  if (req.method !== "POST") return json(res, 405, { error: "Método no permitido" });

  let body;
  try { body = await leerJson(req); } catch { return json(res, 400, { error: "JSON inválido" }); }
  const { errores, datos } = pedido.validar(body);
  if (errores.length) return json(res, 422, { error: errores.join(" ") });

  const p = pedido.crear(datos);
  const url = `/ticket/${p.token}`;
  const sub = body.suscripcion;
  const recibido = await push.enviar(sub, {
    titulo: `Pedido ${p.folio} recibido`, cuerpo: `Total $${p.total.toFixed(2)}. Te avisamos cuando esté listo.`, url, tag: p.folio
  });
  if (sub && push.habilitado) {
    // Aviso de "pedido listo" cuando termina el tiempo de preparación
    waitUntil(espera(pedido.PREP_SEG * 1000).then(() => push.enviar(sub, {
      titulo: `Tu pedido ${p.folio} está listo`, cuerpo: `${p.nombre}, pasa a recogerlo a la barra.`, url, tag: p.folio, listo: true
    })));
  }
  json(res, 201, { ...p, ticket: url, push: recibido });
};
