// Genera las llaves VAPID para Web Push y las guarda en .env.local (no se sube al repositorio)
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const webpush = require("web-push");

const archivo = path.join(__dirname, "..", ".env.local");
if (fs.existsSync(archivo)) { console.log(".env.local ya existe; no se sobrescribe."); process.exit(0); }
const { publicKey, privateKey } = webpush.generateVAPIDKeys();
fs.writeFileSync(archivo, [
  `VAPID_PUBLIC_KEY=${publicKey}`,
  `VAPID_PRIVATE_KEY=${privateKey}`,
  "VAPID_SUBJECT=mailto:cafetech@example.com",
  `TICKET_SECRET=${crypto.randomBytes(24).toString("base64url")}`,
  "PREP_SEG=45"
].join("\n") + "\n");
console.log("Llaves guardadas en .env.local");
