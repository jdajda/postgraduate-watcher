/* Nawigator studiów podyplomowych WI AGH – logika aplikacji (bez zależności zewnętrznych). */
(function () {
  "use strict";
  const O = window.OFFER, K = window.KNOWLEDGE;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n, d = 0) => Number(n).toLocaleString("pl-PL", { maximumFractionDigits: d, minimumFractionDigits: d });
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
  const programs = O.programs.map((p) => {
    const prof = K.PROFILES[p.id] || { area: "Inne", level: "start", tech: 2, audience: [], pitch: "" };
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
    const modes = [...new Set(offers.map((o) => o.mode).filter(Boolean))];
    const sec = offers[0]?.sections || {};
    const prog = { ...p, prof, sems, all, paths, prices, modes, sec, minPrice: Math.min(...prices), maxPrice: Math.max(...prices) };
    prog.variants = (paths.length ? paths : [null]).map((v) => buildVariant(prog, v));
    prog.union = buildVariant(prog, "__all__");
    prog.main = prog.variants[0];
    return prog;
  });
  const PROG = Object.fromEntries(programs.map((p) => [p.id, p]));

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
  const offerLabel = (p, o) => (p.offers.length > 1 && /ścieżka/i.test(o.name) ? o.name.split(/ścieżka/i).pop().replace(/\(.*\)/, "").trim().split(" ").slice(0, 4).join(" ") : o.mode || o.name);
  const modeTxt = (p) => p.modes.join(" / ") || "—";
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
  function viewCatalog() {
    const avgH = sum(programs, (p) => p.main.hours) / programs.length;
    setHero("Studia podyplomowe Wydziału Informatyki AGH",
      "Przeglądaj kierunki według profilu, przedmiotów i kompetencji. Zobacz, które studia przygotowują do konkretnej roli na rynku pracy, albo przejdź drzewko wyboru.",
      [[programs.length, "kierunków"], [new Set(allSubjects.map((s) => s.name.toLowerCase())).size, "unikalnych przedmiotów"], [fmt(avgH), "śr. godzin zajęć"], [`${fmt(Math.min(...programs.map((p) => p.minPrice)) / 1000, 1)}–${fmt(Math.max(...programs.map((p) => p.maxPrice)) / 1000, 1)} tys.`, "cena (zł)"]]);
    const areas = [...new Set(programs.map((p) => p.prof.area))].sort();
    const modes = [...new Set(programs.flatMap((p) => p.modes))].sort();
    view.innerHTML = `
      <div class="filters">
        <input type="search" id="fq" placeholder="Szukaj: nazwa, przedmiot, technologia (np. Python, SAP, AWS)…" value="${esc(state.q)}" style="flex:1 1 280px">
        <label>Próg wejścia <select id="fl"><option value="all">dowolny</option><option value="start">od podstaw</option><option value="średni">średni</option><option value="zaawansowany">zaawansowany</option></select></label>
        <label>Tryb <select id="fm"><option value="all">dowolny</option>${modes.map((m) => `<option>${esc(m)}</option>`).join("")}</select></label>
        <label>Cena do <input type="range" id="fp" min="8000" max="12000" step="100" value="${state.maxPrice}"><b id="fpv">${zl(state.maxPrice)}</b></label>
        <label>Sortuj <select id="fs"><option value="name">nazwa</option><option value="price">cena ↑</option><option value="hours">godziny ↓</option><option value="pph">cena/godz. ↑</option><option value="prac">% praktyki ↓</option></select></label>
      </div>
      <div class="chips" id="fa" style="margin-bottom:12px"><button class="chip" data-area="all" aria-pressed="${state.area === "all"}">Wszystkie obszary</button>${areas.map((a) => `<button class="chip" data-area="${esc(a)}" aria-pressed="${state.area === a}">${esc(a)}</button>`).join("")}</div>
      <div style="margin-bottom:12px">${domainLegend()}</div>
      <div class="grid cards" id="cards"></div>`;
    $("#fl").value = state.level; $("#fm").value = state.mode; $("#fs").value = state.sort;
    const draw = () => {
      const q = state.q.trim().toLowerCase();
      let list = programs.filter((p) =>
        (state.area === "all" || p.prof.area === state.area) && (state.level === "all" || p.prof.level === state.level) &&
        (state.mode === "all" || p.modes.includes(state.mode)) && p.minPrice <= state.maxPrice &&
        (!q || (p.name + " " + p.prof.pitch + " " + p.all.map((s) => s.name).join(" ")).toLowerCase().includes(q)));
      const key = { name: (p) => p.name, price: (p) => p.minPrice, hours: (p) => -p.main.hours, pph: (p) => p.minPrice / p.main.hours, prac: (p) => -p.main.prac / p.main.hours }[state.sort];
      list.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0));
      $("#cards").innerHTML = list.length ? list.map((p) => {
        const hits = q ? p.all.filter((s) => s.name.toLowerCase().includes(q)).map((s) => s.name) : [];
        return `<article class="card pcard">
          <div class="chips"><span class="badge">${esc(p.prof.area)}</span>${levelBadge(p.prof.level)}${p.paths.length ? `<span class="badge outline">${p.paths.length} ścieżki/profile</span>` : ""}</div>
          <h3>${progLink(p)}</h3>
          <p class="muted small" style="margin:0">${esc(p.prof.pitch)}</p>
          ${hits.length ? `<p class="small" style="margin:0">🔎 ${hits.slice(0, 3).map(esc).join(" · ")}</p>` : ""}
          <div class="meta"><div><b>${fmt(p.main.hours)}</b>godzin</div><div><b>${fmt(p.main.ects)}</b>ECTS</div><div><b>${fmt(p.main.n)}</b>przedm.</div><div><b>${fmt((100 * p.main.prac) / p.main.hours)}%</b>praktyki</div></div>
          ${domainBar(p.union)}
          <div class="foot"><span class="small"><b>${priceTxt(p)}</b> · ${esc(modeTxt(p))}</span><a class="btn sm" href="#/kierunek/${p.id}">Profil →</a></div>
        </article>`; }).join("") : `<div class="empty card">Brak kierunków spełniających kryteria.</div>`;
    };
    $("#fq").oninput = (e) => { state.q = e.target.value; draw(); };
    $("#fl").onchange = (e) => { state.level = e.target.value; draw(); };
    $("#fm").onchange = (e) => { state.mode = e.target.value; draw(); };
    $("#fs").onchange = (e) => { state.sort = e.target.value; draw(); };
    $("#fp").oninput = (e) => { state.maxPrice = +e.target.value; $("#fpv").textContent = zl(state.maxPrice); draw(); };
    $("#fa").onclick = (e) => { const b = e.target.closest("[data-area]"); if (!b) return; state.area = b.dataset.area; $("#fa").querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === b)); draw(); };
    draw();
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
    const term = p.offers.map((o) => o.term).find(Boolean);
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
    const sections = [["o", "O studiach"], ["do", "Do kogo skierowane"], ["wymagania", "Wymagania"], ["atuty", "Atuty kierunku"], ["organizacja", "Organizacja"], ["opłaty", "Opłaty"]];
    view.innerHTML = `
      <p class="small" style="margin:16px 0 8px"><a href="#/katalog">← Wszystkie kierunki</a></p>
      <section class="card phead" style="border-top:4px solid var(--brand)">
        <div class="chips"><span class="badge">${esc(p.prof.area)}</span>${levelBadge(p.prof.level)}${p.prof.audience.map((a) => `<span class="badge outline">${esc(a)}</span>`).join("")}</div>
        <h1>${esc(p.name)}</h1>
        <p class="muted" style="margin:0">${esc(p.prof.pitch)}</p>
        <div class="kpi-row">
          <div class="kpi-tile"><b>${fmt(v.hours)}</b><span>godzin zajęć</span></div>
          <div class="kpi-tile"><b>${fmt(v.ects)}</b><span>punktów ECTS</span></div>
          <div class="kpi-tile"><b>${v.n}</b><span>przedmiotów</span></div>
          <div class="kpi-tile"><b>${fmt((100 * v.prac) / v.hours)}%</b><span>zajęć praktycznych</span></div>
          <div class="kpi-tile"><b>${fmt((100 * v.remote) / v.hours)}%</b><span>zajęć zdalnych*</span></div>
          <div class="kpi-tile"><b>${priceTxt(p)}</b><span>cena (${esc(modeTxt(p))})</span></div>
          <div class="kpi-tile"><b>${fmt(p.minPrice / v.hours)} zł</b><span>za godzinę zajęć</span></div>
        </div>
        ${term ? `<p class="small" style="margin:0">📅 Najbliższy termin zapisów: <b>${esc(term)}</b></p>` : ""}
        <div class="chips">${p.offers.map((o) => `<a class="btn" href="${esc(o.url)}" target="_blank" rel="noopener">Oferta${p.offers.length > 1 ? ": " + esc(offerLabel(p, o)) : ""} ↗</a>`).join("")}
          <a class="btn ghost" href="${esc(p.sylUrl)}" target="_blank" rel="noopener">Sylabusy AGH ↗</a>${p.pdf ? `<a class="btn ghost" href="${esc(p.pdf)}" target="_blank" rel="noopener">Pełny opis (PDF) ↗</a>` : ""}</div>
        ${p.paths.length ? `<div><div class="small muted" style="margin-bottom:6px">Wybierz ścieżkę / profil – liczby i plan dotyczą wybranej opcji:</div><div class="chips" id="paths">${p.variants.map((x, i) => `<button class="chip" data-i="${i}" aria-pressed="${i === vi}">${esc(x.path)}</button>`).join("")}</div></div>` : ""}
      </section>

      <h2 class="sec">Plan studiów: semestr 1 i 2</h2>
      <div class="legend" style="margin-bottom:10px"><span><i class="dot" style="background:var(--s-lect)"></i>wykład</span><span><i class="dot" style="background:var(--s-prac)"></i>zajęcia praktyczne (laboratoria, projekty, warsztaty, seminaria)</span><span>przedmioty pogrupowane wg obszarów kompetencji · ostatnia kolumna: ECTS</span></div>
      <div class="grid two">${p.sems.map(semBlock).join("")}</div>

      <div class="grid two" style="margin-top:16px">
        <div class="card pad"><h3>Zestawienie godzin</h3>
          <div class="table-scroll"><table><thead><tr><th>Forma zajęć</th>${p.sems.map((s) => `<th class="num">Sem. ${s.idx}</th>`).join("")}<th class="num">Razem</th></tr></thead><tbody>
          ${Object.keys(formsAll).sort((a, b) => formsAll[b] - formsAll[a]).map((k) => `<tr><td><i class="dot" style="background:${formColors(k)}"></i> ${esc(k)}</td>${p.sems.map((s) => `<td class="num">${fmt(sum(v.subs.filter((x) => x.sem === s.idx), (x) => x.hours[k] || 0))}</td>`).join("")}<td class="num"><b>${fmt(formsAll[k])}</b></td></tr>`).join("")}
          <tr><td><b>Razem</b></td>${v.semH.map((h) => `<td class="num"><b>${fmt(h)}</b></td>`).join("")}<td class="num"><b>${fmt(v.hours)}</b></td></tr>
          <tr><td class="muted">ECTS</td>${p.sems.map((s) => `<td class="num muted">${fmt(sum(v.subs.filter((x) => x.sem === s.idx), (x) => x.ects))}</td>`).join("")}<td class="num muted">${fmt(v.ects)}</td></tr>
          </tbody></table></div>
          <p class="small muted">* godziny oznaczone w sylabusie jako „zajęcia zdalne”${p.id === "ads" ? "; dla wariantu hybrydowego udział zdalny jest mniejszy" : ""}.</p>
        </div>
        <div class="card pad"><h3>Profil kompetencji</h3>
          <div class="bars">${domRows.map((d) => `<div class="bar-row"><span class="lab"><i class="dot" style="background:${dcol(d.id)}"></i> ${esc(d.short)}</span><div class="track"><i style="width:${(100 * v.dom[d.id]) / maxDom}%;background:${dcol(d.id)}" data-tip="<b>${esc(d.name)}</b>${fmt(v.dom[d.id])} h"></i></div><span class="val">${fmt(v.dom[d.id])} h</span></div>`).join("")}</div>
          <h4 style="margin-top:16px">Najmocniejsze kompetencje</h4>
          <div class="chips">${topComp.map(([c, h]) => `<a class="chip" href="#/kompetencje/${c}" style="text-decoration:none"><i class="dot" style="background:${dcol(COMP[c].domain)}"></i>${esc(COMP[c].name)} <b>${fmt(h)} h</b></a>`).join("")}</div>
        </div>
      </div>

      <h2 class="sec">Drzewko kompetencji kierunku</h2>
      <p class="small muted">Kierunek → obszar → kompetencja → przedmiot. Kliknij węzeł z ▸, aby rozwinąć przedmioty; Ctrl/⌘+klik na kompetencji otwiera jej widok.</p>
      <div id="ptree"></div>

      <div class="grid two" style="margin-top:16px">
        <div class="card pad"><h3>Do jakich ról przygotowuje</h3><p class="small muted">Dopasowanie = pokrycie kompetencji niezbędnych (waga 2) i przydatnych (waga 1) godzinami zajęć.</p><div class="bars">${roleRows}</div></div>
        <div class="card pad"><h3>Powiązane kierunki</h3>
          ${rel.map(({ q, sim, shared }) => `<div style="padding:8px 0;border-bottom:1px solid var(--border)"><div style="display:flex;justify-content:space-between;gap:8px"><b>${progLink(q)}</b><span class="badge">${fmt(sim * 100)}% podobieństwa</span></div>
            <div class="cov">${shared.slice(0, 6).map((c) => `<span>${esc(COMP[c].name)}</span>`).join("") || '<span>uzupełniający profil</span>'}</div></div>`).join("")}
          <h3 style="margin-top:18px">Powiązane kursy i szkolenia</h3>
          ${rc.length ? rc.map(({ c }) => `<div style="padding:6px 0;border-bottom:1px dashed var(--border)"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)} ↗</a><div class="small muted">${esc(c.org)}${c.price ? " · " + zl(c.price) : ""}</div></div>`).join("") : '<p class="muted small">Brak bezpośrednio powiązanych szkoleń.</p>'}
        </div>
      </div>

      <h2 class="sec">Opis kierunku</h2>
      <div class="card pad prose">
        ${sections.filter(([k]) => p.sec[k]).map(([k, t], i) => `<details ${i < 2 ? "open" : ""}><summary>${t}</summary><p>${esc(p.sec[k])}</p></details>`).join("")}
        ${kier ? `<p class="small muted" style="margin-top:12px">Kierownik studiów: ${esc(kier)}</p>` : ""}
        <p class="small muted">Źródła: podyplomowe.informatyka.agh.edu.pl, sylabusy.agh.edu.pl (stan na ${esc(O.generated)}).</p>
      </div>`;
    const pt = $("#paths");
    if (pt) pt.onclick = (e) => { const b = e.target.closest("[data-i]"); if (!b) return; state.path[id] = +b.dataset.i; viewProgram(id); };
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
    setHero("Drzewko kompetencji", "Obszar → kompetencja → kierunki i przedmioty. Zobacz, gdzie w ofercie uczy się danej umiejętności, oraz jak kierunki są ze sobą powiązane wspólnymi kompetencjami.");
    const compList = K.DOMAINS.map((d) => ({ d, comps: K.COMPETENCIES.filter((c) => c.domain === d.id).map((c) => ({ c, n: compPrograms(c.id).length })).filter((x) => x.n) }));
    view.innerHTML = `
      <div class="grid side" style="margin-top:18px">
        <aside class="card pad ctree" aria-label="Drzewo kompetencji"><h3>Kompetencje</h3>
          <ul>${compList.map(({ d, comps }) => `<li><details open><summary style="display:flex;gap:6px;align-items:center;padding:4px 0"><i class="dot" style="background:${dcol(d.id)}"></i>${esc(d.name)}</summary>
            <ul>${comps.map(({ c, n }) => `<li><button class="node ${c.id === state.compSel ? "sel" : ""}" data-c="${c.id}">${esc(c.name)}<span class="cnt">${n} kier.</span></button></li>`).join("")}</ul></details></li>`).join("")}</ul>
        </aside>
        <section id="cdetail"></section>
      </div>
      <h2 class="sec">Mapa powiązań: kierunek × kompetencja</h2>
      <p class="small muted">Liczba godzin zajęć rozwijających kompetencję (godziny przedmiotu dzielone równo między jego kompetencje). Kolumny wspólne dla wielu wierszy pokazują powiązania między kierunkami.</p>
      <div class="chips" id="hdom" style="margin-bottom:10px"><button class="chip" data-d="all" aria-pressed="${state.heatDom === "all"}">Wszystkie obszary</button>${K.DOMAINS.map((d) => `<button class="chip" data-d="${d.id}" aria-pressed="${state.heatDom === d.id}"><i class="dot" style="background:${dcol(d.id)}"></i>${esc(d.short)}</button>`).join("")}</div>
      <div class="card pad table-scroll" id="heat"></div>
      <h2 class="sec">Drzewko kompetencji wybranego kierunku</h2>
      <div class="filters"><label>Kierunek <select id="cprog">${programs.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label></div>
      <div id="ctree2"></div>`;
    $("#cprog").value = state.compProg;
    view.querySelector(".ctree").onclick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; history.replaceState(null, "", "#/kompetencje/" + b.dataset.c); state.compSel = b.dataset.c; view.querySelectorAll(".ctree .node").forEach((x) => x.classList.toggle("sel", x === b)); drawDetail(); };
    $("#hdom").onclick = (e) => { const b = e.target.closest("[data-d]"); if (!b) return; state.heatDom = b.dataset.d; $("#hdom").querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === b)); drawHeat(); };
    $("#cprog").onchange = (e) => { state.compProg = e.target.value; drawTree2(); };
    function drawDetail() {
      const c = COMP[state.compSel], list = compPrograms(c.id), max = Math.max(...list.map((x) => x.h), 1);
      const roles = K.ROLES.filter((r) => r.need.includes(c.id) || r.nice.includes(c.id));
      const crs = courses.filter((x) => x.comps.includes(c.id));
      $("#cdetail").innerHTML = `<div class="card pad">
        <div class="chips"><span class="badge"><i class="dot" style="background:${dcol(c.domain)}"></i>${esc(DOM[c.domain].name)}</span></div>
        <h2 style="margin-top:8px">${esc(c.name)}</h2>
        <p class="muted small">Uczona na ${list.length} kierunkach w łącznym wymiarze ${fmt(sum(list, (x) => x.h))} h.</p>
        ${list.map(({ p, h, subs }) => `<div style="padding:9px 0;border-bottom:1px solid var(--border)">
          <div class="bar-row" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 54px"><a class="lab" href="#/kierunek/${p.id}"><b>${esc(p.name)}</b></a><div class="track"><i style="width:${(100 * h) / max}%;background:${dcol(c.domain)}"></i></div><span class="val">${h} h</span></div>
          <div class="cov">${subs.map((s) => `<span title="Semestr ${s.sem}">${esc(s.name)} · ${s.total} h${s.path ? " · " + esc(s.path.split(":")[0]) : ""}</span>`).join("")}</div></div>`).join("")}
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
    setHero("Od roli na rynku do kierunku studiów", "Wybierz stanowisko, a zobaczysz, na których studiach znajdziesz treści niezbędne i przydatne w tej roli – wraz z konkretnymi przedmiotami i luką kompetencyjną.");
    const groups = [...new Set(K.ROLES.map((r) => r.group))];
    view.innerHTML = `<div class="grid side" style="margin-top:18px">
      <aside class="card pad"><input type="search" id="rq" placeholder="Szukaj roli…" value="${esc(state.roleQ)}" style="width:100%;margin-bottom:10px"><div id="rlist" class="ctree"></div></aside>
      <section id="rdetail"></section></div>`;
    const drawList = () => {
      const q = state.roleQ.toLowerCase();
      $("#rlist").innerHTML = groups.map((g) => { const rs = K.ROLES.filter((r) => r.group === g && (!q || (r.name + r.desc).toLowerCase().includes(q)));
        return rs.length ? `<div class="small muted" style="margin:10px 0 4px;text-transform:uppercase;letter-spacing:.3px">${esc(g)}</div>${rs.map((r) => `<button class="node ${r.id === state.roleSel ? "sel" : ""}" data-r="${r.id}">${esc(r.name)}<span class="cnt">${rankForRole(r)[0]?.score || 0}%</span></button>`).join("")}` : ""; }).join("");
    };
    $("#rq").oninput = (e) => { state.roleQ = e.target.value; drawList(); };
    $("#rlist").onclick = (e) => { const b = e.target.closest("[data-r]"); if (!b) return; state.roleSel = b.dataset.r; history.replaceState(null, "", "#/role/" + b.dataset.r); drawList(); drawDetail(); };
    const drawDetail = () => {
      const r = ROLE[state.roleSel], rank = rankForRole(r);
      const covClass = (x) => (x >= 1 ? "full" : x > 0 ? "part" : "none");
      const top = rank.filter((x) => x.score >= 10);
      $("#rdetail").innerHTML = `<div class="card pad">
        <span class="badge">${esc(r.group)}</span>
        <h2 style="margin-top:8px">${esc(r.name)}</h2><p class="muted">${esc(r.desc)}</p>
        <div class="grid two"><div><h4>Niezbędne kompetencje</h4><div class="chips">${r.need.map((c) => `<a class="chip" style="text-decoration:none" href="#/kompetencje/${c}"><i class="dot" style="background:${dcol(COMP[c].domain)}"></i>${esc(COMP[c].name)}</a>`).join("")}</div></div>
        <div><h4>Przydatne kompetencje</h4><div class="chips">${r.nice.map((c) => `<a class="chip" style="text-decoration:none" href="#/kompetencje/${c}"><i class="dot" style="background:${dcol(COMP[c].domain)}"></i>${esc(COMP[c].name)}</a>`).join("")}</div></div></div>
        <h3 style="margin-top:20px">Kierunki z treściami dla tej roli</h3>
        <p class="small muted">Zielone – kompetencja w pełni pokryta (≥ ${FULL_HOURS} h), pomarańczowe – częściowo, przekreślone – brak w programie.</p>
        ${top.length ? top.map((x, i) => { const keySubs = x.v.subs.filter((s) => s.comps.some((c) => r.need.includes(c) || r.nice.includes(c)));
          return `<div class="rank"><span class="n">${i + 1}</span>
          <div><b>${progLink(x.p)}</b>${x.v.path ? ` <span class="path-tag">${esc(x.v.path)}</span>` : ""}
            <div class="cov">${r.need.map((c) => `<span class="${covClass(cov(x.v, c))}" title="niezbędna · ${fmt(x.v.comp[c] || 0)} h">★ ${esc(COMP[c].name)}</span>`).join("")}${r.nice.map((c) => `<span class="${covClass(cov(x.v, c))}" title="przydatna · ${fmt(x.v.comp[c] || 0)} h">${esc(COMP[c].name)}</span>`).join("")}</div>
            <details class="small" style="margin-top:6px"><summary>Kluczowe przedmioty (${keySubs.length})</summary>${keySubs.map((s) => `${esc(s.name)} <span class="muted">· sem. ${s.sem} · ${s.total} h</span>`).join("<br>")}</details></div>
          <div><div class="scorebar"><i style="width:${x.score}%"></i></div><div class="small muted" style="text-align:right;margin-top:3px"><b>${x.score}%</b> dopasowania</div></div></div>`; }).join("") : `<p class="muted">Żaden kierunek nie pokrywa istotnie tej roli.</p>`}
        <h3 style="margin-top:22px">Drzewko: rola → kompetencje → kierunki</h3>
        <div id="rtree"></div>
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
    setHero("Pomóż mi wybrać studia", "Odpowiedz na 2 pytania – drzewko decyzyjne wskaże kierunki, które najlepiej pasują do Twoich celów i doświadczenia.");
    const steps = [];
    let node = K.TREE, result = null;
    for (let i = 0; ; i++) {
      const choice = state.guide[i];
      steps.push({ node, choice, i });
      if (choice == null) break;
      const opt = node.options[choice];
      if (opt.next) node = opt.next; else { result = opt; break; }
    }
    view.innerHTML = `<div class="grid" style="margin-top:18px;grid-template-columns:minmax(0,1fr)">
      <section class="card pad"><div class="guide-path">${steps.map(({ node, choice, i }) => `<div class="gstep"><span class="bullet">${i + 1}</span><div class="q">${esc(node.q)}</div>
        <div class="gopts">${node.options.map((o, j) => `<button class="gopt ${choice === j ? "chosen" : choice != null ? "dim" : ""}" data-step="${i}" data-opt="${j}">${o.icon ? `<span>${o.icon}</span>` : ""}<span>${esc(o.label)}</span></button>`).join("")}</div></div>`).join("")}
        ${result ? `<div class="gstep"><span class="bullet">✓</span><div class="q">Rekomendacja</div><p class="small muted" style="margin-top:0">${esc(result.why)}</p>
          ${result.result.map((id, k) => { const p = PROG[id]; return `<div class="card pad" style="margin-bottom:10px;${k === 0 ? "border-left:4px solid var(--accent)" : ""}">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${k === 0 ? "★ " : "Alternatywa: "}${progLink(p)}</b>${levelBadge(p.prof.level)}</div>
            <p class="small muted" style="margin:6px 0">${esc(p.prof.pitch)}</p>${domainBar(p.union)}
            <div class="small" style="margin-top:6px">${fmt(p.main.hours)} h · ${fmt(p.main.ects)} ECTS · ${priceTxt(p)} · ${esc(modeTxt(p))}</div>
            <a class="btn sm" style="margin-top:8px" href="#/kierunek/${p.id}">Zobacz profil →</a></div>`; }).join("")}
        </div>` : ""}
        ${state.guide.length ? `<button class="btn ghost sm" id="greset" style="width:fit-content">↺ Zacznij od nowa</button>` : ""}
      </section>
      <section><div class="card pad"><h3>Całe drzewko decyzyjne</h3><p class="small muted">Twoja ścieżka jest podświetlona. Kliknij gałąź oznaczoną ▸, aby ją rozwinąć; kliknij kierunek, aby otworzyć profil.</p><div id="gtree"></div></div></section>
    </div>`;
    view.querySelectorAll(".gopt").forEach((b) => (b.onclick = () => { const i = +b.dataset.step; state.guide = state.guide.slice(0, i); state.guide[i] = +b.dataset.opt; viewGuide(); }));
    const rs = $("#greset"); if (rs) rs.onclick = () => { state.guide = []; viewGuide(); };
    const drawT = () => {
      const g = state.guide;
      const root = { label: "Start", r: 8, color: "var(--accent)", hl: true, children: K.TREE.options.map((o, i) => ({
        label: o.label, color: "var(--brand)", hl: g[0] === i, children: o.next.options.map((o2, j) => ({
          label: o2.label, color: "var(--brand-strong)", hl: g[0] === i && g[1] === j, r: 4.5,
          children: o2.result.map((id, k) => ({ label: (k === 0 ? "★ " : "") + PROG[id].name, color: k === 0 ? "var(--accent)" : "var(--text-3)", r: 4, href: `/kierunek/${id}`, hl: g[0] === i && g[1] === j && k === 0 })),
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
    setHero("Statystyki oferty", "Porównanie kierunków: wymiar godzin, struktura zajęć, cena, udział zajęć praktycznych i zdalnych oraz pokrycie obszarów kompetencji.",
      [[fmt(tot), "godzin w całej ofercie"], [fmt(sum(P, (x) => x.v.ects)), "punktów ECTS"], [fmt(allSubjects.length), "pozycji w planach"], [fmt(sum(P, (x) => x.p.minPrice) / sum(P, (x) => x.v.hours), 1) + " zł", "śr. cena za godzinę"], [fmt((100 * sum(P, (x) => x.v.prac)) / tot) + "%", "zajęć praktycznych"]]);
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
      <div class="grid two" style="margin-top:18px">
        <div class="card pad"><h3>Łączna liczba godzin</h3><div class="legend" style="margin-bottom:10px"><span><i class="dot" style="background:var(--s-lect)"></i>wykłady</span><span><i class="dot" style="background:var(--s-prac)"></i>zajęcia praktyczne</span></div>
          ${barChart(by((x) => x.v.hours).map((x) => ({ p: x.p, parts: [{ v: x.v.lect, c: "var(--s-lect)", l: "wykłady" }, { v: x.v.prac, c: "var(--s-prac)", l: "zajęcia praktyczne" }] })), { f: (v) => fmt(v) + " h" })}
          <p class="small muted">Dla kierunków ze ścieżkami pokazano pierwszą ścieżkę / profil.</p></div>
        <div class="card pad"><h3>Cena za godzinę zajęć</h3>
          ${barChart(by((x) => x.p.minPrice / x.v.hours, false).map((x) => ({ p: x.p, parts: [{ v: x.p.minPrice / x.v.hours, c: "var(--brand)", l: "cena / godz." }] })), { f: (v) => fmt(v) + " zł" })}
          <p class="small muted">Najniższa cena kierunku podzielona przez liczbę godzin zajęć.</p></div>
        <div class="card pad"><h3>Udział zajęć praktycznych</h3>
          ${barChart(by((x) => x.v.prac / x.v.hours).map((x) => ({ p: x.p, parts: [{ v: (100 * x.v.prac) / x.v.hours, c: "var(--s-prac)", l: "praktyka" }] })), { f: (v) => fmt(v) + "%", max: 100 })}</div>
        <div class="card pad"><h3>Udział zajęć zdalnych</h3>
          ${barChart(by((x) => x.v.remote / x.v.hours).map((x) => ({ p: x.p, parts: [{ v: (100 * x.v.remote) / x.v.hours, c: "var(--brand)", l: "zdalnie" }] })), { f: (v) => fmt(v) + "%", max: 100 })}
          <p class="small muted">Wg oznaczeń „zajęcia zdalne” w sylabusach.</p></div>
      </div>
      <h2 class="sec">Obszary kompetencji w kierunkach (godziny)</h2>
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
      <h2 class="sec">Tabela zbiorcza</h2>
      <div class="card pad table-scroll"><table id="stab"><thead><tr>${[["name", "Kierunek"], ["hours", "Godz."], ["s1", "Sem. 1"], ["s2", "Sem. 2"], ["ects", "ECTS"], ["n", "Przedm."], ["prac", "% prakt."], ["remote", "% zdal."], ["price", "Cena"], ["pph", "zł/h"]].map(([k, l], i) => `<th class="${i ? "num" : ""}" data-k="${k}" style="cursor:pointer">${l} ⇅</th>`).join("")}</tr></thead><tbody></tbody></table></div>`;
    const rows = P.map(({ p, v }) => ({ p, name: p.name, hours: v.hours, s1: v.semH[0], s2: v.semH[1], ects: v.ects, n: v.n, prac: (100 * v.prac) / v.hours, remote: (100 * v.remote) / v.hours, price: p.minPrice, pph: p.minPrice / v.hours }));
    let sk = "name", sd = 1;
    const draw = () => {
      rows.sort((a, b) => (a[sk] > b[sk] ? sd : a[sk] < b[sk] ? -sd : 0));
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
    const mentioned = programs.filter((p) => ALIASES[p.id].some((a) => t.includes(a)) || t.includes(p.name.toLowerCase()));
    const has = (...ws) => ws.some((w) => t.includes(w));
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
    if (has("lista", "wszystkie kierunki", "jakie kierunki", "jakie studia są", "co oferuj")) return botSay("W ofercie jest " + programs.length + " kierunków:<br>" + programs.map((p) => `• ${progLink(p)}`).join("<br>"));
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
    const toggle = (open) => { box.classList.toggle("open", open); fab.setAttribute("aria-expanded", open); if (open) $("#chatInput").focus(); };
    fab.onclick = () => toggle(!box.classList.contains("open"));
    $("#chatClose").onclick = () => toggle(false);
    $("#chatForm").onsubmit = (e) => { e.preventDefault(); const v = $("#chatInput").value.trim(); if (!v) return; meSay(v); $("#chatInput").value = ""; setTimeout(() => answer(v), 120); };
    log().addEventListener("click", (e) => { const b = e.target.closest("[data-say]"); if (b) { const v = b.dataset.say; if (v === "Pokaż wszystkie kierunki") { location.hash = "#/katalog"; return; } meSay(v); setTimeout(() => answer(v), 120); } });
    botSay("Cześć! 👋 Powiedz, czego oczekujesz od studiów albo zapytaj o konkretny kierunek.",
      ["Chcę zostać Product Ownerem", "Interesuje mnie AI, ale nie programuję", "Coś o cyberbezpieczeństwie online", "Najtańsze kierunki", "Porównaj Data Science i Uczenie maszynowe w analityce"]);
  }

  /* ================= ROUTER, MOTYW ================= */
  function route() {
    const [, v = "katalog", arg] = (location.hash || "#/katalog").split("/");
    document.querySelectorAll("nav.main a").forEach((a) => a.classList.toggle("active", a.dataset.view === v || (v === "kierunek" && a.dataset.view === "katalog")));
    tip.classList.remove("on");
    ({ katalog: viewCatalog, kierunek: () => viewProgram(arg), kompetencje: () => viewCompetencies(arg), role: () => viewRoles(arg), przewodnik: viewGuide, statystyki: viewStats }[v] || viewCatalog)();
    if (!arg || v !== "kompetencje") window.scrollTo(0, 0);
  }
  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem("pgw-theme"); } catch (e) { /* brak dostępu do storage */ }
    const apply = (t) => {
      if (t) document.documentElement.setAttribute("data-theme", t); else document.documentElement.removeAttribute("data-theme");
      const eff = t || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      document.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.themeSet === eff));
    };
    apply(saved);
    document.querySelectorAll("[data-theme-set]").forEach((b) => (b.onclick = () => { apply(b.dataset.themeSet); try { localStorage.setItem("pgw-theme", b.dataset.themeSet); } catch (e) { /* ignoruj */ } }));
  }
  $("#foot").innerHTML = `Dane: <a href="https://podyplomowe.informatyka.agh.edu.pl" target="_blank" rel="noopener">podyplomowe.informatyka.agh.edu.pl</a> i <a href="https://sylabusy.agh.edu.pl/pl/1/2/22/0/6/63" target="_blank" rel="noopener">sylabusy.agh.edu.pl</a> (rok 2026/2027), pobrane ${esc(O.generated)}. Przypisanie przedmiotów do kompetencji i ról jest heurystyczne (reguły na nazwach przedmiotów). Odświeżenie danych: <code>python3 scripts/scrape.py</code>.`;
  window.addEventListener("hashchange", route);
  initTheme(); initChat(); route();
})();
