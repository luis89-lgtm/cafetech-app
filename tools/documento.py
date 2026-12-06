# Genera el reporte de CafeTech App (práctica: PWA con splash, SSR/CSR, datos, notificaciones y dispositivo)
# sobre la plantilla (portada) del docente.
# Uso: python tools/documento.py PLANTILLA.docx SALIDA.docx URL_APP URL_REPO
# Requiere: python-docx  (pip install python-docx)
import json
import sys
from datetime import datetime
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
PLANTILLA, SALIDA, URL_APP, URL_REPO = sys.argv[1:5]
URL_APP = "" if URL_APP == "-" else URL_APP
ACTIVIDAD = "PWA CafeTech: Servidor y Dispositivo"

tests = json.loads((DOCS / "resultados-pruebas.json").read_text(encoding="utf8"))
lh_file = DOCS / "resultados-lighthouse.json"
lh = json.loads(lh_file.read_text(encoding="utf8")) if lh_file.exists() else None
manifest = json.loads((ROOT / "public" / "manifest.webmanifest").read_text(encoding="utf8"))
creditos = json.loads((ROOT / "public" / "img" / "creditos.json").read_text(encoding="utf8"))

FONT = "Tahoma"
CODE_FONT = "Consolas"
chrome_ver = tests["navegador"].split("/")[-1]
edge_ver = next(r["obtenido"] for r in tests["resultados"] if r["id"] == "COM-01").split(":")[0].replace("Edg/", "")
fecha_pruebas = datetime.fromisoformat(tests["fecha"].replace("Z", "+00:00")).astimezone()

doc = Document(PLANTILLA)

# ---------- Portada: solo se cambia el nombre de la actividad ----------
pars = doc.paragraphs
for i, p in enumerate(pars):
    if p.text.strip() == "Nombre de la Actividad":
        destino = pars[i + 1]
        destino.runs[0].text = ACTIVIDAD
        for r in destino.runs[1:]:
            r.text = ""
        break

# ---------- Sección del reporte con márgenes normales y número de página ----------
sec = doc.add_section(WD_SECTION.NEW_PAGE)
sec.top_margin = sec.bottom_margin = Cm(2.5)
sec.left_margin = sec.right_margin = Cm(2.5)
sec.footer.is_linked_to_previous = False
fp = sec.footer.paragraphs[0]
fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
fld = OxmlElement("w:fldSimple")
fld.set(qn("w:instr"), "PAGE")
_r = OxmlElement("w:r")
_t = OxmlElement("w:t")
_t.text = "1"
_r.append(_t)
fld.append(_r)
fp._p.append(fld)
pg = OxmlElement("w:pgNumType")
pg.set(qn("w:start"), "1")
sec._sectPr.append(pg)

def fmt_run(run, size=11, bold=False, italic=False, color=None):
    run.font.name = FONT
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def texto(p, s, size=11, italic=False):
    # **negrita** dentro del texto
    partes = s.split("**")
    for k, parte in enumerate(partes):
        if parte:
            fmt_run(p.add_run(parte), size=size, bold=(k % 2 == 1), italic=italic)


def parrafo(s, align=WD_ALIGN_PARAGRAPH.JUSTIFY, after=8, size=11, italic=False):
    p = doc.add_paragraph(style="Normal")
    p.alignment = align
    pf = p.paragraph_format
    pf.line_spacing = 1.5
    pf.space_after = Pt(after)
    pf.left_indent = pf.right_indent = pf.first_line_indent = Cm(0)
    texto(p, s, size=size, italic=italic)
    return p


def titulo(s, nivel=1, salto=False):
    p = doc.add_paragraph(style="Heading 1" if nivel == 1 else "Heading 2")
    if salto:
        p.paragraph_format.page_break_before = True
    pf = p.paragraph_format
    pf.left_indent = pf.right_indent = pf.first_line_indent = Cm(0)
    pf.space_before = Pt(0 if nivel == 1 else 12)
    pf.space_after = Pt(10 if nivel == 1 else 6)
    pf.keep_with_next = True
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER if nivel == 1 else WD_ALIGN_PARAGRAPH.LEFT
    fmt_run(p.add_run(s), size={1: 14, 2: 12, 3: 11}[nivel], bold=True)
    return p


