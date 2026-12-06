// GET /api/vapid -> llave pública para suscribirse a las notificaciones push
const { PUBLIC, habilitado } = require("../lib/push");
const { json } = require("../lib/http");

module.exports = (req, res) => json(res, 200, { publicKey: PUBLIC, habilitado });
