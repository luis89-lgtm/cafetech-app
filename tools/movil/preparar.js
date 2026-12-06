// Prepara los proyectos nativos de CafeTech a partir de la PWA publicada:
//   movil/ios/       proyecto Xcode (WKWebView) basado en la plantilla MIT de PWABuilder
//   movil/windows/   AppxManifest.xml + imágenes para el paquete MSIX (Hosted Web App)
//   movil/android/   twa-manifest.json para Bubblewrap (Trusted Web Activity)
// Uso: node tools/movil/preparar.js RUTA_PLANTILLA_IOS
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");
const { CHROME } = require("../chrome");

const ROOT = path.join(__dirname, "..", "..");
const MOVIL = path.join(ROOT, "movil");
const URL_APP = "https://cafetech-app.vercel.app/";
const HOST = new URL(URL_APP).host;
const ID = "com.cafetech.app";
const VERSION = { nombre: "2.0.0", codigo: 2, windows: "2.0.0.0" };
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "manifest.webmanifest"), "utf8"));
const svg = fs.readFileSync(path.join(ROOT, "public", "icons", "icon.svg"), "utf8");
const glifo = svg.replace(/<rect width="512" height="512" rx="112" fill="#4b2e1e"\/>/, "");
const CAFE = manifest.background_color;

// Imagen: fondo café a sangre y el glifo centrado ocupando "escala" del lado menor
function lienzo(w, h, escala = 0.8, fondo = CAFE) {
  const lado = Math.min(w, h) * escala;
  return `<html><body style="margin:0;width:${w}px;height:${h}px;background:${fondo};display:grid;place-items:center">
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${lado}" height="${lado}">${glifo.replace(/<\/?svg[^>]*>/g, "")}</svg></body></html>`;
}

async function renderizar(page, w, h, destino, escala, fondo) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setContent(lienzo(w, h, escala, fondo));
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  await page.screenshot({ path: destino, omitBackground: fondo === "transparent" });
}

function copiarDir(origen, destino) {
  fs.mkdirSync(destino, { recursive: true });
  for (const e of fs.readdirSync(origen, { withFileTypes: true })) {
    const a = path.join(origen, e.name), b = path.join(destino, e.name);
    e.isDirectory() ? copiarDir(a, b) : fs.copyFileSync(a, b);
  }
}