def lista(items, numerada=False):
    for k, s in enumerate(items, 1):
        p = doc.add_paragraph(style="List Paragraph")
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        pf = p.paragraph_format
        pf.left_indent = Cm(1)
        pf.first_line_indent = Cm(-0.5)
        pf.line_spacing = 1.5
        pf.space_after = Pt(2)
        texto(p, (f"{k}.\t" if numerada else "•\t") + s)
        pf.tab_stops.add_tab_stop(Cm(1))
    doc.paragraphs[-1].paragraph_format.space_after = Pt(8)


def bordes(tabla):
    tblPr = tabla._tbl.tblPr
    b = OxmlElement("w:tblBorders")
    for lado in ("top", "left", "bottom", "right", "insideH", "insideV"):
        e = OxmlElement(f"w:{lado}")
        e.set(qn("w:val"), "single")
        e.set(qn("w:sz"), "4")
        e.set(qn("w:color"), "808080")
        b.append(e)
    tblPr.append(b)


def sombrear(celda, color="D9D9D9"):
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), color)
    celda._tc.get_or_add_tcPr().append(shd)


def tabla(encabezados, filas, anchos_cm, titulo_tabla=None):
    if titulo_tabla:
        p = parrafo(titulo_tabla, align=WD_ALIGN_PARAGRAPH.LEFT, after=4, size=10)
        p.paragraph_format.keep_with_next = True
        p.runs[0].bold = True
    t = doc.add_table(rows=1, cols=len(encabezados))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    bordes(t)
    for fila_idx, valores in enumerate([encabezados] + filas):
        row = t.rows[0] if fila_idx == 0 else t.add_row()
        for c, v in enumerate(valores):
            cell = row.cells[c]
            cell.width = Cm(anchos_cm[c])
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(1)
            p.paragraph_format.left_indent = p.paragraph_format.first_line_indent = Cm(0)
            texto(p, str(v), size=9)
            if fila_idx == 0:
                for r in p.runs:
                    r.bold = True
                sombrear(cell)
    # repetir encabezado en cada página
    trPr = t.rows[0]._tr.get_or_add_trPr()
    h = OxmlElement("w:tblHeader")
    h.set(qn("w:val"), "true")
    trPr.append(h)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)
    return t


fig_n = [0]


def figura(archivo, ancho_cm, pie):
    fig_n[0] += 1
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next = True
    p.add_run().add_picture(str(DOCS / "capturas" / archivo), width=Cm(ancho_cm))
    parrafo(f"Figura {fig_n[0]}. {pie}", align=WD_ALIGN_PARAGRAPH.CENTER, size=9, italic=True)


def figuras_fila(items):
    t = doc.add_table(rows=2, cols=len(items))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    for c, (archivo, pie) in enumerate(items):
        fig_n[0] += 1
        p = t.cell(0, c).paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.add_run().add_picture(str(DOCS / "capturas" / archivo), width=Cm(4.6))
        q = t.cell(1, c).paragraphs[0]
        q.alignment = WD_ALIGN_PARAGRAPH.CENTER
        texto(q, f"Figura {fig_n[0]}. {pie}", size=9, italic=True)
    doc.add_paragraph()


def enlace(url):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    rid = p.part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    h = OxmlElement("w:hyperlink")
    h.set(qn("r:id"), rid)
    r = OxmlElement("w:r")
    rpr = OxmlElement("w:rPr")
    for tag, val in (("w:rFonts", FONT), ("w:color", "0563C1"), ("w:u", "single"), ("w:sz", "24")):
        e = OxmlElement(tag)
        if tag == "w:rFonts":
            e.set(qn("w:ascii"), val)
            e.set(qn("w:hAnsi"), val)
        else:
            e.set(qn("w:val"), val)
        rpr.append(e)
    r.append(rpr)
    t = OxmlElement("w:t")
    t.text = url
    r.append(t)
    h.append(r)
    p._p.append(h)




