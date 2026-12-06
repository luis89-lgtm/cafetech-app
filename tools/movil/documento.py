# Genera el reporte "Distribución de CafeTech en tiendas" (App Store, Google Play y Microsoft Store)
# sobre la plantilla (portada) del docente. Sin imágenes.
# Uso: python tools/movil/documento.py PLANTILLA.docx SALIDA.docx
# Requiere: python-docx  (pip install python-docx)
import json
import sys
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parent.parent.parent
DOCS = ROOT / "docs"
PLANTILLA, SALIDA = sys.argv[1:3]
ACTIVIDAD = "Distribución de CafeTech en Tiendas"
URL_APP = "https://cafetech-app.vercel.app/"
URL_REPO = "https://github.com/luis89-lgtm/cafetech-app"

manifest = json.loads((ROOT / "public" / "manifest.webmanifest").read_text(encoding="utf8"))
twa = json.loads((ROOT / "movil" / "android" / "twa-manifest.json").read_text(encoding="utf8"))

FONT = "Tahoma"
CODE_FONT = "Consolas"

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
parrafo("Una aplicación móvil solo llega a sus usuarios cuando se distribuye. Aunque una Aplicación Web Progresiva (PWA) puede instalarse directamente desde el navegador, la mayoría de las personas busca sus aplicaciones en las tiendas oficiales de su sistema operativo: App Store en iPhone y iPad, Google Play en Android y Microsoft Store en Windows. Estar presente en esas tiendas da confianza al usuario, facilita las actualizaciones y permite llegar a más público.")
parrafo("Cada tienda exige un formato de paquete distinto, una firma digital, una cuenta de desarrollador y un proceso de revisión propio. En esta actividad se generaron los archivos de distribución de **CafeTech**, la aplicación desarrollada a partir del caso de estudio de una cafetería universitaria, para las tres plataformas: un paquete APK y un Android App Bundle (AAB) para Google Play, un proyecto de Xcode del que se obtiene el archivo IPA para App Store y un paquete MSIX para Microsoft Store.")
parrafo("En este documento se describen los antecedentes del proyecto, las herramientas utilizadas, la configuración de cada paquete, los archivos entregados y el proceso completo de publicación en cada una de las tres tiendas.")

# ======================= ANTECEDENTES =======================
titulo("Antecedentes", salto=True)
titulo("Caso de estudio", 2)
parrafo("CafeTech es una cafetería ubicada en un edificio de laboratorios de una universidad. En las horas de mayor demanda se forman filas largas y muchos estudiantes se van sin comprar. Para resolverlo se desarrolló una aplicación con la que el cliente consulta el menú, hace su pedido desde el celular, recibe una notificación cuando está listo y lo recoge sin hacer fila.")
parrafo("En las actividades anteriores la aplicación se construyó como una PWA y se publicó en Internet. La versión actual (2.0.0) cuenta con:")
lista([
    "Pantallas de splash y de inicio.",
    "Vistas generadas en el navegador (menú, carrito, pedidos y perfil) y en el servidor (ficha de producto y ticket con código QR).",
    "Datos locales en el dispositivo, datos remotos desde una API y funcionamiento sin conexión mediante un Service Worker.",
    "Notificaciones push para avisar cuando el pedido está listo.",
    "Uso de la cámara, el GPS y el motor de vibración del dispositivo.",
])
tabla(["Elemento", "Valor"], [
    ["Aplicación publicada", URL_APP],
    ["Repositorio del código fuente", URL_REPO],
    ["Servidor", "Vercel (archivos estáticos y funciones de Node.js)"],
    ["Versión", "2.0.0"],
], [5, 11.6], "Tabla 1. Datos de la aplicación")

titulo("Necesidad de distribuir en tiendas", 2)
parrafo("Durante las pruebas con usuarios se observó que muchos estudiantes no conocen la opción «Instalar aplicación» del navegador y que, en iPhone, la instalación de una PWA requiere varios pasos poco visibles. Además, los usuarios confían más en una aplicación cuando la encuentran en la tienda oficial. Por eso se decidió distribuir CafeTech en las tres tiendas principales sin reescribir la aplicación, reutilizando la misma PWA dentro de un contenedor nativo para cada plataforma.")

