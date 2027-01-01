/* =====================================================================
   BE_TEECH · بيتك — couche d'expérience
   Recherche instantanée, favoris, vus récemment, célébrations et
   micro-animations. S'appuie sur window.BT_SHOP exposé par app.js.
   ===================================================================== */
(() => {
  "use strict";

  const shop = window.BT_SHOP;
  if (!shop) return;

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isHome = !!$("#grid");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const live = () => PRODUCTS.filter((p) => !p.hidden);

  /* Réseaux de l'atelier : renseignez une adresse pour afficher l'icône.
     WhatsApp : numéro international sans « + » (ex. "21622345678").   */
  const SOCIAL = { facebook: "", instagram: "", tiktok: "", whatsapp: "" };

  $$(".social-btn").forEach((a) => {
    const net = (a.getAttribute("aria-label") || "").toLowerCase();
    let url = SOCIAL[net] || "";
    if (net === "whatsapp" && url) {
      const id = new URLSearchParams(location.search).get("id");
      const p = id ? PRODUCTS.find((x) => x.id === id) : null;
      const msg = p ? `Bonjour BE_TEECH ! Je suis intéressé(e) par « ${p.name} » : ${location.href}` : "Bonjour BE_TEECH ! J'aimerais commander une lampe.";
      url = `https://wa.me/${url.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`;
    }
    if (!url) { a.remove(); return; }
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
  });
  $$(".social-btn").length || $$("footer .d-flex").forEach((row) => { if (!row.children.length) row.remove(); });

  /* --------------------------------------- 1 · RECHERCHE (Ctrl+K) --- */
  const sp = document.createElement("div");
  sp.className = "sp";
  sp.hidden = true;
  sp.innerHTML = `
    <div class="sp-backdrop" data-sp-close></div>
    <div class="sp-panel" role="dialog" aria-modal="true" aria-label="Rechercher dans la boutique">
      <div class="sp-field">
        <i class="bi bi-search"></i>
        <input id="spInput" type="search" autocomplete="off" spellcheck="false"
               placeholder="Lampe, univers, prénom… ou بالعربية"
               role="combobox" aria-expanded="true" aria-controls="spList" aria-autocomplete="list">
        <button type="button" class="sp-esc" data-sp-close aria-label="Fermer">Esc</button>
      </div>
      <div class="sp-cats" id="spCats"></div>
      <div class="sp-list" id="spList" role="listbox"></div>
      <div class="sp-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> naviguer</span>
        <span><kbd>↵</kbd> ouvrir</span>
        <span class="ms-auto"><kbd>Ctrl</kbd><kbd>K</kbd> ou <kbd>/</kbd></span>
      </div>
    </div>`;
  document.body.appendChild(sp);

  const spInput = $("#spInput"), spList = $("#spList"), spCats = $("#spCats");
  let spItems = [], spIdx = 0, lastFocus = null;

  const mark = (text, q) => {
    const t = String(text ?? "");
    if (!q) return esc(t);
    const i = fold(t).indexOf(q);
    return i === -1 ? esc(t)
      : `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + q.length))}</mark>${esc(t.slice(i + q.length))}`;
  };

  function spSearch() {
    const q = fold(spInput.value.trim());
    const all = live();
    let list, title;
    if (!q) {
      const seen = shop.recent().map(shop.findProduct).filter((p) => p && !p.hidden);
      list = (seen.length ? seen : [...all].sort((a, b) => b.rating - a.rating)).slice(0, 6);
      title = seen.length ? "Vus récemment" : "Les mieux notées";
    } else {
      const words = q.split(/\s+/);
      list = all.map((p) => {
        const name = fold(p.name), hay = `${name} ${fold(p.cat)} ${fold(p.ar)} ${fold(p.blurb)} ${fold(p.badge)}`;
        if (!words.every((w) => hay.includes(w))) return null;
        const score = (name.startsWith(q) ? 4 : 0) + (name.includes(q) ? 2 : 0) + (fold(p.cat).includes(q) ? 1 : 0);
        return { p, score };
      }).filter(Boolean).sort((a, b) => b.score - a.score).map((x) => x.p).slice(0, 8);
      title = list.length ? `${list.length} résultat${list.length > 1 ? "s" : ""}` : "";
    }

    spItems = list;
    spIdx = 0;
    spList.innerHTML = list.length
      ? `<div class="sp-title">${title}</div>` + list.map((p, i) => `
        <a class="sp-item${i === 0 ? " active" : ""}" role="option" id="sp-o${i}" aria-selected="${i === 0}"
           href="product.html?id=${encodeURIComponent(p.id)}" data-sp-i="${i}" style="--i:${i}">
          <span class="sp-thumb">${productShot(p, { still: true })}</span>
          <span class="flex-grow-1 min-w-0">
            <span class="product-cat d-block">${mark(p.cat, q)}</span>
            <b class="d-block text-truncate">${mark(p.name, q)}</b>
            <span class="sp-ar">${esc(p.ar)}</span>
          </span>
          <span class="price">${money(livePrice(p))}</span>
          <i class="bi bi-arrow-return-left sp-enter"></i>
        </a>`).join("")
      : `<div class="sp-empty"><i class="bi bi-lightbulb"></i>
           <p class="mb-1">Aucun modèle pour « ${esc(spInput.value)} »</p>
           <p class="small mb-3">Notre atelier peut le graver pour vous, sur-mesure.</p>
           ${$("#quoteOpen") ? `<button type="button" class="btn-bt btn-glow btn-sm-bt" data-sp-quote><i class="bi bi-pencil"></i> Demander un devis</button>` : ""}
         </div>`;
    spInput.setAttribute("aria-activedescendant", list.length ? "sp-o0" : "");
  }

  function spCatsPaint() {
    const cats = [...new Set(live().map((p) => p.cat))];
    spCats.innerHTML = cats.map((c) =>
      `<button type="button" class="sp-cat" data-sp-cat="${esc(c)}"><i class="bi bi-${roomIcon(c)}"></i>${esc(c)}</button>`).join("");
    spCats.classList.toggle("d-none", !cats.length);
  }

  function spMove(d) {
    if (!spItems.length) return;
    const els = $$(".sp-item", spList);
    els[spIdx]?.classList.remove("active");
    els[spIdx]?.setAttribute("aria-selected", "false");
    spIdx = (spIdx + d + els.length) % els.length;
    els[spIdx].classList.add("active");
    els[spIdx].setAttribute("aria-selected", "true");
    els[spIdx].scrollIntoView({ block: "nearest" });
    spInput.setAttribute("aria-activedescendant", els[spIdx].id);
  }

  function spPick(i) {
    const p = spItems[i];
    if (!p) return;
    spClose();
    if (isHome && shop.hasQuickView) shop.openQuickView(p.id);
    else location.href = `product.html?id=${encodeURIComponent(p.id)}`;
  }

  function spOpen() {
    if (!sp.hidden) return;
    lastFocus = document.activeElement;
    spCatsPaint();
    spInput.value = "";
    spSearch();
    sp.hidden = false;
    document.documentElement.classList.add("sp-lock");
    requestAnimationFrame(() => { sp.classList.add("open"); spInput.focus(); });
  }

  function spClose() {
    if (sp.hidden) return;
    sp.classList.remove("open");
    document.documentElement.classList.remove("sp-lock");
    setTimeout(() => { sp.hidden = true; }, reduceMotion ? 0 : 260);
    lastFocus?.focus?.();
  }

  spInput.addEventListener("input", spSearch);
  spInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); spMove(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); spMove(-1); }
    else if (e.key === "Enter") { e.preventDefault(); spPick(spIdx); }
  });
  sp.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); spClose(); }
    if (e.key === "Tab") { e.preventDefault(); spInput.focus(); }
  });
  sp.addEventListener("click", (e) => {
    if (e.target.closest("[data-sp-close]")) return spClose();
    const item = e.target.closest("[data-sp-i]");
    if (item && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); return spPick(+item.dataset.spI); }
    const cat = e.target.closest("[data-sp-cat]");
    if (cat) { spClose(); return jumpToCat(cat.dataset.spCat); }
    if (e.target.closest("[data-sp-quote]")) {
      const need = spInput.value.trim();
      spClose();
      $("#quoteOpen")?.click();
      if (need) setTimeout(() => { const f = $("#qNeed"); if (f && !f.value) f.value = need; }, 50);
    }
  });
  sp.addEventListener("mousemove", (e) => {
    const item = e.target.closest("[data-sp-i]");
    if (item && +item.dataset.spI !== spIdx) spMove(+item.dataset.spI - spIdx);
  });

  $("#searchBtn")?.addEventListener("click", spOpen);
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); sp.hidden ? spOpen() : spClose(); }
    else if (e.key === "/" && !typing && !$(".modal.show, .offcanvas.show")) { e.preventDefault(); spOpen(); }
  });

  /* ------------------------------------ 2 · SAUT VERS UN UNIVERS ---- */
  function jumpToCat(cat) {
    if (!isHome) { location.href = `index.html?cat=${encodeURIComponent(cat)}#collection`; return; }
    const chip = $$("#filters .chip").find((c) => c.dataset.filter === cat);
    chip?.click();
    $("#collection")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  }

  /* Liens du pied de page et tout autre lien vers un univers. */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-cat-jump]");
    if (!a) return;
    if (!isHome && a.getAttribute("href")) return;
    e.preventDefault();
    jumpToCat(a.dataset.catJump);
  });

  /* Pied de page : les univers réels du catalogue, pas une liste figée. */
  function paintFooterCats() {
    const ul = $("[data-foot-cats]");
    if (!ul || typeof ROOMS === "undefined" || !ROOMS.length) return;
    const count = (k) => (typeof PRODUCTS !== "undefined" ? PRODUCTS.filter((p) => p.cat === k).length : 0);
    ul.innerHTML = ROOMS.slice().sort((a, b) => count(b.key) - count(a.key)).slice(0, 5).map((r) =>
      `<li><a href="index.html?cat=${encodeURIComponent(r.key)}#collection" data-cat-jump="${esc(r.key)}">${esc(r.key)}</a></li>`).join("");
  }
  paintFooterCats();
  addEventListener("bt:categories", () => setTimeout(paintFooterCats, 0));
  addEventListener("bt:products", () => setTimeout(paintFooterCats, 0));

  /* index.html?cat=Amour : le filtre s'applique dès que la grille existe. */
  if (isHome) {
    const wanted = new URLSearchParams(location.search).get("cat");
    if (wanted) {
      const tryApply = () => {
        const chip = $$("#filters .chip").find((c) => c.dataset.filter === wanted);
        if (!chip) return false;
        chip.click();
        $("#collection")?.scrollIntoView();
        // Certains navigateurs refusent replaceState sur file:// : l'URL reste telle quelle.
        try { history.replaceState(null, "", `${location.pathname}#collection`); } catch { /* sans effet */ }
        return true;
      };
      if (!tryApply()) {
        let done = false;
        addEventListener("bt:products", () => setTimeout(() => { if (!done) done = tryApply(); }, 0));
      }
    }
  }

  /* ------------------------------------------- 3 · FAVORIS ---------- */
  const wd = document.createElement("div");
  wd.className = "offcanvas offcanvas-end";
  wd.id = "wishDrawer";
  wd.tabIndex = -1;
  wd.style.width = "min(440px, 92vw)";
  wd.setAttribute("aria-labelledby", "wishTitle");
  wd.innerHTML = `
    <div class="offcanvas-header">
      <div>
        <h5 class="display-font mb-0" id="wishTitle">Vos favoris</h5>
        <span class="product-cat" id="wishSub">—</span>
      </div>
      <button class="icon-btn" data-bs-dismiss="offcanvas" aria-label="Fermer"><i class="bi bi-x-lg"></i></button>
    </div>
    <div class="offcanvas-body" id="wishLines"></div>
    <div class="p-4 border-top d-none" id="wishFoot" style="border-color:var(--bt-line)!important">
      <button class="btn-bt btn-glow w-100" type="button" id="wishAll" data-ripple><i class="bi bi-bag-plus"></i> Tout ajouter au panier</button>
    </div>`;
  document.body.appendChild(wd);
  const wdCanvas = new bootstrap.Offcanvas(wd);

  function renderWish() {
    const items = shop.store.wish.map(shop.findProduct).filter((p) => p && !p.hidden);
    $("#wishSub").textContent = items.length ? `${items.length} modèle${items.length > 1 ? "s" : ""} gardé${items.length > 1 ? "s" : ""} de côté` : "Rien pour l'instant";
    $("#wishFoot").classList.toggle("d-none", items.length < 2);
    $("#wishLines").innerHTML = items.length
      ? items.map((p, i) => `
        <div class="cart-line wish-line" style="animation-delay:${i * 60}ms" data-line="${esc(p.id)}">
          <a class="cart-thumb" href="product.html?id=${encodeURIComponent(p.id)}">${productShot(p, { still: true })}</a>
          <div class="flex-grow-1 min-w-0">
            <div class="d-flex justify-content-between gap-2">
              <div class="overflow-hidden">
                <div class="product-cat">${esc(p.cat)}</div>
                <a class="product-name d-block text-truncate" style="font-size:1rem" href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a>
              </div>
              <button class="btn p-0 text-muted-bt" data-unwish="${esc(p.id)}" aria-label="Retirer des favoris"><i class="bi bi-heart-fill" style="color:#f43f5e"></i></button>
            </div>
            <div class="d-flex justify-content-between align-items-center mt-2">
              <strong>${money(livePrice(p))}</strong>
              ${isLamp(p) && !hasAvailableSocle()
                ? `<span class="stock-note">Épuisé</span>`
                : `<button class="btn-bt btn-ghost btn-sm-bt" data-add="${esc(p.id)}" data-ripple><i class="bi bi-bag-plus"></i> Panier</button>`}
            </div>
          </div>
        </div>`).join("")
      : `<div class="empty-cart">
           <i class="bi bi-heart"></i>
           <p class="mt-3 mb-1 display-font fs-5" style="color:var(--bt-fg)">Aucun favori</p>
           <p class="small mb-3">Touchez le cœur d'une lampe pour la garder ici.</p>
           <a class="btn-bt btn-ghost btn-sm-bt" href="${isHome ? "#collection" : "index.html#collection"}">Voir la collection</a>
         </div>`;
  }

  wd.addEventListener("click", (e) => {
    const un = e.target.closest("[data-unwish]");
    if (!un) return;
    const row = un.closest(".wish-line");
    const go = () => shop.toggleWish(un.dataset.unwish, null);
    if (row && !reduceMotion) {
      row.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(40px) scale(.96)" }],
        { duration: 320, easing: "cubic-bezier(.22,1,.36,1)" }).onfinish = go;
    } else go();
  });
  $("#wishAll").addEventListener("click", () => {
    const added = shop.store.wish.filter((id) => shop.addToCart(id, { silent: true })).length;
    if (!added) { shop.say("Aucun favori disponible pour le moment.", "bi-exclamation-circle"); return; }
    shop.say(`${added} article${added > 1 ? "s" : ""} ajouté${added > 1 ? "s" : ""} au panier${added < shop.store.wish.length ? " · hors articles indisponibles" : ""}`, "bi-bag-check-fill");
    wdCanvas.hide();
    setTimeout(() => bootstrap.Offcanvas.getOrCreateInstance($("#cartDrawer")).show(), 350);
  });

  shop.openWishlist = () => { renderWish(); wdCanvas.show(); };
  addEventListener("bt:wish", renderWish);
  addEventListener("bt:products", () => setTimeout(renderWish, 0));
  addEventListener("bt:categories", renderWish);
  addEventListener("bt:stock", renderWish);

  /* Le cœur du header bat quand on ajoute un favori. */
  addEventListener("bt:wish", (e) => {
    if (!e.detail.on || reduceMotion) return;
    $("#wishBtn")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.3)" }, { transform: "scale(.92)" }, { transform: "scale(1)" }],
      { duration: 600, easing: "cubic-bezier(.34,1.56,.64,1)" });
  });

  /* ------------------------------------------ 4 · VUS RÉCEMMENT ----- */
  function renderRecent() {
    const sec = $("#recentSec"), grid = $("#recentGrid");
    if (!sec || !grid) return;
    const current = new URLSearchParams(location.search).get("id");
    const items = shop.recent().filter((id) => id !== current)
      .map(shop.findProduct).filter((p) => p && !p.hidden).slice(0, isHome ? 8 : 4);
    sec.classList.toggle("d-none", !items.length);
    if (!items.length) return;
    if (isHome) {
      grid.innerHTML = items.map((p) => `
        <button type="button" class="recent-item" data-qv="${esc(p.id)}">
          <span>${productShot(p, { still: true })}</span><b>${esc(p.name)}</b><small>${money(livePrice(p))}</small></button>`).join("");
      return;
    }
    grid.innerHTML = items.map(shop.cardHtml).join("").replace(/col-lg-4 col-xxl-3/g, "col-lg-3");
    $$(".product-card", grid).forEach((c) => shop.bindTilt(c, 6));
  }
  renderRecent();
  addEventListener("bt:products", () => setTimeout(renderRecent, 0));
  addEventListener("bt:categories", renderRecent);
  $("#recentClear")?.addEventListener("click", () => {
    localStorage.removeItem("beteech.recent");
    renderRecent();
    shop.say("Historique effacé", "bi-clock-history");
  });

  /* --------------------------- 5 · LIVRAISON OFFERTE : CÉLÉBRATION -- */
  let lastSub = null, celebrated = false;
  addEventListener("bt:cart", (e) => {
    const { sub, free } = e.detail;
    const bar = $("#shipBar")?.parentElement;
    bar?.classList.toggle("is-full", sub >= free);
    if (lastSub !== null && lastSub < free && sub >= free && !celebrated) {
      celebrated = true;
      confetti();
      setTimeout(() => shop.say("Bravo ! La livraison vous est offerte", "bi-gift-fill"), 60);
    }
    lastSub = sub;
  });

  function confetti(n = 90) {
    if (reduceMotion) return;
    const colors = LED_HEX.filter((c) => c !== "#ffffff").concat("#67e8f9", "#818cf8");
    const box = document.createElement("div");
    box.className = "confetti";
    document.body.appendChild(box);
    for (let i = 0; i < n; i++) {
      const c = document.createElement("i");
      c.style.background = colors[i % colors.length];
      c.style.left = `${50 + (Math.random() - 0.5) * 30}%`;
      if (i % 3 === 0) c.style.borderRadius = "50%";
      box.appendChild(c);
      const dx = (Math.random() - 0.5) * innerWidth * 0.9;
      const up = -(innerHeight * (0.35 + Math.random() * 0.4));
      c.animate([
        { transform: "translate(0,0) rotate(0)", opacity: 1 },
        { transform: `translate(${dx * 0.6}px, ${up}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${dx}px, ${innerHeight * 0.15}px) rotate(${Math.random() * 900}deg)`, opacity: 0 }
      ], { duration: 1800 + Math.random() * 1200, easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" });
    }
    setTimeout(() => box.remove(), 3200);
  }

  /* -------------------------------------- 6 · TITRES MOT À MOT ------ */
  if (!reduceMotion && "IntersectionObserver" in window) {
    const split = (el) => {
      let n = 0;
      const walk = (node) => {
        [...node.childNodes].forEach((ch) => {
          if (ch.nodeType === 3) {
            const frag = document.createDocumentFragment();
            ch.textContent.split(/(\s+)/).forEach((part) => {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
              const w = document.createElement("span");
              w.className = "w";
              const inner = document.createElement("span");
              inner.style.setProperty("--wi", n++);
              inner.textContent = part;
              w.appendChild(inner);
              frag.appendChild(w);
            });
            ch.replaceWith(frag);
          } else if (ch.nodeType === 1 && ch.tagName !== "BR") walk(ch);
        });
      };
      walk(el);
      el.classList.add("split");
    };
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add("words-in");
      io.unobserve(en.target);
    }), { rootMargin: "0px 0px -10% 0px" });
    $$(".section-title").forEach((t) => { split(t); io.observe(t); });
  }

  /* ------------------------- 7 · MARQUEE SENSIBLE AU DÉFILEMENT ----- */
  if (!reduceMotion) {
    const anims = () => $$(".marquee-track").flatMap((t) => t.getAnimations());
    let lastY = scrollY, boost = 0, raf = 0;
    const settle = () => {
      boost *= 0.92;
      anims().forEach((a) => { a.playbackRate = 1 + boost; });
      raf = Math.abs(boost) > 0.02 ? requestAnimationFrame(settle) : 0;
      if (!raf) anims().forEach((a) => { a.playbackRate = 1; });
    };
    addEventListener("scroll", () => {
      const v = scrollY - lastY;
      lastY = scrollY;
      boost = Math.max(-3, Math.min(5, boost + v * 0.04));
      if (!raf) raf = requestAnimationFrame(settle);
    }, { passive: true });
  }

  /* -------------------------------- 8 · RETOUR EN HAUT + ANNEAU ----- */
  const toTop = $("#toTop");
  if (toTop) {
    toTop.insertAdjacentHTML("afterbegin",
      `<svg class="to-top-ring" viewBox="0 0 50 50" aria-hidden="true"><rect x="2" y="2" width="46" height="46" rx="15" pathLength="100"/></svg>`);
    const ring = $(".to-top-ring rect", toTop);
    const paint = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      ring.style.strokeDashoffset = String(100 - (max > 0 ? (scrollY / max) * 100 : 0));
    };
    addEventListener("scroll", paint, { passive: true });
    paint();
  }

  /* ----------------------- 9 · BARRE D'ACHAT COLLANTE (FICHE) ------- */
  const pdpAdd = $("#pdpAdd");
  if (pdpAdd) {
    const bar = document.createElement("div");
    bar.className = "buy-bar";
    bar.innerHTML = `
      <div class="min-w-0 flex-grow-1">
        <div class="product-cat text-truncate" id="bbName">—</div>
        <strong id="bbPrice">—</strong>
      </div>
      <button class="btn-bt btn-ghost btn-sm-bt" type="button" id="bbAdd" aria-label="Ajouter au panier"><i class="bi bi-bag-plus"></i></button>
      <button class="btn-bt btn-glow btn-sm-bt" type="button" id="bbBuy" data-ripple><i class="bi bi-lightning-charge-fill"></i> Commander</button>`;
    document.body.appendChild(bar);
    const sync = () => {
      $("#bbName").textContent = $("#pdpName")?.textContent || "";
      $("#bbPrice").textContent = pdpAdd.disabled ? "Indisponible" : $("#pdpAddPrice")?.textContent || "";
      $("#bbAdd").disabled = $("#bbBuy").disabled = pdpAdd.disabled;
    };
    $("#bbAdd").addEventListener("click", () => pdpAdd.click());
    $("#bbBuy").addEventListener("click", () => $("#pdpBuy")?.click());
    new IntersectionObserver(([en]) => {
      sync();
      bar.classList.toggle("show", !en.isIntersecting && en.boundingClientRect.top < 0);
    }).observe($("#pdpBuy") || pdpAdd);
    new MutationObserver(sync).observe($("#pdpAddPrice"), { childList: true, characterData: true, subtree: true });
    new MutationObserver(sync).observe(pdpAdd, { attributes: true, attributeFilter: ["disabled"] });
  }

  /* ---------------------- 10 · ÉTIQUETTES DES CARTES : SURVOL ------- */
  /* Le « laser » balaie la carte depuis le point d'entrée du pointeur. */
  document.addEventListener("pointerover", (e) => {
    const media = e.target.closest(".product-media");
    if (!media || media.contains(e.relatedTarget)) return;
    const r = media.getBoundingClientRect();
    const fromTop = e.clientY - r.top < r.height / 2;
    media.style.setProperty("--scan-a", fromTop ? "-10%" : "110%");
    media.style.setProperty("--scan-b", fromTop ? "110%" : "-10%");
    media.classList.remove("scan"); void media.offsetWidth; media.classList.add("scan");
  });

  /* ---------------------- 11 · BARRE D'ONGLETS MOBILE (pouce) ------- */
  /* Accueil, boutique, recherche, favoris et panier toujours sous le
     pouce : la barre du haut, elle, s'efface quand on fait défiler.  */
  const mNav = document.createElement("nav");
  mNav.className = "m-nav";
  mNav.setAttribute("aria-label", "Navigation rapide");
  mNav.innerHTML = `
    <i class="m-ink" aria-hidden="true"></i>
    <a href="${isHome ? "#top" : "index.html"}" data-mnav="home"><i class="bi bi-house-heart"></i><span>Accueil</span></a>
    <a href="${isHome ? "#collection" : "index.html#collection"}" data-mnav="shop"><i class="bi bi-grid-1x2"></i><span>Boutique</span></a>
    <button type="button" data-mnav="search" aria-label="Rechercher"><i class="bi bi-search"></i><span>Chercher</span></button>
    <button type="button" data-mnav="wish" aria-label="Favoris"><i class="bi bi-heart"></i><span>Favoris</span><b class="m-badge" id="mNavWish" hidden></b></button>
    <button type="button" data-mnav="cart" id="mNavCart" aria-label="Panier"><i class="bi bi-bag"></i><span>Panier</span><b class="m-badge" id="mNavCartN" hidden></b></button>`;
  document.body.appendChild(mNav);
  document.body.classList.add("has-mnav");

  const MNAV = ["home", "shop", "search", "wish", "cart"];
  const setMNav = (key) => {
    $$("[data-mnav]", mNav).forEach((b) => b.classList.toggle("on", b.dataset.mnav === key));
    mNav.style.setProperty("--i", String(Math.max(0, MNAV.indexOf(key))));
  };
  setMNav(isHome ? "home" : "shop");

  mNav.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mnav]");
    if (!b) return;
    b.classList.remove("tap"); void b.offsetWidth; b.classList.add("tap");
    const key = b.dataset.mnav;
    if (key === "home" && isHome) { e.preventDefault(); scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); }
    else if (key === "shop" && isHome) { e.preventDefault(); $("#collection")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" }); }
    else if (key === "search") spOpen();
    else if (key === "wish") shop.openWishlist ? shop.openWishlist() : $("#wishBtn")?.click();
    else if (key === "cart") $("#cartBtn")?.click();
    if (key === "home" || key === "shop") setMNav(key);
  });

  /* Accueil ou boutique selon la section affichée. */
  if (isHome && $("#collection")) {
    new IntersectionObserver(([en]) => setMNav(en.isIntersecting ? "shop" : "home"),
      { rootMargin: "-40% 0px -45% 0px" }).observe($("#collection"));
  }

  const cartQty = () => shop.store.cart.reduce((a, l) => a + l.qty, 0);
  const paintMBadge = (el, n) => {
    if (!el) return;
    const txt = n > 99 ? "99+" : String(n);
    el.hidden = !n;
    if (el.textContent !== txt) { el.textContent = txt; el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
  };
  let lastQty = cartQty();
  const paintMNav = () => {
    paintMBadge($("#mNavCartN"), cartQty());
    paintMBadge($("#mNavWish"), shop.store.wish.length);
  };
  paintMNav();

  /* Petit retour haptique (Android) à chaque ajout. */
  addEventListener("bt:cart", () => {
    const q = cartQty();
    if (q > lastQty && navigator.vibrate) navigator.vibrate(12);
    lastQty = q;
    paintMNav();
  });
  addEventListener("bt:wish", (e) => {
    if (e.detail?.on && navigator.vibrate) navigator.vibrate(8);
    paintMNav();
  });

  /* ------------------- 13 · LA MAISON : UN ESPACE, QUATRE ONGLETS -- */
  /* Studio, promos, atelier et avis partagent la même place. Les liens
     #createur, #offer, #studio et #stories ouvrent leur onglet.      */
  const mzTabs = $("#mzTabs");
  if (mzTabs) {
    const tabs = $$("[data-tab]", mzTabs), panelOf = (t) => document.getElementById(t.dataset.tab);
    const smooth = reduceMotion ? "auto" : "smooth";
    let chosen = null;

    const show = (tab, focus = false) => {
      tabs.forEach((t) => {
        const on = t === tab, panel = panelOf(t);
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        if (panel.hidden === on) {
          panel.hidden = !on;
          if (on && !reduceMotion) panel.animate([{ opacity: 0, transform: "translateY(18px)" }, { opacity: 1, transform: "none" }],
            { duration: 480, easing: "cubic-bezier(.22,1,.36,1)" });
        }
      });
      if (mzTabs.scrollWidth > mzTabs.clientWidth) mzTabs.scrollTo({ left: tab.offsetLeft - (mzTabs.clientWidth - tab.offsetWidth) / 2, behavior: smooth });
      if (focus) tab.focus({ preventScroll: true });
    };
    /* Une rubrique vide (aucune promo, aucune lampe) perd son onglet. */
    const sync = () => {
      tabs.forEach((t) => { t.hidden = panelOf(t).classList.contains("d-none"); });
      show(chosen && !chosen.hidden ? chosen : tabs.find((t) => !t.hidden) || tabs[0]);
    };
    const openHash = (hash, behavior = smooth) => {
      const tab = tabs.find((t) => `#${t.dataset.tab}` === hash);
      if (!tab) return false;
      chosen = tab;
      sync();
      $("#maison").scrollIntoView({ behavior });
      return true;
    };

    mzTabs.addEventListener("click", (e) => {
      const t = e.target.closest("[data-tab]");
      if (t) { chosen = t; show(t); }
    });
    mzTabs.addEventListener("keydown", (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const live = tabs.filter((t) => !t.hidden);
      chosen = live[(live.indexOf(e.target.closest("[data-tab]")) + d + live.length) % live.length];
      show(chosen, true);
    });
    const watch = new MutationObserver(sync);
    tabs.forEach((t) => watch.observe(panelOf(t), { attributes: true, attributeFilter: ["class"] }));
    sync();

    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a || a.dataset.catJump) return;
      const hash = a.getAttribute("href"), drawer = a.closest(".offcanvas.show");
      const go = () => openHash(hash) || (hash.length > 1 && document.querySelector(hash)?.scrollIntoView({ behavior: smooth }));
      /* Depuis un tiroir, on attend sa fermeture : il bloque le défilement.
         Ces liens ne portent pas data-bs-dismiss : Bootstrap prendrait
         leur ancre pour l'élément à fermer. */
      if (drawer) {
        e.preventDefault();
        drawer.addEventListener("hidden.bs.offcanvas", () => setTimeout(go, 0), { once: true });
        bootstrap.Offcanvas.getOrCreateInstance(drawer).hide();
      }
      else if (tabs.some((t) => `#${t.dataset.tab}` === hash)) { e.preventDefault(); go(); }
    });
    addEventListener("hashchange", () => openHash(location.hash));
    if (location.hash) addEventListener("load", () => setTimeout(() => openHash(location.hash, "auto"), 60));
  }

  /* ------------------- 12 · MODALES EN FEUILLES (téléphone) -------- */
  /* Aperçu, commande et devis montent du bas ; on les referme en les
     tirant vers le bas, comme dans une application native.          */
  const sheetMq = matchMedia("(max-width: 575.98px)");
  $$("#quickView, #checkout, #quote, #finder").forEach((m) => {
    const dialog = $(".modal-dialog", m), content = $(".modal-content", m);
    if (!dialog || !content) return;
    m.classList.add("sheetable");
    content.insertAdjacentHTML("afterbegin", '<div class="sheet-grip" aria-hidden="true"></div>');
    let y0 = null, dy = 0, t0 = 0;
    content.addEventListener("touchstart", (e) => {
      if (!sheetMq.matches || content.scrollTop > 0 || e.touches.length > 1) return;
      if (e.target.closest("input, textarea, select, .socle-row")) return;
      y0 = e.touches[0].clientY; dy = 0; t0 = performance.now();
    }, { passive: true });
    content.addEventListener("touchmove", (e) => {
      if (y0 == null) return;
      const d = e.touches[0].clientY - y0;
      if (d <= 0 || content.scrollTop > 0) {
        if (dy) { dy = 0; dialog.style.transition = ""; dialog.style.transform = ""; }
        return;
      }
      dy = d;
      e.preventDefault();
      dialog.style.transition = "none";
      dialog.style.transform = `translateY(${dy}px)`;
    }, { passive: false });
    const end = () => {
      if (y0 == null) return;
      const fast = dy / Math.max(1, performance.now() - t0) > 0.55;
      y0 = null;
      dialog.style.transition = "";
      dialog.style.transform = "";
      if (dy > 120 || (dy > 45 && fast)) bootstrap.Modal.getOrCreateInstance(m).hide();
      dy = 0;
    };
    content.addEventListener("touchend", end);
    content.addEventListener("touchcancel", end);
  });
})();
