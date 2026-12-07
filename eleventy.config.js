import markdownIt from "markdown-it";
import fs from "node:fs";
import * as yaml from "js-yaml";
import { mockupPath, ensureMockups } from "./scripts/mockups.mjs";

const md = markdownIt({ html: true, breaks: true, linkify: true, typographer: false });
// External links open in a new tab.
const defaultLink = md.renderer.rules.link_open || ((t, i, o, e, s) => s.renderToken(t, i, o));
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const href = tokens[idx].attrGet("href") || "";
  if (/^https?:/.test(href)) { tokens[idx].attrSet("target", "_blank"); tokens[idx].attrSet("rel", "noopener"); }
  return defaultLink(tokens, idx, options, env, self);
};

// Areas live one per file in src/_areas/ (editable in Pages CMS → "Áreas"), sorted by "order".
const areas = fs.readdirSync("src/_areas").filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(fs.readFileSync(`src/_areas/${f}`, "utf8")))
  .filter((a) => a.id)
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || String(a.pt).localeCompare(String(b.pt)))
  .map((a) => ({ id: a.id, pt: a.pt || a.en || a.id, en: a.en || a.pt || a.id, emoji: a.emoji || "", slug: { pt: a.slug_pt || a.id, en: a.slug_en || a.slug_pt || a.id } }));
const RESERVED = ["projetos", "projects", "sobre", "about", "loja", "shop", "area"];
const i18n = JSON.parse(fs.readFileSync("src/_data/i18n.json", "utf8"));
const LANGS = ["pt", "en"];
const projectsPath = { pt: "projetos", en: "projects" };

