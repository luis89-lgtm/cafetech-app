// Auditoría Lighthouse (móvil y escritorio). Uso: node tools/lighthouse.js [URL]
const fs = require("fs");
const path = require("path");
const { CHROME } = require("./chrome");
const { start } = require("./server");

(async () => {
  const { default: lighthouse } = await import("lighthouse");
  const chromeLauncher = await import("chrome-launcher");
  let server, url = process.argv[2];
  if (!url) { server = await start(0); url = `http://localhost:${server.address().port}/`; }

  const OUT = path.join(__dirname, "..", "docs");
  fs.mkdirSync(OUT, { recursive: true });
  const chrome = await chromeLauncher.launch({ chromePath: CHROME, chromeFlags: ["--headless=new", "--no-first-run"] });
  const summary = { url, date: new Date().toISOString(), lighthouse: null, runs: {} };

  for (const formFactor of ["mobile", "desktop"]) {
    const config = formFactor === "desktop"
      ? (await import("lighthouse/core/config/desktop-config.js")).default
      : undefined;
    const r = await lighthouse(url, { port: chrome.port, output: "html", locale: "es", logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"] }, config);
    fs.writeFileSync(path.join(OUT, `lighthouse-${formFactor}.html`), r.report);
    const lhr = r.lhr;
    summary.lighthouse = lhr.lighthouseVersion;
    summary.runs[formFactor] = {
      scores: Object.fromEntries(Object.entries(lhr.categories).map(([k, c]) => [k, Math.round(c.score * 100)])),
      metrics: Object.fromEntries(["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"]
        .map((k) => [k, lhr.audits[k].displayValue])),
      failed: Object.values(lhr.audits).filter((a) => a.score !== null && a.score < 0.9 && a.scoreDisplayMode === "binary").map((a) => a.title)
    };
    console.log(formFactor, summary.runs[formFactor].scores, summary.runs[formFactor].metrics);
    if (summary.runs[formFactor].failed.length) console.log("  fallas:", summary.runs[formFactor].failed);
  }
  fs.writeFileSync(path.join(OUT, "resultados-lighthouse.json"), JSON.stringify(summary, null, 2));
  await chrome.kill();
  if (server) server.close();
})();
