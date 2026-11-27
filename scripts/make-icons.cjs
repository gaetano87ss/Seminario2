const zlib = require("zlib");
const fs = require("fs");
const path = require("path");

/** Icona di Seminario 2.0 disegnata proceduralmente (zero dipendenze). */
function drawIcon(size, opts = {}) {
  const { maskable = false } = opts;
  const px = (x) => Math.round(x * size);
  const bg = [0x14, 0x21, 0x3d];
  const gold = [0xb9, 0x94, 0x4a];
  const ivory = [0xfa, 0xf7, 0xf0];
  const amaranto = [0x7b, 0x1e, 0x3a];

  const buf = Buffer.alloc(size * size * 4);
  const inset = maskable ? size * 0.14 : 0;
  const cx = size / 2;

  // posizione delle "colonne" del portale
  const colW = px(0.055);
  const colH = px(0.30);
  const colY = size - inset - px(0.30);
  const gap = px(0.105);
  const colXs = [cx - gap - colW / 2, cx + gap - colW / 2];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let r = bg[0], g = bg[1], b = bg[2], a = 255;

      // sfumatura verticale discreta
      const t = y / size;
      r = Math.round(bg[0] + t * 12);
      g = Math.round(bg[1] + t * 14);
      b = Math.round(bg[2] + t * 20);

      const insideX = x >= inset && x < size - inset;
      const insideY = y >= inset && y < size - inset;

      if (insideX && insideY) {
        // arco (portale)
        const arcR = px(0.215);
        const arcCy = px(0.40);
        const dist = Math.hypot(x - cx, y - arcCy);
        const ring = Math.abs(dist - arcR) < px(0.028) && y < arcCy + px(0.02);
        if (ring) {
          r = gold[0]; g = gold[1]; b = gold[2];
        }

        // linea di terra
        const groundY = size - inset - px(0.155);
        if (Math.abs(y - groundY) < px(0.016) && Math.abs(x - cx) < px(0.26)) {
          r = gold[0]; g = gold[1]; b = gold[2];
        }

        // colonne
        for (const cxp of colXs) {
          if (x >= cxp - colW / 2 && x < cxp + colW / 2 && y >= colY && y < colY + colH) {
            r = ivory[0]; g = ivory[1]; b = ivory[2];
          }
        }

        // croce centrale
        const crossCy = px(0.395);
        const vW = px(0.030), vH = px(0.19);
        const hW = px(0.115), hH = px(0.030);
        if (x >= cx - vW / 2 && x < cx + vW / 2 && y >= crossCy - vH / 2 && y < crossCy + vH / 2) {
          r = gold[0]; g = gold[1]; b = gold[2];
        }
        if (x >= cx - hW / 2 && x < cx + hW / 2 && y >= crossCy - px(0.055) - hH / 2 && y < crossCy - px(0.055) + hH / 2) {
          r = gold[0]; g = gold[1]; b = gold[2];
        }

        // filo amaranto in alto
        if (y < inset + px(0.012)) {
          r = amaranto[0]; g = amaranto[1]; b = amaranto[2];
        }
      } else if (maskable) {
        // bordo arrotondato per la versione standard
      }

      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = a;
    }
  }

  // angoli arrotondati (solo versione standard)
  if (!maskable) {
    const radius = size * 0.22;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x < radius ? radius - x : x > size - radius ? x - (size - radius) : 0;
        const dy = y < radius ? radius - y : y > size - radius ? y - (size - radius) : 0;
        if (dx > 0 && dy > 0) {
          const d = Math.hypot(dx, dy);
          if (d > radius) {
            const i = (y * size + x) * 4;
            buf[i + 3] = 0;
          } else if (d > radius - 2) {
            const i = (y * size + x) * 4;
            buf[i + 3] = Math.round(255 * (radius - d) / 2);
          }
        }
      }
    }
  }

  return buf;
}

// ---- encoder PNG minimale ----
const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outDir = path.join(__dirname, "..", "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

const targets = [
  { file: "icon-192.png", size: 192, maskable: false },
  { file: "icon-512.png", size: 512, maskable: false },
  { file: "icon-maskable-512.png", size: 512, maskable: true },
  { file: "apple-touch-icon.png", size: 180, maskable: true },
];

for (const t of targets) {
  const png = encodePNG(t.size, drawIcon(t.size, { maskable: t.maskable }));
  fs.writeFileSync(path.join(outDir, t.file), png);
  console.log(`scritto public/icons/${t.file} (${png.length} byte)`);
}

// favicon.ico (PNG 32x32 incapsulato)
const fav = encodePNG(32, drawIcon(32, { maskable: true }));
const icoHeader = Buffer.alloc(22);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);
icoHeader[6] = 32;
icoHeader[7] = 32;
icoHeader[8] = 0;
icoHeader[9] = 0;
icoHeader.writeUInt16LE(1, 10);
icoHeader.writeUInt16LE(32, 12);
icoHeader.writeUInt32LE(fav.length, 14);
icoHeader.writeUInt32LE(22, 18);
fs.writeFileSync(path.join(__dirname, "..", "src", "app", "favicon.ico"), Buffer.concat([icoHeader, fav]));
console.log("scritto src/app/favicon.ico");