export default function (config) {
  config.setLibrary("md", md);
  config.addPassthroughCopy({ "src/assets": "assets", "src/css": "css", "src/js": "js" });

  // ---------- Mockups: projects / shop items with "mockup: grey" show each gallery image on a grey background.
  // New uploads get their mockup made here, before every build (existing ones are skipped).
  config.on("eleventy.before", async () => {
    const entries = [];
    for (const dir of ["src/projects", "src/shop"]) {
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".md"))) {
        const fm = fs.readFileSync(`${dir}/${f}`, "utf8").split(/^---$/m)[1];
        let d; try { d = yaml.load(fm); } catch { continue; }
        if (d?.mockup && d.mockup !== "none") (d.gallery || []).forEach((src) => entries.push({ src, style: d.mockup }));
      }
    }
    const made = await ensureMockups(entries);
    if (made) console.log(`[mockups] made ${made} new mockup(s)`);
  });
  config.addFilter("mockup", (src, style) => mockupPath(src, style !== "none" && style));
  config.addWatchTarget("src/css/");
  config.addWatchTarget("src/js/");

  const isPreview = process.env.ELEVENTY_RUN_MODE === "serve";
  config.addGlobalData("preview", isPreview);
  config.addGlobalData("langs", LANGS);
  config.addGlobalData("year", new Date().getFullYear());
  config.addGlobalData("areaList", areas);
  config.addWatchTarget("src/_areas/");

  // ---------- Collections
  const sortProjects = (a, b) =>
    (b.data.year_end || b.data.year) - (a.data.year_end || a.data.year) ||
    b.data.year - a.data.year || a.data.title.localeCompare(b.data.title);

  config.addCollection("projects", (api) =>
    api.getFilteredByGlob("src/projects/*.md").filter((p) => !p.data.hidden).sort(sortProjects));
  config.addCollection("shopItems", (api) => api.getFilteredByGlob("src/shop/*.md").filter((p) => !p.data.hidden).sort((a, b) => (a.data.order ?? 99) - (b.data.order ?? 99) || a.data.title.localeCompare(b.data.title)));

  // One entry per (language × project): drives the project page template.
  config.addCollection("projectPages", (api) => {
    const list = api.getFilteredByGlob("src/projects/*.md").filter((p) => !p.data.hidden).sort(sortProjects);
    return LANGS.flatMap((lang) => list.map((p, i) => ({
      lang, project: p, slug: p.fileSlug,
      prev: list[i - 1] || null, next: list[i + 1] || null,
    })));
  });
  // Extra pages (src/pages/*.md, "Páginas extra" in the CMS): one entry per (language × page).
  const pageSlug = (p, lang) => String(p.data[`slug_${lang}`] || p.data.slug_pt || p.fileSlug).trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
  config.addCollection("extraPages", (api) => {
    const list = api.getFilteredByGlob("src/pages/*.md").filter((p) => !p.data.hidden);
    return LANGS.flatMap((lang) => list.map((p) => {
      const slug = pageSlug(p, lang);
      if (RESERVED.includes(slug)) throw new Error(`Página extra "${p.fileSlug}": o endereço "${slug}" já é usado pelo site — escolhe outro.`);
      return { lang, page: p, slug, altSlug: pageSlug(p, lang === "pt" ? "en" : "pt") };
    }));
  });
  config.addFilter("pageUrl", (p, lang) => `/${lang}/${pageSlug(p, lang)}/`);

  config.addCollection("areaPages", () => LANGS.flatMap((lang) => areas.map((area) => ({ lang, area }))));

  // ---------- Filters
  config.addFilter("md", (s) => (s ? md.render(String(s)) : ""));
  config.addFilter("mdInline", (s) => (s ? md.renderInline(String(s)) : ""));
  config.addFilter("t", (key, lang) => i18n[key]?.[lang] ?? key);
  config.addFilter("pick", (data, field, lang) => data[`${field}_${lang}`] || data[`${field}_${lang === "pt" ? "en" : "pt"}`] || "");
  config.addFilter("title", (data, lang) => (lang === "pt" && data.title_pt) || data.title);
  config.addFilter("years", (d, lang) => {
    if (d.ongoing) return `${d.year} → ${i18n.ongoing[lang]}`;
    return d.year_end && d.year_end !== d.year ? `${d.year}–${d.year_end}` : String(d.year);
  });
  // Unknown ids (e.g. an area that was deleted) are shown as plain text instead of breaking the build.
  const findArea = (id) => areas.find((a) => a.id === id) || { id, pt: id, en: id, emoji: "", slug: null };
  config.addFilter("area", findArea);
  config.addFilter("knownAreas", (ids) => (ids || []).filter((id) => areas.some((a) => a.id === id)));
  // A CMS reference to a project ("src/projects/x.md") -> its file slug
  config.addFilter("refSlug", (ref) => String(ref || "").split("/").pop().replace(/\.md$/, ""));
  config.addFilter("projectUrl", (slug, lang) => `/${lang}/${projectsPath[lang]}/${slug}/`);
  config.addFilter("areaUrl", (id, lang) => { const a = findArea(id); return a.slug ? `/${lang}/area/${a.slug[lang]}/` : `/${lang}/${projectsPath[lang]}/`; });
  // Menu items (src/_data/menu.json) -> URL
  config.addFilter("menuUrl", (m, lang, pages) => {
    switch (m.type) {
      case "home": return `/${lang}/`;
      case "projects": return `/${lang}/${projectsPath[lang]}/`;
      case "about": return lang === "pt" ? "/pt/sobre/" : "/en/about/";
      case "shop": return lang === "pt" ? "/pt/loja/" : "/en/shop/";
      case "area": return findArea(m.area).slug ? `/${lang}/area/${findArea(m.area).slug[lang]}/` : `/${lang}/${projectsPath[lang]}/`;
      case "page": { const name = String(m.page || "").split("/").pop().replace(/\.md$/, ""); const e = (pages || []).find((x) => x.lang === lang && x.page.fileSlug === name); return e ? `/${lang}/${e.slug}/` : `/${lang}/`; }
      default: return m.url || "#";
    }
  });
  config.addFilter("otherLang", (lang) => (lang === "pt" ? "en" : "pt"));
  config.addFilter("yearsOf", (projects) => [...new Set(projects.map((p) => p.data.year_end || p.data.year))].sort((a, b) => b - a));
  config.addFilter("byGroupYear", (projects, y) => projects.filter((p) => (p.data.year_end || p.data.year) === y));
  config.addFilter("inArea", (projects, id) => projects.filter((p) => p.data.areas?.includes(id)));
  config.addFilter("videoEmbed", (url) => {
    // Accept plain YouTube/Vimeo links (what people paste in the editor) as well as embed URLs.
    let m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
    if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
    m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (m) return `https://player.vimeo.com/video/${m[1]}`;
    return url;
  });
  config.addFilter("isAudio", (url) => /soundcloud\.com/.test(url));
  config.addFilter("json", (v) => JSON.stringify(v));
  config.addFilter("take", (arr, n) => (arr || []).slice(0, n));

  // ---------- Design settings (src/_data/design.json, editable in Pages CMS) -> CSS variables
  const FONTS = {
    vcr: '"VCR", ui-monospace, "Courier New", monospace',
    satoshi: '"Satoshi", system-ui, sans-serif',
    "satoshi-black": '"Satoshi Black", "Satoshi", system-ui, sans-serif',
    system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
  };
  const fontFormat = (f) => ({ woff2: "woff2", woff: "woff", otf: "opentype", ttf: "truetype" })[f.split(".").pop().toLowerCase()] || "truetype";
  const num = (v, def, min, max) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? n : def; };
  config.addFilter("designCss", (d = {}) => {
    const accent = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(d.accent || "").trim()) ? d.accent.trim() : "#e81717";
    let faces = "";
    const family = (which, key, file) => {
      if (d[key] === "custom" && d[file]) {
        faces += `@font-face { font-family: "Custom ${which}"; src: url("${d[file]}") format("${fontFormat(d[file])}"); font-display: swap; }\n`;
        return `"Custom ${which}", system-ui, sans-serif`;
      }
      return FONTS[d[key]] || (which === "Title" ? FONTS.vcr : FONTS.satoshi);
    };
    const cols = num(d.card_columns, 4, 1, 8);
    const gcols = num(d.gallery_columns, 3, 1, 6);
    const shape = ["4 / 3", "1 / 1", "3 / 4", "16 / 9", "auto"].includes(d.card_shape) ? d.card_shape : "4 / 3";
    const vars = {
      "--red": accent,
      "--mono": family("Title", "title_font", "title_font_file"),
      "--sans": family("Text", "text_font", "text_font_file"),
      "--text-weight": ["300", "400", "500", "700"].includes(String(d.text_weight)) ? d.text_weight : "500",
      "--text": `${num(d.text_size, 10, 7, 20)}pt`,
      "--title-size": `${num(d.page_title_size, 40, 16, 140)}px`,
      "--intro-size": `${num(d.intro_size, 17, 10, 60)}px`,
      "--card-title-size": `${num(d.card_title_size, 17, 10, 40)}px`,
      "--menu-size": `${num(d.menu_size, 20, 12, 36)}px`,
      "--home-word-size": `${num(d.home_word_size, 24, 10, 60)}px`,
      "--ticker-size": `${num(d.ticker_size, 11, 8, 30)}px`,
      "--radius": `${num(d.image_corners, 14, 0, 60)}px`,
      "--card-ratio": shape,
      "--cols": cols, "--cols-tablet": Math.min(cols, 3), "--cols-phone": ["1", "2"].includes(String(d.phone_columns)) ? d.phone_columns : 2,
      "--gallery-cols": gcols, "--gallery-cols-phone": Math.min(gcols, 2),
    };
    // ---------- Cursor (Design do site → Cursor)
    const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    const smiley = (fill, mouth) => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="16" cy="16" r="13.5" fill="${fill}" stroke="#000" stroke-width="2"/><ellipse cx="11.5" cy="12.5" rx="1.8" ry="2.6"/><ellipse cx="20.5" cy="12.5" rx="1.8" ry="2.6"/>${mouth}</svg>`;
    const smile = `<path d="M9.5 18.5q6.5 6.5 13 0" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round"/>`;
    const grin = `<path d="M9 17.5h14q-1 7-7 7t-7-7z" fill="#000"/>`;
    let cursorCss = "";
    if (d.cursor === "smiley") {
      cursorCss = `html, body { cursor: ${svgUrl(smiley("#ffe14d", smile))} 16 16, auto; }
a, button, [role="button"], label, summary, .card, .gallery-item, .shop-details summary, .project-cover img, .duck { cursor: ${svgUrl(smiley(accent, grin))} 16 16, pointer; }`;
    } else if (d.cursor === "emoji" && d.cursor_emoji) {
      const e = String(d.cursor_emoji).replace(/[<>&"]/g, "").trim();
      const emo = (size) => `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><text x="16" y="${size + 2}" font-size="${size}" text-anchor="middle">${e}</text></svg>`;
      cursorCss = `html, body { cursor: ${svgUrl(emo(24))} 16 16, auto; }
a, button, [role="button"], label, summary, .card, .gallery-item, .shop-details summary, .project-cover img, .duck { cursor: ${svgUrl(emo(28))} 16 16, pointer; }`;
    } else if (d.cursor === "image" && d.cursor_image) {
      // Own drawings (like the ones from Cargo): one for the page, another (optional) over links. Hotspot = top-left corner, as on Cargo.
      cursorCss = `html, body { cursor: url("${d.cursor_image}"), auto; }
a, button, [role="button"], label, summary, .card, .gallery-item, .shop-details summary, .project-cover img, .duck { cursor: url("${d.cursor_image_link || d.cursor_image}"), pointer; }`;
    }
    return `${faces}:root { ${Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join(" ")} }\n${cursorCss}`;
  });
  config.addFilter("designClasses", (d = {}) => [
    d.card_tilt === false ? "no-tilt" : "",
    d.red_hover === false ? "no-red-hover" : "",
    d.protect_images === false ? "" : "protect-images",
    d.card_shape === "auto" ? "cards-natural" : "",
    `gallery-${["masonry", "grid", "stack"].includes(d.gallery_layout) ? d.gallery_layout : "masonry"}`,
  ].filter(Boolean).join(" "));
  config.addFilter("absolute", (path, base) => new URL(path, base).href);

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    templateFormats: ["njk", "md"],
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
  };
}