def codigo(texto, titulo_codigo=None):
    if titulo_codigo:
        p = parrafo(titulo_codigo, align=WD_ALIGN_PARAGRAPH.LEFT, after=2, size=9, italic=True)
        p.paragraph_format.keep_with_next = True
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    bordes(t)
    c = t.cell(0, 0)
    c.width = Cm(16.6)
    sombrear(c, "F2F2F2")
    p = c.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.left_indent = p.paragraph_format.first_line_indent = Cm(0)
    lineas = texto.strip("\n").split("\n")
    for k, linea in enumerate(lineas):
        r = p.add_run(linea)
        r.font.name = CODE_FONT
        r.font.size = Pt(8.5)
        r._element.rPr.rFonts.set(qn("w:eastAsia"), CODE_FONT)
        if k < len(lineas) - 1:
            r.add_break()
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


# ======================= INTRODUCCIÓN =======================
titulo("Introducción")
parrafo("Una Aplicación Web Progresiva (PWA) combina lo mejor de la web y de las aplicaciones móviles: se abre desde una dirección web, pero se puede instalar, funciona sin conexión, envía notificaciones y aprovecha el hardware del teléfono. Para lograrlo se apoya en tecnologías estándar del navegador como el Service Worker, el manifiesto web, IndexedDB, la API de notificaciones y las API de acceso al dispositivo.")
parrafo("En esta práctica se amplió la aplicación **CafeTech**, desarrollada a partir del caso de estudio de una cafetería universitaria, para convertirla en una PWA completa con un servidor propio. La nueva versión incluye una pantalla de bienvenida (splash) y una pantalla principal (Home); vistas que se generan en el navegador y vistas que se generan en el servidor; datos que se guardan en el dispositivo, datos que vienen del servidor y datos que siguen disponibles sin conexión; notificaciones push para avisar cuando un pedido está listo; y el uso de la cámara, el GPS y el motor de vibración del teléfono.")
parrafo("El código fuente se entrega en un repositorio de GitHub y la aplicación está publicada en Vercel. En el contenido de este documento se explica cómo se implementó cada uno de los requisitos, con fragmentos del código, capturas de pantalla y el resultado de las pruebas automatizadas.")