async function ios(page, plantilla) {
  const dir = path.join(MOVIL, "ios");
  fs.rmSync(dir, { recursive: true, force: true });
  copiarDir(plantilla, dir);
  const valores = {
    "{{PWABuilder.iOS.appName}}": manifest.short_name,
    "{{PWABuilder.iOS.bundleId}}": ID,
    "{{PWABuilder.iOS.url}}": URL_APP,
    "{{PWABuilder.iOS.urlHost}}": HOST,
    "{{PWABuilder.iOS.permittedHosts}}": HOST,
    "{{PWABuilder.iOS.permittedUrls}}": HOST,
    "{{PWABuilder.iOS.universalLinksHost}}": "applinks:" + HOST,
    "{{PWABuilder.iOS.sharedCredentialsHost}}": "webcredentials:" + HOST,
    "{{PWABuilder.iOS.progressBarColor}}": '<color key="progressTintColor" red="0.851" green="0.627" blue="0.4" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>',
    "<key>{{PWABuilder.iOS.shortcuts}}</key>": ""
  };
  const usos = {
    "Capture Audio by user request": "CafeTech no usa el micrófono.",
    "Track current location by user request": "CafeTech usa tu ubicación para calcular la distancia a la cafetería.",
    "Capture Video by user request": "CafeTech usa la cámara para tomar tu foto de perfil."
  };
  const archivos = ["pwa-shell/Info.plist", "pwa-shell/Settings.swift", "pwa-shell/Entitlements/Entitlements.plist",
    "pwa-shell/Base.lproj/Main.storyboard", "pwa-shell.xcodeproj/project.pbxproj"];
  for (const f of archivos) {
    const ruta = path.join(dir, f);
    let t = fs.readFileSync(ruta, "utf8");
    for (const [k, v] of Object.entries({ ...valores, ...usos })) t = t.split(k).join(v);
    if (f.endsWith("project.pbxproj")) t = t.replace(/MARKETING_VERSION = 1;/g, `MARKETING_VERSION = ${VERSION.nombre};`).replace(/CURRENT_PROJECT_VERSION = 1;/g, `CURRENT_PROJECT_VERSION = ${VERSION.codigo};`);
    if (/\{\{PWABuilder/.test(t)) throw new Error("Marcador sin reemplazar en " + f);
    fs.writeFileSync(ruta, t);
  }
  // Íconos: App Store pide imágenes cuadradas sin transparencia
  const icDir = path.join(dir, "pwa-shell", "Assets.xcassets", "AppIcon.appiconset");
  for (const f of fs.readdirSync(icDir).filter((x) => x.endsWith(".png"))) {
    const m = f.match(/^(\d+)\.png$/) || f.match(/^AppIcon-(\d+)(@2x)?\.png$/);
    const lado = m[2] ? Number(m[1]) * 2 : Number(m[1]);
    await renderizar(page, lado, lado, path.join(icDir, f), 0.82);
  }
  const lDir = path.join(dir, "pwa-shell", "Assets.xcassets", "LaunchIcon.imageset");
  for (const f of fs.readdirSync(lDir).filter((x) => x.endsWith(".png"))) {
    const lado = Number(f.match(/(\d+)/)[1]);
    await renderizar(page, lado, lado, path.join(lDir, f), 0.82);
  }
  return dir;
}

async function windows(page) {
  const dir = path.join(MOVIL, "windows");
  fs.rmSync(dir, { recursive: true, force: true });
  const img = path.join(dir, "Images");
  const tamanos = [
    ["StoreLogo.png", 50, 50], ["Square44x44Logo.png", 44, 44], ["Square44x44Logo.targetsize-256_altform-unplated.png", 256, 256],
    ["Square150x150Logo.png", 150, 150], ["SmallTile.png", 71, 71], ["LargeTile.png", 310, 310],
    ["Wide310x150Logo.png", 310, 150], ["SplashScreen.png", 620, 300]
  ];
  for (const [f, w, h] of tamanos) await renderizar(page, w, h, path.join(img, f), w === h ? 0.72 : 0.6);
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<!-- Paquete MSIX de CafeTech (Hosted Web App): la aplicación carga la PWA publicada.
     Antes de enviarlo a Microsoft Store se reemplazan Name, Publisher y PublisherDisplayName
     por los valores que asigna Partner Center al reservar el nombre de la aplicación. -->
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  IgnorableNamespaces="uap">

  <Identity Name="CafeTech.App" Publisher="CN=CafeTech" Version="${VERSION.windows}" ProcessorArchitecture="neutral" />

  <Properties>
    <DisplayName>${manifest.short_name}</DisplayName>
    <PublisherDisplayName>CafeTech</PublisherDisplayName>
    <Logo>Images\\StoreLogo.png</Logo>
    <Description>${manifest.description}</Description>
  </Properties>

  <Dependencies>
    <TargetDeviceFamily Name="Windows.Universal" MinVersion="10.0.17134.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>

  <Resources>
    <Resource Language="es-mx" />
  </Resources>

  <Applications>
    <Application Id="CafeTech" StartPage="${URL_APP}">
      <uap:VisualElements
        DisplayName="${manifest.short_name}"
        Description="${manifest.description}"
        BackgroundColor="${CAFE}"
        Square150x150Logo="Images\\Square150x150Logo.png"
        Square44x44Logo="Images\\Square44x44Logo.png">
        <uap:DefaultTile Wide310x150Logo="Images\\Wide310x150Logo.png" Square71x71Logo="Images\\SmallTile.png" Square310x310Logo="Images\\LargeTile.png" ShortName="${manifest.short_name}" />
        <uap:SplashScreen Image="Images\\SplashScreen.png" BackgroundColor="${CAFE}" />
      </uap:VisualElements>
      <uap:ApplicationContentUriRules>
        <uap:Rule Match="${URL_APP}" Type="include" WindowsRuntimeAccess="none" />
      </uap:ApplicationContentUriRules>
    </Application>
  </Applications>

  <Capabilities>
    <Capability Name="internetClient" />
    <DeviceCapability Name="location" />
    <DeviceCapability Name="webcam" />
  </Capabilities>
</Package>
`;
  fs.writeFileSync(path.join(dir, "AppxManifest.xml"), xml);
  return dir;
}

function android() {
  const dir = path.join(MOVIL, "android");
  fs.mkdirSync(dir, { recursive: true });
  const twa = {
    packageId: ID,
    host: HOST,
    name: manifest.name.split(" · ")[0],
    launcherName: manifest.short_name,
    display: manifest.display,
    orientation: "portrait",
    themeColor: manifest.theme_color,
    themeColorDark: manifest.theme_color,
    navigationColor: manifest.background_color,
    navigationColorDark: manifest.background_color,
    navigationDividerColor: manifest.background_color,
    navigationDividerColorDark: manifest.background_color,
    backgroundColor: manifest.background_color,
    enableNotifications: true,
    startUrl: "/",
    iconUrl: URL_APP + "icons/icon-512.png",
    maskableIconUrl: URL_APP + "icons/maskable-512.png",
    splashScreenFadeOutDuration: 300,
    signingKey: { path: "./cafetech.keystore", alias: "cafetech" },
    appVersionName: VERSION.nombre,
    appVersionCode: VERSION.codigo,
    shortcuts: manifest.shortcuts.map((s) => ({ name: s.name, shortName: s.name, url: URL_APP.slice(0, -1) + s.url, chosenIconUrl: URL_APP + "icons/icon-192.png" })),
    generatorApp: "bubblewrap-cli",
    webManifestUrl: URL_APP + "manifest.webmanifest",
    fallbackType: "customtabs",
    features: {},
    alphaDependencies: { enabled: false },
    enableSiteSettingsShortcut: true,
    isChromeOSOnly: false,
    isMetaQuest: false,
    fullScopeUrl: URL_APP,
    minSdkVersion: 24,
    orientationLock: false
  };
  fs.writeFileSync(path.join(dir, "twa-manifest.json"), JSON.stringify(twa, null, 2));
  return dir;
}

(async () => {
  const plantilla = process.argv[2];
  const browser = await puppeteer.launch({ executablePath: CHROME });
  const page = await browser.newPage();
  if (plantilla) console.log("iOS:", await ios(page, plantilla));
  console.log("Windows:", await windows(page));
  console.log("Android:", android());
  await browser.close();
})();
