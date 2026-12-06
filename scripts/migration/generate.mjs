// One-off: builds src/projects/*.md, src/shop/*.md and src/_data/about.json from the Cargo copy.
// Usage: node scripts/migration/generate.mjs
import fs from "node:fs/promises";
import path from "node:path";
import * as yaml from "js-yaml";
import { META, SHOP } from "./meta.mjs";
import { TEXTS_1 } from "./texts-1.mjs";
import { TEXTS_2 } from "./texts-2.mjs";
import { TEXTS_3, ABOUT } from "./texts-3.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const RAW = path.join(ROOT, ".cache/raw");
const TEXTS = { ...TEXTS_1, ...TEXTS_2, ...TEXTS_3 };
const report = [];
if (!process.argv.includes("--force")) {
  try { await fs.access(path.join(ROOT, "src/projects/mosquito.md")); console.error("src/projects already exists: this would overwrite edits made since the migration. Re-run with --force only if you really mean it."); process.exit(1); } catch {}
}

const ent = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
function toText(html) {
  return html
    .replace(/<iframe[^>]*>[\s\S]*?<\/iframe>/gi, "\n")
    .replace(/<img[^>]*>/gi, "\n")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => {
      const txt = t.replace(/<[^>]+>/g, "").trim();
      if (!txt) return "";
      return /^https?:/.test(h) ? `[${txt}](${h})` : txt;
    })
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|h\d|li|blockquote)>/gi, "\n")
    .replace(/<(b|strong)>\s*<\/(b|strong)>/gi, "")
    .replace(/<(b|strong)>/gi, "**").replace(/<\/(b|strong)>/gi, "**")
    .replace(/<(i|em)>/gi, "_").replace(/<\/(i|em)>/gi, "_")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#?\w+);/g, (m, e) => ent[e] ?? (e.startsWith("#") ? String.fromCodePoint(+e.slice(1)) : m))
    .replace(/[-]︎?/g, "")
    .split("\n").map((l) => l.replace(/\s+$/, "").replace(/^\s+/, "")).join("\n")
    .replace(/\*{4,}/g, "").replace(/\n{3,}/g, "\n\n").trim();
}

const HEAD = /^\**\s*(:::\s*)?(CREDITS|DATES|PRESS|REVIEWS|SCREENINGS|CALENDAR|FICHA ARTÍSTICA E TÉCNICA|ARTISTIC RESIDENCIES & PUBLIC SHARINGS)(\s*:::)?\s*\**\s*$/i;
const HEAD_PT = { CREDITS: "Ficha artística", DATES: "Datas", PRESS: "Imprensa", REVIEWS: "Críticas", SCREENINGS: "Exibições", CALENDAR: "Calendário", "ARTISTIC RESIDENCIES & PUBLIC SHARINGS": "Residências artísticas e apresentações" };
const HEAD_EN = { CREDITS: "Credits", DATES: "Dates", PRESS: "Press", REVIEWS: "Reviews", SCREENINGS: "Screenings", CALENDAR: "Calendar", "ARTISTIC RESIDENCIES & PUBLIC SHARINGS": "Artistic residencies & public sharings", "FICHA ARTÍSTICA E TÉCNICA": "Ficha artística" };
const cap = (s) => s.charAt(0) + s.slice(1).toLowerCase();

// Credits/dates/press: everything from the first known heading on, cleaned up.
function extractInfo(text, slug) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => HEAD.test(l));
  const credits = lines.filter((l) => /^(©|Photos by ©|Photography:|_?Photos)/.test(l) && l.includes("©"));
  if (start < 0) return { en: "", pt: "", photo: credits.join(" · ") };
  const body = lines.slice(start).filter((l) =>
    !/ on \[Vimeo\]/.test(l) && !/^\[[^\]]*\]\(https:\/\/soundcloud/.test(l) && !/^©/.test(l) && !/^_?TEASERS_?$/i.test(l.replace(/\*/g, "")));
  const render = (dict) => body.map((l) => {
    const m = l.match(HEAD);
    if (m) { const k = m[2].toUpperCase(); return `\n### ${dict[k] || cap(k)}\n`; }
    return l;
  }).join("\n").replace(/\n{3,}/g, "\n\n").replace(/\*\*\s*\*\*/g, "").trim();
  return { en: render(HEAD_EN), pt: render({ ...HEAD_EN, ...HEAD_PT }), photo: credits.join(" · ") };
}

function media(raw) {
  const seen = new Set(), gallery = [];
  for (const m of raw.content.matchAll(/data-src="([^"]+)"/g)) {
    const hit = raw.media.find((x) => x.url === m[1].replace(/\\\//g, "/"));
    if (hit && !seen.has(hit.file)) { seen.add(hit.file); gallery.push(hit.file); }
  }
  const videos = [...raw.content.matchAll(/<iframe[^>]*src="([^"]+)"/gi)].map((m) => m[1].replace(/&amp;/g, "&"));
  return { gallery, videos };
}

function pickCover(raw, gallery) {
  const want = raw.thumb && gallery.find((g) => g.toLowerCase().endsWith("/" + raw.thumb.replace(/[^\w.\-]+/g, "_").toLowerCase()));
  return want || gallery[0] || null;
}

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && !v.length)));
const dump = (fm) => `---\n${yaml.dump(clean(fm), { lineWidth: -1, noRefs: true })}---\n`;