# ======================= ANTECEDENTES =======================
titulo("Antecedentes", salto=True)
titulo("Caso de estudio", 2)
parrafo("CafeTech es una cafetería ubicada en la planta baja del edificio de laboratorios de una universidad. En las horas de mayor demanda (7:00 a 9:00 y 13:00 a 15:00) se forman filas largas y muchos estudiantes, con poco tiempo entre clases, se van sin comprar. Además, dentro del edificio la señal de Internet es inestable.")
parrafo("En la práctica anterior se desarrolló una primera versión de CafeTech: una PWA estática publicada en GitHub Pages que permitía consultar el menú, armar un pedido y funcionar sin conexión. Esa versión tenía limitaciones importantes:")
lista([
    "No tenía servidor: los pedidos solo se guardaban en el teléfono del cliente y nunca llegaban a la cafetería.",
    "El estado del pedido se simulaba en el navegador, por lo que no era confiable.",
    "No enviaba notificaciones reales cuando el pedido estaba listo.",
    "No aprovechaba los elementos físicos del dispositivo.",
])
titulo("Requisitos de la práctica", 2)
parrafo("Para resolver esas limitaciones se definieron los siguientes requisitos, que corresponden a los puntos solicitados en la práctica:")
tabla(["Requisito", "Cómo se resuelve en CafeTech"], [
    ["Pantallas de Splash y Home", "Splash del sistema definido en el manifiesto y splash animado propio mientras se carga el menú; después se muestra la Home con saludo, promoción del día y accesos rápidos."],
    ["Vistas generadas del lado del cliente y del servidor", "Menú, carrito, pedidos y perfil se generan con JavaScript en el navegador; la ficha de producto y el ticket del pedido con código QR se generan en el servidor."],
    ["Datos locales, remotos y offline", "localStorage e IndexedDB en el dispositivo; API en el servidor para el menú y los pedidos; Service Worker y cola de pedidos para trabajar sin conexión."],
    ["Notificaciones", "Notificaciones locales y notificaciones push (Web Push con llaves VAPID) cuando el pedido se recibe y cuando está listo."],
    ["Uso de elementos físicos del dispositivo", "Cámara para la foto de perfil, GPS para calcular la distancia a la cafetería y motor de vibración para confirmar acciones."],
], [5, 11.6], "Tabla 1. Requisitos y su solución")
titulo("Conceptos utilizados", 2)
lista([
    "**Renderizado en el cliente (CSR):** el servidor envía un HTML base y el JavaScript del navegador construye la vista con los datos. Permite interfaces rápidas y que funcionan sin conexión.",
    "**Renderizado en el servidor (SSR):** el servidor construye el HTML completo con los datos antes de enviarlo. La página se ve aunque JavaScript no se haya cargado y es mejor para buscadores y para compartir enlaces.",
    "**IndexedDB:** base de datos del navegador para guardar objetos (menú, pedidos, cola de envío, imágenes) de forma persistente.",
    "**Service Worker:** script que el navegador ejecuta en segundo plano; intercepta las peticiones, administra la caché, recibe mensajes push y ejecuta sincronizaciones en segundo plano (Background Sync).",
    "**Web Push y VAPID:** estándar que permite al servidor enviar mensajes al navegador aunque la aplicación esté cerrada. Las llaves VAPID identifican al servidor ante el servicio push del navegador.",
    "**API de dispositivo:** getUserMedia (cámara), Geolocation (GPS) y Vibration (motor de vibración), que el navegador expone con permiso del usuario.",
])
titulo("Plataformas elegidas", 2)
parrafo("GitHub Pages, usado en la versión anterior, solo publica archivos estáticos, por lo que no puede generar vistas en el servidor ni enviar notificaciones push. Por eso se eligió **Vercel**, que en el plan gratuito publica los archivos estáticos y además ejecuta funciones de Node.js (funciones serverless) con HTTPS automático. El código se mantiene en **GitHub**.")
tabla(["Herramienta", "Uso en el proyecto"], [
    ["HTML5, CSS3 y JavaScript", "Interfaz y lógica del cliente, sin frameworks."],
    ["Node.js 24", "Funciones del servidor y herramientas de desarrollo."],
    ["Vercel", "Publicación de la aplicación y ejecución de las funciones del servidor."],
    ["web-push", "Librería para firmar y enviar notificaciones push con VAPID."],
    ["qrcode", "Generación del código QR del ticket en el servidor."],
    ["Git y GitHub", "Control de versiones y repositorio del código fuente."],
    ["Puppeteer y Lighthouse", "Pruebas automatizadas y auditoría de calidad."],
], [4.5, 12.1], "Tabla 2. Herramientas")

# ======================= CONTENIDO =======================
titulo("Contenido", salto=True)
titulo("1. Repositorio y aplicación publicada", 2)
parrafo("Repositorio con el código fuente:", after=2)
enlace(URL_REPO)
parrafo("Aplicación publicada:", after=2)
if URL_APP:
    enlace(URL_APP)
else:
    parrafo("[PENDIENTE: URL de Vercel]", align=WD_ALIGN_PARAGRAPH.CENTER)
tabla(["Carpeta o archivo", "Contenido"], [
    ["api/", "Funciones del servidor: menu.js, pedidos.js y vapid.js (API) y producto.js y ticket.js (vistas SSR)."],
    ["lib/", "Código compartido del servidor: catálogo, pedidos firmados, envío de push, plantilla HTML y utilidades HTTP."],
    ["public/", "Cliente: index.html, css/, js/ (app.js, db.js, dispositivo.js, notificaciones.js), sw.js, manifest.webmanifest e imágenes."],
    ["tools/", "Servidor local, generación de llaves VAPID, pruebas automatizadas y Lighthouse."],
    ["vercel.json", "Rutas del servidor, encabezados HTTP y tiempo máximo de las funciones."],
    ["README.md", "Descripción del proyecto, requisitos cubiertos e instrucciones de uso."],
], [4, 12.6], "Tabla 3. Estructura del repositorio")
parrafo("Para ejecutarla localmente se usan los comandos npm install, npm run llaves (genera las llaves VAPID en el archivo .env.local, que no se sube al repositorio) y npm start, que levanta el servidor en http://localhost:3000.")
parrafo("**Arquitectura.** El navegador descarga la aplicación (HTML, CSS, JavaScript e imágenes) y registra el Service Worker. El cliente pide los datos a la API del servidor (/api/menu y /api/pedidos) y guarda una copia en IndexedDB. Las vistas /producto/:id y /ticket/:token las genera el servidor. Cuando se confirma un pedido, el servidor envía las notificaciones al servicio push del navegador, que las entrega al Service Worker del teléfono.")

