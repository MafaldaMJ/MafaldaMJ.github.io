// Turns the raw Cargo HTML of each page into readable text, for writing the project files.
// Usage: node scripts/extract-text.mjs > .cache/texts.md
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RAW = path.join(ROOT, ".cache/raw");

const ent = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
function toText(html) {
  return html
    .replace(/<iframe[^>]*src="([^"]+)"[^>]*>[\s\S]*?<\/iframe>/gi, "\n[VIDEO $1]\n")
    .replace(/<img[^>]*data-src="([^"]+)"[^>]*>/gi, (_, u) => `[IMG ${decodeURIComponent(u.split("/").pop())}]`)
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => `[${t.replace(/<[^>]+>/g, "")}](${h})`)
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|h\d|li|blockquote)>/gi, "\n")
    .replace(/<(b|strong)>/gi, "**").replace(/<\/(b|strong)>/gi, "**")
    .replace(/<(i|em)>/gi, "_").replace(/<\/(i|em)>/gi, "_")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#?\w+);/g, (m, e) => ent[e] ?? (e.startsWith("#") ? String.fromCodePoint(+e.slice(1)) : m))
    .replace(/[-]︎?/g, "") // Cargo icon glyphs
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

for (const f of (await fs.readdir(RAW)).sort()) {
  const r = JSON.parse(await fs.readFile(path.join(RAW, f), "utf8"));
  console.log(`\n\n######## ${r.slug} | set=${r.set} | tags=${r.tags} | thumb=${r.thumb}`);
  console.log(toText(r.content));
}