titulo("Empaquetado de una PWA para tiendas", 2)
parrafo("Existen dos formas de llevar una aplicación web a una tienda: reescribirla de forma nativa para cada sistema operativo, o empaquetar la PWA existente en una aplicación nativa ligera que la abre a pantalla completa. Se eligió la segunda opción porque mantiene un solo código fuente: cualquier cambio publicado en el servidor se refleja de inmediato en las tres plataformas, sin enviar una nueva versión a revisión.")
tabla(["Plataforma", "Tecnología de empaquetado", "Descripción"], [
    ["Android", "Trusted Web Activity (TWA)", "Aplicación Android que abre la PWA con el motor de Chrome, a pantalla completa y sin barra de direcciones. El dominio y la aplicación se vinculan con el archivo Digital Asset Links."],
    ["iOS y iPadOS", "WKWebView", "Aplicación nativa escrita en Swift que muestra la PWA con el motor de Safari y agrega funciones nativas como notificaciones y permisos del sistema."],
    ["Windows", "Hosted Web App en MSIX", "Paquete de Windows cuyo punto de entrada es la URL de la PWA; Windows la ejecuta en su propia ventana con ícono, mosaico y pantalla de inicio."],
], [2.6, 4, 10], "Tabla 2. Tecnologías de empaquetado")

titulo("Herramientas utilizadas", 2)
tabla(["Herramienta", "Versión", "Uso"], [
    ["Bubblewrap (Google Chrome Labs)", "1.28.1", "Genera el proyecto Android TWA a partir del manifiesto web."],
    ["Eclipse Temurin JDK", "17", "Compilación de Android (Gradle) y creación de la llave de firma con keytool."],
    ["Android SDK (build-tools y platform)", "35.0.0 / API 36", "Compilación, alineación y firma del APK y del AAB."],
    ["Gradle", "8.11.1", "Sistema de compilación del proyecto Android."],
    ["Plantilla iOS de PWABuilder (Microsoft, licencia MIT)", "Actual", "Proyecto de Xcode en Swift con WKWebView para envolver la PWA."],
    ["Xcode (en macOS)", "16 o superior", "Compilación, firma y envío del archivo IPA a App Store Connect."],
    ["Windows SDK Build Tools (MakeAppx y SignTool)", "10.0.28000", "Creación y firma del paquete MSIX."],
    ["Node.js y Puppeteer", "24", "Script que genera los íconos de cada plataforma a partir del ícono SVG de la aplicación."],
], [5.6, 2.6, 8.4], "Tabla 3. Herramientas")

titulo("Requisitos de cada tienda", 2)
tabla(["Aspecto", "App Store (Apple)", "Google Play", "Microsoft Store"], [
    ["Cuenta de desarrollador", "Apple Developer Program, 99 USD al año", "Google Play Console, pago único de 25 USD", "Partner Center; gratuita para desarrolladores individuales"],
    ["Portal de publicación", "App Store Connect", "Google Play Console", "Partner Center"],
    ["Formato del paquete", "IPA (desde Xcode)", "AAB (Android App Bundle)", "MSIX"],
    ["Firma", "Certificado de distribución de Apple y perfil de aprovisionamiento", "Llave de carga del desarrollador; Google firma con Play App Signing", "La tienda vuelve a firmar el paquete con su certificado"],
    ["Equipo necesario", "Mac con Xcode", "Cualquier sistema operativo", "Windows"],
    ["Revisión", "Manual; normalmente de 24 a 48 horas", "Automática y manual; de horas a varios días", "Certificación de hasta 3 días hábiles"],
], [3, 4.6, 4.5, 4.5], "Tabla 4. Comparación de las tiendas")

# ======================= DESARROLLO =======================
titulo("Desarrollo", salto=True)
titulo("1. Configuración común", 2)
parrafo("Los tres paquetes se generan a partir de los mismos datos del manifiesto web de la aplicación para que el nombre, los colores, los íconos y la versión sean iguales en todas las tiendas.")
tabla(["Parámetro", "Valor", "Uso"], [
    ["Nombre", twa["launcherName"], "Nombre mostrado bajo el ícono."],
    ["Identificador", twa["packageId"], "applicationId de Android y Bundle Identifier de iOS."],
    ["URL de inicio", URL_APP, "Página que abre cada contenedor."],
    ["Versión", f"{twa['appVersionName']} (código {twa['appVersionCode']})", "Versión visible y número interno de compilación."],
    ["Color de tema y de fondo", manifest["theme_color"], "Barra de estado, pantalla de inicio y mosaicos."],
    ["Ícono", "icon.svg (512 × 512)", "Origen de todos los íconos de las tres plataformas."],
], [3.6, 5.4, 7.6], "Tabla 5. Datos compartidos por los tres paquetes")
parrafo("Los íconos se generan con el script tools/movil/preparar.js, que dibuja el ícono SVG de la aplicación en cada tamaño que pide cada plataforma: 19 tamaños para iOS (de 20 a 1024 px, sin transparencia, como exige Apple), 8 imágenes para Windows (logotipo de tienda, mosaicos y pantalla de inicio) y los íconos adaptables de Android que genera Bubblewrap.")