# ---- 2. Splash y Home ----
titulo("2. Pantallas de Splash y Home", 2)
parrafo("La aplicación tiene dos niveles de splash. El primero lo genera el sistema operativo al abrir la aplicación instalada, a partir de los datos del manifiesto: nombre, ícono de 512 px y color de fondo. El segundo es un splash propio dentro de la página, que se muestra mientras se descarga el menú del servidor o se lee la copia local, e indica de dónde se obtuvieron los datos.")
tabla(["Parámetro del manifiesto", "Valor", "Efecto en el splash del sistema"], [
    ["name", manifest["name"], "Texto mostrado en la pantalla de bienvenida."],
    ["background_color", manifest["background_color"], "Color de fondo del splash."],
    ["theme_color", manifest["theme_color"], "Color de la barra de estado."],
    ["icons", "192, 512 y 512 maskable", "Ícono centrado en el splash."],
    ["start_url", manifest["start_url"], "Pantalla que se abre al terminar el splash: la Home."],
    ["display", manifest["display"], "La aplicación se abre en su propia ventana."],
], [4, 4.6, 8], "Tabla 4. Parámetros del manifiesto")
codigo("""<div id="splash" class="splash" role="status" aria-live="polite">
  <img src="/icons/icon.svg" alt="" width="112" height="112" class="splash-logo">
  <p class="splash-nombre">CafeTech</p>
  <div class="splash-barra"><span></span></div>
  <p id="splash-estado" class="splash-estado">Cargando menú…</p>
</div>""", "Fragmento 1. Splash en public/index.html")
codigo("""async function iniciar() {
  await cargarMenu();                       // servidor o copia en IndexedDB
  renderHome(); renderCategorias(); renderProductos();
  const espera = Math.max(0, 1400 - (performance.now() - inicioSplash));
  setTimeout(() => $("#splash").classList.add("oculto"), espera);
}""", "Fragmento 2. Paso del splash a la Home (public/js/app.js)")
parrafo("La Home saluda al usuario según la hora y su nombre, muestra la promoción del día que calcula el servidor, accesos rápidos al menú, a los pedidos en curso y a la distancia hasta la cafetería, e indica el origen de los datos del menú.")
figuras_fila([("01-splash.png", "Splash propio."), ("02-home.png", "Pantalla Home."), ("03-menu.png", "Menú.")])

# ---- 3. CSR y SSR ----
titulo("3. Vistas generadas del lado del cliente y del servidor", 2)
tabla(["Vista", "Ruta", "Se genera en", "Motivo"], [
    ["Home", "/#home", "Cliente", "Depende de datos locales (nombre, distancia) y remotos (promoción)."],
    ["Menú", "/#menu", "Cliente", "Filtros y búsqueda instantáneos y funcionamiento sin conexión."],
    ["Carrito", "/#carrito", "Cliente", "Datos guardados solo en el dispositivo."],
    ["Mis pedidos", "/#pedidos", "Cliente", "Historial guardado en IndexedDB."],
    ["Perfil", "/#perfil", "Cliente", "Usa la cámara, el GPS y las notificaciones del dispositivo."],
    ["Ficha de producto", "/producto/:id", "Servidor", "Enlace que se puede compartir; llega completa sin depender de JavaScript."],
    ["Ticket del pedido", "/ticket/:token", "Servidor", "El servidor valida la firma del pedido, calcula el estado y genera el código QR."],
], [3, 3.2, 2.4, 8], "Tabla 5. Vistas de la aplicación")
parrafo("En las vistas del cliente el servidor solo entrega el HTML base; el archivo app.js toma los datos (del servidor o de IndexedDB) y construye las tarjetas del menú en el navegador:")
codigo("""$("#product-list").innerHTML = lista.map((p) => `
  <article class="product">
    <a href="/producto/${p.id}"><img class="product-img" src="${p.img}" alt="${esc(p.nombre)}"></a>
    <div class="product-body">
      <h3>${esc(p.nombre)}</h3>
      <span class="price">${dinero(p.precio)}</span>
      <button class="btn btn-primary btn-sm" data-add="${p.id}">Agregar</button>
    </div>
  </article>`).join("");""", "Fragmento 3. Vista generada en el cliente (public/js/app.js)")
