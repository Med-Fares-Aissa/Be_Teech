/* =====================================================================
   BE_TEECH · بيتك — interaction + motion layer
   Vanilla JS on top of Bootstrap 5.3. No build step, no network.
   ===================================================================== */
(() => {
  "use strict";

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = matchMedia("(hover: none)").matches;
  const FREE_SETUP = 150;
  const DELIVERY = 7;
  const shipFor = (sub) => (sub <= 0 || sub >= FREE_SETUP ? 0 : DELIVERY);

  /* ----------------------------------------------------- 0 · BOOT --- */
  const bootDone = () => document.body.classList.add("loaded");
  if (reduceMotion) bootDone();
  else {
    addEventListener("load", () => setTimeout(bootDone, 950));
    setTimeout(bootDone, 4000); // safety net
  }

  /* ---------------------------------------------------- 1 · THEME --- */
  const THEME_KEY = "beteech.theme";
  const applyTheme = (t) => document.documentElement.setAttribute("data-bs-theme", t);
  applyTheme(localStorage.getItem(THEME_KEY) ||
    (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

  $("#themeBtn")?.addEventListener("click", (e) => {
    const next = document.documentElement.getAttribute("data-bs-theme") === "dark" ? "light" : "dark";
    const swap = () => { applyTheme(next); localStorage.setItem(THEME_KEY, next); };
    /* Bascule en cercle qui s'ouvre depuis le bouton (View Transitions). */
    if (document.startViewTransition && !reduceMotion) {
      const r = e.currentTarget.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.startViewTransition(swap).ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
          { duration: 650, easing: "cubic-bezier(.22,1,.36,1)", pseudoElement: "::view-transition-new(root)" });
      }).catch(() => {});
    } else swap();
    e.currentTarget.animate(
      [{ transform: "rotate(0) scale(1)" }, { transform: "rotate(180deg) scale(.8)" }, { transform: "rotate(360deg) scale(1)" }],
      { duration: 700, easing: "cubic-bezier(.22,1,.36,1)" }
    );
  });

  /* ------------------------------------- 2 · CURSOR + MAGNETISM ----- */
  (() => {
    const dot = $(".cursor-dot"), ring = $(".cursor-ring");
    if (!dot || !ring || coarse) return;
    let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
    dot.style.opacity = ring.style.opacity = "0";

    addEventListener("mousemove", (e) => {
      dot.style.opacity = ring.style.opacity = "";
      mx = e.clientX; my = e.clientY;
      dot.style.transform = `translate(${mx}px, ${my}px)`;
    }, { passive: true });

    (function loop() {
      rx += (mx - rx) * 0.17;
      ry += (my - ry) * 0.17;
      ring.style.transform = `translate(${rx}px, ${ry}px)`;
      requestAnimationFrame(loop);
    })();

    document.addEventListener("mouseover", (e) => {
      ring.classList.toggle("is-hot", !!e.target.closest("[data-hot], a, button, .product-card, .chip, .cat-tile, .room-card"));
    });

    /* Magnetic pull on primary actions */
    if (reduceMotion) return;
    let magnets = [];
    const refreshMagnets = () => { magnets = $$(".btn-bt, .icon-btn, .to-top"); };
    refreshMagnets();
    addEventListener("load", refreshMagnets);
    setInterval(refreshMagnets, 2000);

    document.addEventListener("mousemove", (e) => {
      for (const el of magnets) {
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const reach = Math.max(r.width, r.height) * 1.15;
        if (Math.hypot(dx, dy) < reach) {
          /* capped so a wide button never drifts away from its own label */
          el.style.translate = `${clamp(dx * 0.12, -7, 7)}px ${clamp(dy * 0.16, -5, 5)}px`;
        } else if (el.style.translate) el.style.translate = "";
      }
    }, { passive: true });
  })();

  /* ------------------------------------------- 3 · NAV + SCROLL ----- */
  (() => {
    const nav = $("#btNav"), bar = $("#scrollProgress"), top = $("#toTop");
    const pinned = !!$("#pdpMain");
    let last = 0;

    const onScroll = () => {
      const y = scrollY;
      const max = document.documentElement.scrollHeight - innerHeight;
      if (bar) bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      if (nav) {
        nav.classList.toggle("is-stuck", pinned || y > 40);
        nav.classList.toggle("is-hidden", y > last && y > 440 && !$(".offcanvas.show"));
      }
      top?.classList.toggle("show", y > 700);
      last = y;
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    top?.addEventListener("click", () => scrollTo({ top: 0, behavior: "smooth" }));

    const links = $$(".nav-link-bt[href^='#']");
    if (links.length) {
      const sections = links.map((l) => $(l.getAttribute("href"))).filter(Boolean);
      const spy = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          links.forEach((l) => l.classList.toggle("active", l.getAttribute("href") === `#${en.target.id}`));
        });
      }, { rootMargin: "-45% 0px -50% 0px" });
      sections.forEach((s) => spy.observe(s));
    }
  })();

  /* ---------------------------------------------- 4 · PAGE CURTAIN -- */
  (() => {
    const curtain = $("#curtain");
    if (!curtain || reduceMotion) return;
    $$("#curtain i").forEach((p, i) => { p.style.animationDelay = `${i * 55}ms`; });

    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href$=".html"], a[href*=".html?"]');
      if (!a || a.target === "_blank" || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      curtain.classList.add("out");
      setTimeout(() => { location.href = a.href; }, 560);
    });
  })();

  /* --------------------------------------------------- 5 · REVEAL --- */
  /* threshold 0 so elements taller than the viewport can never stay hidden */
  const revealObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add("in-view");
      obs.unobserve(en.target);
    });
  }, { threshold: 0, rootMargin: "0px 0px -8% 0px" });
  const observeReveals = (root = document) => $$("[data-reveal]", root).forEach((el) => revealObserver.observe(el));
  observeReveals();

  /* ------------------------------------------------- 6 · COUNTERS --- */
  const counterObserver = new IntersectionObserver((entries, obs) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target, target = +el.dataset.count, dur = 1600;
      let t0 = null;
      const step = (t) => {
        t0 ??= t;
        const p = Math.min((t - t0) / dur, 1);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))).toLocaleString("en-US");
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      obs.unobserve(el);
    });
  }, { threshold: 0.6 });
  const observeCounters = (root = document) => $$("[data-count]", root).forEach((el) => counterObserver.observe(el));
  observeCounters();

  /* ----------------------------------------------------- 7 · TILT --- */
  const bindTilt = (el, strength = 9) => {
    if (reduceMotion || coarse) return;
    el.addEventListener("mousemove", (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform =
        `perspective(1200px) rotateY(${px * strength}deg) rotateX(${-py * strength}deg) translateY(-6px)`;
    });
    el.addEventListener("mouseleave", () => { el.style.transform = ""; });
  };
  $$("[data-tilt]").forEach((el) => bindTilt(el, 12));

  /* ------------------------------------------------- 8 · PARALLAX --- */
  (() => {
    const items = $$(".parallax");
    if (!items.length || reduceMotion) return;
    const tick = () => items.forEach((el) => {
      const r = el.getBoundingClientRect();
      const offset = (r.top + r.height / 2 - innerHeight / 2) * -(+el.dataset.speed || 0.1);
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    });
    addEventListener("scroll", tick, { passive: true });
    tick();
  })();

  /* --------------------------------------- 9 · RIPPLE + SPARKLES ---- */
  document.addEventListener("pointerdown", (e) => {
    const host = e.target.closest("[data-ripple]");
    if (!host || reduceMotion) return;
    const r = host.getBoundingClientRect();
    const size = Math.max(r.width, r.height);
    const el = document.createElement("span");
    el.className = "ripple";
    el.style.cssText =
      `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    host.appendChild(el);
    setTimeout(() => el.remove(), 720);
  });

  function sparkle(x, y, n = 14) {
    if (reduceMotion) return;
    for (let i = 0; i < n; i++) {
      const s = document.createElement("i");
      s.className = "spark";
      s.style.cssText = `left:${x}px;top:${y}px`;
      document.body.appendChild(s);
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.5;
      const d = 50 + Math.random() * 90;
      s.animate([
        { transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
        { transform: `translate(${Math.cos(a) * d - 50}%, ${Math.sin(a) * d - 50}%) scale(0)`, opacity: 0 }
      ], { duration: 700 + Math.random() * 400, easing: "cubic-bezier(.22,1,.36,1)" })
        .onfinish = () => s.remove();
    }
  }

  /* --------------------------------------- 10 · HERO PARTICLE FIELD - */
  (() => {
    const cv = $("#heroCanvas");
    if (!cv || reduceMotion) return;
    const ctx = cv.getContext("2d");
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let dots = [], w = 0, h = 0, raf = 0;
    const ptr = { x: 0, y: 0, on: false };

    const size = () => {
      const r = cv.parentElement.getBoundingClientRect();
      w = r.width; h = r.height;
      cv.width = w * dpr; cv.height = h * dpr;
      cv.style.width = w + "px"; cv.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(clamp(w / 16, 34, 90));
      dots = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.8 + Math.random() * 2.6,
        vy: -(0.12 + Math.random() * 0.4),
        vx: (Math.random() - 0.5) * 0.25,
        a: 0.12 + Math.random() * 0.45,
        hue: 185 + Math.random() * 50
      }));
    };

    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      for (const d of dots) {
        /* Les particules s'écartent doucement du pointeur. */
        if (ptr.on) {
          const dx = d.x - ptr.x, dy = d.y - ptr.y, dist = Math.hypot(dx, dy);
          if (dist < 130 && dist > 0.1) {
            const f = (1 - dist / 130) * 1.6;
            d.x += (dx / dist) * f; d.y += (dy / dist) * f;
          }
        }
        d.x += d.vx; d.y += d.vy;
        if (d.y < -10) { d.y = h + 10; d.x = Math.random() * w; }
        if (d.x < -10) d.x = w + 10;
        if (d.x > w + 10) d.x = -10;
        ctx.beginPath();
        ctx.fillStyle = `hsla(${d.hue}, 92%, 62%, ${d.a})`;
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(frame);
    };

    size(); frame();
    addEventListener("resize", () => { cancelAnimationFrame(raf); size(); frame(); });

    const hero = cv.parentElement;
    hero.addEventListener("pointermove", (e) => {
      const r = cv.getBoundingClientRect();
      ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; ptr.on = true;
      hero.style.setProperty("--spot-x", `${ptr.x}px`);
      hero.style.setProperty("--spot-y", `${ptr.y}px`);
      hero.classList.add("has-spot");
    }, { passive: true });
    hero.addEventListener("pointerleave", () => { ptr.on = false; hero.classList.remove("has-spot"); });

    /* Hors écran, le champ de particules se met en pause. */
    new IntersectionObserver(([en]) => {
      cancelAnimationFrame(raf);
      if (en.isIntersecting) frame();
    }).observe(cv);
  })();

  /* ------------------------------------------- 11 · WORD ROTATOR ---- */
  (() => {
    const host = $("#rotator");
    if (!host) return;
    const words = ["vous ressemble.", "dit je t'aime.", "fait rêver.", "تضوّي بيتك."];
    host.innerHTML = words.map((w, i) =>
      `<b class="grad-text${i === 0 ? " on" : ""}${/[\u0600-\u06FF]/.test(w) ? " ar" : ""}">${w}</b>`).join("");
    const items = $$("b", host);
    if (reduceMotion) return;
    let i = 0;
    setInterval(() => {
      items[i].classList.remove("on");
      items[i].classList.add("off");
      const prev = i;
      i = (i + 1) % items.length;
      items[i].classList.remove("off");
      items[i].classList.add("on");
      setTimeout(() => items[prev].classList.remove("off"), 700);
    }, 2600);
  })();

  /* ---------------------------------------------------- 12 · TOAST -- */
  const toastEl = $("#toast");
  const toast = toastEl ? new bootstrap.Toast(toastEl) : null;
  const say = (msg, icon = "bi-check-circle-fill", action = null) => {
    if (!toast) return;
    $("#toastMsg").textContent = msg;
    $(".toast-body i", toastEl).className = `bi ${icon} fs-5`;
    $(".toast-action", toastEl)?.remove();
    if (action) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "toast-action";
      b.textContent = action.label;
      b.addEventListener("click", () => { action.run(); toast.hide(); }, { once: true });
      $(".toast-body", toastEl).appendChild(b);
    }
    toast.show();
  };

  /* ---------------------------------------------------- 13 · STORE -- */
  const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
  const store = {
    cart: read("beteech.cart", []),
    wish: read("beteech.wish", []),
    save() {
      /* Les images composées pèsent : stockage plein ne doit rien casser. */
      try {
        localStorage.setItem("beteech.cart", JSON.stringify(this.cart));
        localStorage.setItem("beteech.wish", JSON.stringify(this.wish));
        return true;
      } catch (err) { console.warn("Panier non mémorisé :", err); return false; }
    }
  };
  const findProduct = (id) => PRODUCTS.find((p) => p.id === id);
  const cartTotal = () => store.cart.reduce((a, l) => a + livePrice(findProduct(l.id)) * l.qty, 0);

  /* Seules les lampes LED ont un socle ; les autres articles n'en
     portent pas (clé de ligne « id| »).                            */
  const pickSocle = (p, socle) => (isLamp(p) ? socleOf(socle || firstSocle()).key : "");
  const socleLabel = (p, socle) => (isLamp(p) ? `socle ${socleName(socle).toLowerCase()}` : "");
  const soldOut = (p) => isLamp(p) && !hasAvailableSocle();
  const iconLabel = (p) => `<i class="bi bi-${productIcon(p)}" aria-hidden="true"></i> ${esc(p.cat)}`;

  /* Un panier enregistré peut contenir une finition épuisée depuis.
     Ne jamais remplacer la finition choisie dans une commande. */
  function lineIssue(line) {
    const p = findProduct(line.id);
    if (!p || p.hidden) return "Article indisponible au catalogue";
    if (!isLamp(p) || socleReady(socleOf(line.socle).key)) return "";
    return soldOut(p) ? "Toutes les finitions sont épuisées" : `Socle ${socleName(line.socle)} épuisé`;
  }

  /* Deux lampes personnalisées différemment ne fusionnent jamais. */
  const lineKey = (id, socle, cid) => `${id}|${socle}${cid ? `|${cid}` : ""}`;
  const designOf = (l) => (isLamp(findProduct(l.id)) ? BT_CUSTOM.clean(l.design) : null);
  const lineShot = (l, p) => {
    const image = designOf(l)?.image;
    return image ? shotHtml(image, `${p.name}, personnalisée`) : productShot(p, { socle: l.socle, still: true });
  };

  /* Paniers enregistrés avant le socle unique et les finitions : on
     recompose la clé de ligne, et les doublons fusionnent.          */
  (function () {
    const merged = [];
    let changed = false;
    store.cart.forEach((l) => {
      const p = findProduct(l.id);
      const socle = l.socle === "" || (p && !isLamp(p)) ? ""
        : SOCLES.some((s) => s.key === l.socle) ? l.socle : SOCLES[0].key;
      const key = lineKey(l.id, socle, l.cid);
      if (key !== l.key || "color" in l) changed = true;
      const twin = merged.find((m) => m.key === key);
      if (twin) twin.qty += l.qty;
      else merged.push({ key, id: l.id, socle, qty: l.qty, ...(l.engrave && { engrave: l.engrave }), ...(l.cid && { cid: l.cid, design: l.design }) });
    });
    if (changed) { store.cart = merged; store.save(); }
  })();

  function renderBadges() {
    const n = store.cart.reduce((a, l) => a + l.qty, 0);
    const c = $("#cartCount");
    if (c) {
      c.textContent = n;
      c.classList.toggle("d-none", n === 0);
      c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");
    }
    const w = $("#wishCount");
    if (w) {
      w.textContent = store.wish.length;
      w.classList.toggle("d-none", store.wish.length === 0);
    }
  }

  function renderCart() {
    const box = $("#cartLines");
    if (!box) return;
    $("#checkoutBtn").disabled = !store.cart.length || store.cart.some(lineIssue);

    if (!store.cart.length) {
      box.innerHTML = `<div class="empty-cart">
          <i class="bi bi-bag"></i>
          <p class="mt-3 mb-1 display-font fs-5" style="color:var(--bt-fg)">Votre panier est vide</p>
          <p class="small mb-0">Nos lampes gravées n'attendent que vous.</p>
        </div>`;
      $("#cartFoot").style.opacity = ".45";
      $("#cartFoot").style.pointerEvents = "none";
    } else {
      box.innerHTML = store.cart.map((l, i) => {
        const p = findProduct(l.id);
        const issue = lineIssue(l);
        const remove = `<button class="btn p-0 text-muted-bt" data-remove="${esc(l.key)}" aria-label="Retirer du panier"><i class="bi bi-x-lg"></i></button>`;
        if (!p) return `<div class="cart-line justify-content-between"><span>${esc(l.id)} · ${issue}</span>${remove}</div>`;
        const alternatives = issue && !p.hidden && !soldOut(p) ? SOCLES.filter((s) => socleReady(s.key)) : [];
        const design = designOf(l);
        return `<div class="cart-line" style="animation-delay:${i * 60}ms">
            <div class="cart-thumb">${lineShot(l, p)}</div>
            <div class="flex-grow-1 min-w-0">
              <div class="d-flex justify-content-between gap-2">
                <div class="overflow-hidden">
                  <div class="product-cat">${esc([p.cat, socleLabel(p, l.socle)].filter(Boolean).join(" · "))}</div>
                  <a class="product-name d-block text-truncate" style="font-size:1rem" href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a>
                </div>
                ${remove}
              </div>
              ${issue ? `<div class="stock-note">${esc(issue)}
                ${alternatives.length ? `<select class="field-bt mt-2" data-replace-socle="${esc(l.key)}" aria-label="Nouvelle finition pour ${esc(p.name)}">
                  <option value="">Autre finition…</option>${alternatives.map((s) => `<option value="${s.key}">${s.n}</option>`).join("")}
                </select>` : ""}</div>` : ""}
              ${isLamp(p) ? `<button type="button" class="cart-custom${design ? " on" : ""}" data-customize="${esc(l.id)}" data-line="${esc(l.key)}">
                <i class="bi bi-magic" aria-hidden="true"></i><span>${design ? `Personnalisée : ${esc(BT_CUSTOM.summary(design))}` : "Personnaliser cette lampe"}</span></button>` : ""}
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2">
                <div class="qty">
                  <button data-qty="-1" data-key="${esc(l.key)}" aria-label="Diminuer la quantité"><i class="bi bi-dash"></i></button>
                  <span>${l.qty}</span>
                  <button data-qty="1" data-key="${esc(l.key)}" aria-label="Augmenter la quantité"><i class="bi bi-plus"></i></button>
                </div>
                <strong class="text-nowrap">${money(livePrice(p) * l.qty)}</strong>
              </div>
            </div>
          </div>`;
      }).join("");
      $("#cartFoot").style.opacity = "";
      $("#cartFoot").style.pointerEvents = "";
    }

    const sub = cartTotal();
    const ship = shipFor(sub);
    $("#cartSub").textContent = money(sub);
    $("#cartTotal").textContent = money(sub + ship);
    const shipCell = $("#cartShip");
    if (shipCell) shipCell.textContent = sub <= 0 ? "—" : ship ? money(ship) : "Offerte";

    const bar = $("#shipBar"), msg = $("#shipMsg");
    if (bar && msg) {
      bar.style.width = `${clamp((sub / FREE_SETUP) * 100, 0, 100)}%`;
      msg.textContent = sub >= FREE_SETUP
        ? "Livraison offerte partout en Tunisie \u2713"
        : `Plus que ${money(FREE_SETUP - sub)} pour la livraison offerte`;
    }
    renderBadges();
    dispatchEvent(new CustomEvent("bt:cart", { detail: { sub, free: FREE_SETUP, count: store.cart.length } }));
  }

  $("#cartLines")?.addEventListener("change", (e) => {
    const select = e.target.closest("[data-replace-socle]");
    if (!select?.value || !socleReady(select.value)) return;
    const line = store.cart.find((l) => l.key === select.dataset.replaceSocle);
    if (!line) return;
    const key = lineKey(line.id, select.value, line.cid);
    const twin = store.cart.find((l) => l !== line && l.key === key);
    if (twin) {
      twin.qty += line.qty;
      store.cart = store.cart.filter((l) => l !== line);
    } else Object.assign(line, { key, socle: select.value });
    store.save();
    renderCart();
    say(`Finition choisie : ${socleName(select.value)}`);
  });

  $("#cartLines")?.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove]");
    const q  = e.target.closest("[data-qty]");
    if (rm) {
      const at = store.cart.findIndex((l) => l.key === rm.dataset.remove);
      if (at === -1) return;
      const [gone] = store.cart.splice(at, 1);
      store.save();
      const restore = () => {
        store.cart.splice(Math.min(at, store.cart.length), 0, gone);
        store.save();
        renderCart();
      };
      const p = findProduct(gone.id);
      say(`${p ? p.name : "Article"} retiré du panier`, "bi-trash3", { label: "Annuler", run: restore });
      /* La ligne se replie avant que le panier ne soit redessiné. */
      const row = rm.closest(".cart-line");
      if (row && !reduceMotion) {
        row.animate([
          { opacity: 1, transform: "none", maxHeight: `${row.offsetHeight}px` },
          { opacity: 0, transform: "translateX(40px)", maxHeight: "0px", paddingTop: "0px", paddingBottom: "0px" }
        ], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" }).onfinish = renderCart;
        return;
      }
      renderCart();
      return;
    } else if (q) {
      const line = store.cart.find((l) => l.key === q.dataset.key);
      if (!line) return;
      line.qty += +q.dataset.qty;
      if (line.qty < 1) store.cart = store.cart.filter((l) => l !== line);
    } else return;
    store.save();
    renderCart();
  });

  function addToCart(id, { socle, qty = 1, from = null, silent = false } = {}) {
    const p = findProduct(id);
    const sc = pickSocle(p, socle);
    const issue = lineIssue({ id, socle: sc });
    if (issue) {
      if (!silent) say(issue, "bi-exclamation-circle");
      return false;
    }
    const key = `${id}|${sc}`;
    const line = store.cart.find((l) => l.key === key);
    if (line) line.qty += qty; else store.cart.push({ key, id, socle: sc, qty });
    store.save();
    renderCart();
    if (from) flyToCart(from, p, sc);
    if (!silent) say(`${[p.name, socleLabel(p, sc)].filter(Boolean).join(" · ")} ajouté à votre panier`);
    return true;
  }

  /** Pose une lampe personnalisée au panier, ou remplace la ligne `from`. */
  function saveDesign({ id, socle, qty = 1, design, line = "" }) {
    const p = findProduct(id), sc = pickSocle(p, socle), at = store.cart.findIndex((l) => l.key === line);
    const issue = lineIssue({ id, socle: sc });
    if (issue) { say(issue, "bi-exclamation-circle"); return false; }
    const others = store.cart.filter((l, i) => i !== at && l.cid).length;
    if (others >= BT_CUSTOM.PER_ORDER) {
      say(`${BT_CUSTOM.PER_ORDER} lampes personnalisées au maximum par commande`, "bi-exclamation-circle");
      return false;
    }
    const cid = newTrackId().slice(0, 8);
    const row = { key: lineKey(id, sc, cid), id, socle: sc, qty: at > -1 ? store.cart[at].qty : qty, cid, design };
    if (at > -1) store.cart.splice(at, 1, row); else store.cart.push(row);
    const kept = store.save();
    renderCart();
    say(kept ? `${p.name} personnalisée, dans votre panier` : "Ajoutée, mais ce navigateur est plein : commandez sans fermer la page", kept ? "bi-magic" : "bi-exclamation-circle");
    return true;
  }

  function flyToCart(sourceEl, p, socle) {
    /* Sur téléphone, le panier visible est celui de la barre du bas. */
    const shown = (el) => { const r = el?.getBoundingClientRect(); return !!r && r.width > 0 && r.top < innerHeight && r.bottom > 0; };
    const mCart = $("#mNavCart");
    const target = shown(mCart) && !$(".buy-bar.show") ? mCart : $("#cartBtn");
    if (!target || reduceMotion) return;
    const a = sourceEl.getBoundingClientRect(), b = target.getBoundingClientRect();
    const ghost = document.createElement("div");
    ghost.className = "fly-ghost";
    ghost.style.cssText = `left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px`;
    ghost.innerHTML = productShot(p, { socle, still: true });
    document.body.appendChild(ghost);
    ghost.animate([
      { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
      { transform: `translate(${(b.left - a.left) * .5}px, ${(b.top - a.top) * .42 - 80}px) scale(.5) rotate(-10deg)`, opacity: .95, offset: .55 },
      { transform: `translate(${b.left - a.left + b.width / 2 - a.width / 2}px, ${b.top - a.top + b.height / 2 - a.height / 2}px) scale(.06) rotate(12deg)`, opacity: 0 }
    ], { duration: 950, easing: "cubic-bezier(.5,0,.25,1)" }).onfinish = () => ghost.remove();

    setTimeout(() => {
      target.animate([{ transform: "scale(1)" }, { transform: "scale(1.3)" }, { transform: "scale(1)" }],
        { duration: 440, easing: "cubic-bezier(.34,1.56,.64,1)" });
      sparkle(b.left + b.width / 2, b.top + b.height / 2, 16);
    }, 900);
  }

  function toggleWish(id, btn) {
    const i = store.wish.indexOf(id);
    const on = i === -1;
    if (on) store.wish.push(id); else store.wish.splice(i, 1);
    store.save();
    say(on ? "Ajouté à vos favoris" : "Retiré des favoris", on ? "bi-heart-fill" : "bi-heart");
    if (btn) {
      btn.classList.toggle("is-wished", on);
      const ico = btn.querySelector("i");
      if (ico) ico.className = `bi bi-heart${on ? "-fill" : ""}`;
      if (on) {
        const r = btn.getBoundingClientRect();
        sparkle(r.left + r.width / 2, r.top + r.height / 2, 10);
      }
    }
    renderBadges();
    /* Les autres boutons cœur de la page suivent le même état. */
    $$(`[data-wish="${id}"]`).forEach((b) => {
      if (b === btn) return;
      b.classList.toggle("is-wished", on);
      const i = b.querySelector("i");
      if (i) i.className = `bi bi-heart${on ? "-fill" : ""}`;
    });
    dispatchEvent(new CustomEvent("bt:wish", { detail: { id, on } }));
    return on;
  }

  /* ----------------------------------------- 13b · CHOIX DU SOCLE -- */
  /* Trois matières, un seul prix. Celle que l'atelier n'a plus en
     magasin se désactive d'elle-même : on ne vend pas ce qu'on ne peut
     pas fabriquer aujourd'hui.                                        */
  function socleChips(active) {
    return SOCLES.map((s) => {
      const free = socleReady(s.key);
      const selected = free && s.key === active;
      return `<button type="button" class="socle-btn${selected ? " active" : ""}${free ? "" : " is-out"}" aria-pressed="${selected}"
        data-socle="${s.key}"${free ? "" : ' disabled aria-disabled="true"'}
        title="${free ? s.hint : "Momentanément épuisé"}">
        <span class="socle-media">${socleArt(s.key)}</span>
        <span class="socle-name">${s.n}</span>
        <span class="socle-meta">${free ? s.hint : "Épuisé"}</span>
      </button>`;
    }).join("");
  }

  function paintAvailability(prefix, p, previous, current) {
    const out = soldOut(p);
    $(`#${prefix}Add`).disabled = $(`#${prefix}Buy`).disabled = out || p.hidden;
    $(`#${prefix}Availability`).textContent = out ? "Toutes les finitions sont momentanément épuisées."
      : previous && current && previous !== current ? `${socleName(previous)} épuisé. Finition sélectionnée : ${socleName(current)}.` : "";
  }

  /* L'atelier publie son magasin en direct : si la finition choisie vient
     de s'épuiser, on bascule sur la première encore disponible.        */
  addEventListener("bt:stock", (e) => {
    applySocleStock(e.detail);
    $$("[data-card]").forEach((card) => {
      const p = findProduct(card.dataset.card);
      if (!p) return;
      const out = soldOut(p);
      card.classList.toggle("is-out", out);
      $$("[data-add], [data-buy]", card).forEach((b) => { b.disabled = out; });
    });
    refreshPurchaseOptions();
  });

  /* ----------------------------------------------- 14 · QUICK VIEW -- */
  const qvModalEl = $("#quickView");
  const qvModal = qvModalEl ? new bootstrap.Modal(qvModalEl) : null;
  let qvState = null;

  /* Aperçu rapide : la photo d'atelier telle qu'elle a été prise.  */
  const RECENT_KEY = "beteech.recent";
  const remember = (id) => {
    const list = read(RECENT_KEY, []).filter((x) => x !== id);
    list.unshift(id);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)));
  };

  function qvPaint(previous) {
    const p = findProduct(qvState.id);
    if (!p) { qvModal.hide(); return; }
    $("#qvCat").innerHTML = iconLabel(p);
    paintAvailability("qv", p, previous, qvState.socle);
    const custom = $("#qvCustom");
    custom.classList.toggle("d-none", !isLamp(p) || soldOut(p));
    Object.assign(custom.dataset, { customize: p.id, socle: qvState.socle });
    const html = productShot(p, { socle: qvState.socle });
    const media = $("#qvMedia");
    /* Changer de socle ne relance pas l'apparition de la même photo. */
    if (media.dataset.shown !== html) {
      media.dataset.shown = html;
      media.innerHTML = html;
    }
    const was = strikePrice(p);
    $("#qvPrice").innerHTML = `${money(livePrice(p))}` +
      (was ? `<span class="old">${money(was)}</span>` : "");
  }

  function openQuickView(id) {
    const p = findProduct(id);
    if (!p || !qvModal) return;
    qvState = { id, socle: pickSocle(p) };
    remember(id);
    delete $("#qvMedia").dataset.shown;

    $("#qvName").textContent = p.name;
    $("#qvAr").textContent = p.ar;
    $("#qvStars").innerHTML = starHtml(p.rating);
    $("#qvReviews").textContent = reviewLabel(p);
    $("#qvBlurb").innerHTML = richText(p.blurb);
    $("#qvMore").href = `product.html?id=${p.id}`;

    $("#qvSocleBox")?.classList.toggle("d-none", !qvState.socle);
    $("#qvSocles").innerHTML = qvState.socle ? socleChips(qvState.socle) : "";

    qvPaint();
    qvModal.show();
  }

  $("#qvSocles")?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-socle]");
    if (!b || b.disabled || !qvState) return;
    qvState.socle = b.dataset.socle;
    $("#qvSocles").innerHTML = socleChips(qvState.socle);
    qvPaint();
    $("#qvSocles .active")?.focus({ preventScroll: true });
  });

  $("#qvAdd")?.addEventListener("click", () => {
    if (!qvState) return;
    addToCart(qvState.id, { socle: qvState.socle, from: $("#qvMedia") });
    qvModal.hide();
  });

  /* ------------------------------------------- 14b · COMMANDE ------- */
  /* Short order form: nom et prénom · adresse complète · téléphone.
     Reachable from the cart, from the quick view, from the product page
     and in one tap from any card. Cash on delivery, no account needed.  */
  const CUSTOMER_KEY = "beteech.customer";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const coModalEl = $("#checkout");
  const coModal = coModalEl ? new bootstrap.Modal(coModalEl) : null;
  let coLines = [], coFromCart = false;
  let submitting = false;

  function checkAvailability(lines) {
    const problem = lines.map(lineIssue).find(Boolean);
    $("#coAvailability").textContent = problem ? `${problem}. Revenez ${coFromCart ? "au panier" : "à la fiche"} pour modifier votre choix.` : "";
    $("#coForm [type=submit]").disabled = !!problem || submitting;
    return !problem;
  }

  function refreshPurchaseOptions() {
    if (store.cart.length) renderCart();
    if (coLines.length) checkAvailability(coLines);
    if (qvState && qvModalEl.classList.contains("show")) {
      const prev = qvState.socle;
      const p = findProduct(qvState.id);
      qvState.socle = pickSocle(p, prev && socleReady(prev) ? prev : "");
      $("#qvSocleBox").classList.toggle("d-none", !qvState.socle);
      $("#qvSocles").innerHTML = qvState.socle ? socleChips(qvState.socle) : "";
      qvPaint(prev);
    }
  }

  /* Nom et adresse en format libre : on vérifie seulement que c'est rempli. */
  const RULES = {
    name: {
      el: "#coName",
      test: (v) => v.trim().length > 0,
      msg: "Indiquez votre nom."
    },
    phone: {
      el: "#coPhone",
      test: (v) => /^(\+?216)?[2-59]\d{7}$/.test(v.replace(/[\s.()-]/g, "")),
      msg: "Numéro tunisien à 8 chiffres — ex. 22 345 678."
    },
    addr: {
      el: "#coAddr",
      test: (v) => v.trim().length > 0,
      msg: "Indiquez votre adresse de livraison."
    }
  };

  function renderCoSummary() {
    const box = $("#coSummary");
    if (!box) return 0;
    const sub = coLines.reduce((a, l) => a + livePrice(findProduct(l.id)) * l.qty, 0);
    const ship = shipFor(sub);
    box.innerHTML = coLines.map((l, i) => {
      const p = findProduct(l.id);
      const design = designOf(l);
      return `<div class="co-item" style="animation-delay:${i * 55}ms">
          <div class="co-thumb">${lineShot(l, p)}</div>
          <div class="flex-grow-1 min-w-0">
            <div class="product-cat">${p.cat}</div>
            <div class="fw-bold text-truncate">${p.name}</div>
            <div class="product-cat">${isLamp(p) ? `Socle ${socleName(l.socle).toLowerCase()} · quantité` : "Quantité"} ${l.qty}</div>
          </div>
          <strong class="flex-shrink-0">${money(livePrice(p) * l.qty)}</strong>
          ${design ? `<p class="co-design"><i class="bi bi-magic" aria-hidden="true"></i> Personnalisée : ${esc(BT_CUSTOM.summary(design))}</p>`
            : isLamp(p) ? `<label class="co-engrave">
            <i class="bi bi-vector-pen" aria-hidden="true"></i>
            <input type="text" maxlength="80" data-engrave="${i}" value="${esc(l.engrave || "")}" autocomplete="off" enterkeyhint="done"
                   aria-label="Texte à graver sur ${esc(p.name)}"
                   placeholder="${l.qty > 1 ? "Textes à graver, séparés par / (facultatif)" : "Prénom ou date à graver (facultatif)"}">
          </label>` : ""}
        </div>`;
    }).join("") +
      `<div class="co-tot"><span>Sous-total</span><span>${money(sub)}</span></div>
       <div class="co-tot"><span>Livraison</span><span>${ship ? money(ship) : "Offerte"}</span></div>
       <div class="co-tot grand"><span>Total à payer</span><span>${money(sub + ship)}</span></div>`;
    return sub + ship;
  }

  /* Le texte à graver suit sa ligne, et reste au panier si l'on revient. */
  $("#coSummary")?.addEventListener("input", (e) => {
    const f = e.target.closest("[data-engrave]");
    const line = f && coLines[+f.dataset.engrave];
    if (!line) return;
    line.engrave = f.value;
    const kept = coFromCart && store.cart.find((l) => l.key === line.key);
    if (kept) { kept.engrave = f.value; store.save(); }
  });

  /* Cadeau : la carte se lit pendant qu'on l'écrit. */
  const paintGift = () => {
    const on = $("#coGift").checked;
    $("#coGiftBox").hidden = !on;
    $("#coGiftCard").textContent = $("#coGiftMsg").value.trim() || "Votre petit mot apparaîtra ici…";
    $("#coGiftCount").textContent = `${$("#coGiftMsg").value.length}/220`;
  };
  $("#coGift")?.addEventListener("change", () => {
    paintGift();
    if ($("#coGift").checked) $("#coGiftMsg").focus();
  });
  $("#coGiftMsg")?.addEventListener("input", paintGift);
  const localDay = (d = new Date()) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  function setCoStep(n) {
    $$("#coSteps .co-step").forEach((s) => s.classList.toggle("is-on", +s.dataset.step <= n));
    $("#coStep1").classList.toggle("d-none", n !== 1);
    $("#coStep2").classList.toggle("d-none", n !== 2);
    $("#coTitle").textContent = n === 1 ? "Où devons-nous livrer ?" : "C'est noté !";
    coModalEl.querySelector(".modal-content").scrollTop = 0;
  }

  function openCheckout(lines) {
    if (!coModal) return;
    if (!lines.length) { say("Votre panier est vide", "bi-bag"); return; }
    if (!checkAvailability(lines)) { say($("#coAvailability").textContent, "bi-exclamation-circle"); return; }
    coLines = lines;
    renderCoSummary();
    $$("#coStep1 .co-err").forEach((e) => (e.textContent = ""));
    $$("#coForm .field-bt").forEach((f) => f.classList.remove("is-bad"));

    const saved = read(CUSTOMER_KEY, null);
    if (saved) {
      $("#coName").value  = saved.name  || "";
      $("#coPhone").value = saved.phone || "";
      $("#coAddr").value  = saved.addr  || "";
    }
    $("#coDue").min = localDay();
    paintGift();
    setCoStep(1);
    bootstrap.Offcanvas.getInstance($("#cartDrawer"))?.hide();
    coModal.show();
  }

  /* Hand off from one modal to the other without stacking backdrops */
  const handOff = (lines) => {
    coFromCart = false;
    if (qvModalEl?.classList.contains("show")) {
      qvModalEl.addEventListener("hidden.bs.modal", () => openCheckout(lines), { once: true });
      qvModal.hide();
    } else {
      openCheckout(lines);
    }
  };

  $("#coForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitting || !checkAvailability(coLines)) return;

    let first = null;
    for (const key in RULES) {
      const { el, test, msg } = RULES[key];
      const field = $(el);
      const good = test(field.value);
      field.classList.toggle("is-bad", !good);
      $(`#coStep1 [data-err="${key}"]`).textContent = good ? "" : msg;
      if (!good && !first) first = field;
    }
    const due = $("#coDue").value;
    const dueBad = $("#coDue").validity.badInput || (!!due && due < localDay());
    $("#coDue").classList.toggle("is-bad", dueBad);
    $('#coStep1 [data-err="due"]').textContent = dueBad ? "Choisissez une date à venir." : "";
    if (dueBad && !first) first = $("#coDue");

    if (first) {
      first.focus();
      first.animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" },
                     { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 320 });
      say("Vérifiez les champs en rouge", "bi-exclamation-circle-fill");
      return;
    }

    const data = {
      name:  $("#coName").value.trim().replace(/\s+/g, " "),
      phone: $("#coPhone").value.trim(),
      addr:  $("#coAddr").value.trim()
    };
    localStorage.setItem(CUSTOMER_KEY, JSON.stringify(data));

    const total = renderCoSummary();
    const d = new Date();
    const stamp = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const ref = `BT-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`;

    /* Envoi vers Firestore : le dashboard admin suit la commande de bout
       en bout. Hors connexion, store-bridge.js la met en file d'attente. */
    const items = coLines.map((l) => {
      const p = findProduct(l.id);
      const lamp = isLamp(p);
      const design = lamp ? designOf(l) : null;
      const engrave = lamp && !design ? String(l.engrave || "").trim() : "";
      return {
        id: p.id, name: p.name, cat: p.cat, lamp,
        socle: lamp ? socleOf(l.socle).key : "", socleName: lamp ? socleName(l.socle) : "",
        qty: l.qty, price: livePrice(p), line: livePrice(p) * l.qty,
        ...(engrave && { engrave }),
        ...(design && { design })
      };
    });
    const gift = $("#coGift").checked ? { message: $("#coGiftMsg").value.trim() } : null;
    const sub = items.reduce((a, i) => a + i.line, 0);
    const order = {
      ref, createdAt: d.toISOString(), status: "nouveau",
      customer: data, items,
      subtotal: sub, shipping: shipFor(sub), total,
      payment: "livraison",
      source: location.pathname.endsWith("product.html") ? "fiche produit" : "boutique",
      track: newTrackId(),
      ...(gift && { gift }),
      ...(due && { due })
    };

    submitting = true;
    $("#coForm [type=submit]").disabled = true;
    try { await window.BT_DB?.saveOrder(order); }
    finally { submitting = false; checkAvailability(coLines); }

    $("#coDoneName").textContent = data.name.split(" ")[0];
    $("#coDoneRef").textContent = ref;
    $("#coDoneMsg").innerHTML =
      `Commande de <strong>${money(total)}</strong> bien enregistrée. Nous préparons votre
       colis et le livrons à : <em>${esc(data.addr)}</em>.`;

    if (coFromCart) { store.cart = []; store.save(); renderCart(); }
    $("#coGift").checked = false;
    $("#coGiftMsg").value = $("#coDue").value = "";
    dispatchEvent(new CustomEvent("bt:order-saved", { detail: order }));
    setCoStep(2);

    const r = $("#coStep2 .co-done-ring").getBoundingClientRect();
    sparkle(r.left + r.width / 2, r.top + r.height / 2, 26);
    say(`Commande ${ref} enregistrée`, "bi-bag-check-fill");
  });

  $("#checkoutBtn")?.addEventListener("click", () => {
    coFromCart = true;
    openCheckout(store.cart.map((l) => ({ key: l.key, id: l.id, color: l.color, socle: l.socle, qty: l.qty, engrave: l.engrave, design: l.design })));
  });

  $("#qvBuy")?.addEventListener("click", () => {
    if (!qvState) return;
    handOff([{ id: qvState.id, color: qvState.color, socle: qvState.socle, qty: 1 }]);
  });

  /* ------------------------------------- 14c · DEVIS SUR-MESURE ----- */
  /* Les demandes partent vers la collection Firestore "quotes" et
     alimentent le tableau de bord admin. Si le module Firebase n'a pas
     pu se charger, on les conserve dans le navigateur pour ne rien perdre. */
  const QUOTES_KEY = "beteech.quotes";

  const qModalEl = $("#quote");
  const qModal = qModalEl ? new bootstrap.Modal(qModalEl) : null;

  const QUOTE_RULES = {
    name:  { el: "#qName",  test: (v) => v.trim().length > 0, msg: "Indiquez votre nom." },
    phone: { el: "#qPhone", test: (v) => /^(\+?216)?[2-59]\d{7}$/.test(v.replace(/[\s.()-]/g, "")), msg: "Numéro tunisien à 8 chiffres — ex. 22 345 678." },
    email: { el: "#qEmail", test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), msg: "Indiquez une adresse e-mail valide." },
    addr:  { el: "#qAddr",  test: (v) => v.trim().length > 0, msg: "Indiquez votre adresse." },
    need:  { el: "#qNeed",  test: (v) => v.trim().length > 0, msg: "Décrivez la pièce que vous souhaitez." }
  };

  async function saveQuote(quote) {
    if (window.BT_DB) {
      const res = await window.BT_DB.saveQuote(quote);
      if (res.ok || res.queued) return;
    }
    const all = read(QUOTES_KEY, []);
    all.push(quote);
    localStorage.setItem(QUOTES_KEY, JSON.stringify(all));
  }

  function setQuoteStep(n) {
    $("#qStep1").classList.toggle("d-none", n !== 1);
    $("#qStep2").classList.toggle("d-none", n !== 2);
    $("#qTitle").textContent = n === 1 ? "Parlez-nous de votre idée" : "Demande envoyée !";
    qModalEl.querySelector(".modal-content").scrollTop = 0;
  }

  $("#quoteOpen")?.addEventListener("click", () => {
    if (!qModal) return;
    $$("#qStep1 .co-err").forEach((e) => (e.textContent = ""));
    $$("#qForm .field-bt").forEach((f) => f.classList.remove("is-bad"));

    const saved = read(CUSTOMER_KEY, null);
    if (saved) {
      $("#qName").value  = saved.name  || "";
      $("#qPhone").value = saved.phone || "";
      $("#qAddr").value  = saved.addr  || "";
    }
    setQuoteStep(1);
    qModal.show();
  });

  $("#qForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();

    let first = null;
    for (const key in QUOTE_RULES) {
      const { el, test, msg } = QUOTE_RULES[key];
      const field = $(el);
      const good = test(field.value);
      field.classList.toggle("is-bad", !good);
      $(`#qStep1 [data-qerr="${key}"]`).textContent = good ? "" : msg;
      if (!good && !first) first = field;
    }

    if (first) {
      first.focus();
      first.animate([{ transform: "translateX(0)" }, { transform: "translateX(-8px)" },
                     { transform: "translateX(8px)" }, { transform: "translateX(0)" }], { duration: 320 });
      say("Vérifiez les champs en rouge", "bi-exclamation-circle-fill");
      return;
    }

    const d = new Date();
    const stamp = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const quote = {
      ref: `DV-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: d.toISOString(),
      status: "nouveau",
      name:  $("#qName").value.trim().replace(/\s+/g, " "),
      phone: $("#qPhone").value.trim(),
      email: $("#qEmail").value.trim(),
      addr:  $("#qAddr").value.trim(),
      need:  $("#qNeed").value.trim()
    };

    const submitBtn = e.submitter;
    if (submitBtn) submitBtn.disabled = true;
    try {
      await saveQuote(quote);
    } catch {
      /* Dernier recours : on garde la demande en local pour ne rien perdre. */
      const all = read(QUOTES_KEY, []);
      all.push({ ...quote, pending: true });
      localStorage.setItem(QUOTES_KEY, JSON.stringify(all));
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }

    localStorage.setItem(CUSTOMER_KEY, JSON.stringify({
      name: quote.name, phone: quote.phone, addr: quote.addr
    }));

    $("#qDoneName").textContent = quote.name.split(" ")[0];
    $("#qDoneRef").textContent = quote.ref;
    $("#qDoneMsg").innerHTML =
      `Votre demande de devis est bien enregistrée. Notre atelier vous répond sur
       <strong>${esc(quote.email)}</strong> sous 48 h ouvrées.`;

    $("#qNeed").value = "";
    setQuoteStep(2);

    const r = $("#qStep2 .co-done-ring").getBoundingClientRect();
    sparkle(r.left + r.width / 2, r.top + r.height / 2, 26);
    say(`Demande ${quote.ref} envoyée`, "bi-send-check-fill");
  });

  /* -------------------------------------------- 15 · CARD TEMPLATE -- */
  function cardHtml(p) {
    const wished = store.wish.includes(p.id);
    const label = p.promo ? (p.promoLabel || `−${Math.round((1 - livePrice(p) / p.price) * 100)}%`) : p.badge;
    const badgeCls = p.promo ? "hot" : /^[-−]/.test(p.badge) ? "hot" : /nouveau/i.test(p.badge) ? "new" : "";
    const badge = label ? `<span class="tag ${badgeCls}">${esc(label)}</span>` : "";
    const now = livePrice(p);
    const was = strikePrice(p);
    const out = soldOut(p);
    return `
    <div class="col-6 col-lg-4 col-xxl-3 product-col" data-cat="${esc(p.cat)}" data-price="${now}" data-rating="${p.rating}">
      <article class="product-card${out ? " is-out" : ""}" data-card="${esc(p.id)}">
        <a class="product-media" href="product.html?id=${encodeURIComponent(p.id)}" aria-label="${esc(p.name)}">
          ${productShot(p)}
          ${productSigil(p)}
          <span class="shine"></span>
        </a>
        <div class="tagline"><span class="tag sold-out">Épuisé</span>${badge}<span class="tag">${esc(p.cat)}</span></div>
        <div class="quick-actions">
          <button data-wish="${p.id}" class="${wished ? "is-wished" : ""}" aria-label="Ajouter aux favoris"><i class="bi bi-heart${wished ? "-fill" : ""}"></i></button>
          <button data-qv="${p.id}" aria-label="Aperçu rapide"><i class="bi bi-eye"></i></button>
          <button data-buy="${p.id}" aria-label="Commander maintenant"${out ? " disabled" : ""}><i class="bi bi-lightning-charge"></i></button>
        </div>
        <div class="media-cta">
          <button class="btn-bt btn-glow" data-add="${p.id}" data-ripple${out ? " disabled" : ""}><i class="bi bi-bag-plus"></i> Ajouter</button>
        </div>
        <div class="product-body">
          <div class="d-flex justify-content-between align-items-center">
            <span class="product-cat">${esc(p.cat)}</span>
            <span class="stars">${starHtml(p.rating)}</span>
          </div>
          <a class="product-name" href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a>
          <div class="product-ar">${esc(p.ar)}</div>
          <div class="d-flex justify-content-between align-items-center mt-auto pt-2">
            <span class="price">${money(now)}${was ? `<span class="old">${money(was)}</span>` : ""}</span>
            ${isLamp(p)
              ? `<span class="swatches" title="Socle RGB 7 couleurs">${[LED_HEX[0], LED_HEX[3], LED_HEX[6]].map((c) => `<i style="background:${c}"></i>`).join("")}</span>`
              : `<span class="kind-ico" title="${esc(p.cat)}"><i class="bi bi-${productIcon(p)}"></i></span>`}
            <button class="mini-add" type="button" data-add="${p.id}" aria-label="Ajouter ${esc(p.name)} au panier"${out ? " disabled" : ""}><i class="bi bi-bag-plus"></i></button>
          </div>
        </div>
      </article>
    </div>`;
  }

  /* -------------------------------------------------- 16 · HOME ----- */
  function initHome() {
    const grid = $("#grid");
    if (!grid) return;

    /* Vitrine d'ouverture : la première lampe publiée. Tant que le
       catalogue est vide, la carte reste en sommeil.                */
    const heroCard = $("#heroCard");
    function paintHero() {
      const hero = PRODUCTS.find((p) => !p.hidden);
      heroCard?.classList.toggle("d-none", !hero);
      if (!hero) return;
      heroCard.dataset.id = hero.id;
      $("#heroArt").innerHTML = productShot(hero);
      $("#heroName").textContent = hero.name;
      $("#heroPrice").textContent = money(livePrice(hero));
    }
    paintHero();
    heroCard?.addEventListener("click", () => {
      if (heroCard.dataset.id) openQuickView(heroCard.dataset.id);
    });

    /* Marquees */
    const a = ["Gravure laser CO2", "Plexiglass gravé", "Bouton tactile", "100% fait main", "Produit tunisien", "Sur-mesure 48h", "RGB 7 couleurs"];
    const b = ["حــب", "ثنائي", "ألعاب", "أنمي", "عائلة", "روحاني", "زفــاف", "هــدية"];
    $("#marquee").innerHTML = [...a, ...b, ...a, ...b].map((w) => `<span${/[\u0600-\u06FF]/.test(w) ? ' class="ar"' : ""}>${w} <i class="bi bi-asterisk"></i></span>`).join("");

    /* ------------------------------------------- vitrine à pages --- */
    /* La boutique tient dans l'écran : lignes et colonnes se déduisent de
       la place réelle, le reste du catalogue se feuillette sur le côté. */
    const VIEW_KEY = "beteech.shelf";
    const shelf = { cols: [], page: 0, pages: 1, per: 1, total: 0, sig: "", mosaic: read(VIEW_KEY, "") === "mosaic" };
    const shopSec = $("#collection"), pager = $("#shelfNav");

    function shelfMetrics(n) {
      /* clientHeight ignore le va-et-vient de la barre d'adresse mobile. */
      const vh = document.documentElement.clientHeight, phone = innerWidth < 768;
      const gap = phone ? 10 : 16, W = grid.clientWidth - 20;
      const above = grid.getBoundingClientRect().top - shopSec.getBoundingClientRect().top;
      const room = vh - (phone ? 56 : 66) - above - 58 - (phone ? 88 : 14);
      const min = shelf.mosaic ? (phone ? 108 : 150) : (phone ? 176 : 212);
      /* Petit téléphone : au moins deux rangées, quitte à dépasser un peu. */
      const R = clamp(Math.floor((room + gap) / (min + gap)), phone && vh > innerWidth ? (shelf.mosaic ? 3 : 2) : 1, shelf.mosaic ? 5 : 3);
      const h = Math.round(clamp((room - gap * (R - 1)) / R, min, shelf.mosaic ? 220 : 340));
      const C = W < 540 ? (shelf.mosaic ? 3 : 2)
        : clamp(Math.round((W + gap) / (h * (shelf.mosaic ? 0.95 : 0.86) + gap)), 3, 10);
      return { R, C, h, gap, rows: Math.min(R, Math.max(1, Math.ceil(n / C))) };
    }

    const pageSeen = new IntersectionObserver((entries, obs) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add("in");
      obs.unobserve(en.target);
    }), { threshold: 0.1 });

    /** Range les fiches en pages. `keep` garde la première fiche visible. */
    function layoutShelf({ keep = false } = {}) {
      if (!shelf.cols.length) return;
      const cat = $("#filters .chip.active")?.dataset.filter || "Tout", sort = $("#sortBy").value;
      const num = (c, k) => Number(c.dataset[k]) || 0;
      const list = shelf.cols.filter((c) => cat === "Tout" || !c.dataset.cat || c.dataset.cat === cat);
      if (sort === "low") list.sort((x, y) => num(x, "price") - num(y, "price"));
      else if (sort === "high") list.sort((x, y) => num(y, "price") - num(x, "price"));
      else if (sort === "rating") list.sort((x, y) => num(y, "rating") - num(x, "rating"));

      const first = keep ? shelf.page * shelf.per : 0;
      const m = shelfMetrics(list.length);
      Object.assign(shelf, { per: m.R * m.C, total: list.length, sig: `${m.R}|${m.C}|${m.h}|${grid.clientWidth}` });
      shelf.pages = Math.max(1, Math.ceil(list.length / shelf.per));
      shelf.page = Math.min(Math.floor(first / shelf.per), shelf.pages - 1);

      const vars = { "--rows": m.rows, "--cols": m.C, "--row-h": `${m.h}px`, "--gap": `${m.gap}px` };
      Object.entries(vars).forEach(([k, v]) => grid.style.setProperty(k, v));
      grid.classList.toggle("mosaic", shelf.mosaic);

      const pages = Array.from({ length: shelf.pages }, (_, i) => {
        const el = document.createElement("div");
        el.className = `shelf-page${keep && i === shelf.page ? " in still" : ""}`;
        el.setAttribute("role", "group");
        el.setAttribute("aria-label", `Page ${i + 1} sur ${shelf.pages}`);
        list.slice(i * shelf.per, (i + 1) * shelf.per).forEach((c, k) => { c.style.setProperty("--k", k); el.appendChild(c); });
        return el;
      });
      /* Les fiches filtrées restent dans le document : favoris et stock
         continuent de les tenir à jour. */
      const rest = document.createElement("div");
      rest.hidden = true;
      shelf.cols.filter((c) => !list.includes(c)).forEach((c) => rest.appendChild(c));
      grid.replaceChildren(...pages, rest);
      grid.scrollLeft = shelf.page * grid.clientWidth;
      pages.forEach((el) => { if (!el.classList.contains("in")) pageSeen.observe(el); });

      $("#shelfDots").innerHTML = pages.map((_, i) => `<button type="button" data-page="${i}" aria-label="Page ${i + 1}"></button>`).join("");
      paintPager();
    }

    function paintPager() {
      const { page, pages, per, total } = shelf, real = !!shelf.cols[0]?.dataset.cat;
      pager.classList.toggle("is-single", pages < 2);
      pager.classList.toggle("invisible", !real);
      $("#shelfPrev").disabled = page === 0;
      $("#shelfNext").disabled = page >= pages - 1;
      $$("#shelfDots button").forEach((b, i) => { b.classList.toggle("on", i === page); if (i === page) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
      const text = pages < 2 ? `${total} modèle${total > 1 ? "s" : ""}` : `${page * per + 1} à ${Math.min(total, (page + 1) * per)} sur ${total}`;
      if ($("#shelfCount").textContent !== text) $("#shelfCount").textContent = text;
    }

    /* `goal` : plusieurs appuis rapides s'additionnent pendant le glissement. */
    let shelfTick = 0, goal = null, goalWait = 0;
    const goPage = (i) => {
      goal = clamp(i, 0, shelf.pages - 1);
      clearTimeout(goalWait);
      goalWait = setTimeout(() => { goal = null; }, 900);
      grid.scrollTo({ left: goal * grid.clientWidth, behavior: reduceMotion ? "auto" : "smooth" });
    };
    const turnPage = (d) => goPage((goal ?? shelf.page) + d);
    grid.addEventListener("scroll", () => {
      if (shelfTick) return;
      shelfTick = requestAnimationFrame(() => {
        shelfTick = 0;
        const i = clamp(Math.round(grid.scrollLeft / (grid.clientWidth || 1)), 0, shelf.pages - 1);
        if (i !== shelf.page) { shelf.page = i; paintPager(); }
      });
    }, { passive: true });
    $("#shelfPrev").addEventListener("click", () => turnPage(-1));
    $("#shelfNext").addEventListener("click", () => turnPage(1));
    $("#shelfDots").addEventListener("click", (e) => {
      const b = e.target.closest("[data-page]");
      if (b) goPage(+b.dataset.page);
    });
    /* Au clavier, les flèches feuillettent dès que la boutique est à l'écran. */
    let shopOnScreen = false;
    new IntersectionObserver(([en]) => { shopOnScreen = en.isIntersecting; }, { rootMargin: "-35% 0px -35% 0px" }).observe(shopSec);
    addEventListener("keydown", (e) => {
      if (!shopOnScreen || e.altKey || e.ctrlKey || e.metaKey || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
      if (e.target.closest?.("input, textarea, select, [role=tab], [contenteditable]") || $(".modal.show, .offcanvas.show, .sp.open")) return;
      e.preventDefault();
      turnPage(e.key === "ArrowRight" ? 1 : -1);
    });

    /* Un trait de laser traverse la vitrine quand son contenu change. */
    const sweep = () => { const w = $("#shelfWrap"); w.classList.remove("sweep"); void w.offsetWidth; w.classList.add("sweep"); };

    const paintView = () => {
      const b = $("#shelfView"), label = shelf.mosaic ? "Vue détaillée" : "Vue mosaïque : voir plus de modèles à la fois";
      b.setAttribute("aria-pressed", String(shelf.mosaic));
      b.setAttribute("aria-label", label);
      b.title = label;
    };
    paintView();
    $("#shelfView").addEventListener("click", () => {
      shelf.mosaic = !shelf.mosaic;
      try { localStorage.setItem(VIEW_KEY, JSON.stringify(shelf.mosaic ? "mosaic" : "")); } catch { /* choix valable pour la page */ }
      paintView();
      layoutShelf({ keep: true });
      sweep();
    });
    /* En mosaïque, toucher une photo ouvre l'aperçu avec tous les détails. */
    grid.addEventListener("click", (e) => {
      const media = shelf.mosaic && !(e.ctrlKey || e.metaKey || e.shiftKey) && e.target.closest(".product-card");
      if (!media || e.target.closest("button")) return;
      e.preventDefault();
      e.stopPropagation();
      openQuickView(media.dataset.card);
    });

    let shelfWait = 0;
    const refit = () => {
      clearTimeout(shelfWait);
      shelfWait = setTimeout(() => {
        if (!shelf.cols.length) return;
        const m = shelfMetrics(shelf.total);
        if (`${m.R}|${m.C}|${m.h}|${grid.clientWidth}` !== shelf.sig) layoutShelf({ keep: true });
      }, 120);
    };
    addEventListener("resize", refit);
    addEventListener("load", refit);
    document.fonts?.ready.then(refit);

    /* Filtres + grille : reconstruits si le dashboard modifie le catalogue */
    let catalogReady = PRODUCTS.length > 0;
    setTimeout(() => { if (!catalogReady) { catalogReady = true; renderCatalog(); } }, 8000);
    function renderCatalog() {
      const active = $("#filters .chip.active")?.dataset.filter || "Tout";
      const live = PRODUCTS.filter((p) => !p.hidden);

      /* Univers dans l'ordre de l'atelier, chacun avec son nombre
         d'articles ; lampes LED et autres articles sont regroupés. */
      const count = Object.create(null);
      live.forEach((p) => { count[p.cat] = (count[p.cat] || 0) + 1; });
      const order = ROOMS.map((r) => r.key);
      const cats = Object.keys(count).sort((x, y) =>
        ((order.indexOf(x) + 1) || 1e3) - ((order.indexOf(y) + 1) || 1e3));
      const lamps = cats.filter((c) => isLamp({ cat: c }));
      const items = cats.filter((c) => !isLamp({ cat: c }));
      const mixed = lamps.length > 0 && items.length > 0;

      /* Chaque univers se reconnaît à la photo de son premier modèle. */
      const art = (c) => { const p = live.find((x) => x.cat === c); return p ? productShot(p, { still: true }) : ""; };
      const chip = (c, icon, n) =>
        `<button class="chip${c === active ? " active" : ""}" data-filter="${esc(c)}" aria-pressed="${c === active}">` +
        `<span class="uni-art" aria-hidden="true">${c === "Tout" ? `<i class="bi bi-${icon}"></i>` : art(c)}</span>` +
        `<span class="uni-txt"><b>${esc(c)}</b><small>${n} modèle${n > 1 ? "s" : ""}</small></span></button>`;
      const group = (label, icon) =>
        `<span class="chip-group" role="presentation"><i class="bi bi-${icon}"></i>${label}</span>`;

      $("#filters").classList.toggle("d-none", !live.length);
      $("#filters").innerHTML =
        chip("Tout", "grid-3x3-gap", live.length) +
        (mixed ? group("Lampes LED", "lightbulb") : "") +
        lamps.map((c) => chip(c, roomIcon(c), count[c])).join("") +
        (mixed ? group("Autres articles", "box-seam") : "") +
        items.map((c) => chip(c, roomIcon(c), count[c])).join("");
      if (!$("#filters .chip.active")) {
        $("#filters .chip").classList.add("active");
        $("#filters .chip").setAttribute("aria-pressed", "true");
      }

      const cards = live.length ? live.map(cardHtml)
        : !catalogReady ? Array.from({ length: 24 }, (_, i) => `
            <div class="product-col"><div class="product-card skel" style="--i:${i % 12}" aria-hidden="true">
              <div class="skel-media"></div>
              <div class="product-body"><i class="skel-line w80"></i><i class="skel-line w40"></i></div>
            </div></div>`) : null;
      shopSec.classList.toggle("is-empty", !cards);
      if (!cards) {
        shelf.cols = [];
        grid.innerHTML = `<div class="empty-cart w-100">
             <i class="bi bi-lightbulb"></i>
             <p class="mt-3 mb-1 display-font fs-5" style="color:var(--bt-fg)">Catalogue en préparation</p>
             <p class="small mb-0">Nos premières lampes arrivent très bientôt.</p>
           </div>`;
        return;
      }
      const box = document.createElement("div");
      box.innerHTML = cards.join("");
      const known = !!shelf.cols[0]?.dataset.cat;
      shelf.cols = [...box.children];
      $$(".product-card:not(.skel)", box).forEach((c) => bindTilt(c, 5));
      layoutShelf({ keep: known });
    }
    renderCatalog();

    /* Prix, promos ou descriptions édités dans le dashboard admin */
    addEventListener("bt:products", (e) => {
      catalogReady = true;
      applyProductOverrides(e.detail);
      paintHero();
      renderCatalog();
      renderDeals();
    });

    /* Univers créés, renommés ou retirés dans le dashboard admin
       (déjà appliqués par l'écouteur global) : la nature lampe / autre
       article redessine aussi les fiches et les filtres.            */
    addEventListener("bt:categories", () => {
      paintHero();
      renderCatalog();
      renderDeals();
    });

    $("#filters").addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      $$("#filters .chip").forEach((x) => {
        x.classList.toggle("active", x === b);
        x.setAttribute("aria-pressed", String(x === b));
      });
      /* Sur mobile les filtres défilent : le choix revient au centre. */
      const rail = $("#filters");
      if (rail.scrollWidth > rail.clientWidth) {
        rail.scrollTo({ left: b.offsetLeft - (rail.clientWidth - b.offsetWidth) / 2, behavior: reduceMotion ? "auto" : "smooth" });
      }
      layoutShelf();
      sweep();
    });
    $("#sortBy").addEventListener("change", () => { layoutShelf(); sweep(); });

    /* Studio + panneau promos : piloté par les fiches marquées « promo »
       dans le dashboard, avec repli sur les premières lampes publiées. */
    function renderDeals() {
      const live = PRODUCTS.filter((p) => !p.hidden);
      const flagged = live.filter((p) => p.promo);
      const picks = (flagged.length ? flagged : live).slice(0, 4);

      $("#offer")?.classList.toggle("d-none", !picks.length);
      if (live[0]) $("#studioArt").innerHTML = productShot(live[0]);
      if (!picks.length) return;

      $("#dealArt").innerHTML = picks.map((p) => {
        const now = p.promo ? livePrice(p) : Math.round(p.price * 0.8);
        return `
        <div class="col-6">
          <div class="deal-mini" data-qv="${p.id}">${productShot(p)}</div>
          <div class="small mt-2 text-truncate" style="color:rgba(225,238,255,.8)">${p.name}</div>
          <div class="fw-bold" style="color:#fff">${money(now)}
            <span class="text-decoration-line-through fw-normal" style="color:rgba(200,220,255,.45);font-size:.85em">${money(p.price)}</span>
          </div>
        </div>`;
      }).join("");
    }
    renderDeals();

    /* Countdown */
    const deadline = (() => {
      const k = "beteech.deadline";
      let v = +localStorage.getItem(k);
      if (!v || v < Date.now()) { v = Date.now() + 3 * 864e5 + 7 * 36e5; localStorage.setItem(k, v); }
      return v;
    })();
    const pad = (n) => String(Math.max(0, n)).padStart(2, "0");
    const prev = {};
    const tickClock = () => {
      const d = Math.max(0, deadline - Date.now());
      const vals = {
        d: pad(Math.floor(d / 864e5)),
        h: pad(Math.floor(d / 36e5) % 24),
        m: pad(Math.floor(d / 6e4) % 60),
        s: pad(Math.floor(d / 1e3) % 60)
      };
      for (const k in vals) {
        if (prev[k] === vals[k]) continue;
        prev[k] = vals[k];
        const el = $(`[data-cd='${k}']`);
        if (!el) continue;
        el.textContent = vals[k];
        el.classList.remove("tick"); void el.offsetWidth; el.classList.add("tick");
      }
    };
    tickClock();
    setInterval(tickClock, 1000);

    observeReveals();
    observeCounters();
  }

  /* --------------------------------------------------- 17 · PDP ----- */
  function initPdp() {
    const main = $("#pdpMain");
    if (!main) return;

    const id = new URLSearchParams(location.search).get("id");
    const p = findProduct(id);
    if (!p) {
      /* Le catalogue vient du dashboard : s'il n'est pas encore là, on
         attend le premier flux plutôt que d'annoncer une absence.    */
      if (!PRODUCTS.length) {
        addEventListener("bt:products", (e) => {
          applyProductOverrides(e.detail);
          initPdp();
        }, { once: true });
        return;
      }
      main.innerHTML = "";
      $("#pdpName").textContent = "Lampe introuvable";
      $("#pdpBlurb").textContent = "Cette référence n'est plus au catalogue.";
      return;
    }
    const state = { socle: pickSocle(p), qty: 1, frame: 0 };

    /* La finition ne change pas le prix : seule la quantité le fait. */
    const syncPrice = () => {
      const now = livePrice(p), was = strikePrice(p);
      $("#pdpPrice").textContent = money(now);
      $("#pdpOld").textContent = was > now ? money(was) : "";
      $("#pdpSave").textContent = was > now ? `Vous économisez ${money(was - now)}` : "";
      $("#pdpSave").classList.toggle("d-none", !(was > now));
      $("#pdpAddPrice").textContent = money(now * state.qty);
    };

    /* Tout ce que le dashboard peut changer sur la fiche. */
    const paintInfo = () => {
      document.title = `${p.name} — BE_TEECH · بيتك`;
      $("#pdpCrumbCat").textContent = p.cat;
      $("#pdpCrumbName").textContent = p.name;
      $("#pdpCat").innerHTML = iconLabel(p);
      $("#pdpName").textContent = p.name;
      $("#pdpAr").textContent = p.ar;
      $("#pdpBlurb").innerHTML = richText(p.blurb);
      $("#pdpStars").innerHTML = starHtml(p.rating);
      $("#pdpReviews").textContent = reviewLabel(p);
      $("#pdpTag").textContent = (p.promo && (p.promoLabel || "En promo")) || p.badge || "Fait main";
      syncPrice();
      paintSeo(p);
    };
    paintInfo();

    /* Gallery */
    let frames = productGallery(p, state.socle);
    main.insertAdjacentHTML("beforeend",
      `<span class="pdp-count" id="pdpCount" hidden></span>
       <button class="pdp-share" id="pdpShare" type="button" aria-label="Partager ce modèle"><i class="bi bi-share"></i></button>`);
    const shotEl = () => main.querySelector(":scope > svg, :scope > .product-shot");
    /* Apparition fluide : la photo glisse dans le sens de la navigation,
       ou se dévoile d'un flou doux ; elle attend d'être chargée.      */
    const reveal = (el, dir) => {
      if (!el || reduceMotion) return;
      const run = () => {
        el.style.opacity = "";
        main.classList.remove("sheen"); void main.offsetWidth; main.classList.add("sheen");
        const from = dir
          ? { transform: `translateX(${dir * 26}%) scale(.94)`, opacity: 0, filter: "blur(8px)" }
          : { transform: "scale(1.07)", opacity: 0, filter: "blur(14px)" };
        el.animate([from, { transform: "none", opacity: 1, filter: "blur(0)" }],
          { duration: dir ? 560 : 820, easing: "cubic-bezier(.22,1,.36,1)" });
      };
      if (el.tagName === "IMG" && !el.complete) {
        el.style.opacity = "0";
        el.addEventListener("load", run, { once: true });
        el.addEventListener("error", () => { el.style.opacity = ""; }, { once: true });
      } else run();
    };
    const paint = (i, dir = 0) => {
      state.frame = Math.max(0, Math.min(i, frames.length - 1));
      if (main.dataset.shown !== frames[state.frame] || !shotEl()) {
        main.dataset.shown = frames[state.frame];
        shotEl()?.remove();
        main.insertAdjacentHTML("afterbegin", frames[state.frame]);
        reveal(shotEl(), dir);
      }
      $$("#pdpThumbs .pdp-thumb").forEach((t, j) => t.classList.toggle("active", state.frame === j));
      const count = $("#pdpCount");
      if (count) { count.textContent = `${state.frame + 1} / ${frames.length}`; count.hidden = frames.length < 2; }
      /* Le studio s'ouvre sur la photo affichée ici. */
      $("#pdpCustom").dataset.frame = (p.shots?.length && p.images?.[state.frame]) || "";
    };
    const paintAll = () => {
      $("#pdpThumbs").innerHTML = frames.map((f, i) => `<div class="pdp-thumb" data-frame="${i}" style="--i:${i}">${f}</div>`).join("");
      paint(state.frame);
    };
    paintAll();

    /* La fiche ne transporte qu'une vignette : les photos pleine taille
       sont lues \u00e0 part, une fois le pont Firestore pr\u00eat.              */
    const loadShots = () => {
      if (!p.images?.length || p.shots?.length) return;
      if (!window.BT_DB?.productImages) { addEventListener("load", loadShots, { once: true }); return; }
      const ids = p.images.slice();
      window.BT_DB.productImages(ids).then((srcs) => {
        if (ids.join() !== p.images.join()) return;
        const shots = srcs.map(safeImg).filter(Boolean);
        if (!shots.length) return;
        p.shots = shots;
        frames = productGallery(p, state.socle);
        paintAll();
      }).catch((err) => console.warn("[PDP] photos non charg\u00e9es :", err?.message || err));
    };
    loadShots();

    /* La fiche \u00e9dit\u00e9e au dashboard se remet \u00e0 jour sans recharger. */
    addEventListener("bt:products", (e) => {
      applyProductOverrides(e.detail);
      const fresh = findProduct(id);
      if (!fresh) return;
      const same = (fresh.images || []).join() === (p.images || []).join();
      Object.assign(p, fresh, { shots: same ? p.shots : [] });
      paintInfo();
      paintKind();
      frames = productGallery(p, state.socle);
      paintAll();
      loadShots();
    });

    $("#pdpThumbs").addEventListener("click", (e) => {
      const t = e.target.closest("[data-frame]");
      if (t) paint(+t.dataset.frame, Math.sign(+t.dataset.frame - state.frame));
    });

    /* Hover zoom */
    if (!coarse) {
      main.addEventListener("mousemove", (e) => {
        const r = main.getBoundingClientRect();
        const svg = main.querySelector(":scope > svg, :scope > .product-shot");
        if (!svg) return;
        svg.style.transformOrigin =
          `${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`;
        main.classList.add("zoomed");
      });
      main.addEventListener("mouseleave", () => main.classList.remove("zoomed"));
    }

    remember(p.id);

    /* Au doigt : on balaie la photo pour passer à la suivante. */
    let sx = null, sy = 0;
    const slide = (dir) => {
      paint((state.frame + dir + frames.length) % frames.length, dir);
      $(`#pdpThumbs [data-frame="${state.frame}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: reduceMotion ? "auto" : "smooth" });
      if (navigator.vibrate) navigator.vibrate(8);
    };
    /* Au clavier : les flèches parcourent les photos. */
    addEventListener("keydown", (e) => {
      if (frames.length < 2 || document.body.classList.contains("modal-open")) return;
      if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") slide(1);
      else if (e.key === "ArrowLeft") slide(-1);
    });
    main.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) { sx = null; return; }
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    }, { passive: true });
    main.addEventListener("touchend", (e) => {
      if (sx == null || frames.length < 2) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      sx = null;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      slide(dx < 0 ? 1 : -1);
    }, { passive: true });

    /* Première visite au doigt : un léger aller-retour montre que ça glisse. */
    if (coarse && !reduceMotion && frames.length > 1 && !sessionStorage.getItem("beteech.swipeHint")) {
      sessionStorage.setItem("beteech.swipeHint", "1");
      setTimeout(() => main.querySelector(":scope > svg, :scope > .product-shot")?.animate(
        [{ transform: "none" }, { transform: "translateX(-9%)" }, { transform: "translateX(3%)" }, { transform: "none" }],
        { duration: 1100, easing: "cubic-bezier(.45,0,.2,1)" }), 1400);
    }

    /* Partage natif (WhatsApp, Messenger…) ; sinon le lien est copié. */
    $("#pdpShare")?.addEventListener("click", async () => {
      const url = location.href;
      const title = `${p.name} — BE_TEECH`;
      try {
        if (navigator.share) { await navigator.share({ title, text: `${p.name} · ${money(livePrice(p))} — une lampe gravée qui fait son effet ✨`, url }); return; }
      } catch (err) { if (err?.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(url); say("Lien copié : collez-le dans WhatsApp ou Messenger", "bi-link-45deg"); }
      catch { say("Copiez l'adresse de la page pour la partager", "bi-link-45deg"); }
    });

    /* Options */
    const paintSocles = (previous) => {
      paintAvailability("pdp", p, previous, state.socle);
      const custom = $("#pdpCustom");
      custom.classList.toggle("d-none", !isLamp(p) || soldOut(p));
      Object.assign(custom.dataset, { customize: p.id, socle: state.socle });
      if (!state.socle) return;
      $("#pdpSocles").innerHTML = socleChips(state.socle);
      $("#pdpSocleName").textContent = soldOut(p) ? "Épuisé" : socleName(state.socle);
    };
    paintSocles();

    $("#pdpSocles").addEventListener("click", (e) => {
      const b = e.target.closest("[data-socle]");
      if (!b || b.disabled) return;
      state.socle = b.dataset.socle;
      paintSocles();
      $("#pdpSocles .active")?.focus({ preventScroll: true });
      frames = productGallery(p, state.socle);
      paintAll();
    });

    addEventListener("bt:stock", () => {
      if (!state.socle) return;
      const previous = state.socle;
      if (!socleReady(state.socle)) {
        state.socle = firstSocle();
        frames = productGallery(p, state.socle);
        paintAll();
      }
      paintSocles(previous);
      paintSeo(p);
    });

    /* Quantity */
    const syncQty = () => {
      $("#pdpQtyVal").textContent = state.qty;
      syncPrice();
      if (!reduceMotion) {
        for (const el of [$("#pdpQtyVal"), $("#pdpAddPrice")]) {
          el?.animate([{ transform: "translateY(-6px) scale(1.15)", opacity: .4 }, { transform: "none", opacity: 1 }],
            { duration: 380, easing: "cubic-bezier(.34,1.56,.64,1)" });
        }
      }
    };
    $("#pdpQty").addEventListener("click", (e) => {
      const b = e.target.closest("[data-step]");
      if (!b) return;
      state.qty = clamp(state.qty + +b.dataset.step, 1, 9);
      syncQty();
    });
    syncQty();

    $("#pdpAdd").addEventListener("click", () =>
      addToCart(p.id, { socle: state.socle, qty: state.qty, from: main }));

    $("#pdpBuy")?.addEventListener("click", () => {
      coFromCart = false;
      openCheckout([{ id: p.id, socle: state.socle, qty: state.qty }]);
    });

    const wishBtn = $("#pdpWish");
    const syncWish = () => {
      const on = store.wish.includes(p.id);
      wishBtn.classList.toggle("is-wished", on);
      wishBtn.querySelector("i").className = `bi bi-heart${on ? "-fill" : ""}`;
      wishBtn.style.background = on ? "var(--grad-brand)" : "";
      wishBtn.style.color = on ? "#fff" : "";
      wishBtn.style.borderColor = on ? "transparent" : "";
    };
    wishBtn.addEventListener("click", () => { toggleWish(p.id, null); syncWish(); });
    syncWish();

    /* Specs — celles d'une lampe LED, ou une fiche générique. */
    const paintSpecs = () => {
      const specs = isLamp(p) ? [
        ["Matière", p.cat === "Déco Bois" ? "Bois stratifié verni" : "Plexiglass acrylique"],
        ["Gravure", "Laser CO2 · trait fin"],
        ["Socle", "Socle lumineux compact · bouton tactile intégré"],
        ["Éclairage", "LED RGB 7 couleurs · modes au bouton tactile"],
        ["Alimentation", "USB (câble fourni) ou piles (non fournies)"],
        ["Atelier", "Tunis, Tunisie · 100% fait main"],
        ["Personnalisation", "Une touche unique pour votre design"],
        ["Référence", p.id.toUpperCase()]
      ] : [
        ["Univers", p.cat],
        ["Expédition", "Sous 24 à 48 h · 24 gouvernorats"],
        ["Paiement", "À la livraison"],
        ["Référence", p.id.toUpperCase()]
      ];
      $("#pdpSpecs").innerHTML = specs.map(([k, v]) => `
        <div class="col-sm-6">
          <div class="d-flex justify-content-between align-items-baseline gap-3 border-bottom py-2" style="border-color:var(--bt-line)!important">
            <span class="product-cat flex-shrink-0">${k}</span><strong class="text-end">${v}</strong>
          </div>
        </div>`).join("");
    };

    /* Nature de la fiche : une lampe LED se choisit avec son socle, un
       autre article non. Rejoué si l'atelier change l'univers.      */
    const paintKind = () => {
      const lamp = isLamp(p);
      $("#pdpBuyBox")?.classList.toggle("is-item", !lamp);
      if (lamp && !state.socle) state.socle = firstSocle();
      if (!lamp) state.socle = "";
      paintSocles();
      paintSpecs();
    };
    paintKind();

    addEventListener("bt:categories", () => {
      $("#pdpCat").innerHTML = iconLabel(p);
      paintSeo(p);
      paintKind();
      frames = productGallery(p, state.socle);
      paintAll();
    });

    /* Related — same universe first */
    const paintRelated = () => {
      const related = [...PRODUCTS.filter((x) => !x.hidden && x.id !== p.id && x.cat === p.cat),
                       ...PRODUCTS.filter((x) => !x.hidden && x.id !== p.id && x.cat !== p.cat)].slice(0, 4);
      $("#related").innerHTML = related.map(cardHtml).join("");
      $$("#related .product-card").forEach((c) => bindTilt(c, 6));
    };
    paintRelated();
    addEventListener("bt:categories", paintRelated);
    addEventListener("bt:products", paintRelated);
    observeReveals();
  }

  /* ------------------------------------------ 18 · SPOTLIGHT GLOW --- */
  document.addEventListener("mousemove", (e) => {
    const card = e.target.closest(".product-card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }, { passive: true });

  /* ------------------------------------------- 19 · EVENT ROUTING --- */
  document.addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]");
    if (add) {
      e.preventDefault();
      const card = add.closest(".product-card");
      addToCart(add.dataset.add, { from: card?.querySelector(".product-media") || add });
      return;
    }
    const qv = e.target.closest("[data-qv]");
    if (qv) { e.preventDefault(); openQuickView(qv.dataset.qv); return; }

    const buy = e.target.closest("[data-buy]");
    if (buy) {
      e.preventDefault();
      const p = findProduct(buy.dataset.buy);
      if (p) handOff([{ id: p.id, socle: pickSocle(p), qty: 1 }]);
      return;
    }

    const wish = e.target.closest("[data-wish]");
    if (wish) { e.preventDefault(); toggleWish(wish.dataset.wish, wish); return; }
  });

  /* Le tiroir des favoris (enhance.js) prend le relais quand il existe. */
  $("#wishBtn")?.addEventListener("click", () => {
    if (window.BT_SHOP?.openWishlist) return window.BT_SHOP.openWishlist();
    say(store.wish.length ? `${store.wish.length} modèle(s) en favoris` : "Aucun favori pour l'instant", "bi-heart-fill");
  });

  /* Pont vers la couche d'expérience (enhance.js). */
  window.BT_SHOP = {
    store, findProduct, addToCart, toggleWish, openQuickView, cardHtml, say, sparkle, bindTilt,
    recent: () => read(RECENT_KEY, []), observeReveals, openCheckout: handOff, saveDesign,
    hasQuickView: !!qvModal
  };

  /* -------------------------------------------------- 20 · START ---- */
  /* Les univers (et leur nature lampe / autre article) arrivent du
     dashboard : appliqués ici avant les écouteurs de chaque page.  */
  addEventListener("bt:categories", (e) => applyCategories(e.detail));

  initHome();
  initPdp();
  addEventListener("bt:categories", refreshPurchaseOptions);
  addEventListener("bt:products", refreshPurchaseOptions);
  renderCart();
})();