# ---- Android ----
titulo("2. Android: APK y AAB para Google Play", 2)
parrafo("**Generación del proyecto.** Bubblewrap lee el archivo twa-manifest.json, descarga los íconos de la PWA y crea un proyecto Android completo con Gradle. El proyecto incluye una actividad de inicio (LauncherActivity) que abre la PWA como Trusted Web Activity y un servicio de delegación para que las notificaciones de la PWA se muestren como notificaciones de Android.")
tabla(["Parámetro de twa-manifest.json", "Valor"], [
    ["packageId", twa["packageId"]],
    ["host / startUrl", f"{twa['host']} / {twa['startUrl']}"],
    ["name / launcherName", f"{twa['name']} / {twa['launcherName']}"],
    ["display / orientation", f"{twa['display']} / {twa['orientation']}"],
    ["themeColor / backgroundColor", f"{twa['themeColor']} / {twa['backgroundColor']}"],
    ["enableNotifications", "true (delegación de notificaciones)"],
    ["minSdkVersion / targetSdkVersion", f"{twa['minSdkVersion']} (Android 7.0) / 36"],
    ["appVersionName / appVersionCode", f"{twa['appVersionName']} / {twa['appVersionCode']}"],
    ["shortcuts", "Ver menú y Mis pedidos (accesos directos al mantener pulsado el ícono)"],
    ["fallbackType", "customtabs (si el dispositivo no tiene un navegador compatible con TWA)"],
], [6, 10.6], "Tabla 6. Configuración del proyecto Android")
parrafo("**Llave de firma.** Android exige que toda aplicación esté firmada. Se creó una llave RSA de 2048 bits con validez de 10 000 días usando keytool. La llave y su contraseña se guardan fuera del repositorio, porque quien la tenga podría publicar actualizaciones en nombre de la aplicación.")
codigo("""keytool -genkeypair -v -keystore cafetech.keystore -alias cafetech ^
  -keyalg RSA -keysize 2048 -validity 10000 ^
  -dname "CN=CafeTech, OU=Desarrollo Movil, O=CafeTech, L=Campeche, ST=Campeche, C=MX"

keytool -list -v -keystore cafetech.keystore -alias cafetech      (huella SHA-256)""", "Fragmento 1. Creación de la llave de firma de Android")
parrafo("**Digital Asset Links.** Para que Android abra la PWA sin barra de direcciones, el sitio debe declarar que confía en la aplicación. Para ello se publicó el archivo /.well-known/assetlinks.json con el nombre del paquete y la huella SHA-256 de la llave de firma.")
codigo("""[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "com.cafetech.app",
    "sha256_cert_fingerprints": ["5B:FC:FA:1A:D6:39:A7:C7:BA:96:9D:C7:01:21:8D:D5:4C:CB:..."]
  }
}]""", "Fragmento 2. https://cafetech-app.vercel.app/.well-known/assetlinks.json")
parrafo("**Compilación.** Con el JDK 17 y el Android SDK instalados se compila el proyecto en modo release. Gradle genera el APK y el AAB; después el APK se alinea con zipalign y se firma con apksigner, y el AAB se firma con jarsigner.")
codigo("""gradlew.bat assembleRelease bundleRelease

zipalign -v -f -p 4 app\\build\\outputs\\apk\\release\\app-release-unsigned.apk app-release-unsigned-aligned.apk
apksigner sign --ks cafetech.keystore --ks-key-alias cafetech --out app-release-signed.apk app-release-unsigned-aligned.apk
jarsigner -keystore cafetech.keystore app\\build\\outputs\\bundle\\release\\app-release.aab cafetech
copy app\\build\\outputs\\bundle\\release\\app-release.aab app-release-bundle.aab""", "Fragmento 3. Compilación y firma de Android")
tabla(["Archivo", "Formato", "Uso"], [
    ["app-release-bundle.aab", "Android App Bundle", "Archivo que se sube a Google Play. La tienda genera a partir de él un APK optimizado para cada dispositivo."],
    ["app-release-signed.apk", "Android Package", "Instalación directa en teléfonos de prueba (por cable o compartiendo el archivo)."],
], [4.4, 3.4, 8.8], "Tabla 7. Archivos de distribución de Android")