parrafo("En las vistas del servidor la función de Vercel recibe la petición, busca los datos y responde el HTML ya armado. Las rutas amigables se configuran en vercel.json:")
codigo("""// api/producto.js
module.exports = (req, res) => {
  const p = producto(query(req).id);
  if (!p) return html(res, 404, pagina({ titulo: "Producto no encontrado", ... }));
  const cuerpo = `<article class="ficha">
      <img class="ficha-img" src="${p.img}" alt="${esc(p.nombre)}">
      <h1>${esc(p.nombre)}</h1> <p class="price">${dinero(p.precio)}</p>
      <p>${esc(p.detalle)}</p>
      <a class="btn btn-primary" href="/?agregar=${p.id}#carrito">Agregar al pedido</a>
    </article>`;
  html(res, 200, pagina({ titulo: p.nombre, cuerpo }));
};

// vercel.json
"rewrites": [
  { "source": "/producto/:id",  "destination": "/api/producto?id=:id" },
  { "source": "/ticket/:token", "destination": "/api/ticket?token=:token" }
]""", "Fragmento 4. Vista generada en el servidor y rutas")
parrafo("El ticket se identifica con un token firmado con HMAC-SHA256 que contiene los datos del pedido. Así el servidor puede reconstruir el ticket y calcular su estado sin base de datos, y si alguien modifica el enlace la firma deja de coincidir y responde 404.")
figuras_fila([("04-ssr-producto.png", "Ficha de producto (servidor)."), ("06-ssr-ticket.png", "Ticket con QR (servidor)."), ("05-pedidos.png", "Mis pedidos (cliente).")])

# ---- 4. Datos ----
titulo("4. Datos locales, remotos y offline", 2)
parrafo("**Datos remotos.** El servidor expone una API JSON. El total del pedido se calcula en el servidor con los precios del catálogo, de modo que el cliente no puede alterarlo.")
tabla(["Método y ruta", "Función", "Respuesta"], [
    ["GET /api/menu", "Catálogo, categorías, promoción del día y ubicación de la cafetería.", "200 JSON"],
    ["POST /api/pedidos", "Valida y registra el pedido, calcula el total y programa las notificaciones push.", "201 JSON / 422 si hay errores"],
    ["GET /api/pedidos?token=", "Estado actual del pedido (Recibido, En preparación, Listo).", "200 JSON / 404"],
    ["GET /api/vapid", "Llave pública VAPID para suscribirse a las notificaciones.", "200 JSON"],
], [4.2, 9, 3.4], "Tabla 6. API del servidor")
parrafo("**Datos locales.** Se usan dos mecanismos de almacenamiento del navegador:")
tabla(["Almacenamiento", "Clave o almacén", "Contenido"], [
    ["localStorage", "cafetech.carrito", "Productos y cantidades del carrito."],
    ["localStorage", "cafetech.nombre, cafetech.vibrar, cafetech.distancia", "Nombre del cliente, preferencia de vibración y última distancia calculada."],
    ["IndexedDB", "menu", "Última copia del menú recibida del servidor, con su fecha."],
    ["IndexedDB", "pedidos", "Historial de pedidos con folio, token, productos, total y estado."],
    ["IndexedDB", "pendientes", "Cola de pedidos hechos sin conexión."],
    ["IndexedDB", "perfil", "Foto de perfil tomada con la cámara."],
], [3, 5.6, 8], "Tabla 7. Datos locales")
parrafo("**Datos offline.** El Service Worker aplica una estrategia distinta según el tipo de recurso:")
tabla(["Recurso", "Estrategia", "Sin conexión"], [
    ["App Shell, CSS, JS, íconos y 17 fotos", "Precarga y cache first", "Se cargan desde la caché."],
    ["/api/menu", "Network first", "Responde la copia en caché marcada como local; la app usa IndexedDB."],
    ["/producto/:id y /ticket/:token", "Network first", "Se muestra la última versión visitada."],
    ["/api/pedidos", "Siempre en red", "El pedido se guarda en la cola de IndexedDB."],
], [5.2, 3.6, 7.8], "Tabla 8. Estrategias de caché del Service Worker")
parrafo("Cuando el usuario confirma un pedido sin conexión, el pedido se guarda en el almacén pendientes y se registra una sincronización en segundo plano. Al volver la red, la aplicación (o el Service Worker si la aplicación está cerrada) envía los pedidos pendientes, guarda los folios que devuelve el servidor y muestra una notificación.")
codigo("""async function encolar(datos) {
  await DB.put("pendientes", { datos, total, creado: Date.now() });
  const reg = await navigator.serviceWorker.ready;
  if ("sync" in reg) await reg.sync.register("enviar-pedidos");   // Background Sync
}

// sw.js
self.addEventListener("sync", (e) => {
  if (e.tag === "enviar-pedidos") e.waitUntil(enviarPendientes());
});""", "Fragmento 5. Cola de pedidos sin conexión")
figuras_fila([("07-offline.png", "Menú sin conexión (copia local)."), ("08-pendiente.png", "Pedido pendiente de envío."), ("10-perfil.png", "Datos guardados en Perfil.")])