async function load(slug) { return JSON.parse(await fs.readFile(path.join(RAW, slug + ".json"), "utf8")); }

// Per-project fixes where the Cargo layout confuses the automatic credits split.
const INFO_FIX = {
  "red-room": (i) => ({ en: "### Credits\n\nCONCEPT AND DIRECTION Mafalda Miranda Jacinto\nPERFORMERS João Sirgado, Mafalda Miranda Jacinto, Natasha Bulha Costa, Teresa Vaz", pt: "### Ficha artística\n\nCONCEITO E DIREÇÃO Mafalda Miranda Jacinto\nINTÉRPRETES João Sirgado, Mafalda Miranda Jacinto, Natasha Bulha Costa, Teresa Vaz", photo: i.photo }),
  "refuse-or-the-soft-manifests": (i) => {
    const [pre, post] = i.en.split(/\n### Credits\n/);
    const cal = pre.split(/\n### Ficha artística\n/);
    return { en: `${cal[0]}\n\n### Credits\n${post}`, pt: `${cal[0].replace("### Calendar", "### Calendário")}\n\n### Ficha artística\n${cal[1]}`, photo: i.photo };
  },
  "anti-theos-or-the-divine-antagonist": () => ({ en: "### Credits\n\nDirected by Adriana Aboim\nPerformed by João Esteves, Sara Leite, Susana Mendonça, Cláudia, Ana Rita Bexiga, Robin Mercier, Bárbara Ramalho, Tiago Olim, Pedro Barroso Gomes, Mafalda Miranda Jacinto, Cátia Leandro, José Miranda", pt: "### Ficha artística\n\nDireção de Adriana Aboim\nInterpretação de João Esteves, Sara Leite, Susana Mendonça, Cláudia, Ana Rita Bexiga, Robin Mercier, Bárbara Ramalho, Tiago Olim, Pedro Barroso Gomes, Mafalda Miranda Jacinto, Cátia Leandro, José Miranda" }),
  "quarentena-dia-21-day-time-over-asia": () => ({ en: "### Credits\n\nDIRECTION & SCRIPT Gabriel Maria and Maíra Motta\nNATHAN Eli Tuisku\nTAVARES Mafalda Miranda Jacinto\nEX-HUSBAND Miguel Ribeiro\nSOUND DESIGN Hugo Rocha\nIMAGE DESIGN Rafael Spínola\nTRANSLATION Lucas Vieira", pt: "### Ficha artística\n\nDIREÇÃO E ARGUMENTO Gabriel Maria e Maíra Motta\nNATHAN Eli Tuisku\nTAVARES Mafalda Miranda Jacinto\nEX-MARIDO Miguel Ribeiro\nDESENHO DE SOM Hugo Rocha\nDESIGN DE IMAGEM Rafael Spínola\nTRADUÇÃO Lucas Vieira" }),
  "the-monkey-the-emptiness-the-party": () => ({ en: "### Credits\n\nCreation and performance: João Abreu, João Estevens and Mafalda Miranda Jacinto\nSound editing: Sara Morais\nProduction: TBA – Teatro do Bairro Alto\nAcknowledgements: Augusto Corrieri, Francisco Frazão, Rita Tomás", pt: "### Ficha artística\n\nCriação e interpretação: João Abreu, João Estevens e Mafalda Miranda Jacinto\nEdição de som: Sara Morais\nProdução: TBA – Teatro do Bairro Alto\nAgradecimentos: Augusto Corrieri, Francisco Frazão, Rita Tomás" }),
  "m": (i) => ({ ...i, en: i.en.replace(/\[Text “Abundance”[\s\S]*$/, "").trim(), pt: i.pt.replace(/\[Text “Abundance”[\s\S]*$/, "").trim() }),
};
const NO_INFO = new Set(["you-should-see-me-dancing", "i-m-a-control-freak"]);

// Extra credits written by hand where Cargo had them inline in the description.
const EXTRA_INFO = {
  "sugar-coating-1": "### Credits\n\nAuthor **Mafalda Miranda Jacinto**\nEditorial coordination **Rita Lamas**\nEditor **Cláudio Buonfino**\nDramaturgy support **João Estevens**\nProofreading **Ana Corrêa**\nVisual poetry **Inês Brites**\nPublisher **Montanha**\nAcknowledgements **João Leitão, Joana Sousa, José Vozone**\nProduction management **Rabbit Hole**\nSupport **República Portuguesa – Ministério da Cultura**",
  "buco-azul": "### Credits\n\nProject by Filipa Matta, Lígia Andrade, Mafalda Miranda Jacinto, Sara Vieira Marques\nInstallation by Mafalda Miranda Jacinto and Sara Vieira Marques\nIn collaboration with young people from Amato Lusitano\nCo-production: Festival Singular / Terceira Pessoa\nSupport: Amato Lusitano\nAcknowledgements: Daniela, Mariana, Jorge\nPhotography: Marta Costa / Terceira Pessoa",
};

await fs.mkdir(path.join(ROOT, "src/projects"), { recursive: true });
await fs.mkdir(path.join(ROOT, "src/shop"), { recursive: true });

for (const [slug, m] of Object.entries(META)) {
  const raw = await load(slug);
  const t = TEXTS[slug];
  if (!t) report.push(`- **${slug}**: no description text`);
  const { gallery, videos } = media(raw);
  let info = NO_INFO.has(slug) ? { en: "", pt: "" } : extractInfo(toText(raw.content), slug);
  if (INFO_FIX[slug]) info = INFO_FIX[slug](info);
  if (EXTRA_INFO[slug]) info = { ...info, en: EXTRA_INFO[slug], pt: EXTRA_INFO[slug].replace("### Credits", "### Ficha artística") };
  const cover = m.cover || pickCover(raw, gallery);
  const hover = gallery.find((g) => /\.gif$/i.test(g) && g !== cover);
  const title = m.title || raw.title.replace(/\s+/g, " ").trim().replace(/^./, (c) => c).replace(/\b([A-Z])([A-Z]+)\b/g, (w, a, b) => a + b.toLowerCase());
  const fm = {
    title, title_pt: m.title_pt,
    year: m.year, year_end: m.year_end, ongoing: m.ongoing || undefined,
    areas: m.areas, collab: m.collab || undefined, shop: m.shop || undefined,
    role_en: m.role?.[0], role_pt: m.role?.[1],
    cover, cover_hover: hover,
    gallery, videos,
    photo_credits: info.photo || undefined,
    body_en: t?.en, body_pt: t?.pt,
    info_en: info.en || undefined, info_pt: info.pt || undefined,
    review: t?.draft ? `Translation to ${t.draft.toUpperCase()} drafted by Claude — please review` : undefined,
    cargo_url: `https://mafaldamj.cargo.site/${raw.cargo_url}`,
  };
  await fs.writeFile(path.join(ROOT, "src/projects", slug + ".md"), dump(fm));
  if (t?.draft) report.push(`- [ ] **${title}** (\`src/projects/${slug}.md\`): ${t.draft.toUpperCase()} text drafted by Claude`);
  if (info.en && /[^\x00-\x7F]/.test("") ) {}
  if (m.check) report.push(`- [ ] **${title}**: ${m.check}`);
  if (!cover) report.push(`- [ ] **${title}**: no cover image`);
}

for (const [slug, s] of Object.entries(SHOP)) {
  const raw = await load(slug);
  const t = TEXTS[slug];
  const { gallery } = media(raw);
  const fm = {
    title: s.title, title_pt: s.title_pt, kind_en: s.kind[0], kind_pt: s.kind[1], price: s.price,
    cover: pickCover(raw, gallery), gallery, body_en: t.en, body_pt: t.pt,
    review: t.draft ? `Translation to ${t.draft.toUpperCase()} drafted by Claude — please review` : undefined,
  };
  await fs.writeFile(path.join(ROOT, "src/shop", slug + ".md"), dump(fm));
  if (t.draft) report.push(`- [ ] **Shop: ${s.title}**: ${t.draft.toUpperCase()} text drafted by Claude`);
}

// About + contacts
const aboutRaw = await load("about");
const homeRaw = await load("home");
const about = {
  bio_en: ABOUT.en, bio_pt: ABOUT.pt,
  portrait: media(aboutRaw).gallery[0] || null,
  email: "mafalda.miranda.jacinto@gmail.com",
  links: [
    { label: "Instagram", handle: "@mafaldamjacinto", url: "https://www.instagram.com/mafaldamjacinto" },
    { label: "YouTube", handle: "@mafaldajacinto", url: "https://www.youtube.com/channel/UCwqhgyxzAusy1oD-KexxJcg" },
    { label: "Behance", handle: "mafaldamjacinto", url: "https://www.behance.net/mafaldamjacinto" },
  ],
  press: [{ label: "ARTECAPITAL — interview", url: "http://www.artecapital.art/entrevista-284-mafalda-miranda-jacinto" }],
  stickers: media(homeRaw).gallery.filter((g) => /\.gif$/i.test(g)),
};
await fs.writeFile(path.join(ROOT, "src/_data/about.json"), JSON.stringify(about, null, 2));
report.push("- [ ] **About**: PT bio drafted by Claude — please review");

// M's room sheet PDF
try {
  const r = await fetch("https://files.cargocollective.com/c729680/Folha-de-Sala-M--FINAL-.pdf");
  if (r.ok) await fs.writeFile(path.join(ROOT, "src/assets/media/m/Folha-de-Sala-M-FINAL.pdf"), Buffer.from(await r.arrayBuffer()));
  else report.push("- [ ] **M**: room sheet PDF could not be downloaded");
} catch { report.push("- [ ] **M**: room sheet PDF could not be downloaded"); }

await fs.writeFile(path.join(ROOT, ".cache/generate-report.md"), report.join("\n") + "\n");
console.log(`Projects: ${Object.keys(META).length}, shop: ${Object.keys(SHOP).length}, report lines: ${report.length}`);
