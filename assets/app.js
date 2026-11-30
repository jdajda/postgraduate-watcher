/* Przewodnik po studiach podyplomowych WI AGH. */
(function () {
  "use strict";
  const O = window.OFFER, K = window.KNOWLEDGE;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n, d = 0) => Number(n).toLocaleString("pl-PL", { maximumFractionDigits: d, minimumFractionDigits: d, useGrouping: "always" });
  const zl = (n) => (n == null ? "—" : fmt(n) + " zł");
  const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
  const DOM = Object.fromEntries(K.DOMAINS.map((d) => [d.id, d]));
  const COMP = Object.fromEntries(K.COMPETENCIES.map((c) => [c.id, c]));
  const ROLE = Object.fromEntries(K.ROLES.map((r) => [r.id, r]));
  const dcol = (id) => `var(--d-${id})`;
  const LECTURE = ["Wykład"];
  const FULL_HOURS = 16; // tyle godzin uznajemy za „pełne pokrycie” kompetencji

  /* ================= MODEL ================= */
  const pathLabel = (g) => {
    if (!g) return null;
    let s = g.replace(/^ŚCIEŻKA/, "Ścieżka").replace(/\s*\(Business Intelligence.*\)$/, "").replace(/\s*\(Hana\) ERP/, "");
    return s;
  };
  function tagSubject(name) {
    const n = name.toLowerCase();
    const cs = K.COMPETENCIES.filter((c) => c.rx.test(n)).map((c) => c.id);
    return cs.length ? cs : ["dom.thesis"];
  }
  const canonicalMode = (mode) => ({ "on-line": "online", hybrydowe: "hybrydowy" }[mode] || mode);
  const programs = O.programs.map((p) => {
    const prof = K.PROFILES[p.familyId || p.id] || { area: "Inne", level: "start", tech: 2, audience: [], pitch: "" };
    const sems = p.semesters.map((s, i) => {
      const season = /zimowy/.test(s.caption) ? "zimowy" : "letni";
      const ay = (s.caption.match(/\d{4}\/\d{4}/) || [""])[0];
      return {
        idx: i + 1, season, ay,
        subjects: s.subjects.map((r) => {
          const comps = tagSubject(r.name);
          const hours = sum(Object.values(r.hours));
          return { ...r, sem: i + 1, total: hours, comps, domain: COMP[comps[0]].domain, path: pathLabel(r.group) };
        }),
      };
    });
    const all = sems.flatMap((s) => s.subjects);
    const paths = [...new Set(all.map((s) => s.path).filter(Boolean))];
    const offers = p.offers;
    const prices = offers.map((o) => o.price).filter((x) => x != null);
    const modes = [...new Set(offers.map((o) => canonicalMode(o.mode)).filter(Boolean))];
    const sec = offers[0]?.sections || {};
    const prog = { ...p, prof, sems, all, paths, prices, modes, sec, minPrice: Math.min(...prices), maxPrice: Math.max(...prices) };
    prog.variants = (paths.length ? paths : [null]).map((v) => buildVariant(prog, v));
    prog.union = buildVariant(prog, "__all__");
    prog.main = prog.variants[0];
    return prog;
  });
  const PROG = Object.fromEntries(programs.map((p) => [p.id, p]));
  const dataSciencePair = "#/porownaj/ads,ads-hybrydowe";

  function buildVariant(p, path) {
    const subs = p.all.filter((s) => path === "__all__" || !s.path || s.path === path);
    const comp = {}, dom = {};
    for (const s of subs) {
      const share = s.total / s.comps.length;
      for (const c of s.comps) { comp[c] = (comp[c] || 0) + share; dom[COMP[c].domain] = (dom[COMP[c].domain] || 0) + share; }
    }
    const hours = sum(subs, (s) => s.total);
    const lect = sum(subs, (s) => sum(LECTURE, (k) => s.hours[k] || 0));
    const semH = p.sems.map((sem) => sum(subs.filter((s) => s.sem === sem.idx), (s) => s.total));
    return {
      path, subs, comp, dom, hours, lect, prac: hours - lect, remote: sum(subs, (s) => s.remote),
      ects: sum(subs, (s) => s.ects), n: subs.length, semH,
    };
  }
  const cov = (v, c) => Math.min(1, (v.comp[c] || 0) / FULL_HOURS);

  function roleScore(role, v) {
    const need = role.need.map((c) => cov(v, c)), nice = role.nice.map((c) => cov(v, c));
    return Math.round((100 * (2 * sum(need) + sum(nice))) / (2 * need.length + nice.length || 1));
  }
  function rankForRole(role) {
    return programs.map((p) => {
      const scored = p.variants.map((v) => ({ v, s: roleScore(role, v) })).sort((a, b) => b.s - a.s);
      return { p, v: scored[0].v, score: scored[0].s };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  }
  function rolesForProgram(p) {
    return K.ROLES.map((r) => {
      const best = p.variants.map((v) => ({ v, s: roleScore(r, v) })).sort((a, b) => b.s - a.s)[0];
      return { r, ...best };
    }).sort((a, b) => b.s - a.s);
  }
  function cosine(a, b) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    let d = 0, na = 0, nb = 0;
    for (const k of keys) { const x = a[k] || 0, y = b[k] || 0; d += x * y; na += x * x; nb += y * y; }
    return na && nb ? d / Math.sqrt(na * nb) : 0;
  }
  function related(p) {
    return programs.filter((q) => q !== p).map((q) => {
      const shared = Object.keys(p.union.comp).filter((c) => q.union.comp[c] >= 4 && p.union.comp[c] >= 4 && c !== "dom.thesis");
      return { q, sim: cosine(p.union.comp, q.union.comp), shared };
    }).sort((a, b) => b.sim - a.sim);
  }
  // kursy: kompetencje z nazwy (słownik czatu + reguły przedmiotów)
  const courses = O.courses.map((c) => {
    const n = " " + c.name.toLowerCase() + " ";
    const comps = new Set(K.COMPETENCIES.filter((x) => x.rx.test(n)).map((x) => x.id));
    for (const s of K.SYNONYMS) if (s.k.some((k) => n.includes(k))) s.comp.forEach((x) => comps.add(x));
    comps.delete("dom.thesis");
    return { ...c, comps: [...comps] };
  });
  function relatedCourses(p) {
    return courses.map((c) => ({ c, s: sum(c.comps, (x) => p.union.comp[x] || 0) }))
      .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 6);
  }
  const allSubjects = programs.flatMap((p) => p.all.map((s) => ({ ...s, pid: p.id })));
  const compPrograms = (cid) => programs.map((p) => ({ p, h: Math.round(p.union.comp[cid] || 0), subs: p.all.filter((s) => s.comps.includes(cid)) }))
    .filter((x) => x.h > 0).sort((a, b) => b.h - a.h);

  /* ================= UI POMOCNICZE ================= */
  const tip = $("#tip");
  document.addEventListener("mousemove", (e) => {
    const t = e.target.closest("[data-tip]");
    if (!t) { tip.classList.remove("on"); return; }
    tip.innerHTML = t.getAttribute("data-tip");
    tip.classList.add("on");
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + "px";
    tip.style.top = (e.clientY + h + 24 > window.innerHeight ? e.clientY - h - 12 : e.clientY + 16) + "px";
  });
  const domainBar = (v) => {
    const tot = sum(Object.values(v.dom)) || 1;
    return `<div class="dbar" role="img" aria-label="Rozkład godzin wg obszarów">${K.DOMAINS.filter((d) => v.dom[d.id]).map((d) =>
      `<span style="width:${(100 * v.dom[d.id]) / tot}%;background:${dcol(d.id)}" data-tip="<b>${esc(d.name)}</b>${fmt(v.dom[d.id])} h (${fmt((100 * v.dom[d.id]) / tot)}%)"></span>`).join("")}</div>`;
  };
  const domainLegend = () => `<div class="legend">${K.DOMAINS.map((d) => `<span><i class="dot" style="background:${dcol(d.id)}"></i>${esc(d.short)}</span>`).join("")}</div>`;
  const levelBadge = (l) => `<span class="badge ${l === "zaawansowany" ? "accent" : "outline"}">${l === "start" ? "od podstaw" : l === "średni" ? "średni próg" : "zaawansowany"}</span>`;
  const progLink = (p, label) => `<a href="#/kierunek/${p.id}">${esc(label || p.name)}</a>`;
  function offerLabel(p, o) {
    const path = p.offers.length > 1 && o.name?.match(/ścieżka\s+(.+)$/i);
    return path ? path[1] : modesPL[canonicalMode(o.mode)] || o.mode || o.name;
  }
  const modeTxt = (p) => p.modes.map(m => modesPL[m] || m).join(" / ") || "—";
  const priceTxt = (p) => (p.minPrice === p.maxPrice ? zl(p.minPrice) : `${zl(p.minPrice)} – ${zl(p.maxPrice)}`);
  const seq = (t) => `var(--seq-${Math.max(0, Math.min(5, Math.ceil(t * 5)))})`;
  const seqText = (t) => (t > 0.55 ? "#fff" : "var(--text)");

  /* ---------- drzewo SVG (układ poziomy, zwijane węzły) ---------- */
  const treeState = {};
  function svgTree(key, root, opts = {}) {
    if (!treeState[key]) {
      treeState[key] = new Set(opts.collapsed || []);
      if (opts.collapseDepth != null) (function mark(n, d, id) { if (!n.children || !n.children.length) return; if (d >= opts.collapseDepth) treeState[key].add(id); n.children.forEach((c, i) => mark(c, d + 1, id + "." + i)); })(root, 0, "r");
    }
    const collapsed = treeState[key];
    const colW = opts.colW || 230, rowH = opts.rowH || 26, padL = 14, padT = 16;
    let leaf = 0, maxDepth = 0;
    const nodes = [], edges = [];
    (function walk(n, depth, id, parent) {
      n._id = id; n._d = depth; maxDepth = Math.max(maxDepth, depth);
      const kids = n.children && n.children.length && !collapsed.has(id) ? n.children : [];
      if (!kids.length) { n._y = leaf++ * rowH; }
      else { kids.forEach((c, i) => walk(c, depth + 1, id + "." + i, n)); n._y = (kids[0]._y + kids[kids.length - 1]._y) / 2; }
      nodes.push(n);
      if (parent) edges.push([parent, n]);
    })(root, 0, "r", null);
    const W = padL + (maxDepth + 1) * colW + 60, H = padT * 2 + Math.max(1, leaf) * rowH;
    const X = (n) => padL + n._d * colW + 8, Y = (n) => padT + n._y + rowH / 2;
    const maxChars = Math.floor(colW / 7.2) - 2;
    const cut = (s, sub) => { const m = maxChars - (sub ? sub.length + 1 : 0); return s.length > m ? s.slice(0, m - 1) + "…" : s; };
    const svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opts.label || "Drzewo")}">
      ${edges.map(([a, b]) => { const x1 = X(a), y1 = Y(a), x2 = X(b), y2 = Y(b), mx = (x1 + x2) / 2;
        return `<path class="edge ${b.hl ? "hl" : ""}" d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`; }).join("")}
      ${nodes.map((n) => { const has = n.children && n.children.length, isC = collapsed.has(n._id);
        const r = n.r || (has ? 6 : 4.5);
        return `<g class="node" data-tree="${key}" data-node="${n._id}" data-kids="${has ? 1 : 0}" ${n.href ? `data-href="${n.href}"` : ""} ${n.tip ? `data-tip="${esc(n.tip)}"` : ""}>
          <circle cx="${X(n)}" cy="${Y(n)}" r="${r}" fill="${n.color || "var(--brand)"}" ${isC ? 'stroke="var(--accent)" stroke-width="3"' : ""}/>
          <text class="lbl" x="${X(n) + r + 6}" y="${Y(n) + 4}" font-size="${n._d === 0 ? 14 : 12.5}" font-weight="${n._d === 0 || n.hl ? 600 : 400}">${esc(cut(n.label, n.sub))}${n.sub ? `<tspan class="sub" dx="5">${esc(n.sub)}</tspan>` : ""}${isC ? `<tspan class="sub" dx="4">▸ ${n.children.length}</tspan>` : ""}</text>
        </g>`; }).join("")}
    </svg>`;
    return `<div class="tree-box" data-treebox="${key}">${svg}</div>`;
  }
  const treeRenderers = {};
  document.addEventListener("click", (e) => {
    const g = e.target.closest("g.node[data-tree]");
    if (!g) return;
    const kids = g.dataset.kids === "1";
    // liść z linkiem albo Ctrl/Cmd+klik -> nawigacja; węzeł z dziećmi -> zwiń/rozwiń
    if (g.dataset.href && (!kids || e.metaKey || e.ctrlKey)) { location.hash = "#" + g.dataset.href; return; }
    if (!kids) return;
    const key = g.dataset.tree, id = g.dataset.node, set = treeState[key];
    set.has(id) ? set.delete(id) : set.add(id);
    treeRenderers[key] && treeRenderers[key]();
  });

  /* ================= WIDOKI ================= */
  const view = $("#view"), hero = $("#hero");
  const state = { q: "", area: "all", level: "all", mode: "all", maxPrice: 12000, sort: "name", path: {}, compSel: null, compProg: programs[0].id, heatDom: "all", roleSel: "po", guide: [], roleQ: "" };

  function setHero(title, text, kpis) {
    hero.innerHTML = `<section class="hero"><div class="wrap"><h1>${title}</h1><p>${text}</p>${kpis ? `<div class="kpis">${kpis.map(([v, l]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join("")}</div>` : ""}</div></section>`;
  }

  /* ---------- KATALOG ---------- */
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
  const areaStyles = {
    Dane: ["data", "database"], AI: ["ai", "cpu"], Produkt: ["product", "blocks"],
    Oprogramowanie: ["software", "code-xml"], Biznes: ["business", "briefcase-business"],
    Infrastruktura: ["infra", "cloud"], Bezpieczeństwo: ["security", "shield-check"]
  };
  const levels = { start: "Od podstaw", "średni": "Średniozaawansowany", zaawansowany: "Zaawansowany" };
  const modesPL = { online: "Online", hybrydowy: "Hybrydowo", stacjonarny: "Stacjonarnie" };
  const collator = new Intl.Collator("pl", { sensitivity: "base" });
  const fold = (s) => s.toLocaleLowerCase("pl").replaceAll("ł", "l").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const allPrices = programs.flatMap((p) => p.prices);
  const priceFloor = Math.floor(Math.min(...allPrices) / 100) * 100;
  const priceCeiling = Math.ceil(Math.max(...allPrices) / 100) * 100;
  let filtersOpen = false;
  let catalogOrigin = null;
  let differencesOnly = false;
  state.maxPrice = priceCeiling;

  function variantRange(p, metric, unit = "") {
    const values = p.variants.map(metric).filter(Number.isFinite);
    if (!values.length) return "—";
    const low = Math.min(...values), high = Math.max(...values);
    return (low === high ? fmt(low) : fmt(low) + "–" + fmt(high)) + unit;
  }

  function viewCatalog() {
    hero.innerHTML = `<section class="catalog-hero wrap">
      <div class="banner">
        <div class="banner-photo" aria-hidden="true"><img src="assets/campus.webp" alt="" fetchpriority="high"></div>
        <div class="banner-copy">
          <p class="eyebrow"><span></span>Wydział Informatyki AGH</p>
          <h1>Przewodnik po studiach <em>podyplomowych</em></h1>
          <p class="intro">Poznaj kierunki, sprawdź programy zajęć i wybierz studia dopasowane do Twoich planów zawodowych.</p>
          <div class="hero-actions"><button id="browse" type="button">Zobacz kierunki ${icon("arrow-right")}</button>
            <a href="#/przewodnik">${icon("compass")} Pomóż mi wybrać</a></div>
        </div>
      </div></section>`;
    const areas = [...new Set(programs.map((p) => p.prof.area))].sort(collator.compare);
    const modes = [...new Set(programs.flatMap((p) => p.modes))].sort(collator.compare);
    view.innerHTML = `<section class="catalog" aria-labelledby="catalog-heading">
      <div class="catalog-heading-row"><h2 id="catalog-heading" tabindex="-1">Katalog kierunków <span id="total" class="count"></span></h2>
        <div class="catalog-actions"><a id="compareResults" class="compare-link" href="#/porownaj">${icon("layers")} Porównaj kierunki</a>
        <label class="sort-label">${icon("arrow-down-wide-narrow")} <span>Sortuj</span>
          <select id="fs" aria-label="Sortowanie kierunków">
            <option value="name">Alfabetycznie</option><option value="price">Najniższa cena</option>
            <option value="hours">Najwięcej godzin</option><option value="pph">Najniższa cena za godzinę</option>
            <option value="prac">Najwięcej praktyki</option></select>${icon("chevron-down")}
        </label></div>
      </div>
      <div class="catalog-tools">
        <label class="search-box">${icon("search")}<input type="search" id="fq" aria-label="Szukaj kierunku, przedmiotu lub technologii" placeholder="Szukaj kierunku, przedmiotu lub technologii…" value="${esc(state.q)}"></label>
        <label class="area-select">${icon("layers")}<select id="fa" aria-label="Obszar studiów"><option value="all">Wszystkie obszary</option>${areas.map((a) => `<option>${esc(a)}</option>`).join("")}</select>${icon("chevron-down")}</label>
        <button class="filter-toggle" id="toggleFilters" aria-expanded="${filtersOpen}" aria-controls="advancedFilters">${icon("sliders-horizontal")} Filtry <span id="activeCount"></span></button>
      </div>
      <div class="advanced-filters" id="advancedFilters" ${filtersOpen ? "" : "hidden"}>
        <label>Poziom wejścia<select id="fl"><option value="all">Dowolny poziom</option>${Object.entries(levels).map(([k,v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
        <label>Tryb zajęć<select id="fm"><option value="all">Dowolny tryb</option>${modes.map((m) => `<option value="${esc(m)}">${esc(modesPL[m] || m)}</option>`).join("")}</select></label>
        <label class="price-range"><span>Cena do <output id="fpv" for="fp">${zl(state.maxPrice)}</output></span><input type="range" id="fp" min="${priceFloor}" max="${priceCeiling}" step="100" value="${state.maxPrice}"></label>
      </div>
      <div id="filterSummary" hidden><span id="applied"></span> <button type="button" id="clearFilters">Wyczyść filtry</button></div>
      <p class="sr-only" role="status" id="catalogStatus"></p>
      <div class="course-grid" id="cards"></div>
    </section>`;
    $("#browse").onclick = () => { $("#catalog-heading").focus({preventScroll:true}); $("#catalog-heading").scrollIntoView({block:"start", behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"}); };
    $("#fq").oninput = (e) => { state.q = e.target.value; resetPage(); };
    [["fa", "area"], ["fl", "level"], ["fm", "mode"], ["fs", "sort"]].forEach(([id, key]) => {
      const control = $("#" + id);
      control.value = state[key];
      control.onchange = () => { state[key] = control.value; resetPage(); };
    });
    $("#fp").oninput = (e) => { state.maxPrice = Number(e.target.value); $("#fpv").textContent = zl(state.maxPrice); resetPage(); };
    $("#toggleFilters").onclick = () => {
      filtersOpen = !filtersOpen;
      $("#advancedFilters").hidden = !filtersOpen;
      $("#toggleFilters").setAttribute("aria-expanded", filtersOpen);
    };
    function resetPage() { draw(); }
    function clearFilters() {
      Object.assign(state, { q:"", area:"all", mode:"all", level:"all", maxPrice:priceCeiling });
      viewCatalog();
      $("#fq").focus();
    }
    $("#clearFilters").onclick = clearFilters;
    $(".catalog").addEventListener("click", (event) => {
      const link = event.target.closest("a[href]");
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      catalogOrigin = { href: link.getAttribute("href"), y: window.scrollY };
    });
    $("#applied").onclick = (event) => {
      const chip = event.target.closest("[data-remove]");
      if (!chip) return;
      const controls = { q: ["fq", ""], area: ["fa", "all"], level: ["fl", "all"], mode: ["fm", "all"], maxPrice: ["fp", priceCeiling] };
      const key = chip.dataset.remove, [id, value] = controls[key];
      state[key] = value;
      $("#" + id).value = value;
      if (key === "maxPrice") $("#fpv").textContent = zl(value);
      resetPage();
      ($("#applied button") || $("#fq")).focus({preventScroll:true});
    };
    function draw() {
      const q = fold(state.q.trim());
      const words = q.split(/\s+/).filter(Boolean);
      const matches = [];
      for (const p of programs) {
        if (state.area !== "all" && p.prof.area !== state.area) continue;
        if (state.level !== "all" && p.prof.level !== state.level) continue;
        const available = p.offers.filter((o) => (state.mode === "all" || canonicalMode(o.mode) === state.mode) &&
          (o.price == null ? state.maxPrice === priceCeiling : o.price <= state.maxPrice));
        if (!available.length) continue;
        const prices = available.map((o) => o.price).filter((price) => price != null);
        const modes = [...new Set(available.map((o) => canonicalMode(o.mode)).filter(Boolean))];
        const searchable = fold([p.name, p.prof.pitch, p.prof.area, levels[p.prof.level],
          ...modes, ...modes.map(m => modesPL[m]), ...p.all.map(s => s.name)].join(" "));
        if (!words.every(word => searchable.includes(word))) continue;
        const hits = q ? p.all.filter(s => words.some(word => fold(s.name).includes(word))).map(s => s.name) : [];
        matches.push({p, hits, min:prices.length ? Math.min(...prices) : null, max:prices.length ? Math.max(...prices) : null, modes});
      }
      const sortKeys = {price: (r) => r.min ?? Infinity, hours: (r) => -r.p.main.hours,
        pph: (r) => (r.min ?? Infinity) / (r.p.main.hours || 1), prac: (r) => -r.p.main.prac / (r.p.main.hours || 1)};
      const sortKey = sortKeys[state.sort];
      matches.sort((a,b) => (sortKey && sortKey(a) - sortKey(b)) || collator.compare(a.p.name, b.p.name));
      $("#total").textContent = matches.length;
      $("#catalogStatus").textContent = "Liczba znalezionych ofert: " + matches.length;
      const advanced = [["level", levels[state.level]], ["mode", modesPL[state.mode]], ["maxPrice", state.maxPrice < priceCeiling && "do " + zl(state.maxPrice)]].filter(([,label]) => label);
      const applied = [["q", state.q.trim() && "„" + state.q.trim() + "”"], ["area", state.area !== "all" && state.area], ...advanced].filter(([,label]) => label);
      $("#activeCount").textContent = advanced.length || "";
      $("#filterSummary").hidden = !applied.length;
      $("#applied").innerHTML = applied.map(([key,label]) => `<button type="button" data-remove="${key}" aria-label="Usuń filtr: ${esc(label)}">${esc(label)} ${icon("x")}</button>`).join("");
      $("#compareResults").hidden = !matches.length;
      $("#compareResults").href = "#/porownaj/" + matches.slice(0,2).map(({p}) => p.id).join(",");
      $("#cards").innerHTML = matches.map(courseCard).join("") || `<div class="no-results">${icon("search-x")}<h3>Brak pasujących kierunków</h3><p>Zmień wyszukiwaną frazę lub usuń część filtrów.</p><button class="btn ghost" id="resetEmpty">Pokaż wszystkie kierunki</button></div>`;
      if (!matches.length) $("#resetEmpty").onclick = clearFilters;
    }
    function courseCard({p, hits, min, max, modes}) {
      const [tone, glyph] = areaStyles[p.prof.area] || ["data","book-open"];
      const modesText = modes.map((m) => modesPL[m] || m).join(" / ");
      const hoursText = variantRange(p, v => v.hours);
      return `<article class="course tone-${tone}">
        <div class="course-top"><span class="course-area"><span class="area-icon">${icon(glyph)}</span>${esc(p.prof.area)}</span>
          <span class="course-level">${esc(levels[p.prof.level] || p.prof.level)}</span></div>
        <h3><a href="#/kierunek/${esc(p.id)}">${esc(p.name)}</a></h3>
        <p class="course-pitch">${esc(p.prof.pitch)}</p>
        ${hits.length ? `<p class="course-hit">W programie: ${esc(hits[0])}</p>` : ""}
        <div class="course-meta">${p.familyId === "ads" ? `<span>${icon("map-pin")}${p.modes.includes("online") ? "Bez dojazdów" : "Laboratoria na AGH"}</span>` : modesText ? `<span>${icon("monitor")}${esc(modesText)}</span>` : ""}<span>${icon("clock-3")}${hoursText} godz.</span></div>
        <div class="course-bottom"><span class="price">${min !== max ? '<small>od</small> ' : ""}${zl(min)}</span><span class="open-course" aria-hidden="true">${icon("arrow-up-right")}</span></div>
      </article>`;
    }
    draw();
  }

  function viewComparison(pair = "") {
    const ids = pair.split(",").slice(0, 2);
    const selected = [PROG[ids[0]], ids[1] !== ids[0] && PROG[ids[1]]].map(p => programs.includes(p) ? p : null);
    const ordered = [...programs].sort((a, b) => collator.compare(a.name, b.name));
    const bothDataScience = selected.every(p => p?.familyId === "ads");
    const labels = ["Pierwszy kierunek", "Drugi kierunek"];
    const picker = (p, i) => `<th scope="col"><label class="compare-picker">
      <span class="compare-label">${labels[i]}</span>
      <span class="compare-name">${esc(p?.name || "Wybierz kierunek")} ${icon("chevron-down")}</span>
      <select aria-label="${labels[i]}" data-side="${i}"><option value="" disabled ${p ? "" : "selected"}>Wybierz kierunek</option>
      ${ordered.filter(item => item !== selected[1-i]).map(item => `<option value="${esc(item.id)}" ${item === p ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select></label>
      ${p ? `<a class="compare-profile" href="#/kierunek/${esc(p.id)}" aria-label="Profil kierunku: ${esc(p.name)}">Zobacz profil ${icon("arrow-right")}</a>` : ""}</th>`;
    function row(label, value, cls = "") {
      const values = selected.map(p => p ? value(p) : "—");
      const same = selected.every(Boolean) && values[0] === values[1];
      return `<tr class="${cls}" ${same ? "data-same" : ""}><th scope="row">${label}</th>${values.map(v => `<td>${esc(v)}</td>`).join("")}</tr>`;
    }
    view.innerHTML = `<div class="compare-page"><a class="back-results" href="#/katalog">← Wróć do kierunków</a>
      <div class="comparison-heading"><h1>Porównaj kierunki</h1>
        ${selected.every(Boolean) ? `<label class="diff-switch"><input type="checkbox" id="diffOnly" aria-controls="compareBody" ${differencesOnly ? "checked" : ""}> Tylko różnice</label>` : ""}</div>
      <div class="comparison-card"><table class="comparison-table">
        <caption class="sr-only">Porównanie dwóch kierunków studiów podyplomowych</caption>
        <thead><tr><td></td>${selected.map(picker).join("")}</tr></thead>
        <tbody id="compareBody">${row(bothDataScience ? "Opłata jednorazowa" : "Cena studiów", p => p.minPrice !== p.maxPrice && p.prices.length
          ? p.offers.map(o => offerLabel(p, o) + " · " + zl(o.price)).join("\n")
          : p.prices.length ? priceTxt(p) : "Brak danych", "compare-cost")}
        ${bothDataScience ? row("Przy płatności semestralnej", p => zl(sum(p.offers[0].payments.semesters)) + " łącznie") : ""}
        ${row("Tryb zajęć", p => p.modes.map(m => modesPL[m] || m).join(" / ") || "Brak danych")}
        ${bothDataScience ? row("Zajęcia na miejscu", p => p.main.hours === p.main.remote ? "Wszystkie zajęcia online" : fmt(p.main.hours - p.main.remote) + " godz. laboratoriów na AGH w Krakowie") : ""}
        ${row("Poziom wejścia", p => levels[p.prof.level] || p.prof.level)}
        ${row("Godziny zajęć", p => variantRange(p, v => v.hours, " godz."))}
        ${row("Program w skrócie", p => p.prof.pitch || "Brak opisu")}
        ${row("Zajęcia praktyczne", p => variantRange(p, v => Math.round(100 * v.prac / v.hours), "%"))}
        ${row("Punkty ECTS", p => variantRange(p, v => v.ects))}
        </tbody></table></div><p id="diffStatus" role="status" class="compare-note" hidden></p>
      ${selected.some(p => p?.paths.length) ? '<p class="compare-note">Zakresy godzin i punktów zależą od wybranej ścieżki. Szczegóły znajdziesz w profilu kierunku.</p>' : ""}
      </div>`;
    const toggle = $("#diffOnly");
    if (toggle) {
      const applyDifferences = () => {
        const same = view.querySelectorAll("#compareBody tr[data-same]");
        for (const tr of same) tr.hidden = toggle.checked;
        const status = $("#diffStatus");
        status.hidden = !toggle.checked;
        status.textContent = same.length === 0 ? "Kierunki różnią się we wszystkich porównywanych cechach."
          : "Liczba ukrytych wspólnych cech: " + same.length + ".";
      };
      toggle.onchange = () => { differencesOnly = toggle.checked; applyDifferences(); };
      applyDifferences();
    }
    for (const select of view.querySelectorAll("[data-side]")) {
      select.onchange = () => {
        const side = Number(select.dataset.side);
        selected[side] = PROG[select.value];
        const newPair = selected.map(p => p?.id || "").join(",");
        history.replaceState(history.state, "", "#/porownaj/" + newPair);
        viewComparison(newPair);
        view.querySelector(`[data-side="${side}"]`).focus({preventScroll:true});
      };
    }
  }

  /* ---------- PROFIL KIERUNKU ---------- */
  function viewProgram(id) {
    const p = PROG[id];
    if (!p) { view.innerHTML = `<div class="empty">Nie znaleziono kierunku.</div>`; return; }
    const vi = state.path[id] || 0, v = p.variants[vi];
    hero.innerHTML = "";
    const formsAll = {};
    v.subs.forEach((s) => Object.entries(s.hours).forEach(([k, h]) => (formsAll[k] = (formsAll[k] || 0) + h)));
    const sd = p.sylDesc || {};
    const kier = sd["Kierownik studiów podyplomowych"];
    const primaryOffer = p.offers[0];
    const payments = primaryOffer?.payments;
    const isDataScience = p.familyId === "ads";
    const distinctModes = p.offers.length > 1 && p.modes.length === p.offers.length;
    const offerVariants = p.offers.length > 1 && !distinctModes;
    const offerLink = (o, label, css) => `<a class="${css}" href="${esc(o.url)}" target="_blank" rel="noopener" aria-label="${esc(label + " – " + o.name)}">${esc(label)} ↗</a>`;
    const rel = related(p).slice(0, 4), rc = relatedCourses(p), roles = rolesForProgram(p).slice(0, 8);
    const formColors = (k) => (LECTURE.includes(k) ? "var(--s-lect)" : "var(--s-prac)");
    const semBlock = (sem) => {
      const subs = v.subs.filter((s) => s.sem === sem.idx);
      const byDom = K.DOMAINS.map((d) => ({ d, subs: subs.filter((s) => s.domain === d.id) })).filter((x) => x.subs.length);
      const maxH = Math.max(...p.all.map((s) => s.total), 1);
      return `<div class="card pad sem">
        <h3><span>Semestr ${sem.idx} <span class="muted small">(${sem.season}, ${sem.ay})</span></span><span class="small muted">${fmt(sum(subs, (s) => s.total))} h · ${fmt(sum(subs, (s) => s.ects))} ECTS · ${subs.length} przedm.</span></h3>
        ${byDom.map(({ d, subs }) => `<div class="dgroup"><i class="dot" style="background:${dcol(d.id)}"></i>${esc(d.short)}<span class="h">${fmt(sum(subs, (s) => s.total))} h</span></div>
          ${subs.map((s) => `<div class="subj">
            <div class="nm">${esc(s.name)}${s.path ? `<span class="path-tag">${esc(s.path.split(":")[0])}</span>` : ""}<small>${s.comps.map((c) => COMP[c].name).join(" · ")}</small></div>
            <div class="hbar" data-tip="<b>${esc(s.name)}</b>${Object.entries(s.hours).map(([k, h]) => `${esc(k)}: ${h} h`).join("<br>")}${s.remote ? `<br>w tym zdalnie: ${s.remote} h` : ""}">${Object.entries(s.hours).map(([k, h]) => `<i style="width:${(100 * h) / maxH}%;background:${formColors(k)}"></i>`).join("")}<span class="small muted" style="margin-left:4px;line-height:10px">${s.total}</span></div>
            <div class="ects">${s.ects ? fmt(s.ects) : "–"}</div></div>`).join("")}`).join("")}
      </div>`;
    };
    const roleRows = roles.map(({ r, s }) => `<div class="bar-row"><a class="lab" href="#/role/${r.id}">${esc(r.name)}</a><div class="track"><i style="width:${s}%;background:var(--brand)" data-tip="<b>${esc(r.name)}</b>dopasowanie ${s}%"></i></div><div class="val">${s}%</div></div>`).join("");
    const domRows = K.DOMAINS.filter((d) => v.dom[d.id]).sort((a, b) => v.dom[b.id] - v.dom[a.id]);
    const maxDom = Math.max(...domRows.map((d) => v.dom[d.id]));
    const topComp = Object.entries(v.comp).filter(([c]) => c !== "dom.thesis").sort((a, b) => b[1] - a[1]).slice(0, 10);
    const sections = [["do", "Dla kogo są te studia?"], ["wymagania", "Wymagania"], ["o", "O studiach"], ["atuty", "Atuty kierunku"]];
    if (!primaryOffer?.schedule) sections.push(["organizacja", "Organizacja"]);
    if (!payments) sections.push(["opłaty", "Opłaty"]);
    view.innerHTML = `
      <div class="profile-tools"><a class="back-results" href="#/katalog">← Wróć do kierunków</a>
        <a class="compare-link" href="#/porownaj/${esc(p.id)}">${icon("layers")} Porównaj z innym kierunkiem</a></div>
      <section class="card phead program-head">
        <div class="chips"><span class="badge">${esc(p.prof.area)}</span>${levelBadge(p.prof.level)}</div>
        <h1>${esc(p.name)}</h1>
        <p class="muted" style="margin:0">${esc(p.prof.pitch)}</p>
        <dl class="program-facts">
          ${distinctModes ? p.offers.map(o => `<div><dt>${esc(offerLabel(p, o))}</dt><dd>${zl(o.price)}</dd><dd class="offer-action">${offerLink(o, "Zobacz ofertę", "offer-text")}</dd>${o.term ? `<dd class="offer-term">${esc(o.term)}</dd>` : ""}</div>`).join("") : `<div><dt>${payments ? "Opłata jednorazowa" : "Cena studiów"}</dt><dd>${priceTxt(p)}</dd></div><div><dt>Tryb zajęć</dt><dd>${esc(modeTxt(p))}</dd></div>`}
          <div><dt>Godziny zajęć</dt><dd>${fmt(v.hours)} h</dd></div>
        </dl>
        ${primaryOffer?.schedule ? `<p class="offer-schedule">${esc(primaryOffer.schedule)}</p>` : ""}
        ${payments ? `<details class="variant-offers payment-details"><summary>Porównaj sposoby płatności</summary>
          <dl class="payment-options"><div><dt>Jednorazowo</dt><dd>${priceTxt(p)}</dd></div>
          <div><dt>Za dwa semestry</dt><dd>${zl(sum(payments.semesters))} łącznie</dd></div></dl>
          <p>Semestr I · ${zl(payments.semesters[0])}<br>Semestr II · ${zl(payments.semesters[1])}</p>
          <p>AGH odlicza wpisowe (${zl(payments.creditedFee)}) od czesnego.</p></details>` : ""}
        ${offerVariants ? `<details class="variant-offers"><summary>Oferty AGH według ścieżki (${p.offers.length})</summary><ul>${p.offers.map(o => `<li>${offerLink(o, offerLabel(p, o), "offer-text")}${o.term ? `<div class="offer-term">Termin w ofercie: ${esc(o.term)}</div>` : ""}</li>`).join("")}</ul></details>` : ""}
        ${p.offers.length === 1 && p.offers[0].term ? `<p class="small" style="margin:0">Termin podany w ofercie: <b>${esc(p.offers[0].term)}</b></p>` : ""}
        <div class="chips">${p.offers.length === 1 ? offerLink(primaryOffer, isDataScience ? "Oferta i rekrutacja w AGH" : "Zobacz ofertę AGH", "btn") : ""}
          ${isDataScience ? `<a class="btn ghost" href="${dataSciencePair}">Porównaj obie oferty</a>` : `<a class="btn ghost" href="${esc(p.sylUrl)}" target="_blank" rel="noopener">Sylabusy AGH ↗</a>${p.pdf ? `<a class="btn ghost" href="${esc(p.pdf)}" target="_blank" rel="noopener">Pełny opis (PDF) ↗</a>` : ""}`}</div>
        ${p.paths.length ? `<div><div class="small muted" style="margin-bottom:6px">Wybierz ścieżkę / profil – liczby i plan dotyczą wybranej opcji:</div><div class="chips" id="paths">${p.variants.map((x, i) => `<button class="chip" data-i="${i}" aria-pressed="${i === vi}">${esc(x.path)}</button>`).join("")}</div></div>` : ""}
      </section>

      <section class="card profile-intro">
        <h2>Czy to dla mnie?</h2>
        <p class="muted">${isDataScience ? "Możesz zacząć po studiach wyższych, jeśli swobodnie korzystasz z komputera i interesuje Cię analiza danych. Wcześniejsza znajomość programowania jest opcjonalna." : p.prof.audience.map(esc).join(" · ")}</p>
        <div class="prose profile-descriptions">
          ${sections.filter(([k]) => p.sec[k]).map(([k, t]) => `<details><summary>${t}</summary><p>${esc(p.sec[k])}</p></details>`).join("")}
        </div>
        ${kier ? `<p class="small muted">Kierownik studiów: ${esc(kier)}</p>` : ""}
      </section>
      <details class="card detail-panel"><summary>Plan studiów i godziny zajęć <span>${v.n} przedm. · ${fmt(v.ects)} ECTS</span></summary>
      <div class="panel-body">
      ${isDataScience ? `<p class="plan-sources"><a href="${esc(p.pdf)}" target="_blank" rel="noopener">Program tej oferty (PDF) ↗</a><a href="${esc(p.sylUrl)}" target="_blank" rel="noopener">Sylabus AGH ↗</a></p>` : ""}
      <dl class="program-facts program-extra">
        <div><dt>Zajęcia praktyczne</dt><dd>${fmt((100 * v.prac) / v.hours)}%</dd></div>
        <div><dt>Zajęcia zdalne według sylabusa</dt><dd>${fmt((100 * v.remote) / v.hours)}%</dd></div>
        <div><dt>Cena za godzinę zajęć</dt><dd>${fmt(p.minPrice / v.hours)} zł</dd></div>
      </dl>
      <div class="legend" style="margin-bottom:10px"><span><i class="dot" style="background:var(--s-lect)"></i>wykład</span><span><i class="dot" style="background:var(--s-prac)"></i>zajęcia praktyczne (laboratoria, projekty, warsztaty, seminaria)</span><span>przedmioty pogrupowane wg obszarów kompetencji · ostatnia kolumna: ECTS</span></div>
      <div class="grid two">${p.sems.map(semBlock).join("")}</div>

        <div class="card pad" style="margin-top:16px"><h3>Zestawienie godzin</h3>
          <div class="table-scroll"><table><thead><tr><th>Forma zajęć</th>${p.sems.map((s) => `<th class="num">Sem. ${s.idx}</th>`).join("")}<th class="num">Razem</th></tr></thead><tbody>
          ${Object.keys(formsAll).sort((a, b) => formsAll[b] - formsAll[a]).map((k) => `<tr><td><i class="dot" style="background:${formColors(k)}"></i> ${esc(k)}</td>${p.sems.map((s) => `<td class="num">${fmt(sum(v.subs.filter((x) => x.sem === s.idx), (x) => x.hours[k] || 0))}</td>`).join("")}<td class="num"><b>${fmt(formsAll[k])}</b></td></tr>`).join("")}
          <tr><td><b>Razem</b></td>${v.semH.map((h) => `<td class="num"><b>${fmt(h)}</b></td>`).join("")}<td class="num"><b>${fmt(v.hours)}</b></td></tr>
          <tr><td class="muted">ECTS</td>${p.sems.map((s) => `<td class="num muted">${fmt(sum(v.subs.filter((x) => x.sem === s.idx), (x) => x.ects))}</td>`).join("")}<td class="num muted">${fmt(v.ects)}</td></tr>
          </tbody></table></div>
        </div>
      </div></details>
      <details class="card detail-panel"><summary>Kompetencje i role zawodowe</summary>
        <div class="panel-body"><div class="card pad"><h3>Profil kompetencji</h3>
          <div class="bars">${domRows.map((d) => `<div class="bar-row"><span class="lab"><i class="dot" style="background:${dcol(d.id)}"></i> ${esc(d.short)}</span><div class="track"><i style="width:${(100 * v.dom[d.id]) / maxDom}%;background:${dcol(d.id)}" data-tip="<b>${esc(d.name)}</b>${fmt(v.dom[d.id])} h"></i></div><span class="val">${fmt(v.dom[d.id])} h</span></div>`).join("")}</div>
          <h4 style="margin-top:16px">Najmocniejsze kompetencje</h4>
          <div class="chips">${topComp.map(([c, h]) => `<a class="chip" href="#/kompetencje/${c}" style="text-decoration:none"><i class="dot" style="background:${dcol(COMP[c].domain)}"></i>${esc(COMP[c].name)} <b>${fmt(h)} h</b></a>`).join("")}</div>
        </div>
      <h2 class="sec">Drzewko kompetencji kierunku</h2>
      <p class="small muted">Kierunek → obszar → kompetencja → przedmiot. Kliknij węzeł z ▸, aby rozwinąć przedmioty; Ctrl/⌘+klik na kompetencji otwiera jej widok.</p>
      <div id="ptree"></div>

        <div class="card pad" style="margin-top:16px"><h3>Do jakich ról przygotowuje</h3><p class="small muted">Dopasowanie uwzględnia godziny zajęć. Kompetencje niezbędne mają dwukrotnie większą wagę niż przydatne.</p><div class="bars">${roleRows}</div></div>
      </div></details>
      <details class="card detail-panel"><summary>Podobne kierunki i kursy</summary><div class="panel-body">
        <div class="card pad"><h3>Powiązane kierunki</h3>
          ${rel.map(({ q, sim, shared }) => `<div style="padding:8px 0;border-bottom:1px solid var(--border)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${progLink(q)}</b><span class="badge">${fmt(sim * 100)}% podobieństwa</span></div>
            <div class="cov">${shared.slice(0, 6).map((c) => `<span>${esc(COMP[c].name)}</span>`).join("") || '<span>uzupełniający profil</span>'}</div></div>`).join("")}
          <h3 style="margin-top:18px">Powiązane kursy i szkolenia</h3>
          ${rc.length ? rc.map(({ c }) => `<div style="padding:6px 0;border-bottom:1px dashed var(--border)"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)} ↗</a><div class="small muted">${esc(c.org)}${c.price ? " · " + zl(c.price) : ""}</div></div>`).join("") : '<p class="muted small">Brak bezpośrednio powiązanych szkoleń.</p>'}
        </div>
      </div></details>
      <p class="small muted">Źródła: podyplomowe.informatyka.agh.edu.pl, sylabusy.agh.edu.pl.</p>`;
    const pt = $("#paths");
    if (pt) pt.onclick = (e) => {
      const b = e.target.closest("[data-i]");
      if (!b) return;
      const expanded = Array.from(view.querySelectorAll("details"), (panel) => panel.open);
      state.path[id] = +b.dataset.i;
      viewProgram(id);
      view.querySelectorAll("details").forEach((panel, i) => { panel.open = expanded[i]; });
      $("#paths [aria-pressed=true]").focus({ preventScroll: true });
    };
    const drawTree = () => {
      const root = { label: p.name, color: "var(--brand)", r: 8, children: K.DOMAINS.filter((d) => v.dom[d.id]).map((d) => ({
        label: d.short, sub: `${fmt(v.dom[d.id])} h`, color: dcol(d.id), children: Object.entries(v.comp).filter(([c]) => COMP[c].domain === d.id).sort((a, b) => b[1] - a[1]).map(([c, h]) => ({
          label: COMP[c].name, sub: `${fmt(h)} h`, color: dcol(d.id), href: `/kompetencje/${c}`, children: v.subs.filter((s) => s.comps.includes(c)).map((s) => ({ label: s.name, color: "var(--text-3)", r: 3.5, tip: `<b>${esc(s.name)}</b>Semestr ${s.sem} · ${s.total} h · ${s.ects} ECTS` })),
        })),
      })) };
      $("#ptree").innerHTML = svgTree("p-" + id + "-" + vi, root, { colW: 270, rowH: 24, collapseDepth: 2, label: "Drzewko kompetencji kierunku" });
    };
    treeRenderers["p-" + id + "-" + vi] = drawTree;
    drawTree();
  }

  /* ---------- KOMPETENCJE ---------- */
  function viewCompetencies(selected) {
    if (selected) state.compSel = selected;
    if (!state.compSel || !COMP[state.compSel]) state.compSel = "data.sql";
    setHero("Mapa kompetencji", "Wybierz umiejętność, aby sprawdzić, na których kierunkach i przedmiotach możesz ją rozwinąć.");
    const compList = K.DOMAINS.map((d) => ({ d, comps: K.COMPETENCIES.filter((c) => c.domain === d.id).map((c) => ({ c, n: compPrograms(c.id).length })).filter((x) => x.n) }));
    view.innerHTML = `
      <div class="grid side" style="margin-top:18px">
        <aside aria-label="Wybór kompetencji"><details id="cpick" class="card detail-panel picker" ${matchMedia("(min-width:901px)").matches ? "open" : ""}><summary>Wybierz kompetencję</summary>
          <div class="ctree panel-body"><ul>${compList.filter(({comps}) => comps.length).map(({ d, comps }) => `<li><details ${COMP[state.compSel].domain === d.id ? "open" : ""}><summary><i class="dot" style="background:${dcol(d.id)}"></i> ${esc(d.name)}</summary>
            <ul>${comps.map(({ c, n }) => `<li><button class="node ${c.id === state.compSel ? "sel" : ""}" aria-pressed="${c.id === state.compSel}" data-c="${c.id}">${esc(c.name)}<span class="cnt">${n} kier.</span></button></li>`).join("")}</ul></details></li>`).join("")}</ul></div></details>
        </aside>
        <section id="cdetail"></section>
      </div>
      <details class="card detail-panel"><summary>Mapa powiązań kierunków i kompetencji</summary><div class="panel-body">
      <p class="small muted">Liczba godzin zajęć rozwijających kompetencję (godziny przedmiotu dzielone równo między jego kompetencje). Kolumny wspólne dla wielu wierszy pokazują powiązania między kierunkami.</p>
      <div class="chips" id="hdom" style="margin-bottom:10px"><button class="chip" data-d="all" aria-pressed="${state.heatDom === "all"}">Wszystkie obszary</button>${K.DOMAINS.map((d) => `<button class="chip" data-d="${d.id}" aria-pressed="${state.heatDom === d.id}"><i class="dot" style="background:${dcol(d.id)}"></i>${esc(d.short)}</button>`).join("")}</div>
      <div class="card pad table-scroll" id="heat"></div>
      </div></details>
      <details class="card detail-panel"><summary>Drzewko kompetencji wybranego kierunku</summary><div class="panel-body">
      <div class="filters"><label>Kierunek <select id="cprog">${programs.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label></div>
      <div id="ctree2"></div></div></details>`;
    $("#cprog").value = state.compProg;
    view.querySelector(".ctree").onclick = (e) => {
      const b = e.target.closest("[data-c]");
      if (!b) return;
      history.replaceState(null, "", "#/kompetencje/" + b.dataset.c);
      state.compSel = b.dataset.c;
      view.querySelectorAll(".ctree .node").forEach((x) => {
        x.classList.toggle("sel", x === b);
        x.setAttribute("aria-pressed", x === b);
      });
      drawDetail();
      if (matchMedia("(max-width:900px)").matches) {
        $("#cpick").open = false;
        $("#cdetail h2").focus();
      }
    };
    $("#hdom").onclick = (e) => { const b = e.target.closest("[data-d]"); if (!b) return; state.heatDom = b.dataset.d; $("#hdom").querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === b)); drawHeat(); };
    $("#cprog").onchange = (e) => { state.compProg = e.target.value; drawTree2(); };
    function drawDetail() {
      const c = COMP[state.compSel], list = compPrograms(c.id), max = Math.max(...list.map((x) => x.h), 1);
      const roles = K.ROLES.filter((r) => r.need.includes(c.id) || r.nice.includes(c.id));
      const crs = courses.filter((x) => x.comps.includes(c.id));
      $("#cdetail").innerHTML = `<div class="card pad">
        <div class="chips"><span class="badge"><i class="dot" style="background:${dcol(c.domain)}"></i>${esc(DOM[c.domain].name)}</span></div>
        <h2 tabindex="-1" style="margin-top:8px">${esc(c.name)}</h2>
        <p class="muted small">Liczba kierunków: ${list.length} · Łącznie ${fmt(sum(list, (x) => x.h))} h</p>
        ${list.map(({ p, h, subs }) => `<div style="padding:9px 0;border-bottom:1px solid var(--border)">
          <div class="bar-row" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 54px"><a class="lab" href="#/kierunek/${p.id}"><b>${esc(p.name)}</b></a><div class="track"><i style="width:${(100 * h) / max}%;background:${dcol(c.domain)}"></i></div><span class="val">${h} h</span></div>
          <details class="small course-reveal"><summary>Przedmioty (${subs.length})</summary><div class="cov">${subs.map((s) => `<span title="Semestr ${s.sem}">${esc(s.name)} · ${s.total} h${s.path ? " · " + esc(s.path.split(":")[0]) : ""}</span>`).join("")}</div></details></div>`).join("")}
        ${roles.length ? `<h4 style="margin-top:14px">Potrzebna w rolach</h4><div class="chips">${roles.map((r) => `<a class="chip" style="text-decoration:none" href="#/role/${r.id}">${esc(r.name)}${r.need.includes(c.id) ? " ★" : ""}</a>`).join("")}</div><p class="small muted">★ kompetencja niezbędna</p>` : ""}
        ${crs.length ? `<h4>Kursy i szkolenia</h4>${crs.map((x) => `<div class="small"><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)} ↗</a> <span class="muted">${esc(x.org)}</span></div>`).join("")}` : ""}
      </div>`;
    }
    function drawHeat() {
      const comps = K.COMPETENCIES.filter((c) => (state.heatDom === "all" || c.domain === state.heatDom) && c.id !== "dom.thesis" && compPrograms(c.id).length);
      const max = Math.max(...programs.flatMap((p) => comps.map((c) => p.union.comp[c.id] || 0)), 1);
      $("#heat").innerHTML = `<table class="heat"><thead><tr><th></th>${comps.map((c) => `<th class="rot"><div style="border-bottom:3px solid ${dcol(c.domain)}">${esc(c.name)}</div></th>`).join("")}</tr></thead><tbody>
        ${programs.map((p) => `<tr><td class="lab"><a href="#/kierunek/${p.id}">${esc(p.name)}</a></td>${comps.map((c) => { const h = p.union.comp[c.id] || 0, t = h / max;
          return `<td style="background:${h ? seq(t) : "transparent"};color:${seqText(t)};${h ? "" : "border:1px dashed var(--border)"}" data-tip="<b>${esc(p.name)}</b>${esc(c.name)}: ${fmt(h)} h">${h >= 1 ? fmt(h) : ""}</td>`; }).join("")}</tr>`).join("")}
      </tbody></table>`;
    }
    function drawTree2() {
      const p = PROG[state.compProg], v = p.union;
      const root = { label: p.name, r: 8, href: `/kierunek/${p.id}`, children: K.DOMAINS.filter((d) => v.dom[d.id]).map((d) => ({
        label: d.short, sub: `${fmt(v.dom[d.id])} h`, color: dcol(d.id), children: Object.entries(v.comp).filter(([c]) => COMP[c].domain === d.id).sort((a, b) => b[1] - a[1]).map(([c, h]) => ({
          label: COMP[c].name, sub: `${fmt(h)} h`, color: dcol(d.id), children: v.subs.filter((s) => s.comps.includes(c)).map((s) => ({ label: s.name + (s.path ? ` [${s.path.split(":")[0]}]` : ""), color: "var(--text-3)", r: 3.5, tip: `<b>${esc(s.name)}</b>Semestr ${s.sem} · ${s.total} h` })),
        })),
      })) };
      treeRenderers["c2-" + p.id] = drawTree2;
      $("#ctree2").innerHTML = svgTree("c2-" + p.id, root, { colW: 270, rowH: 24, collapseDepth: 2, label: "Drzewko kompetencji" });
    }
    drawDetail(); drawHeat(); drawTree2();
  }

  /* ---------- ROLE ---------- */
  function viewRoles(sel) {
    if (sel && ROLE[sel]) state.roleSel = sel;
    setHero("Role zawodowe", "Wybierz stanowisko i sprawdź, które kierunki rozwijają potrzebne w nim umiejętności.");
    const groups = [...new Set(K.ROLES.map((r) => r.group))];
    view.innerHTML = `<div class="grid side" style="margin-top:18px">
      <aside><details id="rpick" class="card detail-panel picker" ${matchMedia("(min-width:901px)").matches ? "open" : ""}><summary>Wybierz rolę zawodową</summary><div class="panel-body"><input type="search" id="rq" aria-label="Szukaj roli zawodowej" placeholder="Szukaj roli…" value="${esc(state.roleQ)}" style="width:100%;margin-bottom:10px"><div id="rlist" class="ctree"></div></div></details></aside>
      <section id="rdetail"></section></div>`;
    const drawList = () => {
      const q = state.roleQ.toLowerCase();
      $("#rlist").innerHTML = groups.map((g) => { const rs = K.ROLES.filter((r) => r.group === g && (!q || (r.name + r.desc).toLowerCase().includes(q)));
        return rs.length ? `<div class="small muted" style="margin:10px 0 4px;font-weight:600">${esc(g)}</div>${rs.map((r) => `<button class="node ${r.id === state.roleSel ? "sel" : ""}" aria-pressed="${r.id === state.roleSel}" data-r="${r.id}">${esc(r.name)}<span class="cnt" title="Najwyższe dopasowanie kierunku">${rankForRole(r)[0]?.score || 0}%</span></button>`).join("")}` : ""; }).join("") || '<p class="small muted">Nie znaleziono roli. Spróbuj innej nazwy.</p>';
    };
    $("#rq").oninput = (e) => { state.roleQ = e.target.value; drawList(); };
    $("#rlist").onclick = (e) => {
      const b = e.target.closest("[data-r]");
      if (!b) return;
      state.roleSel = b.dataset.r;
      history.replaceState(null, "", "#/role/" + b.dataset.r);
      drawList();
      drawDetail();
      if (matchMedia("(max-width:900px)").matches) {
        $("#rpick").open = false;
        $("#rdetail h2").focus();
      } else {
        $("#rlist [aria-pressed=true]").focus({ preventScroll: true });
      }
    };
    const drawDetail = () => {
      const r = ROLE[state.roleSel], rank = rankForRole(r);
      const covClass = (x) => (x >= 1 ? "full" : x > 0 ? "part" : "none");
      const top = rank.filter((x) => x.score >= 10);
      $("#rdetail").innerHTML = `<div class="card pad">
        <span class="badge">${esc(r.group)}</span>
        <h2 tabindex="-1" style="margin-top:8px">${esc(r.name)}</h2><p class="muted">${esc(r.desc)}</p>
        <details class="inner-panel"><summary>Kompetencje potrzebne w tej roli</summary>
        <div class="grid two"><div><h4>Niezbędne kompetencje</h4><div class="chips">${r.need.map((c) => `<a class="chip" style="text-decoration:none" href="#/kompetencje/${c}"><i class="dot" style="background:${dcol(COMP[c].domain)}"></i>${esc(COMP[c].name)}</a>`).join("")}</div></div>
        <div><h4>Przydatne kompetencje</h4><div class="chips">${r.nice.map((c) => `<a class="chip" style="text-decoration:none" href="#/kompetencje/${c}"><i class="dot" style="background:${dcol(COMP[c].domain)}"></i>${esc(COMP[c].name)}</a>`).join("")}</div></div></div>
        </details><h3 style="margin-top:20px">Kierunki dopasowane do tej roli</h3>
        ${top.length ? top.map((x, i) => { const keySubs = x.v.subs.filter((s) => s.comps.some((c) => r.need.includes(c) || r.nice.includes(c)));
          return `<div class="rank"><span class="n">${i + 1}</span>
          <div><b>${progLink(x.p)}</b>${x.v.path ? ` <span class="path-tag">${esc(x.v.path)}</span>` : ""}
            <details class="small course-reveal"><summary>Uzasadnienie dopasowania</summary><p class="muted">Pełne pokrycie kompetencji oznacza co najmniej ${FULL_HOURS} h zajęć.</p><div class="cov">${[...r.need, ...r.nice].map((c) => `<span class="${covClass(cov(x.v, c))}">${esc(COMP[c].name)} · ${fmt(x.v.comp[c] || 0)} h${r.need.includes(c) ? " · niezbędna" : " · przydatna"}</span>`).join("")}</div>
            <h4>Kluczowe przedmioty (${keySubs.length})</h4>${keySubs.map((s) => `${esc(s.name)} <span class="muted">· sem. ${s.sem} · ${s.total} h</span>`).join("<br>")}</details></div>
          <div><div class="scorebar"><i style="width:${x.score}%"></i></div><div class="small muted" style="text-align:right;margin-top:3px"><b>${x.score}%</b> dopasowania</div></div></div>`; }).join("") : `<p class="muted">Żaden kierunek nie pokrywa istotnie tej roli.</p>`}
        <details class="inner-panel"><summary>Drzewko powiązań roli z kierunkami</summary><div id="rtree"></div></details>
      </div>`;
      const drawT = () => {
        const mk = (c, star) => ({ label: (star ? "★ " : "") + COMP[c].name, color: dcol(COMP[c].domain), href: `/kompetencje/${c}`,
          children: compPrograms(c).filter((x) => x.h >= 4).map((x) => ({ label: x.p.name, sub: `${x.h} h`, color: "var(--brand)", r: 4, href: `/kierunek/${x.p.id}`, hl: top[0] && x.p === top[0].p })) });
        const root = { label: r.name, r: 8, color: "var(--accent)", children: [...r.need.map((c) => mk(c, true)), ...r.nice.map((c) => mk(c, false))] };
        treeRenderers["r-" + r.id] = drawT;
        $("#rtree").innerHTML = svgTree("r-" + r.id, root, { colW: 270, rowH: 24, label: "Drzewo roli" }) + `<p class="small muted">Pogrubione/akcentowane: kierunek najlepiej dopasowany. Kliknij nazwę kierunku, aby otworzyć jego profil.</p>`;
      };
      drawT();
    };
    drawList(); drawDetail();
  }

  /* ---------- PRZEWODNIK (drzewko wyboru) ---------- */
  function viewGuide() {
    setHero("Pomóż mi wybrać studia", "Odpowiedz na dwa pytania, aby zobaczyć kierunki dopasowane do Twoich celów i doświadczenia.");
    const steps = [];
    let node = K.TREE, result = null;
    for (let i = 0; ; i++) {
      const choice = state.guide[i];
      steps.push({ node, choice, i });
      if (choice == null) break;
      const opt = node.options[choice];
      if (opt.next) node = opt.next; else { result = opt; break; }
    }
    view.innerHTML = `<div class="guide-content">
      <section class="card pad"><div class="guide-path">${steps.map(({ node, choice, i }) => {
        const opts = `<div class="gopts">${node.options.map((o, j) => `<button class="gopt ${choice === j ? "chosen" : ""}" aria-pressed="${choice === j}" data-step="${i}" data-opt="${j}">${esc(o.label)}</button>`).join("")}</div>`;
        return `<div class="gstep"><span class="bullet" aria-hidden="true">${i + 1}</span>
          <h2 class="q" tabindex="-1">${esc(node.q)}</h2>${choice == null ? opts : `<details class="chosen-answer"><summary>${esc(node.options[choice].label)} <span>Zmień odpowiedź</span></summary>${opts}</details>`}</div>`;
      }).join("")}
        ${result ? `<div class="gstep"><span class="bullet" aria-hidden="true">✓</span><h2 class="q" tabindex="-1">Polecane kierunki</h2><p class="small muted" style="margin-top:0">${esc(result.why)}</p>
          ${result.result.map((id, k) => { const p = PROG[id]; return `<div class="card pad" style="margin-bottom:10px;${k === 0 ? "border-left:4px solid var(--accent)" : ""}">
            <div class="guide-result-name"><b>${progLink(p)}</b>${levelBadge(p.prof.level)}</div>
            <p class="small muted" style="margin:6px 0">${esc(p.prof.pitch)}</p>
            <div class="small" style="margin-top:6px">${priceTxt(p)} · ${esc(modeTxt(p))} · ${fmt(p.main.hours)} h</div>
            <details class="small course-reveal"><summary>Punkty ECTS i profil kompetencji</summary><p>${fmt(p.main.ects)} ECTS</p>${domainBar(p.union)}${domainLegend()}</details>
            <a class="btn sm" style="margin-top:8px" href="#/kierunek/${p.id}">Zobacz profil →</a>
            ${p.familyId === "ads" ? `<p class="guide-alternative">Wolisz laboratoria w Krakowie? ${progLink(PROG["ads-hybrydowe"], "Zobacz studia hybrydowe")}.</p>` : ""}</div>`; }).join("")}
          ${result.result.length >= 2 ? `<a class="compare-link" href="#/porownaj/${result.result.slice(0,2).map(esc).join(",")}">${icon("layers")} Porównaj dwa pierwsze kierunki</a>` : ""}
        </div>` : ""}
        ${state.guide.length ? `<button class="btn ghost sm" id="greset" style="width:fit-content">Zacznij od nowa</button>` : ""}</div>
      </section>
      <details class="card detail-panel"><summary>Pełne drzewko wyboru</summary><div class="panel-body"><p class="small muted">Twoja ścieżka jest podświetlona. Rozwiń gałąź oznaczoną ▸ lub wybierz nazwę kierunku, aby zobaczyć jego profil.</p><div id="gtree"></div></div></details>
    </div>`;
    view.querySelectorAll(".gopt").forEach((b) => (b.onclick = () => {
      state.guide = state.guide.slice(0, +b.dataset.step);
      state.guide.push(+b.dataset.opt);
      viewGuide();
      $(".gstep:last-of-type .q").focus();
    }));
    const rs = $("#greset"); if (rs) rs.onclick = () => { state.guide = []; viewGuide(); $(".gstep .q").focus(); };
    const drawT = () => {
      const g = state.guide;
      const root = { label: "Start", r: 8, color: "var(--accent)", hl: true, children: K.TREE.options.map((o, i) => ({
        label: o.label, color: "var(--brand)", hl: g[0] === i, children: o.next.options.map((o2, j) => ({
          label: o2.label, color: "var(--brand-strong)", hl: g[0] === i && g[1] === j, r: 4.5,
          children: o2.result.flatMap(id => id === "ads" ? [id, "ads-hybrydowe"] : [id]).map((id, k) => ({ label: (k === 0 ? "★ " : "") + PROG[id].name, color: k === 0 ? "var(--accent)" : "var(--text-3)", r: 4, href: `/kierunek/${id}`, hl: g[0] === i && g[1] === j && k === 0 })),
        })),
      })) };
      const collapsedDefault = K.TREE.options.map((_, i) => "r." + i).filter((id, i) => g[0] !== i);
      if (!treeState.guide || treeState.guideKey !== g.join(",")) { treeState.guide = new Set(collapsedDefault); treeState.guideKey = g.join(","); }
      treeRenderers.guide = drawT;
      $("#gtree").innerHTML = svgTree("guide", root, { colW: 230, rowH: 24, label: "Drzewko decyzyjne" });
    };
    drawT();
  }

  /* ---------- STATYSTYKI ---------- */
  function viewStats() {
    const P = programs.map((p) => ({ p, v: p.main }));
    const tot = sum(P, (x) => x.v.hours);
    setHero("Oferta w liczbach", "Porównaj czas nauki, cenę i zakres zajęć na poszczególnych kierunkach.",
      [[fmt(tot), "godzin w całej ofercie"], [fmt(sum(P, (x) => x.p.minPrice) / tot, 1) + " zł", "śr. cena za godzinę"], [fmt((100 * sum(P, (x) => x.v.prac)) / tot) + "%", "zajęć praktycznych"]]);
    const barChart = (rows, opts) => {
      const max = opts.max || Math.max(...rows.map((r) => sum(r.parts, (x) => x.v)));
      return `<div class="bars">${rows.map((r) => `<div class="bar-row"><a class="lab" href="#/kierunek/${r.p.id}" title="${esc(r.p.name)}">${esc(r.p.name)}</a><div class="track">${r.parts.map((x) => `<i style="width:${(100 * x.v) / max}%;background:${x.c}" data-tip="<b>${esc(r.p.name)}</b>${esc(x.l)}: ${opts.f(x.v)}"></i>`).join("")}</div><span class="val">${opts.f(sum(r.parts, (x) => x.v))}</span></div>`).join("")}</div>`;
    };
    const by = (f, desc = true) => [...P].sort((a, b) => (desc ? f(b) - f(a) : f(a) - f(b)));
    const compCount = K.COMPETENCIES.filter((c) => c.id !== "dom.thesis").map((c) => ({ c, n: compPrograms(c.id).length, h: sum(compPrograms(c.id), (x) => x.h) })).sort((a, b) => b.n - a.n || b.h - a.h).slice(0, 15);
    const subjCount = {};
    allSubjects.forEach((s) => { const k = s.name.replace(/\s*\d+$/, "").replace(/\s*\(.*\)$/, "").toLowerCase(); (subjCount[k] ||= new Set()).add(s.pid); });
    const commonSubj = Object.entries(subjCount).filter(([, s]) => s.size > 1).sort((a, b) => b[1].size - a[1].size).slice(0, 12);
    const maxDomH = Math.max(...P.flatMap((x) => Object.values(x.v.dom)));
    view.innerHTML = `
      <details class="card detail-panel stats-main" open><summary>Godziny i cena zajęć</summary><div class="panel-body grid two">
        <div class="card pad"><h3>Łączna liczba godzin</h3><div class="legend" style="margin-bottom:10px"><span><i class="dot" style="background:var(--s-lect)"></i>wykłady</span><span><i class="dot" style="background:var(--s-prac)"></i>zajęcia praktyczne</span></div>
          ${barChart(by((x) => x.v.hours).map((x) => ({ p: x.p, parts: [{ v: x.v.lect, c: "var(--s-lect)", l: "wykłady" }, { v: x.v.prac, c: "var(--s-prac)", l: "zajęcia praktyczne" }] })), { f: (v) => fmt(v) + " h" })}
          <p class="small muted">Dla kierunków ze ścieżkami pokazano pierwszą ścieżkę / profil.</p></div>
        <div class="card pad"><h3>Cena za godzinę zajęć</h3>
          ${barChart(by((x) => x.p.minPrice / x.v.hours, false).map((x) => ({ p: x.p, parts: [{ v: x.p.minPrice / x.v.hours, c: "var(--brand)", l: "cena / godz." }] })), { f: (v) => fmt(v) + " zł" })}
          <p class="small muted">Najniższa cena kierunku podzielona przez liczbę godzin zajęć.</p></div>
      </div></details>
      <details class="card detail-panel"><summary>Udział zajęć praktycznych i zdalnych</summary><div class="panel-body grid two">
        <div class="card pad"><h3>Udział zajęć praktycznych</h3>
          ${barChart(by((x) => x.v.prac / x.v.hours).map((x) => ({ p: x.p, parts: [{ v: (100 * x.v.prac) / x.v.hours, c: "var(--s-prac)", l: "praktyka" }] })), { f: (v) => fmt(v) + "%", max: 100 })}</div>
        <div class="card pad"><h3>Udział zajęć zdalnych</h3>
          ${barChart(by((x) => x.v.remote / x.v.hours).map((x) => ({ p: x.p, parts: [{ v: (100 * x.v.remote) / x.v.hours, c: "var(--brand)", l: "zdalnie" }] })), { f: (v) => fmt(v) + "%", max: 100 })}
          <p class="small muted">Wg oznaczeń „zajęcia zdalne” w sylabusach.</p></div>
      </div></details>
      <details class="card detail-panel"><summary>Kompetencje i wspólne przedmioty</summary><div class="panel-body">
      <h3>Liczba godzin według obszaru kompetencji</h3>
      <div class="card pad table-scroll"><table class="heat"><thead><tr><th></th>${K.DOMAINS.map((d) => `<th style="border-bottom:3px solid ${dcol(d.id)}">${esc(d.short)}</th>`).join("")}</tr></thead><tbody>
        ${P.map(({ p, v }) => `<tr><td class="lab"><a href="#/kierunek/${p.id}">${esc(p.name)}</a></td>${K.DOMAINS.map((d) => { const h = v.dom[d.id] || 0, t = h / maxDomH;
          return `<td style="width:70px;background:${h ? seq(t) : "transparent"};color:${seqText(t)};${h ? "" : "border:1px dashed var(--border)"}" data-tip="<b>${esc(p.name)}</b>${esc(d.name)}: ${fmt(h)} h">${h >= 1 ? fmt(h) : ""}</td>`; }).join("")}</tr>`).join("")}
      </tbody></table></div>
      <div class="grid two" style="margin-top:16px">
        <div class="card pad"><h3>Najczęściej uczone kompetencje</h3><p class="small muted">Liczba kierunków, w których występuje kompetencja.</p>
          <div class="bars">${compCount.map(({ c, n, h }) => `<div class="bar-row"><a class="lab" href="#/kompetencje/${c.id}">${esc(c.name)}</a><div class="track"><i style="width:${(100 * n) / programs.length}%;background:${dcol(c.domain)}" data-tip="<b>${esc(c.name)}</b>${n} kierunków · ${fmt(h)} h łącznie"></i></div><span class="val">${n}</span></div>`).join("")}</div></div>
        <div class="card pad"><h3>Przedmioty wspólne dla wielu kierunków</h3>
          <table><thead><tr><th>Przedmiot</th><th class="num">Kierunki</th></tr></thead><tbody>${commonSubj.map(([k, s]) => `<tr><td>${esc(k.charAt(0).toUpperCase() + k.slice(1))}<div class="small muted">${[...s].map((id) => esc(PROG[id].name)).join(" · ")}</div></td><td class="num">${s.size}</td></tr>`).join("")}</tbody></table></div>
      </div>
      </div></details>
      <details class="card detail-panel"><summary>Tabela porównawcza kierunków</summary><div class="panel-body"><p class="small muted">Katalog obejmuje ${programs.length} ofert i ${fmt(new Set(allSubjects.map(s => s.name.toLowerCase())).size)} unikalnych przedmiotów. Obie oferty Data Science są liczone osobno. Ceny wynoszą od ${zl(Math.min(...allPrices))} do ${zl(Math.max(...allPrices))}.</p><p class="small muted">Średnio ${fmt(tot / P.length)} godzin na ofertę, łącznie ${fmt(sum(P, (x) => x.v.ects))} ECTS i ${fmt(allSubjects.length)} pozycji w planach studiów. Przy obliczaniu godzin i ECTS uwzględniono pierwszą ścieżkę każdego kierunku.</p>
      <div class="table-scroll"><table id="stab"><thead><tr>${[["name", "Kierunek"], ["hours", "Godz."], ["s1", "Sem. 1"], ["s2", "Sem. 2"], ["ects", "ECTS"], ["n", "Przedm."], ["prac", "% prakt."], ["remote", "% zdal."], ["price", "Cena"], ["pph", "zł/h"]].map(([k, l], i) => `<th scope="col" class="${i ? "num" : ""}" data-k="${k}"><button type="button" aria-label="Sortuj według kolumny ${l}">${l} <span aria-hidden="true">⇅</span></button></th>`).join("")}</tr></thead><tbody></tbody></table></div></div></details>`;
    const rows = P.map(({ p, v }) => ({ p, name: p.name, hours: v.hours, s1: v.semH[0], s2: v.semH[1], ects: v.ects, n: v.n, prac: (100 * v.prac) / v.hours, remote: (100 * v.remote) / v.hours, price: p.minPrice, pph: p.minPrice / v.hours }));
    let sk = "name", sd = 1;
    const draw = () => {
      rows.sort((a, b) => (a[sk] > b[sk] ? sd : a[sk] < b[sk] ? -sd : 0));
      view.querySelectorAll("#stab th").forEach((th) => {
        if (th.dataset.k === sk) th.setAttribute("aria-sort", sd === 1 ? "ascending" : "descending");
        else th.removeAttribute("aria-sort");
      });
      $("#stab tbody").innerHTML = rows.map((r) => `<tr><td>${progLink(r.p)}</td><td class="num">${fmt(r.hours)}</td><td class="num">${fmt(r.s1)}</td><td class="num">${fmt(r.s2)}</td><td class="num">${fmt(r.ects)}</td><td class="num">${r.n}</td><td class="num">${fmt(r.prac)}%</td><td class="num">${fmt(r.remote)}%</td><td class="num">${zl(r.price)}</td><td class="num">${fmt(r.pph, 1)}</td></tr>`).join("");
    };
    $("#stab thead").onclick = (e) => { const th = e.target.closest("[data-k]"); if (!th) return; sd = sk === th.dataset.k ? -sd : 1; sk = th.dataset.k; draw(); };
    draw();
  }

  /* ================= CZAT (reguły, bez LLM) ================= */
  const ALIASES = {
    ads: ["data science", "analiza danych", "adds", "ads"], padb: ["podstawy analityki", "analityki danych w biznesie", "padb", "padw"],
    umad: ["uczenie maszynowe w analityce", "umad"], iissi: ["inżynieria systemów sztucznej", "iissi", "inżynierii systemów ai"],
    plai: ["productlab", "product lab", "plai"], sism: ["sektorze medycznym", "medyczn", "sism"], mwo: ["metody wytwarzania", "mwo"],
    sbd: ["systemy baz danych", "sbd"], erp: ["systemy erp", "erp", "sap"], coisk: ["chmury obliczeniowe", "coisk"],
    cwp: ["cyberbezpieczeństwo w praktyce", "cwp"], ak: ["analiza kryminalna", "kryminaln"], zzbp: ["zintegrowanym bezpieczeństwem", "zzbp"],
  };
  const log = () => $("#chatLog");
  function botSay(html, sugg) {
    const d = document.createElement("div"); d.className = "msg bot";
    d.innerHTML = html + (sugg ? `<div class="sugg">${sugg.map((s) => `<button class="chip" data-say="${esc(s)}">${esc(s)}</button>`).join("")}</div>` : "");
    log().appendChild(d); log().scrollTop = 1e9;
  }
  function meSay(t) { const d = document.createElement("div"); d.className = "msg me"; d.textContent = t; log().appendChild(d); log().scrollTop = 1e9; }
  const recCard = (p, why) => `<div class="rec"><b>${esc(p.name)}</b>${why ? `<span class="small muted">${why}</span><br>` : ""}<a class="btn sm" href="#/kierunek/${p.id}">Profil kierunku →</a></div>`;

  function answer(raw) {
    const t = " " + raw.toLowerCase().replace(/[?!.,;]/g, " ").replace(/\s+/g, " ") + " ";
    const has = (...ws) => ws.some((w) => t.includes(w));
    const wantsHybrid = has("hybryd");
    const wantsOnline = has("online", "on-line", "zdaln");
    const mentioned = programs.filter(p => {
      if (p.familyId === "ads" && wantsHybrid !== wantsOnline && !p.modes.includes(wantsHybrid ? "hybrydowy" : "online")) return false;
      return (ALIASES[p.familyId || p.id] || []).some(alias => t.includes(alias)) || t.includes(p.name.toLowerCase());
    });
    const dataOffers = mentioned.filter(p => p.familyId === "ads");
    if (dataOffers.length === 2) {
      const other = mentioned.find(p => p.familyId !== "ads");
      if (other) return botSay(`Którą ofertę Data Science chcesz porównać z kierunkiem „${esc(other.name)}”?<ul>${dataOffers.map(p => `<li><a href="#/porownaj/${p.id},${other.id}">${esc(p.name)}</a></li>`).join("")}</ul>`);
      return botSay(`AGH prowadzi dwie oferty Data Science. ${dataOffers.map(p => recCard(p, "Jednorazowo " + priceTxt(p) + " · " + fmt(p.main.hours) + " godz.")).join("")}<a href="${dataSciencePair}">Porównaj obie oferty</a>`);
    }
    // pytania faktograficzne o konkretny kierunek
    if (mentioned.length >= 2 && has("porówn", " vs ", "różni", "czy lepsz", "albo")) {
      const [a, b] = mentioned;
      const row = (l, f) => `<tr><td>${l}</td><td class="num">${f(a)}</td><td class="num">${f(b)}</td></tr>`;
      return botSay(`Porównanie:<table class="small" style="margin-top:6px"><thead><tr><th></th><th class="num">${esc(a.name)}</th><th class="num">${esc(b.name)}</th></tr></thead><tbody>
        ${row("Godziny", (p) => fmt(p.main.hours))}${row("ECTS", (p) => fmt(p.main.ects))}${row("Cena", (p) => priceTxt(p))}${row("% praktyki", (p) => fmt((100 * p.main.prac) / p.main.hours) + "%")}${row("Próg", (p) => p.prof.level)}${row("Tryb", (p) => esc(modeTxt(p)))}
        </tbody></table><p class="small">Podobieństwo programów: <b>${fmt(cosine(a.union.comp, b.union.comp) * 100)}%</b>.</p>${recCard(a, "")}${recCard(b, "")}`);
    }
    if (mentioned.length === 1) {
      const p = mentioned[0], v = p.main;
      if (p.familyId === "ads" && has("koszt", "cen", "opłat", "płat", "wpisow", "raty", "ratach", "ile zł")) {
        const payment = p.offers[0].payments;
        return botSay(`<b>${esc(p.name)}</b><p>Jednorazowo ${priceTxt(p)}. Przy płatności za semestry zapłacisz ${payment.semesters.map(zl).join(" + ")} (${zl(sum(payment.semesters))} łącznie). Wpisowe w wysokości ${zl(payment.creditedFee)} AGH odlicza od czesnego.</p>${recCard(p, "")}`);
      }
      if (has("kosztuj", "cena", "koszt", "płat", "ile zł", "drogi")) return botSay(`<b>${esc(p.name)}</b> kosztuje ${p.offers.map((o) => `${zl(o.price)}${p.offers.length > 1 ? " (" + esc(offerLabel(p, o)) + ")" : ""}`).join(", ")}. To ok. <b>${fmt(p.minPrice / v.hours)} zł</b> za godzinę zajęć.${recCard(p, "")}`);
      if (has("godzin", "ile trwa", "czas trwania", "semestr")) return botSay(`<b>${esc(p.name)}</b>: ${p.sems.length} semestry, łącznie <b>${fmt(v.hours)} h</b> (sem. 1: ${fmt(v.semH[0])} h, sem. 2: ${fmt(v.semH[1])} h), ${fmt(v.ects)} ECTS, ${fmt((100 * v.prac) / v.hours)}% zajęć praktycznych.${recCard(p, "")}`);
      if (has("przedmiot", "czego się naucz", "program", "uczą", "plan")) return botSay(`Przedmioty – <b>${esc(p.name)}</b>${p.paths.length ? " (" + esc(v.path) + ")" : ""}:<br>${p.sems.map((s) => `<b>Sem. ${s.idx}:</b> ${v.subs.filter((x) => x.sem === s.idx).map((x) => esc(x.name)).join(", ")}`).join("<br>")}${recCard(p, "")}`);
      if (has("wymaga", "warunk", "kto może", "dla kogo", "bez doświadcz", "programowani")) return botSay(`<b>${esc(p.name)}</b> – próg wejścia: <b>${esc(p.prof.level)}</b>.<br><span class="small">${esc((p.sec.wymagania || p.sec.do || "").slice(0, 420))}…</span>${recCard(p, "")}`);
      if (has("online", "zdal", "tryb", "stacjonar", "hybryd")) return botSay(`<b>${esc(p.name)}</b> – tryb: <b>${esc(modeTxt(p))}</b>; ${fmt((100 * v.remote) / v.hours)}% godzin oznaczono jako zajęcia zdalne.${recCard(p, "")}`);
      if (has("rol", "stanowisk", "prac", "zawód", "kariera")) { const rs = rolesForProgram(p).slice(0, 4); return botSay(`Po <b>${esc(p.name)}</b> najlepiej pasujące role: ${rs.map((x) => `<a href="#/role/${x.r.id}">${esc(x.r.name)}</a> (${x.s}%)`).join(", ")}.${recCard(p, "")}`); }
      return botSay(`<b>${esc(p.name)}</b>: ${esc(p.prof.pitch)}<br>${fmt(v.hours)} h · ${fmt(v.ects)} ECTS · ${priceTxt(p)} · ${esc(modeTxt(p))}${recCard(p, "")}`, ["Ile kosztuje " + p.name + "?", "Jakie przedmioty ma " + p.name + "?", "Jakie role po " + p.name + "?"]);
    }
    // zapytania globalne
    if (has("najtańsz", "najtańs", "tanie", "tani ")) { const l = [...programs].sort((a, b) => a.minPrice - b.minPrice).slice(0, 3); return botSay("Najtańsze kierunki:" + l.map((p) => recCard(p, zl(p.minPrice))).join("")); }
    if (has("najwięcej godzin", "najdłuż", "najobszern")) { const l = [...programs].sort((a, b) => b.main.hours - a.main.hours).slice(0, 3); return botSay("Najobszerniejsze programy:" + l.map((p) => recCard(p, fmt(p.main.hours) + " h")).join("")); }
    if (has("lista", "wszystkie kierunki", "jakie kierunki", "jakie studia są", "co oferuj")) return botSay("W katalogu jest " + programs.length + " ofert:<br>" + programs.map((p) => `• ${progLink(p)}`).join("<br>"));
    // dopasowanie wg kompetencji i ról
    const w = {}, found = [];
    for (const r of K.ROLE_WORDS) if (r.k.some((k) => t.includes(k))) { const role = ROLE[r.role]; found.push(role.name); role.need.forEach((c) => (w[c] = (w[c] || 0) + 2)); role.nice.forEach((c) => (w[c] = (w[c] || 0) + 0.7)); }
    for (const s of K.SYNONYMS) { const hit = s.k.find((k) => t.includes(k)); if (hit) { found.push(hit.trim()); s.comp.forEach((c) => (w[c] = (w[c] || 0) + 1)); } }
    const noProg = has("nie programuj", "bez programow", "nie umiem program", "nie znam program", "nietechniczn", "humanist", "bez doświadczenia it", "nie jestem informatyk");
    const advanced = has("zaawansowan", "doświadczony", "senior", "już programuj", "znam python");
    const wantOnline = has("online", "zdalnie", "zdaln", "z domu");
    const budget = (t.match(/do (\d[\d ]{3,6})/) || [])[1];
    if (noProg) { for (const c of Object.keys(w)) if (c.startsWith("prog.")) delete w[c]; found.splice(0, found.length, ...found.filter((f) => !/program|kodow/.test(f))); }
    if (!Object.keys(w).length && !noProg && !wantOnline) {
      return botSay("Nie jestem pewien, czego szukasz 🤔. Napisz np. jaką rolę chcesz pełnić, jakie technologie Cię interesują albo zadaj pytanie o konkretny kierunek.", ["Chcę zostać Product Ownerem", "Interesuje mnie AI, ale nie programuję", "Coś o cyberbezpieczeństwie online", "Ile kosztuje Systemy ERP?", "Porównaj Data Science i Uczenie maszynowe w analityce"]);
    }
    const scored = programs.map((p) => {
      const best = p.variants.map((v) => ({ v, s: sum(Object.entries(w), ([c, x]) => x * cov(v, c)) })).sort((a, b) => b.s - a.s)[0];
      let s = best.s / (sum(Object.values(w)) || 1);
      if (noProg) s = s * (p.prof.tech === 1 ? 1.35 : p.prof.tech === 3 ? 0.45 : 0.9) + (p.prof.tech === 1 ? 0.15 : 0);
      if (advanced) s *= p.prof.level === "zaawansowany" ? 1.3 : 1;
      if (wantOnline) s *= p.main.remote / p.main.hours > 0.5 || p.modes.some((m) => /online/.test(m)) ? 1.4 : 0.75;
      if (budget && p.minPrice > +budget.replace(/\s/g, "")) s *= 0.3;
      const reasons = best.v.subs.filter((x) => x.comps.some((c) => w[c])).sort((a, b) => b.total - a.total).slice(0, 3).map((x) => x.name);
      return { p, v: best.v, s, reasons };
    }).filter((x) => x.s > 0.02).sort((a, b) => b.s - a.s).slice(0, 3);
    if (!scored.length) return botSay("Nie znalazłem kierunku dobrze pasującego do tych kryteriów. Spróbuj opisać to inaczej albo skorzystaj z widoku „Pomóż mi wybrać”.", ["Pokaż wszystkie kierunki"]);
    const flags = [noProg && "bez programowania", advanced && "poziom zaawansowany", wantOnline && "zajęcia zdalne", budget && `budżet do ${budget} zł`].filter(Boolean);
    botSay(`Rozpoznałem: ${[...new Set(found)].slice(0, 6).map((f) => `<span class="badge">${esc(f)}</span>`).join(" ")} ${flags.map((f) => `<span class="badge accent">${esc(f)}</span>`).join(" ")}<br>Polecam przyjrzeć się:` +
      scored.map((x, i) => recCard(x.p, `${i === 0 ? "★ najlepsze dopasowanie · " : ""}${x.v.path ? esc(x.v.path) + " · " : ""}${x.reasons.length ? "m.in. " + x.reasons.map(esc).join(", ") : esc(x.p.prof.pitch)}`)).join(""),
      scored[0] ? ["Ile kosztuje " + scored[0].p.name + "?", "Jakie przedmioty ma " + scored[0].p.name + "?"] : null);
  }
  function initChat() {
    const fab = $("#chatFab"), box = $("#chat");
    const toggle = (open) => { box.classList.toggle("open", open); fab.setAttribute("aria-expanded", open); if (open) $("#chatInput").focus(); else fab.focus(); };
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && box.classList.contains("open")) toggle(false); });
    box.addEventListener("click", (event) => { if (event.target.closest('a[href^="#/"]')) toggle(false); });
    fab.onclick = () => toggle(!box.classList.contains("open"));
    $("#chatClose").onclick = () => toggle(false);
    $("#chatForm").onsubmit = (e) => { e.preventDefault(); const v = $("#chatInput").value.trim(); if (!v) return; meSay(v); $("#chatInput").value = ""; setTimeout(() => answer(v), 120); };
    log().addEventListener("click", (e) => { const b = e.target.closest("[data-say]"); if (b) { const v = b.dataset.say; if (v === "Pokaż wszystkie kierunki") { location.hash = "#/katalog"; return; } meSay(v); setTimeout(() => answer(v), 120); } });
    botSay("Cześć! 👋 Powiedz, czego oczekujesz od studiów albo zapytaj o konkretny kierunek.",
      ["Chcę zostać Product Ownerem", "Interesuje mnie AI, ale nie programuję", "Coś o cyberbezpieczeństwie online", "Najtańsze kierunki", "Porównaj Data Science i Uczenie maszynowe w analityce"]);
  }

  /* ================= ROUTER, MOTYW ================= */
  const extraNav = $(".extra-nav"), more = $("#extraNavButton"), appearance = $(".appearance");
  function closeNav() { more.setAttribute("aria-expanded", "false"); }
  more.onclick = () => more.setAttribute("aria-expanded", more.getAttribute("aria-expanded") !== "true");
  document.addEventListener("click", (event) => {
    if (!extraNav.contains(event.target) || event.target.closest(".menu-links a")) closeNav();
    if (!appearance.contains(event.target)) appearance.open = false;
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (appearance.open) { appearance.open = false; appearance.querySelector("summary").focus(); }
    if (more.getAttribute("aria-expanded") === "true") { closeNav(); more.focus(); }
  });
  $(".skip").onclick = (event) => { event.preventDefault(); $("#main-content").focus(); };

  let previousView = null;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  function route(navigated = false) {
    const [, requested = "katalog", arg] = (location.hash || "#/katalog").split("/");
    const routes = { katalog: viewCatalog, porownaj: () => viewComparison(arg), kierunek: () => viewProgram(arg), kompetencje: () => viewCompetencies(arg),
      role: () => viewRoles(arg), przewodnik: viewGuide, statystyki: viewStats };
    const current = Object.hasOwn(routes,requested) ? requested : "katalog";
    for (const link of document.querySelectorAll(".site-nav [data-view]")) {
      const active = link.dataset.view === current || (["kierunek","porownaj"].includes(current) && link.dataset.view === "katalog");
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    }
    extraNav.classList.toggle("active", ["kompetencje","role","statystyki"].includes(current));
    closeNav();
    tip.classList.remove("on");
    hero.innerHTML = "";
    routes[current]();
    const heading = document.querySelector("main h1");
    document.title = (heading?.textContent.trim() || "Przewodnik po studiach podyplomowych") + " · Informatyka AGH";
    const restore = current === "katalog" && ["kierunek", "porownaj"].includes(previousView) && catalogOrigin;
    previousView = current;
    if (current === "katalog") catalogOrigin = null;
    if (restore) {
      const origin = Array.from(view.querySelectorAll("a[href]")).find(a => a.getAttribute("href") === restore.href);
      if (origin) {
        window.scrollTo(0, restore.y);
        origin.focus({preventScroll:true});
        origin.closest("article")?.scrollIntoView({block:"nearest"});
        return;
      }
    }
    window.scrollTo(0,0);
    if (navigated && heading) { heading.tabIndex = -1; heading.focus({preventScroll:true}); }
  }
  function initTheme() {
    const systemTheme = matchMedia("(prefers-color-scheme: dark)");
    let saved, palette = "blue";
    try { palette = localStorage.getItem("pgw-palette") === "green" ? "green" : "blue"; } catch {}
    function applyPalette() {
      document.documentElement.dataset.palette = palette;
      document.querySelector('meta[name="theme-color"]').content = palette === "green" ? "#193d35" : "#203f60";
      document.querySelectorAll('input[name="palette"]').forEach(radio => { radio.checked = radio.value === palette; });
    }
    appearance.addEventListener("change", (event) => {
      if (event.target.name !== "palette") return;
      palette = event.target.value;
      try { localStorage.setItem("pgw-palette", palette); } catch {}
      applyPalette();
    });
    applyPalette();
    try { saved = localStorage.getItem("pgw-theme"); } catch {}
    const toggle = $("#toggleTheme");
    function apply() {
      const dark = saved ? saved === "dark" : systemTheme.matches;
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      const label = dark ? "Włącz jasny motyw" : "Włącz ciemny motyw";
      toggle.innerHTML = icon(dark ? "sun" : "moon") + " " + label;
      toggle.setAttribute("aria-label", label);
      toggle.title = label;
    }
    toggle.onclick = () => {
      saved = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem("pgw-theme", saved); } catch {}
      apply();
    };
    systemTheme.addEventListener("change", apply);
    apply();
  }
  window.addEventListener("hashchange", () => route(true));
  initTheme(); initChat(); route();
})();
