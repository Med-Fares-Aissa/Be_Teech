/* =====================================================================
   BE_TEECH · بيتك — console : palette de commandes, alertes temps
   réel et animations. S'appuie sur window.BT_ADMIN (admin.js).
   ===================================================================== */
(() => {
  "use strict";

  const adm = window.BT_ADMIN;
  if (!adm) return;

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const signedIn = () => !$("#shell")?.classList.contains("d-none");

  let orders = [], quotes = [];

  /* ---------------------------------- 1 · ALERTES NOUVELLES VENTES -- */
  const ALERT_KEY = "beteech.admin.alerts";
  let alertsOn = true;
  try { alertsOn = localStorage.getItem(ALERT_KEY) !== "off"; }
  catch (err) { console.warn("Préférence des alertes de vente indisponible :", err); }
  const seen = { orders: null, quotes: null };
  let unread = 0;
  const baseTitle = document.title;

  const bell = document.createElement("button");
  bell.type = "button";
  bell.className = "icon-btn";
  bell.id = "alertBtn";
  const paintBell = () => {
    bell.innerHTML = `<i class="bi bi-bell${alertsOn ? "-fill" : "-slash"}"></i>`;
    bell.title = `Commandes et devis : alertes ${alertsOn ? "activées" : "coupées"}`;
    bell.setAttribute("aria-label", bell.title);
    bell.setAttribute("aria-pressed", String(alertsOn));
  };
  paintBell();
  $("#refreshBtn")?.before(bell);
  bell.addEventListener("click", async () => {
    alertsOn = !alertsOn;
    try { localStorage.setItem(ALERT_KEY, alertsOn ? "on" : "off"); }
    catch { adm.toast("Réglage de vente conservé pour cette page uniquement.", "bi-exclamation-triangle"); }
    paintBell();
    adm.toast(bell.title, alertsOn ? "bi-bell-fill" : "bi-bell-slash");
    if (!alertsOn) { unread = 0; paintTitle(); return; }
    chime();
    if ("Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); }
      catch (err) { console.warn("Notifications système indisponibles :", err); }
    }
  });
  addEventListener("storage", (e) => {
    if (e.key !== ALERT_KEY && e.key !== null) return;
    alertsOn = e.newValue !== "off";
    if (!alertsOn) { unread = 0; paintTitle(); }
    paintBell();
  });

  let audio = null;
  function chime() {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const t = audio.currentTime;
      [880, 1318.5].forEach((f, i) => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t + i * 0.14);
        g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.14 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.14 + 0.5);
        o.connect(g).connect(audio.destination);
        o.start(t + i * 0.14);
        o.stop(t + i * 0.14 + 0.55);
      });
    } catch { /* audio indisponible */ }
  }

  const paintTitle = () => { document.title = unread ? `(${unread}) ● ${baseTitle}` : baseTitle; };
  addEventListener("focus", () => { unread = 0; paintTitle(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { unread = 0; paintTitle(); } });

  function announce(kind, item) {
    if (!alertsOn || !signedIn()) return;
    const isOrder = kind === "orders";
    const who = isOrder ? item.customer?.name : item.name;
    const msg = isOrder
      ? `Nouvelle commande ${item.ref || ""} · ${who || "client"}${item.total ? ` · ${money(item.total)}` : ""}`
      : `Nouveau devis ${item.ref || ""} · ${who || "client"}`;
    adm.toast(msg, isOrder ? "bi-bag-heart-fill" : "bi-chat-square-heart");
    const badge = $(isOrder ? "#navOrders" : "#navQuotes");
    badge?.classList.remove("ping"); void badge?.offsetWidth; badge?.classList.add("ping");
    if (document.hidden) { unread++; paintTitle(); }
    chime();
    if (document.hidden && "Notification" in window && Notification.permission === "granted") {
      try {
        const n = new Notification("BE_TEECH · " + (isOrder ? "Nouvelle commande" : "Nouveau devis"), { body: msg, tag: item._id });
        n.onclick = () => { focus(); adm.goTo(isOrder ? "orders" : "quotes"); n.close(); };
      } catch { /* notifications bloquées */ }
    }
  }

  function diff(kind, rows) {
    const ids = new Set(rows.map((r) => r._id));
    if (seen[kind]) {
      rows.filter((r) => !seen[kind].has(r._id) && r.status === "nouveau" && r.source !== "atelier")
        .slice(0, 3).forEach((r) => announce(kind, r));
    }
    seen[kind] = ids;
  }

  addEventListener("bt:admin-orders", (e) => { orders = e.detail; diff("orders", orders); firstPaint(); });
  addEventListener("bt:admin-quotes", (e) => { quotes = e.detail; diff("quotes", quotes); });
  addEventListener("bt:admin-signout", () => {
    seen.orders = seen.quotes = null;
    orders = []; quotes = []; counted = false;
    unread = 0; paintTitle();
  });

  /* ------------------------------------- 2 · COMPTEURS ANIMÉS ------- */
  let counted = false;
  function countUp(root = document) {
    if (reduceMotion) return;
    $$(".view:not([hidden]):not(#view-stock) .kpi .val", root).forEach((el, k) => {
      const txt = el.textContent;
      const m = txt.match(/-?\d(?:[\d.,]|[\s\u202f\u00a0](?=\d))*/);
      if (!m) return;
      const raw = m[0].replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
      const target = parseFloat(raw);
      if (!Number.isFinite(target) || target === 0) return;
      const decimals = (raw.split(".")[1] || "").length;
      const pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length);
      const dur = 1100, t0 = performance.now() + k * 70;
      const step = (t) => {
        if (!el.isConnected || el.textContent !== el.dataset.cu) return;
        const p = Math.min(Math.max((t - t0) / dur, 0), 1);
        const v = target * (1 - Math.pow(1 - p, 4));
        el.textContent = el.dataset.cu = pre + v.toLocaleString("fr-FR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + post;
        if (p < 1) requestAnimationFrame(step);
        else el.textContent = txt;
      };
      el.textContent = el.dataset.cu = pre + (0).toLocaleString("fr-FR", { minimumFractionDigits: decimals }) + post;
      requestAnimationFrame(step);
    });
  }
  function firstPaint() {
    if (counted) return;
    counted = true;
    requestAnimationFrame(() => countUp());
  }
  addEventListener("bt:admin-view", () => requestAnimationFrame(() => countUp()));

  /* ---------------------------------- 3 · PALETTE DE COMMANDES ------ */
  const ICONS = {
    overview: "bi-grid-1x2", orders: "bi-bag-check", quotes: "bi-chat-square-text", products: "bi-lightbulb",
    categories: "bi-collection", stock: "bi-boxes", revenue: "bi-graph-up-arrow", archives: "bi-archive"
  };
  const click = (sel, view) => () => { if (view) adm.goTo(view); setTimeout(() => $(sel)?.click(), view ? 120 : 0); };
  const search = (view, sel, q) => () => {
    adm.goTo(view);
    const f = $(sel);
    if (!f) return;
    f.value = q;
    f.dispatchEvent(new Event("input", { bubbles: true }));
    setTimeout(() => f.focus(), 150);
  };

  const ACTIONS = [
    ...Object.entries(adm.VIEWS).map(([k, [label, sub]]) => ({ group: "Aller à", icon: ICONS[k], label, sub, run: () => adm.goTo(k) })),
    { group: "Actions", icon: "bi-plus-circle", label: "Nouvelle commande", sub: "Saisir une vente atelier", run: click("#newOrder", "orders") },
    { group: "Actions", icon: "bi-plus-square", label: "Nouveau produit", sub: "Ajouter une fiche au catalogue", run: click("#newProduct", "products") },
    { group: "Actions", icon: "bi-cart-plus", label: "Nouvel achat", sub: "Enregistrer une matière première", run: click("#newSupply", "stock") },
    { group: "Actions", icon: "bi-collection", label: "Nouvel univers", sub: "Créer une famille de produits", run: click("#newCat", "categories") },
    { group: "Actions", icon: "bi-download", label: "Exporter les commandes (CSV)", sub: "Compatible Excel", run: click("#exportOrders", "orders") },
    { group: "Actions", icon: "bi-arrow-clockwise", label: "Relancer le flux temps réel", run: click("#refreshBtn") },
    { group: "Actions", icon: "bi-circle-half", label: "Changer de thème", run: click("#themeBtn") },
    { group: "Actions", icon: "bi-sliders2", label: "Régler les alertes de stock", run: click("#stockSettings", "stock") },
    { group: "Actions", icon: "bi-bell", label: "Activer / couper les alertes de commandes et devis", run: () => bell.click() },
    { group: "Actions", icon: "bi-shop", label: "Ouvrir la boutique", sub: "Nouvel onglet", run: () => open("index.html", "_blank") }
  ];

  const pal = document.createElement("div");
  pal.className = "cmdk";
  pal.hidden = true;
  pal.innerHTML = `
    <div class="cmdk-backdrop" data-close></div>
    <div class="cmdk-panel" role="dialog" aria-modal="true" aria-label="Palette de commandes">
      <div class="cmdk-field">
        <i class="bi bi-command"></i>
        <input id="cmdkInput" type="search" autocomplete="off" spellcheck="false"
               placeholder="Aller à, agir, ou chercher une commande (réf., nom, téléphone)…"
               role="combobox" aria-expanded="true" aria-controls="cmdkList">
        <kbd>Esc</kbd>
      </div>
      <div class="cmdk-list" id="cmdkList" role="listbox"></div>
      <div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span><span><kbd>↵</kbd> valider</span><span class="ms-auto"><kbd>Ctrl</kbd><kbd>K</kbd></span></div>
    </div>`;
  document.body.appendChild(pal);

  const input = $("#cmdkInput"), list = $("#cmdkList");
  let items = [], idx = 0;

  function build() {
    const q = fold(input.value.trim());
    const acts = ACTIONS.filter((a) => !q || fold(`${a.label} ${a.sub || ""} ${a.group}`).includes(q));
    const found = [];
    if (q.length >= 2) {
      orders.filter((o) => fold(`${o.ref} ${o.customer?.name} ${o.customer?.phone}`).includes(q)).slice(0, 5)
        .forEach((o) => found.push({
          group: "Commandes", icon: "bi-receipt", label: `${o.ref || "—"} · ${o.customer?.name || "client"}`,
          sub: `${o.customer?.phone || ""}${o.total ? ` · ${money(o.total)}` : ""}`,
          run: search("orders", "#orderSearch", o.ref || o.customer?.name || "")
        }));
      quotes.filter((x) => fold(`${x.ref} ${x.name} ${x.email} ${x.phone}`).includes(q)).slice(0, 3)
        .forEach((x) => found.push({
          group: "Devis", icon: "bi-chat-square-text", label: `${x.ref || "—"} · ${x.name || "client"}`,
          sub: x.email || x.phone || "", run: search("quotes", "#quoteSearch", x.ref || x.name || "")
        }));
      found.push({ group: "Rechercher", icon: "bi-search", label: `Chercher « ${input.value.trim()} » dans les commandes`,
        run: search("orders", "#orderSearch", input.value.trim()) });
    }
    items = [...found, ...acts];
    idx = 0;
    let g = "";
    list.innerHTML = items.length ? items.map((it, i) => {
      const head = it.group !== g ? `<div class="cmdk-group">${esc((g = it.group))}</div>` : "";
      return `${head}<button type="button" class="cmdk-item${i === 0 ? " active" : ""}" data-i="${i}" role="option" style="--i:${i}">
          <i class="bi ${it.icon}"></i><span class="flex-grow-1 min-w-0"><b>${esc(it.label)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</span>
          <i class="bi bi-arrow-return-left cmdk-enter"></i></button>`;
    }).join("") : `<div class="cmdk-empty"><i class="bi bi-emoji-neutral"></i>Rien ne correspond.</div>`;
  }

  function move(d) {
    const els = $$(".cmdk-item", list);
    if (!els.length) return;
    els[idx]?.classList.remove("active");
    idx = (idx + d + els.length) % els.length;
    els[idx].classList.add("active");
    els[idx].scrollIntoView({ block: "nearest" });
  }
  function run(i) { const it = items[i]; if (!it) return; close(); it.run(); }
  function openPal() {
    if (!pal.hidden || !signedIn()) return;
    input.value = "";
    build();
    pal.hidden = false;
    requestAnimationFrame(() => { pal.classList.add("open"); input.focus(); });
  }
  function close() {
    pal.classList.remove("open");
    setTimeout(() => { pal.hidden = true; }, reduceMotion ? 0 : 220);
  }

  input.addEventListener("input", build);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter") { e.preventDefault(); run(idx); }
  });
  pal.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); close(); }
    if (e.key === "Tab") { e.preventDefault(); input.focus(); }
  });
  pal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) return close();
    const b = e.target.closest("[data-i]");
    if (b) run(+b.dataset.i);
  });
  pal.addEventListener("mousemove", (e) => {
    const b = e.target.closest("[data-i]");
    if (b && +b.dataset.i !== idx) move(+b.dataset.i - idx);
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      pal.hidden ? openPal() : close();
    }
  });

  /* Raccourci visible dans la barre du haut. */
  const hint = document.createElement("button");
  hint.type = "button";
  hint.className = "cmdk-hint d-none d-md-inline-flex";
  hint.innerHTML = `<i class="bi bi-search"></i><span>Rechercher…</span><kbd>Ctrl K</kbd>`;
  hint.addEventListener("click", openPal);
  $("#liveDot")?.before(hint);

  /* Sur téléphone, la même recherche tient dans une icône. */
  const mSearch = document.createElement("button");
  mSearch.type = "button";
  mSearch.className = "icon-btn m-search";
  mSearch.setAttribute("aria-label", "Rechercher une commande, un client…");
  mSearch.innerHTML = `<i class="bi bi-search"></i>`;
  mSearch.addEventListener("click", openPal);
  $("#liveDot")?.after(mSearch);

  /* ------------------------------- 4 · NAVIGATION MOBILE (feuilles) -- */
  /* Deux feuilles qui montent du bas, à portée de pouce :
     « + » pour créer, « Plus » pour tout le reste de la console.     */
  let sheetEl = null, sheetFrom = null;
  const FOCUSABLE = "button:not([disabled]), a[href], input, select, textarea";

  function makeSheet(id, title) {
    const el = document.createElement("div");
    el.className = "sheet";
    el.id = id;
    el.hidden = true;
    el.innerHTML = `
      <div class="sheet-backdrop" data-sheet-close></div>
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-labelledby="${id}T">
        <div class="sheet-grip" aria-hidden="true"></div>
        <div class="sheet-head">
          <h3 id="${id}T">${title}</h3>
          <button type="button" class="icon-btn sm" data-sheet-close aria-label="Fermer"><i class="bi bi-x-lg"></i></button>
        </div>
        <div class="sheet-body"></div>
      </div>`;
    document.body.appendChild(el);
    el.addEventListener("click", (e) => { if (e.target.closest("[data-sheet-close]")) closeSheet(); });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeSheet(); return; }
      if (e.key !== "Tab") return;
      const f = $$(FOCUSABLE, el);
      if (!f.length) return;
      const [first, last] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    dragToClose(el);
    return el;
  }

  function openSheet(el, from) {
    if (sheetEl === el) { closeSheet(); return; }
    if (sheetEl) closeSheet(true);
    sheetEl = el;
    sheetFrom = from || null;
    el.hidden = false;
    from?.setAttribute("aria-expanded", "true");
    from?.classList.add("is-open");
    document.body.classList.add("sheet-open");
    void el.offsetWidth;            /* reflow : la transition part de l'état fermé */
    el.classList.add("open");
    $(".sheet-body " + FOCUSABLE, el)?.focus({ preventScroll: true });
  }

  function closeSheet(instant = false) {
    const el = sheetEl;
    if (!el) return;
    sheetEl = null;
    el.classList.remove("open");
    sheetFrom?.setAttribute("aria-expanded", "false");
    sheetFrom?.classList.remove("is-open");
    document.body.classList.remove("sheet-open");
    const panel = $(".sheet-panel", el);
    const done = () => { el.hidden = true; panel.style.transform = ""; panel.style.transition = ""; };
    if (instant || reduceMotion) done(); else setTimeout(done, 340);
    if (!instant) sheetFrom?.focus({ preventScroll: true });
    sheetFrom = null;
  }

  /* Tirer la feuille vers le bas la referme, comme une app native. */
  function dragToClose(el) {
    const panel = $(".sheet-panel", el);
    let y0 = null, dy = 0, t0 = 0;
    panel.addEventListener("touchstart", (e) => {
      if (panel.scrollTop > 0) return;
      y0 = e.touches[0].clientY; dy = 0; t0 = performance.now();
    }, { passive: true });
    panel.addEventListener("touchmove", (e) => {
      if (y0 == null) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      if (!dy) return;
      e.preventDefault();
      panel.style.transition = "none";
      panel.style.transform = `translateY(${dy}px)`;
    }, { passive: false });
    const end = () => {
      if (y0 == null) return;
      const fast = dy / Math.max(1, performance.now() - t0) > 0.5;
      y0 = null;
      panel.style.transition = "";
      if (dy > 110 || (dy > 40 && fast)) { panel.style.transform = "translateY(110%)"; closeSheet(); }
      else panel.style.transform = "";
    };
    panel.addEventListener("touchend", end);
    panel.addEventListener("touchcancel", end);
  }

  const goAndClick = (view, sel) => {
    closeSheet(true);
    adm.goTo(view);
    setTimeout(() => $(sel)?.click(), 140);
  };

  /* « + » : les quatre saisies de l'atelier. */
  const CREATE = [
    { icon: "bi-bag-plus", label: "Commande", sub: "Vente atelier, Messenger…", view: "orders", sel: "#newOrder" },
    { icon: "bi-lightbulb", label: "Produit", sub: "Nouvelle fiche catalogue", view: "products", sel: "#newProduct" },
    { icon: "bi-cart-plus", label: "Achat", sub: "Matière première", view: "stock", sel: "#newSupply" },
    { icon: "bi-collection", label: "Univers", sub: "Famille de produits", view: "categories", sel: "#newCat" }
  ];
  const createSheet = makeSheet("createSheet", "Créer");
  $(".sheet-body", createSheet).innerHTML = `<div class="create-grid">${CREATE.map((c, i) => `
      <button type="button" class="create-tile" data-create="${i}" style="--i:${i}">
        <span class="ct-ico"><i class="bi ${c.icon}"></i></span>
        <b>${esc(c.label)}</b><small>${esc(c.sub)}</small>
      </button>`).join("")}</div>`;
  createSheet.addEventListener("click", (e) => {
    const t = e.target.closest("[data-create]");
    if (!t) return;
    const c = CREATE[+t.dataset.create];
    goAndClick(c.view, c.sel);
  });

  /* « Plus » : toutes les vues avec leurs compteurs, puis les réglages. */
  const COUNT = { orders: "#navOrders", quotes: "#navQuotes", products: "#navProducts", categories: "#navCats", stock: "#navStock" };
  const moreSheet = makeSheet("moreSheet", "Console atelier");
  function paintMore() {
    const tiles = Object.entries(adm.VIEWS).map(([k, [label, sub]], i) => {
      const c = COUNT[k] ? $(COUNT[k]) : null;
      const n = c ? c.textContent.trim() : "";
      const alert = k === "stock" && c?.classList.contains("alert");
      const hot = k === "quotes" && !$("#tabMore")?.hidden;
      return `<button type="button" class="more-tile${$(`#admNav [data-view="${k}"]`)?.classList.contains("active") ? " active" : ""}" data-more-view="${k}" style="--i:${i}">
          <i class="bi ${ICONS[k]}"></i><b>${esc(label)}</b>
          ${n && n !== "0" ? `<span class="more-n${alert ? " warn" : ""}${hot ? " hot" : ""}">${esc(n)}</span>` : ""}
          <small>${esc(sub)}</small>
        </button>`;
    }).join("");
    const dark = document.documentElement.getAttribute("data-bs-theme") === "dark";
    $(".sheet-body", moreSheet).innerHTML = `
      <div class="more-grid">${tiles}</div>
      <div class="more-tools">
        <button type="button" data-more-act="search"><i class="bi bi-search"></i>Rechercher</button>
        <button type="button" data-more-act="theme"><i class="bi bi-${dark ? "sun" : "moon-stars"}"></i>${dark ? "Mode clair" : "Mode sombre"}</button>
        <button type="button" data-more-act="alerts" aria-pressed="${alertsOn}"><i class="bi bi-bell${alertsOn ? "-fill" : "-slash"}"></i>Alertes ventes</button>
        <button type="button" data-more-act="refresh"><i class="bi bi-arrow-clockwise"></i>Actualiser</button>
        <a href="index.html" data-more-act="shop"><i class="bi bi-shop"></i>Boutique</a>
        <button type="button" data-more-act="out" class="danger"><i class="bi bi-box-arrow-right"></i>Déconnexion</button>
      </div>
      <p class="more-who"><i class="bi bi-person-circle"></i> ${esc($("#whoAmI")?.textContent || "")}</p>`;
  }
  moreSheet.addEventListener("click", (e) => {
    const v = e.target.closest("[data-more-view]");
    if (v) { closeSheet(true); adm.goTo(v.dataset.moreView); return; }
    const a = e.target.closest("[data-more-act]");
    if (!a) return;
    const act = a.dataset.moreAct;
    if (act === "shop") return;
    closeSheet(true);
    if (act === "search") openPal();
    else if (act === "theme") $("#themeBtn")?.click();
    else if (act === "alerts") bell.click();
    else if (act === "refresh") $("#refreshBtn")?.click();
    else if (act === "out") $("#signOut")?.click();
  });

  $("#fabBtn")?.addEventListener("click", (e) => openSheet(createSheet, e.currentTarget));
  $("#moreBtn")?.addEventListener("click", (e) => { paintMore(); openSheet(moreSheet, e.currentTarget); });
  document.body.classList.add("has-sheets");
  addEventListener("bt:admin-view", () => closeSheet(true));
  addEventListener("bt:admin-signout", () => closeSheet(true));
  document.addEventListener("show.bs.modal", () => closeSheet(true));

  /* Indicateur glissant sous l'onglet actif. */
  const tabBar = $("#tabBar"), ink = tabBar && $(".tab-ink", tabBar);
  function moveInk() {
    const b = tabBar && $("button.active", tabBar);
    if (!b || !ink || !b.offsetWidth) return;
    ink.style.setProperty("--x", `${b.offsetLeft + b.offsetWidth / 2}px`);
    ink.classList.add("on");
  }
  addEventListener("bt:admin-view", moveInk);
  addEventListener("resize", moveInk, { passive: true });

  /* Clavier ouvert : la barre d'onglets s'efface pour laisser la place. */
  const TYPING = "textarea, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=date]):not([type=color])";
  document.addEventListener("focusin", (e) => {
    if (e.target.matches?.(TYPING) && !e.target.closest(".modal, .sheet, .cmdk")) document.body.classList.add("is-typing");
  });
  document.addEventListener("focusout", () => setTimeout(() => {
    if (!document.activeElement?.matches?.(TYPING)) document.body.classList.remove("is-typing");
  }, 80));
})();