# ---- 5. Notificaciones ----
titulo("5. Notificaciones", 2)
parrafo("Las notificaciones funcionan con el estándar Web Push. El flujo es el siguiente:")
lista([
    "En Perfil, el usuario pulsa «Activar notificaciones» y el navegador pide permiso (Notification.requestPermission).",
    "La aplicación obtiene la llave pública VAPID del servidor (/api/vapid) y se suscribe al servicio push del navegador con pushManager.subscribe.",
    "Al confirmar un pedido, la suscripción viaja junto con el pedido al servidor.",
    "El servidor envía de inmediato la notificación «Pedido recibido» y, al terminar el tiempo de preparación, «Tu pedido está listo». Para mantener viva la función mientras espera se usa waitUntil de Vercel.",
    "El Service Worker recibe el evento push y muestra la notificación con vibración; al tocarla se abre el ticket del pedido.",
], numerada=True)
codigo("""// lib/push.js (servidor)
webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
await webpush.sendNotification(suscripcion, JSON.stringify(mensaje), { TTL: 600 });

// public/sw.js (cliente)
self.addEventListener("push", (e) => {
  const m = e.data.json();
  e.waitUntil(self.registration.showNotification(m.titulo, {
    body: m.cuerpo, icon: "/icons/icon-192.png", tag: m.tag,
    vibrate: m.listo ? [300, 100, 300, 100, 300] : [150], data: { url: m.url }
  }));
});""", "Fragmento 6. Envío y recepción de notificaciones push")
parrafo("Si el navegador no tiene servicio push disponible, la aplicación consulta el estado del pedido cada 10 segundos y muestra una notificación local cuando cambia a «Listo para recoger». También se notifica cuando se envían los pedidos que se hicieron sin conexión.")

# ---- 6. Dispositivo ----
titulo("6. Uso de elementos físicos del dispositivo", 2)
tabla(["Elemento físico", "API del navegador", "Uso en CafeTech", "Permiso"], [
    ["Cámara", "MediaDevices.getUserMedia; input con capture", "Tomar la foto de perfil; se recorta a 256×256 px y se guarda en IndexedDB.", "Sí"],
    ["GPS", "Geolocation.getCurrentPosition", "Calcular la distancia a la cafetería con la fórmula de Haversine y el tiempo caminando.", "Sí"],
    ["Motor de vibración", "Navigator.vibrate", "Vibrar al agregar productos y con un patrón distinto cuando el pedido está listo.", "No"],
], [3, 4.4, 6.8, 2.4], "Tabla 9. Elementos físicos utilizados")
codigo("""// Cámara
flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
video.srcObject = flujo;
// ... al capturar: se dibuja el cuadro en un canvas y se guarda como JPEG
c.getContext("2d").drawImage(video, x, y, lado, lado, 0, 0, 256, 256);
await DB.put("perfil", c.toDataURL("image/jpeg", 0.8), "foto");

// GPS
navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
  error, { enableHighAccuracy: true, timeout: 10000 });

// Vibración
navigator.vibrate(40);                 // producto agregado
navigator.vibrate([200, 100, 200]);    // pedido listo""", "Fragmento 7. Acceso a cámara, GPS y vibración (public/js/dispositivo.js)")
parrafo("En vercel.json se envía el encabezado Permissions-Policy: camera=(self), geolocation=(self), microphone=() para permitir solo la cámara y la ubicación, y solo desde el propio sitio. Si el usuario niega un permiso, la aplicación muestra un mensaje y sigue funcionando; para la foto también se puede elegir una imagen de la galería.")
figura("09-camara.png", 5.5, "Vista previa de la cámara en Perfil (en la prueba automatizada Chrome usa una cámara de prueba que muestra esta imagen).")