titulo("Proceso de publicación en Google Play", 3)
lista([
    "**Crear la cuenta.** Registrarse en Google Play Console con una cuenta de Google, pagar la cuota única de 25 USD y completar la verificación de identidad.",
    "**Crear la aplicación.** En «Crear app» indicar el nombre (CafeTech), el idioma predeterminado (español de México), si es app o juego y si es gratuita o de pago, y aceptar las políticas.",
    "**Configurar la app.** Completar las secciones obligatorias del panel: política de privacidad (URL), acceso a la app, anuncios, clasificación de contenido (cuestionario IARC), público objetivo, seguridad de los datos (qué datos recoge la app: nombre, ubicación aproximada, foto) y categoría (Comida y bebida).",
    "**Ficha de Play Store.** Subir la descripción breve (80 caracteres) y completa (4000 caracteres), el ícono de 512 × 512 px, el gráfico de funciones de 1024 × 500 px y al menos dos capturas de pantalla del teléfono.",
    "**Firma de apps de Google Play.** Activar Play App Signing: Google guarda la llave definitiva de firma y el desarrollador usa cafetech.keystore como llave de carga. La huella SHA-256 que muestra Play Console en «Integridad de la app» se agrega también al archivo assetlinks.json para que la TWA siga abriéndose sin barra de direcciones.",
    "**Prueba cerrada.** Las cuentas personales nuevas deben hacer una prueba cerrada con al menos 12 personas durante 14 días seguidos. Se crea una versión en el canal de prueba cerrada, se sube app-release-bundle.aab y se invita a los evaluadores por correo.",
    "**Producción.** Terminada la prueba, se solicita el acceso a producción, se crea una versión en el canal de producción con el mismo AAB, se escriben las notas de la versión y se elige el lanzamiento por países (México).",
    "**Revisión y publicación.** Google revisa la aplicación (de algunas horas a varios días). Al aprobarse aparece en Google Play; las actualizaciones posteriores solo requieren subir un AAB con un appVersionCode mayor.",
], numerada=True)

# ---- iOS ----
titulo("3. iOS: proyecto Xcode e IPA para App Store", 2)
parrafo("Apple solo permite compilar y firmar aplicaciones de iOS en una computadora Mac con Xcode. Por eso, desde Windows se preparó el proyecto de Xcode completo y configurado, que en la Mac se abre, se compila y se exporta como archivo IPA.")
parrafo("El proyecto se basa en la plantilla de iOS de PWABuilder (Microsoft, licencia MIT): una aplicación en Swift con un WKWebView que carga la PWA, muestra una barra de progreso mientras carga, permite deslizar hacia abajo para actualizar y solicita los permisos del sistema que usa CafeTech.")
tabla(["Archivo", "Parámetro", "Valor configurado"], [
    ["Settings.swift", "rootUrl", URL_APP],
    ["Settings.swift", "allowedOrigins", "cafetech-app.vercel.app"],
    ["Info.plist", "CFBundleDisplayName", "CafeTech"],
    ["Info.plist", "WKAppBoundDomains", "cafetech-app.vercel.app"],
    ["Info.plist", "NSCameraUsageDescription", "CafeTech usa la cámara para tomar tu foto de perfil."],
    ["Info.plist", "NSLocationWhenInUseUsageDescription", "CafeTech usa tu ubicación para calcular la distancia a la cafetería."],
    ["project.pbxproj", "PRODUCT_BUNDLE_IDENTIFIER", twa["packageId"]],
    ["project.pbxproj", "MARKETING_VERSION / CURRENT_PROJECT_VERSION", f"{twa['appVersionName']} / {twa['appVersionCode']}"],
    ["Entitlements.plist", "associated-domains", "applinks:cafetech-app.vercel.app y webcredentials:cafetech-app.vercel.app"],
    ["Assets.xcassets", "AppIcon", "19 íconos de 20 a 1024 px sin transparencia"],
], [3.4, 5.6, 7.6], "Tabla 8. Configuración del proyecto de Xcode")
parrafo("Las descripciones de uso de la cámara y la ubicación son obligatorias: iOS las muestra al pedir el permiso y Apple rechaza las aplicaciones que solicitan un permiso sin explicar para qué lo usan.")
codigo("""// movil/ios/pwa-shell/Settings.swift
let rootUrl = URL(string: "https://cafetech-app.vercel.app/")!
let allowedOrigins: [String] = ["cafetech-app.vercel.app"]
let displayMode = "standalone"
let pullToRefresh = true""", "Fragmento 4. Configuración de la aplicación iOS")
parrafo("**Compilación del IPA en la Mac.** Se abre pwa-shell.xcworkspace en Xcode, en «Signing & Capabilities» se selecciona el equipo (Team) de la cuenta de Apple Developer, se elige el destino «Any iOS Device (arm64)» y se ejecuta Product > Archive. En el organizador de Xcode, «Distribute App» con la opción App Store Connect firma el archivo con el certificado de distribución y lo sube; la opción de exportación genera el archivo CafeTech.ipa.")
tabla(["Archivo", "Formato", "Uso"], [
    ["movil/ios (pwa-shell.xcworkspace)", "Proyecto de Xcode", "Código fuente de la aplicación iOS listo para compilar en una Mac."],
    ["CafeTech.ipa", "iOS App Store Package", "Paquete firmado que se envía a App Store Connect con Xcode o con la aplicación Transporter."],
], [5, 3.6, 8], "Tabla 9. Archivos de distribución de iOS")

