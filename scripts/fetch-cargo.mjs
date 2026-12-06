// One-off importer: copies every page (text + media) out of mafaldamj.cargo.site.
// Usage: node scripts/fetch-cargo.mjs
// Output: .cache/raw/<slug>.json (raw Cargo data) and src/assets/media/<slug>/* (original files)
import fs from "node:fs/promises";
import path from "node:path";

const SITE = "https://mafaldamj.cargo.site";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, ".cache/raw");
const MEDIA = path.join(ROOT, "src/assets/media");

const slugify = (s) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function getHtml(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.text();
}

function dataSet(html, name) {
  const m = html.match(new RegExp(`<script type="text/json" data-set="${name}"[^>]*>([\\s\\S]*?)</script>`));
  return m ? JSON.parse(m[1]) : null;
}

function walk(node, set, out) {
  for (const p of node.pages || []) {
    if (p.is_set) walk(p, p, out);
    else out.push({ ...p, _set: set ? set.title : null });
  }
  return out;
}

async function download(url, dest) {
  try { await fs.access(dest); return true; } catch {}
  const r = await fetch(url);
  if (!r.ok) { console.warn("  ! media", r.status, url); return false; }
  await fs.writeFile(dest, Buffer.from(await r.arrayBuffer()));
  return true;
}

// Collect every page object that appears in any embedded data block of the main pages.
function collect(v, out) {
  if (Array.isArray(v)) v.forEach((x) => collect(x, out));
  else if (v && typeof v === "object") {
    if (v.project_url && v.title !== undefined && v.id && !v.is_set) {
      const prev = out.get(v.id);
      if (!prev || (!prev.content && v.content)) out.set(v.id, v);
    }
    Object.values(v).forEach((x) => collect(x, out));
  }
}
const SETS = { 37683507: "Design & Promo", 33222171: "Visual Arts", 33222169: "Writing", 29684391: "Performance", 19315210: "Collabs", 33222225: "Shop" };
const seeds = ["", "Communication-Design", "Visual-Arts-1", "Writing-1", "Performance-1", "Other-Collabs", "SHOP", "About"];
const found = new Map();
for (const s of seeds) {
  const html = await getHtml(`${SITE}/${s}`);
  for (const m of html.matchAll(/<script type="text\/json" data-set="\w+"[^>]*>([\s\S]*?)<\/script>/g)) {
    try { collect(JSON.parse(m[1]), found); } catch {}
  }
}
await fs.mkdir(RAW, { recursive: true });
const pages = [...found.values()].map((p) => ({ ...p, _set: SETS[p.set_id] || null }));
console.log(`Found ${pages.length} pages`);

for (const p of pages) {
  const slug = slugify(p.project_url);
  let full = p;
  if (!p.content) {
    const sd = dataSet(await getHtml(`${SITE}/${p.project_url}`), "ScaffoldingData");
    full = walk(sd, null, []).find((x) => x.id === p.id) || p;
  }
  const content = full.content || "";
  const urls = [...new Set([...content.matchAll(/https:\/\/freight\.cargo\.site\/t\/original\/i\/[a-f0-9]+\/[^"'\s<>]+/g)].map((m) => m[0]))];
  const dir = path.join(MEDIA, slug);
  const media = [];
  if (urls.length) await fs.mkdir(dir, { recursive: true });
  for (const u of urls) {
    const name = decodeURIComponent(u.split("/").pop()).replace(/[^\w.\-]+/g, "_");
    if (await download(u, path.join(dir, name))) media.push({ url: u, file: `/assets/media/${slug}/${name}` });
  }
  const record = {
    id: p.id, slug, cargo_url: p.project_url, title: full.title, set: p._set,
    tags: full.tags, content, media, thumb: full.thumb_meta?.thumbnail_crop?.imageModel?.name || null,
  };
  await fs.writeFile(path.join(RAW, slug + ".json"), JSON.stringify(record, null, 2));
  console.log(`${slug.padEnd(42)} ${String(media.length).padStart(3)} media  [${p._set}]`);
}
