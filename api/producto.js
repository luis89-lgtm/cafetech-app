// Vista SSR: /producto/:id -> ficha del producto generada en el servidor
const { producto, PRODUCTOS, promoDelDia } = require("../lib/catalogo");
const { query, html, esc, dinero } = require("../lib/http");
const { pagina } = require("../lib/plantilla");

module.exports = (req, res) => {
  const p = producto(query(req).id);
  if (!p) {
    return html(res, 404, pagina({ titulo: "Producto no encontrado", descripcion: "", cuerpo:
      `<section class="card"><h1 class="section-title">Producto no encontrado</h1><p><a href="/#menu">Ver el menú</a></p></section>` }));
  }
  const promo = promoDelDia();
  const relacionados = PRODUCTOS.filter((x) => x.cat === p.cat && x.id !== p.id).slice(0, 3);
  const cuerpo = `
    <article class="ficha">
      <img class="ficha-img" src="${p.img}" alt="${esc(p.nombre)}" width="480" height="360">
      <div class="ficha-info card">
        <p class="ficha-cat">${esc(p.cat)}</p>
        <h1>${esc(p.nombre)}</h1>
        <p class="price">${dinero(p.precio)}</p>
        <p>${esc(p.detalle)}</p>
        <p class="muted">Aproximadamente ${p.kcal} kcal por porción.</p>
        ${promo.producto === p.id ? `<p class="aviso">Promoción de hoy (${esc(promo.dia)}): ${esc(promo.titulo)}</p>` : ""}
        <a class="btn btn-primary btn-block" href="/?agregar=${p.id}#carrito">Agregar al pedido</a>
      </div>
    </article>
    <h2 class="section-title">También en ${esc(p.cat)}</h2>
    <div class="grid">
      ${relacionados.map((r) => `
      <a class="product mini" href="/producto/${r.id}">
        <img class="product-img" src="${r.img}" alt="${esc(r.nombre)}" width="480" height="360" loading="lazy">
        <div class="product-body"><h3>${esc(r.nombre)}</h3><span class="price">${dinero(r.precio)}</span></div>
      </a>`).join("")}
    </div>`;
  html(res, 200, pagina({ titulo: p.nombre, descripcion: p.desc, cuerpo }), "public, max-age=0, s-maxage=300");
};
