/**
 * Genera tutte le icone della PWA dallo stemma ufficiale del seminario.
 * Uso: node scripts/make-logo-icons.cjs
 */
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const SRC = path.join(__dirname, "..", "assets-logo-originale.jpg");
const OUT = path.join(__dirname, "..", "public", "icons");
const AVORIO = { r: 0xfa, g: 0xf7, b: 0xf0, alpha: 1 };

async function main() {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  // Lo stemma originale: sfondo bianco, cerchio blu.
  // Ritaglio il quadrato centrale (l'immagine è 658x662: 2px di differenza).
  const size = 658;
  const base = sharp(SRC).extract({ left: 0, top: 2, width: size, height: size }).toBuffer
    ? await sharp(SRC).extract({ left: 0, top: 2, width: 658, height: 658 }).png().toBuffer()
    : null;

  // 1. Icona normale: stemma intero, piccolo margine, sfondo avorio
  async function icon(px, { pad = 0.02, bg = AVORIO } = {}) {
    const inner = Math.round(px * (1 - pad * 2));
    const logo = await sharp(base).resize(inner, inner, { fit: "contain", background: bg }).toBuffer();
    return sharp({ create: { width: px, height: px, channels: 4, background: bg } })
      .composite([{ input: logo, gravity: "center" }])
      .png()
      .toBuffer();
  }

  // 2. Maskable: lo stemma deve stare nel 80% centrale (zona sicura Android)
  async function maskable(px) {
    return icon(px, { pad: 0.14 });
  }

  const jobs = [
    ["icon-192.png", await icon(192)],
    ["icon-512.png", await icon(512)],
    ["icon-maskable-512.png", await maskable(512)],
    ["apple-touch-icon.png", await icon(180)],
    ["favicon-32.png", await icon(32, { pad: 0.0 })],
    ["favicon-16.png", await icon(16, { pad: 0.0 })],
    ["logo-seminario.png", await sharp(base).resize(512, 512).png().toBuffer()],
  ];

  for (const [name, buf] of jobs) {
    fs.writeFileSync(path.join(OUT, name), buf);
    console.log("scritto", name, buf.length, "byte");
  }

  // favicon.ico lato app: usiamo il png 32 (Next lo accetta come icon)
  fs.copyFileSync(path.join(OUT, "favicon-32.png"), path.join(__dirname, "..", "src", "app", "icon.png"));
  console.log("scritto src/app/icon.png");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
