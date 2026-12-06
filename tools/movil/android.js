// Genera el proyecto Android (Trusted Web Activity) con Bubblewrap a partir de movil/android/twa-manifest.json
// Uso: node tools/movil/android.js RUTA_BUBBLEWRAP_NODE_MODULES
const path = require("path");
const mods = process.argv[2];
const { TwaManifest, TwaGenerator, ConsoleLog } = require(path.join(mods, "@bubblewrap", "core"));

(async () => {
  const dir = path.join(__dirname, "..", "..", "movil", "android");
  const manifest = await TwaManifest.fromFile(path.join(dir, "twa-manifest.json"));
  const errores = manifest.validate();
  if (errores) throw new Error(errores);
  await new TwaGenerator().createTwaProject(dir, manifest, new ConsoleLog("android"));
  console.log("Proyecto Android generado en", dir);
})().catch((e) => { console.error(e); process.exit(1); });
