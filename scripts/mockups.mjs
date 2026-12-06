// Mockups for illustrations: shows each image on a light grey background, framed on a wall, or taped to a wall.
// Usage:
//   node scripts/mockups.mjs <style> <output folder> <image> [more images…]
//   style = grey | frame | tape | all
// Images can be site paths (/assets/media/…) or files. The full-quality copy in originals/ is used when it exists.
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";


const W = 1600, H = 2000; // 4:5 portrait canvas

function source(p) {
  if (!p.startsWith("/assets/media/")) return p;
  const rel = p.replace("/assets/media/", "");
  const orig = path.join("originals", rel);
  return fs.existsSync(orig) ? orig : path.join("src/assets/media", rel);
}

// Soft shadow: a dark rounded rectangle, blurred.
async function shadow(w, h, blur, opacity) {
  const pad = blur * 3;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + pad * 2}" height="${h + pad * 2}"><rect x="${pad}" y="${pad}" width="${w}" height="${h}" fill="rgba(0,0,0,${opacity})"/></svg>`;
  return { buf: await sharp(Buffer.from(svg)).blur(blur).png().toBuffer(), pad };
}

function wall(base, light) {
  // A plain painted wall with soft light from the upper left.
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <radialGradient id="l" cx="25%" cy="15%" r="95%"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${base}"/></radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#l)"/>
  </svg>`);
}

async function fit(file, maxW, maxH) {
  return sharp(file).rotate().flatten({ background: "#ffffff" }).resize({ width: Math.round(maxW), height: Math.round(maxH), fit: "inside" }).toBuffer({ resolveWithObject: true });
}

async function grey(file, out) {
  const { data, info } = await fit(file, W * 0.72, H * 0.66);
  const s = await shadow(info.width, info.height, 22, 0.22);
  const x = Math.round((W - info.width) / 2), y = Math.round((H - info.height) / 2 - H * 0.02);
  await sharp({ create: { width: W, height: H, channels: 3, background: "#ececec" } })
    .composite([{ input: s.buf, left: x - s.pad + 6, top: y - s.pad + 16 }, { input: data, left: x, top: y }])
    .jpeg({ quality: 88, mozjpeg: true }).toFile(out);
}

async function frame(file, out) {
  const { data, info } = await fit(file, W * 0.5, H * 0.5);
  const mat = Math.round(Math.max(info.width, info.height) * 0.11); // white passe-partout
  const fr = Math.round(Math.max(info.width, info.height) * 0.028); // frame width
  const fw = info.width + 2 * (mat + fr), fh = info.height + 2 * (mat + fr);
  const frameSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${fw}" height="${fh}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2a2a"/><stop offset="1" stop-color="#121212"/></linearGradient></defs>
    <rect width="${fw}" height="${fh}" fill="url(#g)"/>
    <rect x="${fr}" y="${fr}" width="${fw - 2 * fr}" height="${fh - 2 * fr}" fill="#fbfaf7"/>
    <rect x="${fr + mat - 2}" y="${fr + mat - 2}" width="${info.width + 4}" height="${info.height + 4}" fill="none" stroke="rgba(0,0,0,.10)" stroke-width="3"/>
  </svg>`);
  const framed = await sharp(frameSvg).composite([{ input: data, left: fr + mat, top: fr + mat }]).png().toBuffer();
  const s = await shadow(fw, fh, 28, 0.32);
  const x = Math.round((W - fw) / 2), y = Math.round(H * 0.42 - fh / 2);
  await sharp(wall("#e6e1da", "#f6f3ee"))
    .composite([{ input: s.buf, left: x - s.pad + 14, top: y - s.pad + 30 }, { input: framed, left: x, top: y }])
    .jpeg({ quality: 88, mozjpeg: true }).toFile(out);
}

async function tape(file, out) {
  const { data, info } = await fit(file, W * 0.66, H * 0.62);
  const tw = Math.round(info.width * 0.26), th = Math.round(tw * 0.32);
  const tapeSvg = (rot) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw * 1.3}" height="${tw * 1.3}">
    <g transform="translate(${tw * 0.65},${tw * 0.65}) rotate(${rot})"><rect x="${-tw / 2}" y="${-th / 2}" width="${tw}" height="${th}" fill="rgba(245,240,225,.78)" stroke="rgba(0,0,0,.05)"/></g></svg>`);
  const s = await shadow(info.width, info.height, 14, 0.2);
  const x = Math.round((W - info.width) / 2), y = Math.round((H - info.height) / 2);
  const t = Math.round(tw * 0.65);
  await sharp(wall("#dedbd6", "#efede9"))
    .composite([
      { input: s.buf, left: x - s.pad + 4, top: y - s.pad + 10 },
      { input: data, left: x, top: y },
      { input: tapeSvg(-35), left: x - t + 10, top: y - t + 10 },
      { input: tapeSvg(35), left: x + info.width - t - 10, top: y - t + 10 },
    ])
    .jpeg({ quality: 88, mozjpeg: true }).toFile(out);
}

const STYLES = { grey, frame, tape };

// ---------- Used by the site build (eleventy.config.js)
// A gallery image with a mockup style is shown as …/mockup/<name>--<style>.jpg next to the original.
const CAN = /\.(jpe?g|png|webp|tiff?)$/i; // GIFs stay as they are, so they keep moving
export function mockupPath(src, style) {
  if (!style || !STYLES[style] || !CAN.test(src) || src.includes("/mockup/")) return src;
  const dir = path.posix.dirname(src), name = path.posix.basename(src).replace(/\.[^.]+$/, "");
  return `${dir}/mockup/${name}--${style}.jpg`;
}
// Makes the mockups that do not exist yet (new uploads). Returns how many were made.
export async function ensureMockups(entries) {
  let made = 0;
  for (const { src, style } of entries) {
    const out = mockupPath(src, style);
    if (out === src) continue;
    const file = path.join("src", out);
    if (fs.existsSync(file)) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    try { await STYLES[style](source(src), file); made++; } catch (e) { console.warn(`[mockups] could not make ${out}: ${e.message}`); }
  }
  return made;
}

// ---------- Command line
if (import.meta.url === `file://${process.argv[1]}`) {
  const [style = "all", outDir = "mockups", ...inputs] = process.argv.slice(2);
  if (!inputs.length) { console.error("Usage: node scripts/mockups.mjs <grey|frame|tape|all> <output folder> <images…>"); process.exit(1); }
  fs.mkdirSync(outDir, { recursive: true });
  const chosen = style === "all" ? Object.keys(STYLES) : [style];
  for (const input of inputs) {
    const name = path.basename(input).replace(/\.[^.]+$/, "");
    for (const st of chosen) { const out = path.join(outDir, `${name}--${st}.jpg`); await STYLES[st](source(input), out); console.log("✓", out); }
  }
}