# ---- 7. Configuración de despliegue ----
titulo("7. Configuración del despliegue", 2)
tabla(["Parámetro", "Valor", "Descripción"], [
    ["outputDirectory", "public", "Carpeta publicada como archivos estáticos."],
    ["rewrites", "/producto/:id y /ticket/:token", "Rutas amigables hacia las funciones SSR."],
    ["functions", "api/pedidos.js: maxDuration 60", "Tiempo máximo para enviar el aviso de pedido listo."],
    ["headers", "nosniff, Referrer-Policy, Permissions-Policy", "Encabezados de seguridad."],
    ["headers /sw.js", "Cache-Control: no-cache", "El navegador detecta las nuevas versiones del Service Worker."],
], [3.6, 5.4, 7.6], "Tabla 10. Parámetros de vercel.json")
tabla(["Variable de entorno", "Uso"], [
    ["VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY", "Par de llaves que identifica al servidor ante el servicio push."],
    ["VAPID_SUBJECT", "Contacto del responsable del servidor push."],
    ["TICKET_SECRET", "Clave para firmar los tickets (HMAC-SHA256)."],
    ["PREP_SEG", "Tiempo de preparación simulado en segundos (45)."],
], [6, 10.6], "Tabla 11. Variables de entorno en Vercel")

# ---- 8. Pruebas ----
titulo("8. Pruebas", 2)
tabla(["Elemento", "Detalle"], [
    ["Fecha", fecha_pruebas.strftime("%d/%m/%Y %H:%M")],
    ["URL probada", tests["url"]],
    ["Navegadores", f"Google Chrome {chrome_ver} y Microsoft Edge {edge_ver}"],
    ["Herramienta", "Puppeteer 24 con cámara de prueba de Chrome, ubicación simulada y mensajes push simulados con el protocolo de DevTools"],
], [3.6, 13], "Tabla 12. Entorno de pruebas")
parrafo(f"Se ejecutaron {tests['total']} pruebas automatizadas que cubren todos los requisitos. Resultado: **{tests['aprobadas']} de {tests['total']} aprobadas**.")
tabla(["ID", "Requisito", "Prueba", "Resultado obtenido", "Estado"],
      [[r["id"], r["req"], r["nombre"], r["obtenido"], r["estado"]] for r in tests["resultados"]],
      [1.6, 2.6, 3.8, 6.8, 1.8], "Tabla 13. Resultados de las pruebas")
if lh:
    M, D = lh["runs"]["mobile"], lh["runs"]["desktop"]
    tabla(["Categoría de Lighthouse", "Celular", "Escritorio"], [
        ["Rendimiento", M["scores"]["performance"], D["scores"]["performance"]],
        ["Accesibilidad", M["scores"]["accessibility"], D["scores"]["accessibility"]],
        ["Buenas prácticas", M["scores"]["best-practices"], D["scores"]["best-practices"]],
        ["SEO", M["scores"]["seo"], D["scores"]["seo"]],
    ], [7, 4.8, 4.8], f"Tabla 14. Auditoría Lighthouse {lh['lighthouse']}")
parrafo("Las fotografías de los productos provienen de Wikimedia Commons con licencias libres; los autores se citan en la página Créditos de las fotografías de la aplicación.", size=10, italic=True)

doc.core_properties.title = "CafeTech App - PWA con servidor y dispositivo"
doc.save(SALIDA)
print("Documento generado:", SALIDA)
