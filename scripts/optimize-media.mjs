// Shrinks photos for the web (max 2000px, JPEG quality 80). GIFs are left untouched.
//
//   node scripts/optimize-media.mjs          -> in src/assets/media, keeping originals in ./originals (local use)
//   node scripts/optimize-media.mjs --site   -> in the built _site/assets/media only (used by the deploy build,
//                                               so photos uploaded through the editor are published light)
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SITE_MODE = process.argv.includes("--site");
const MEDIA = path.join(ROOT, SITE_MODE ? "_site/assets/media" : "src/assets/media");
const ORIG = path.join(ROOT, "originals");
const MAX = 2000;
const MIN_BYTES = SITE_MODE ? 400_000 : 0; // in the build, only bother with heavy files

async function* files(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else yield p;
  }
}

let before = 0, after = 0, count = 0;
for await (const src of files(MEDIA)) {
  const ext = path.extname(src).toLowerCase();
  if (![".jpg", ".jpeg", ".png"].includes(ext)) continue;
  const rel = path.relative(MEDIA, src);
  if (!SITE_MODE) {
    const backup = path.join(ORIG, rel);
    try { await fs.access(backup); continue; } catch {} // already done
    await fs.mkdir(path.dirname(backup), { recursive: true });
    await fs.copyFile(src, backup);
  }
  const buf = await fs.readFile(src);
  if (buf.length < MIN_BYTES) continue;
  const meta = await sharp(buf).metadata();
  const img = sharp(buf).rotate().resize({ width: MAX, height: MAX, fit: "inside", withoutEnlargement: true });
  const out = ext === ".png"
    ? await img.png({ compressionLevel: 9, palette: !!meta.hasAlpha, quality: 85 }).toBuffer()
    : await img.jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  const final = out.length < buf.length ? out : buf;
  await fs.writeFile(src, final);
  before += buf.length; after += final.length; count++;
}
console.log(`Optimised ${count} photos: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
