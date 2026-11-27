/**
 * Seminario 2.0 — verifica visiva delle schermate (Chrome headless).
 * Genera le anteprime delle schermate pubbliche in `shots/` usando Chrome/Edge gia' installati.
 * Uso: node scripts/shoot.cjs [baseUrl]
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const base = process.argv[2] || "http://localhost:3211";
const root = path.join(__dirname, "..");
const outDir = path.join(root, "shots");
fs.mkdirSync(outDir, { recursive: true });

const candidates = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];
const browser = candidates.find((p) => fs.existsSync(p));
if (!browser) {
  console.error("Chrome o Edge non trovati: impossibile generare le anteprime.");
  process.exit(1);
}

const pages = [
  { name: "login", path: "/login", size: "430,932" },
  { name: "registrazione", path: "/registrazione", size: "900,1100" },
];

for (const page of pages) {
  const out = path.join(outDir, `${page.name}.png`);
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    `--window-size=${page.size}`,
    `--screenshot=${out}`,
    `${base}${page.path}`,
  ], { stdio: "ignore" });
  console.log(`✓ ${page.name} → ${out}`);
}
