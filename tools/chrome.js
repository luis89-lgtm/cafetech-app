// Ruta del navegador Chrome instalado (o Edge como respaldo)
const fs = require("fs");
const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
].filter(Boolean);
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
module.exports = { CHROME: CANDIDATES.find((p) => fs.existsSync(p)), EDGE };
