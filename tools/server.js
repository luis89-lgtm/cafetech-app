// Servidor local que reproduce el comportamiento de Vercel:
// archivos estáticos de public/, funciones de api/ y las reescrituras de vercel.json
const http = require("http");
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const PUBLIC = path.join(RAIZ, "public");
const config = JSON.parse(fs.readFileSync(path.join(RAIZ, "vercel.json"), "utf8"));
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json",
  ".webmanifest": "application/manifest+json"
};

// Carga variables de .env.local (llaves VAPID) si existe
const envFile = path.join(RAIZ, ".env.local");
if (fs.existsSync(envFile)) {
  for (const l of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = l.match(/^(\w+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

function reescribir(ruta) {
  for (const r of config.rewrites || []) {
    const nombres = [];
    const re = new RegExp("^" + r.source.replace(/:(\w+)/g, (_, n) => (nombres.push(n), "([^/]+)")) + "$");
    const m = ruta.match(re);
    if (m) {
      let destino = r.destination;
      nombres.forEach((n, i) => { destino = destino.replace(":" + n, encodeURIComponent(m[i + 1])); });
      return destino;
    }
  }
  return null;
}

function encabezados(ruta, res) {
  for (const h of config.headers || []) {
    const re = new RegExp("^" + h.source.replace(/\(\.\*\)/g, ".*") + "$");
    if (re.test(ruta)) h.headers.forEach(({ key, value }) => res.setHeader(key, value));
  }
}

function iniciar(puerto = Number(process.env.PORT) || 3000) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    let ruta = decodeURIComponent(url.pathname);
    encabezados(ruta, res);
    const destino = reescribir(ruta);
    const final = destino ? new URL(destino, "http://localhost") : url;
    if (final.pathname.startsWith("/api/")) {
      const archivo = path.join(RAIZ, final.pathname + ".js");
      if (!archivo.startsWith(path.join(RAIZ, "api")) || !fs.existsSync(archivo)) { res.statusCode = 404; return res.end("404"); }
      req.query = { ...Object.fromEntries(url.searchParams), ...Object.fromEntries(final.searchParams) };
      try { return await require(archivo)(req, res); } catch (e) { console.error(e); res.statusCode = 500; return res.end("Error"); }
    }
    if (ruta.endsWith("/")) ruta += "index.html";
    const archivo = path.normalize(path.join(PUBLIC, ruta));
    if (!archivo.startsWith(PUBLIC)) { res.statusCode = 403; return res.end(); }
    fs.readFile(archivo, (err, data) => {
      if (err) { res.statusCode = 404; res.setHeader("Content-Type", "text/plain"); return res.end("404"); }
      res.setHeader("Content-Type", TIPOS[path.extname(archivo)] || "application/octet-stream");
      res.end(data);
    });
  });
  return new Promise((r) => server.listen(puerto, () => r(server)));
}

if (require.main === module) iniciar().then((s) => console.log(`CafeTech en http://localhost:${s.address().port}`));
module.exports = { iniciar };
