// GET /api/menu -> datos remotos del menú (catálogo, promoción del día y ubicación)
const { CATEGORIAS, PRODUCTOS, promoDelDia, UBICACION } = require("../lib/catalogo");
const { json } = require("../lib/http");

module.exports = (req, res) => {
  if (req.method !== "GET") return json(res, 405, { error: "Método no permitido" });
  json(res, 200, {
    version: 2,
    generado: new Date().toISOString(),
    promo: promoDelDia(),
    categorias: CATEGORIAS,
    productos: PRODUCTOS,
    ubicacion: UBICACION
  }, "public, max-age=0, s-maxage=60");
};
