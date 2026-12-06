// Utilidades HTTP compartidas por las funciones (Vercel) y el servidor local
function query(req) {
  return req.query || Object.fromEntries(new URL(req.url, "http://localhost").searchParams);
}

async function leerJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");
  const partes = [];
  for await (const p of req) partes.push(p);
  const txt = Buffer.concat(partes).toString() || "{}";
  if (txt.length > 20000) throw new Error("Cuerpo demasiado grande");
  return JSON.parse(txt);
}

function json(res, status, datos, cache = "no-store") {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cache);
  res.end(JSON.stringify(datos));
}

function html(res, status, cuerpo, cache = "no-store") {
  res.statusCode = status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", cache);
  res.end(cuerpo);
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dinero = (n) => "$" + Number(n).toFixed(2);

module.exports = { query, leerJson, json, html, esc, dinero };