titulo("Proceso de publicación en App Store", 3)
lista([
    "**Inscribirse en el Apple Developer Program.** Con un Apple ID con verificación en dos pasos, pagar 99 USD al año como persona física u organización.",
    "**Registrar el identificador.** En el portal de desarrolladores crear el App ID com.cafetech.app con las capacidades Push Notifications y Associated Domains, y generar el certificado de distribución y el perfil de aprovisionamiento (Xcode puede hacerlo automáticamente).",
    "**Crear la app en App Store Connect.** En «Mis apps» elegir «Nueva app»: plataforma iOS, nombre CafeTech, idioma principal español (México), Bundle ID com.cafetech.app y un SKU interno.",
    "**Subir la compilación.** Desde Xcode (Archive y Distribute App) o con Transporter. App Store Connect procesa la compilación en unos minutos.",
    "**TestFlight.** Probar la compilación con evaluadores internos y externos antes de enviarla a revisión.",
    "**Ficha de la app.** Capturas de pantalla para iPhone de 6.9 pulgadas (y iPad si aplica), descripción, palabras clave, URL de soporte, URL de la política de privacidad, categoría Comida y bebida, clasificación por edad y la sección «Privacidad de la app» con los datos que se recopilan.",
    "**Enviar a revisión.** Seleccionar la compilación, contestar las preguntas de cumplimiento de exportación (la app solo usa HTTPS) y pulsar «Enviar para revisión». Conviene explicar en las notas para el revisor las funciones nativas (notificaciones, cámara y ubicación), porque la guía 4.2 de Apple rechaza las aplicaciones que solo muestran un sitio web sin aportar funciones propias.",
    "**Publicación.** Apple revisa normalmente en 24 a 48 horas. Al aprobarse, la versión se publica de forma automática o manual según se haya elegido.",
], numerada=True)

