// Notificaciones push con el estándar Web Push (VAPID)
const webpush = require("web-push");

const PUBLIC = process.env.VAPID_PUBLIC_KEY || "";
const PRIVATE = process.env.VAPID_PRIVATE_KEY || "";
const habilitado = Boolean(PUBLIC && PRIVATE);
if (habilitado) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:cafetech@example.com", PUBLIC, PRIVATE);

async function enviar(suscripcion, mensaje) {
  if (!habilitado || !suscripcion?.endpoint) return { enviado: false, motivo: "sin suscripción o sin llaves VAPID" };
  try {
    const r = await webpush.sendNotification(suscripcion, JSON.stringify(mensaje), { TTL: 600 });
    return { enviado: true, status: r.statusCode };
  } catch (e) {
    return { enviado: false, motivo: e.statusCode ? `HTTP ${e.statusCode}` : e.message };
  }
}

module.exports = { enviar, PUBLIC, habilitado };
