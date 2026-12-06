(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const root = document.documentElement;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const calm = () => reduced || root.classList.contains("calm");

  // ---------- Remember language choice (used by the / redirect)
  $$("[data-lang-switch]").forEach((a) => a.addEventListener("click", () => localStorage.setItem("lang", a.dataset.langSwitch)));
  localStorage.setItem("lang", root.lang.startsWith("pt") ? "pt" : "en");

  // ---------- Phone menu: the "Menu" button opens/closes the navigation
  const menuBtn = $(".menu-toggle"), header = $(".site-header");
  if (menuBtn) {
    const set = (open) => { header.classList.toggle("menu-open", open); menuBtn.setAttribute("aria-expanded", String(open)); };
    menuBtn.addEventListener("click", () => set(!header.classList.contains("menu-open")));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
    $$(".main-nav a").forEach((a) => a.addEventListener("click", () => set(false)));
  }

  // ---------- Image protection: block right-click "Save image" and dragging when turned on in the editor
  if (root.classList.contains("protect-images")) {
    const isImg = (e) => e.target.closest("img, .card-media, .gallery-item, .lightbox");
    document.addEventListener("contextmenu", (e) => { if (isImg(e)) e.preventDefault(); });
    document.addEventListener("dragstart", (e) => { if (isImg(e)) e.preventDefault(); });
  }

  // ---------- Homepage list: hovering a project shows its picture in place of the main photo
  const photo = $(".landing-photo");
  if (photo && $(".landing-list")) {
    const original = photo.src;
    $$(".landing-list a[data-preview]").forEach((a) => {
      const show = () => { if (a.dataset.preview) { new Image().src = a.dataset.preview; photo.src = a.dataset.preview; } };
      a.addEventListener("mouseenter", show); a.addEventListener("focus", show);
    });
    $(".landing-list").addEventListener("mouseleave", () => (photo.src = original));
    $(".landing-list").addEventListener("focusout", (e) => { if (!e.currentTarget.contains(e.relatedTarget)) photo.src = original; });
  }

  // ---------- Shop: grid/list toggle (remembered) and photo slideshows
  const shop = $(".shop-grid");
  if (shop) {
    let sview = localStorage.getItem("shopView") || "grid";
    const setView = (v) => { sview = v; shop.dataset.shopView = v; localStorage.setItem("shopView", v); $$(".shop-toolbar [data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === v))); };
    $$(".shop-toolbar [data-view]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
    setView(sview);
  }
  $$(".slides-wrap").forEach((wrap) => {
    const track = $(".slides", wrap), dots = $$(".slide-dots span", wrap);
    const go = (dir) => {
      const w = track.clientWidth, max = track.scrollWidth - w;
      let x = Math.round(track.scrollLeft / w) * w + dir * w;
      if (x > max + 2) x = 0; if (x < 0) x = max; // loop around
      track.scrollTo({ left: x, behavior: calm() ? "auto" : "smooth" });
    };
    $(".prev", wrap)?.addEventListener("click", () => go(-1));
    $(".next", wrap)?.addEventListener("click", () => go(1));
    track.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") { e.preventDefault(); go(1); } if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } });
    track.addEventListener("scroll", () => { const i = Math.round(track.scrollLeft / track.clientWidth); dots.forEach((d, j) => d.classList.toggle("on", j === i)); }, { passive: true });
  });

  // ---------- Calm mode
  const calmBtn = $("[data-calm]");
  if (calmBtn) {
    calmBtn.setAttribute("aria-pressed", String(root.classList.contains("calm")));
    calmBtn.addEventListener("click", () => {
      const on = !root.classList.contains("calm");
      root.classList.toggle("calm", on);
      localStorage.setItem("calm", on ? "1" : "0");
      calmBtn.setAttribute("aria-pressed", String(on));
    });
  }

  // ---------- Cards: a little random tilt (the red-on-hover effect is pure CSS)
  $$(".card-media").forEach((fig) => {
    fig.style.setProperty("--tilt", `${(Math.random() * 3 - 1.5).toFixed(2)}deg`);
  });

  // ---------- Filters (area chips + collabs toggle), kept in the URL
  const work = $(".work");
  const chips = $$(".chip[data-area]");
  const collabBtn = $("[data-collab-toggle]");
  const empty = $(".empty");
  const params = new URLSearchParams(location.search);
  let area = params.get("area") || "all";
  let collabOnly = params.get("collab") === "1";
  let view = params.get("view") || localStorage.getItem("view") || "grid";

  function apply(push) {
    if (!work) return;
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.area === area)));
    collabBtn?.setAttribute("aria-pressed", String(collabOnly));
    let shown = 0;
    $$(".card", work).forEach((card) => {
      const ok = (area === "all" || card.dataset.areas.split(" ").includes(area)) && (!collabOnly || card.dataset.collab === "yes");
      card.hidden = !ok;
      if (ok) shown++;
    });
    // Hide years in the side menu that have nothing left after filtering.
    const visibleYears = new Set($$(".card:not([hidden])", work).map((c) => c.dataset.year));
    $$("[data-year-link]", work).forEach((l) => (l.parentElement.hidden = !visibleYears.has(l.dataset.yearLink)));
    requestAnimationFrame(() => window.dispatchEvent(new Event("scroll")));
    if (empty) empty.hidden = shown > 0;
    work.dataset.viewTarget = view;
    $$(".toolbar [data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === view)));
    if (push) {
      const p = new URLSearchParams();
      if (area !== "all") p.set("area", area);
      if (collabOnly) p.set("collab", "1");
      if (view !== "grid") p.set("view", view);
      history.replaceState(null, "", `${location.pathname}${p.toString() ? "?" + p : ""}${location.hash}`);
    }
  }
  const bounce = (el) => { if (calm()) return; el.classList.remove("bounce"); void el.offsetWidth; el.classList.add("bounce"); };
  chips.forEach((c) => c.addEventListener("click", () => { area = c.dataset.area; bounce(c); apply(true); }));
  collabBtn?.addEventListener("click", () => { collabOnly = !collabOnly; bounce(collabBtn); apply(true); });
  $$(".toolbar [data-view]").forEach((b) => b.addEventListener("click", () => { view = b.dataset.view; localStorage.setItem("view", view); apply(true); }));
  apply(false);

  // ---------- Year menu: jumps to the first visible project of that year, and highlights the year being read
  const yearLinks = $$("[data-year-link]");
  if (yearLinks.length) {
    // A year can share a row with the year before it, so after a jump the chosen year stays highlighted
    // until the visitor scrolls on their own.
    let chosen = null, chosenAt = 0;
    const choose = (y) => { chosen = y; chosenAt = Date.now(); yearLinks.forEach((l) => l.classList.toggle("active", l.dataset.yearLink === y)); };
    yearLinks.forEach((l) => l.addEventListener("click", (e) => {
      const first = $(`.card[data-year="${l.dataset.yearLink}"]:not([hidden])`, work);
      if (!first) return;
      e.preventDefault();
      choose(l.dataset.yearLink);
      first.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", `${location.pathname}${location.search}#y${l.dataset.yearLink}`);
    }));
    if (/^#y\d{4}$/.test(location.hash)) choose(location.hash.slice(2));
    ["wheel", "touchmove", "keydown"].forEach((ev) => window.addEventListener(ev, () => { if (Date.now() - chosenAt > 300) chosen = null; }, { passive: true }));
    let ticking = false;
    const highlight = () => {
      ticking = false;
      if (chosen) return;
      const line = innerHeight * 0.35;
      const cards = $$(".card:not([hidden])", work);
      const current = cards.find((c) => c.getBoundingClientRect().bottom > line) || cards[cards.length - 1];
      const y = current?.dataset.year;
      yearLinks.forEach((l) => l.classList.toggle("active", l.dataset.yearLink === y));
    };
    window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(highlight); } }, { passive: true });
    highlight();
  }

  // ---------- Lightbox for project images
  const lb = $(".lightbox");
  if (lb) {
    const items = $$("[data-zoom-src]");
    const srcs = items.map((b) => b.dataset.zoomSrc);
    const img = $("img", lb);
    let idx = 0;
    const show = (i) => { idx = (i + srcs.length) % srcs.length; img.src = srcs[idx]; };
    items.forEach((b, i) => b.addEventListener("click", () => { show(i); lb.showModal(); }));
    $("[data-zoom]")?.addEventListener("click", () => { if (srcs.length) { show(0); lb.showModal(); } });
    $(".lb-close", lb).addEventListener("click", () => lb.close());
    $(".lb-prev", lb).addEventListener("click", () => show(idx - 1));
    $(".lb-next", lb).addEventListener("click", () => show(idx + 1));
    lb.addEventListener("click", (e) => { if (e.target === lb) lb.close(); });
    lb.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") show(idx - 1); if (e.key === "ArrowRight") show(idx + 1); });
    if (srcs.length < 2) $$(".lb-prev, .lb-next", lb).forEach((b) => (b.hidden = true));
  }

  // ---------- Cards with a GIF play it straight away (no hover or click needed)
  $$(".card-media[data-hover]").forEach((fig) => {
    const img = $("img", fig);
    const gif = fig.dataset.hover;
    const play = () => { if (!calm()) img.src = gif; };
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((es, io) => es.forEach((e) => { if (e.isIntersecting) { play(); io.disconnect(); } }), { rootMargin: "200px" }).observe(fig);
    } else play();
  });

  // ---------- The duck walks by now and then (click it for a quack)
  const duck = $(".duck");
  if (duck) {
    const walk = () => {
      if (calm()) return;
      duck.classList.remove("walk"); void duck.offsetWidth; duck.classList.add("walk");
    };
    duck.addEventListener("animationend", (e) => { if (e.animationName === "walk") duck.classList.remove("walk"); });
    duck.addEventListener("click", () => {
      duck.textContent = "💬"; setTimeout(() => (duck.textContent = "🦆"), 700);
    });
    setTimeout(walk, 6000);
    setInterval(walk, 45000);
    $(".logo-duck")?.addEventListener("mouseenter", walk);
  }
})();