# ---- Windows ----
titulo("4. Windows: paquete MSIX para Microsoft Store", 2)
parrafo("MSIX es el formato moderno de instalación de Windows. El paquete de CafeTech es de tipo Hosted Web App: no contiene el código de la aplicación sino un manifiesto (AppxManifest.xml) que indica a Windows que debe abrir la PWA publicada en su propia ventana, con ícono en el menú Inicio, mosaicos y pantalla de inicio.")
tabla(["Elemento de AppxManifest.xml", "Valor"], [
    ["Identity Name / Publisher", "CafeTech.App / CN=CafeTech (se reemplazan por los que asigna Partner Center)"],
    ["Identity Version", "2.0.0.0"],
    ["DisplayName / PublisherDisplayName", "CafeTech / CafeTech"],
    ["TargetDeviceFamily", "Windows.Universal, mínimo 10.0.17134.0"],
    ["Application StartPage", URL_APP],
    ["ApplicationContentUriRules", "Incluye https://cafetech-app.vercel.app/"],
    ["VisualElements", f"Fondo {manifest['background_color']}, logotipos de 44, 150, 71, 310 y 310 × 150 px, pantalla de inicio de 620 × 300 px"],
    ["Capabilities", "internetClient, location y webcam"],
], [6, 10.6], "Tabla 10. Configuración del paquete MSIX")
codigo("""<Application Id="CafeTech" StartPage="https://cafetech-app.vercel.app/">
  <uap:VisualElements DisplayName="CafeTech" BackgroundColor="#4b2e1e"
      Square150x150Logo="Images\\Square150x150Logo.png" Square44x44Logo="Images\\Square44x44Logo.png">
    <uap:SplashScreen Image="Images\\SplashScreen.png" BackgroundColor="#4b2e1e" />
  </uap:VisualElements>
  <uap:ApplicationContentUriRules>
    <uap:Rule Match="https://cafetech-app.vercel.app/" Type="include" WindowsRuntimeAccess="none" />
  </uap:ApplicationContentUriRules>
</Application>""", "Fragmento 5. Aplicación en AppxManifest.xml")
parrafo("**Creación y firma del paquete.** MakeAppx valida el manifiesto contra el esquema de Windows y crea el paquete. Para instalarlo en equipos de prueba se firmó con un certificado de prueba cuyo sujeto coincide con el Publisher del manifiesto; Microsoft Store sustituye esa firma por la suya al publicar.")
codigo("""makeappx pack /o /d movil\\windows /p dist\\CafeTech-2.0.0.msix

New-SelfSignedCertificate -Type Custom -Subject "CN=CafeTech" -KeyUsage DigitalSignature `
  -CertStoreLocation Cert:\\CurrentUser\\My -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3")
signtool sign /fd SHA256 /a /f cafetech-msix.pfx /p ******** dist\\CafeTech-2.0.0.msix""", "Fragmento 6. Creación y firma del MSIX")
tabla(["Archivo", "Formato", "Uso"], [
    ["CafeTech-2.0.0.msix", "Paquete MSIX", "Se sube a Partner Center; también se instala con doble clic en equipos de prueba."],
    ["CafeTech-certificado-prueba.cer", "Certificado", "Se instala en «Personas de confianza» del equipo de prueba para aceptar la firma del paquete."],
], [5.2, 3, 8.4], "Tabla 11. Archivos de distribución de Windows")

titulo("Proceso de publicación en Microsoft Store", 3)
lista([
    "**Crear la cuenta.** Registrarse en Partner Center (partner.microsoft.com) con una cuenta Microsoft como desarrollador individual o como empresa y completar la verificación.",
    "**Reservar el nombre.** En Apps y juegos, «Nuevo producto» > «Aplicación MSIX o PWA», reservar el nombre CafeTech.",
    "**Identidad del producto.** En «Administración de productos» > «Identidad del producto» copiar los valores Package/Identity/Name, Package/Identity/Publisher y PublisherDisplayName, colocarlos en AppxManifest.xml y volver a generar el paquete con MakeAppx.",
    "**Envío.** Crear un nuevo envío y completar: precio y disponibilidad (gratuita, mercados), propiedades (categoría Comida y bebida, política de privacidad, requisitos del sistema), clasificación por edades (cuestionario IARC) y paquetes (subir CafeTech-2.0.0.msix).",
    "**Ficha de la tienda.** Descripción, al menos una captura de pantalla de escritorio, logotipos de la tienda y palabras de búsqueda en español.",
    "**Certificación.** Al enviar, Microsoft analiza el paquete (seguridad, contenido y funcionamiento) y lo firma con su certificado; el proceso puede tardar hasta 3 días hábiles.",
    "**Publicación.** Aprobada la certificación, CafeTech aparece en Microsoft Store y se instala y actualiza automáticamente en Windows 10 y 11.",
], numerada=True)
parrafo("Como alternativa, la herramienta web PWABuilder (pwabuilder.com) de Microsoft puede generar el paquete para Microsoft Store a partir de la URL de la PWA, usando los valores de identidad de Partner Center.")

