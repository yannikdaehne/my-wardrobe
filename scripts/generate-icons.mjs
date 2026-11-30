// Erzeugt App-Icons (PWA, iOS, Favicon) aus einer SVG-Vorlage.
// Aufruf: npm run icons
import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";

const BG = "#1d1c1a";
const FG = "#f6f3ed";

// Monogramm „W“ über einer feinen Kleiderbügel-Linie – ruhig, zeitlos.
function svg(size, { padding = 0.0, rounded = false } = {}) {
  const r = rounded ? size * 0.22 : 0;
  const inner = size * (1 - padding * 2);
  const o = size * padding;
  const s = inner / 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="${BG}"/>
  <g transform="translate(${o} ${o}) scale(${s})" fill="none" stroke="${FG}" stroke-linecap="round" stroke-linejoin="round">
    <path d="M256 132 c0 -22 16 -36 34 -36 s32 14 32 32 c0 20 -18 28 -66 58" stroke-width="10"/>
    <path d="M256 190 L112 300 L400 300 Z" stroke-width="10"/>
    <path d="M168 352 L210 418 L256 362 L302 418 L344 352" stroke-width="14"/>
  </g>
</svg>`;
}

await mkdir("public/icons", { recursive: true });

const targets = [
  { file: "public/icons/icon-192.png", size: 192 },
  { file: "public/icons/icon-512.png", size: 512 },
  // Maskable: Motiv in der sicheren Zone (ca. 80 %)
  { file: "public/icons/icon-maskable-512.png", size: 512, padding: 0.12 },
  { file: "src/app/apple-icon.png", size: 180 },
  { file: "src/app/icon.png", size: 64, rounded: true },
];

for (const t of targets) {
  const buf = await sharp(Buffer.from(svg(t.size, t))).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(t.file, buf);
  console.log("✓", t.file);
}
