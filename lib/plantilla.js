// Plantilla HTML para las vistas generadas en el servidor (SSR)
const { esc } = require("./http");

function pagina({ titulo, descripcion, cuerpo }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(titulo)} · CafeTech</title>
  <meta name="description" content="${esc(descripcion)}">
  <meta name="theme-color" content="#4b2e1e">
  <link rel="manifest" href="/manifest.webmanifest">
  <link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/css/styles.css">
  <link rel="stylesheet" href="/css/v2.css">
</head>
<body class="ssr">
  <header class="topbar">
    <a class="brand" href="/">
      <img src="/icons/icon.svg" alt="" width="36" height="36">
      <div><span class="brand-name">CafeTech</span><p class="tagline">Vista generada en el servidor</p></div>
    </a>
    <a class="btn btn-ghost" href="/">Volver a la app</a>
  </header>
  <main>
${cuerpo}
  </main>
  <footer class="ssr-pie">Generado por el servidor el ${new Date().toLocaleString("es-MX", { timeZone: "America/Mexico_City" })}</footer>
  <script>if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");</script>
</body>
</html>`;
}

module.exports = { pagina };