# ---- Archivos entregados ----
titulo("5. Archivos de distribución entregados", 2)
parrafo("Los archivos de distribución se entregan en formato digital en una carpeta organizada por plataforma. El código fuente de los tres proyectos nativos se encuentra además en la carpeta movil del repositorio.")
tabla(["Carpeta", "Contenido"], [
    ["Android", "app-release-bundle.aab (Google Play), app-release-signed.apk (instalación directa), proyecto Android (Bubblewrap/Gradle) y assetlinks.json"],
    ["iOS", "Proyecto de Xcode comprimido (CafeTech-iOS-Xcode.zip) listo para compilar el archivo CafeTech.ipa en una Mac"],
    ["Windows", "CafeTech-2.0.0.msix y CafeTech-certificado-prueba.cer"],
], [3, 13.6], "Tabla 12. Contenido de la entrega")
parrafo("Las llaves de firma (cafetech.keystore y cafetech-msix.pfx) y sus contraseñas no se incluyen en la entrega ni en el repositorio: se guardan en un lugar seguro, porque son necesarias para publicar cada actualización y quien las tenga podría suplantar al desarrollador.")

# ---- Comparación ----
titulo("6. Comparación de los procesos", 2)
tabla(["Paso", "App Store", "Google Play", "Microsoft Store"], [
    ["Registro", "99 USD al año", "25 USD una vez", "Gratis (individual)"],
    ["Archivo enviado", "IPA desde Xcode", "AAB", "MSIX"],
    ["Pruebas previas", "TestFlight", "Prueba cerrada de 12 personas por 14 días (cuentas nuevas)", "Paquete de prueba o vuelos de paquete"],
    ["Información de privacidad", "Privacidad de la app", "Seguridad de los datos", "Política de privacidad"],
    ["Clasificación", "Cuestionario de Apple", "IARC", "IARC"],
    ["Revisión", "24 a 48 horas", "Horas a días", "Hasta 3 días hábiles"],
    ["Actualizar la app", "Nueva compilación y revisión", "Nuevo AAB con versión mayor", "Nuevo MSIX con versión mayor"],
], [3.2, 4.2, 4.8, 4.4], "Tabla 13. Comparación del proceso de publicación")
parrafo("Una ventaja importante de empaquetar la PWA es que los cambios en el menú, el diseño o las funciones se publican en el servidor y llegan al instante a las tres plataformas; solo es necesario enviar una nueva versión a las tiendas cuando cambia algo del contenedor nativo, como el ícono, los permisos o el nombre.")

# ======================= CONCLUSIÓN =======================
titulo("Conclusión", salto=True)
parrafo("Esta actividad permitió llevar CafeTech de una aplicación web a las tres tiendas de aplicaciones más importantes sin reescribirla. A partir de una sola PWA se generaron los archivos de distribución de cada plataforma: el Android App Bundle y el APK firmados mediante Trusted Web Activity, el proyecto de Xcode para obtener el IPA de iOS y el paquete MSIX de Windows.")
parrafo("Se comprobó que cada tienda tiene reglas propias. Google Play es la más accesible por su costo único y porque se puede compilar desde cualquier sistema operativo, aunque exige un periodo de pruebas cerradas para las cuentas nuevas. App Store es la más estricta: requiere una Mac, una cuota anual y una revisión manual que no acepta aplicaciones que solo muestren un sitio web, por lo que es importante destacar las funciones nativas como las notificaciones, la cámara y la ubicación. Microsoft Store es la que más facilita la publicación de PWA, con registro gratuito para desarrolladores individuales y herramientas como PWABuilder.")
parrafo("También se aprendió la importancia de la firma digital: las llaves identifican al desarrollador ante las tiendas y deben guardarse de forma segura, ya que sin ellas no es posible publicar actualizaciones. Finalmente, el uso de una PWA como base reduce el costo de mantenimiento, porque un solo código fuente sirve a usuarios de Android, iOS y Windows, y la mayoría de los cambios llegan a todos sin pasar de nuevo por la revisión de las tiendas.")

titulo("Referencias", 2)
lista([
    "Apple Inc. (2026). App Store Connect Help y App Review Guidelines. https://developer.apple.com/app-store/review/guidelines/",
    "Google LLC. (2026). Ayuda de Play Console: crear y configurar tu app. https://support.google.com/googleplay/android-developer",
    "Google Chrome Labs. (2026). Bubblewrap: Trusted Web Activity. https://github.com/GoogleChromeLabs/bubblewrap",
    "Microsoft. (2026). Publicar una PWA en Microsoft Store. https://learn.microsoft.com/microsoft-edge/progressive-web-apps-chromium/how-to/microsoft-store",
    "Microsoft. (2026). PWABuilder. https://docs.pwabuilder.com",
])

doc.core_properties.title = "Distribución de CafeTech en tiendas"
doc.save(SALIDA)
print("Documento generado:", SALIDA)
