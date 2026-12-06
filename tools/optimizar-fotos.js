// Recorta (tipo "cover") y comprime las fotos de app/img con un canvas de Chrome
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");
const { CHROME } = require("./chrome");

const DIR = path.join(__dirname, "..", "app", "img");

(async () => {
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
  const page = await browser.newPage();
  for (const f of fs.readdirSync(DIR).filter((n) => n.endsWith(".jpg"))) {
    const [w, h] = f.startsWith("hero") ? [960, 540] : [480, 360];
    const src = "data:image/jpeg;base64," + fs.readFileSync(path.join(DIR, f)).toString("base64");
    const out = await page.evaluate(async (src, w, h) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const s = Math.max(w / img.width, h / img.height);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s);
      return c.toDataURL("image/jpeg", 0.72).split(",")[1];
    }, src, w, h);
    fs.writeFileSync(path.join(DIR, f), Buffer.from(out, "base64"));
    console.log(f, Math.round(fs.statSync(path.join(DIR, f)).size / 1024) + " KB");
  }
  await browser.close();
})();
