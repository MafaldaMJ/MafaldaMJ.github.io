// Checks the built site (_site): every internal link/image must exist, and nothing may still point at Cargo.
// Usage: npm run build && node scripts/check-site.mjs
import fs from "node:fs";
import path from "node:path";
const SITE = path.resolve("_site");
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") && files.push(p); } })(SITE);
const problems = [];
for (const f of files) {
  const html = fs.readFileSync(f, "utf8");
  if (/cargo\.site|cargocollective/.test(html)) problems.push(`${path.relative(SITE, f)}: still mentions Cargo`);
  for (const m of html.matchAll(/(?:href|src|data-hover|data-zoom-src)="(\/[^"#?]*)/g)) {
    let target = path.join(SITE, decodeURI(m[1]));
    if (m[1].endsWith("/")) target = path.join(target, "index.html");
    if (!fs.existsSync(target)) problems.push(`${path.relative(SITE, f)}: broken ${m[1]}`);
  }
  for (const m of html.matchAll(/data-flip="([^"]+)"/g)) {
    for (const u of JSON.parse(m[1].replace(/&quot;/g, '"'))) if (!fs.existsSync(path.join(SITE, u))) problems.push(`${path.relative(SITE, f)}: broken flip ${u}`);
  }
}
console.log(`${files.length} pages checked, ${problems.length} problems`);
[...new Set(problems)].slice(0, 40).forEach((p) => console.log(" -", p));
process.exitCode = problems.length ? 1 : 0;
