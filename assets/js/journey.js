/* =====================================================================
   BE_TEECH · بيتك — suivi de commande côté client
   Les commandes passées ici restent dans ce navigateur. Leur avancement
   arrive en direct de l'atelier (collection « tracking »), sous un
   jeton aléatoire : aucune donnée personnelle n'est lue en ligne.
   ===================================================================== */
(() => {
  "use strict";

  const shop = window.BT_SHOP;
  if (!shop) return;

  const $ = (s, r = document) => r.querySelector(s);
  const KEY = "beteech.orders";
  const FINAL = ["livree", "annulee"];
  const LIVE_MAX = 5;

  const STEPS = [
    { key: "nouveau",   icon: "stars",         n: "Reçue",    msg: "L'atelier a bien reçu votre commande et vous appelle pour la confirmer." },
    { key: "confirmee", icon: "check2-circle", n: "Confirmée", msg: "C'est confirmé. Votre lampe attend son tour au laser." },
    { key: "atelier",   icon: "fire",          n: "Gravure",  msg: "Le laser est dessus : gravure, montage et contrôle en cours." },
    { key: "expediee",  icon: "truck",         n: "En route", msg: "Votre colis est parti. Gardez votre téléphone à portée." },
    { key: "livree",    icon: "house-heart",   n: "Livrée",   msg: "Elle est chez vous. Éteignez la pièce, et profitez." }
  ];

  const read = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      return Array.isArray(v) ? v.filter((o) => o && isTrackId(o.track)) : [];
    } catch { return []; }
  };
  const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(0, 20))); } catch { /* suivi limité à la page */ } };
  let orders = read();
  let stops = [], session = 0;
  const blocked = new Set();

  const day = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  };

  const drawer = document.createElement("div");
  drawer.className = "offcanvas offcanvas-end";
  drawer.id = "journeyDrawer";
  drawer.tabIndex = -1;
  drawer.style.width = "min(480px, 94vw)";
  drawer.setAttribute("aria-labelledby", "journeyTitle");
  drawer.innerHTML = `
    <div class="offcanvas-header">
      <div><h5 class="display-font mb-0" id="journeyTitle">Le voyage de votre lampe</h5>
        <span class="product-cat">Mis à jour en direct par l'atelier</span></div>
      <button class="icon-btn" type="button" data-bs-dismiss="offcanvas" aria-label="Fermer"><i class="bi bi-x-lg"></i></button>
    </div>
    <div class="offcanvas-body" id="journeyList" aria-live="polite"></div>`;
  document.body.appendChild(drawer);
  const canvas = new bootstrap.Offcanvas(drawer);

  function card(o, i) {
    const status = o.status || "nouveau";
    const lost = status === "annulee";
    const at = Math.max(0, STEPS.findIndex((s) => s.key === status));
    const items = (o.items || []).map((l) =>
      `${escAttr(l.name)}${l.qty > 1 ? ` × ${Number(l.qty)}` : ""}${l.engrave ? ` <em>« ${escAttr(l.engrave)} »</em>` : ""}${BT_CUSTOM.clean(l.design) ? ` <em>personnalisée : ${escAttr(BT_CUSTOM.summary(BT_CUSTOM.clean(l.design)))}</em>` : ""}`).join("<br>");
    return `
      <article class="jr${lost ? " is-lost" : ""}${FINAL.includes(status) ? " is-done" : ""}" data-track="${o.track}" style="--i:${i}">
        <header><b>${escAttr(o.ref || "Commande")}</b><span>${escAttr([day(o.at), o.total ? money(o.total) : ""].filter(Boolean).join(" · "))}</span></header>
        ${items ? `<p class="jr-items">${items}</p>` : ""}
        ${lost ? `<p class="jr-msg"><i class="bi bi-x-circle"></i> Cette commande a été annulée.</p>` : `
        <ol class="jr-path" style="--p:${at / (STEPS.length - 1)}">
          ${STEPS.map((s, k) => `<li class="${k < at ? "past" : k === at ? "now" : ""}"${k === at ? ' aria-current="step"' : ""}>
            <i class="bi bi-${s.icon}" aria-hidden="true"></i><span>${s.n}</span>${o.steps?.[s.key] ? `<small>${escAttr(day(o.steps[s.key]))}</small>` : ""}</li>`).join("")}
        </ol>
        <p class="jr-msg">${STEPS[at].msg}</p>`}
        ${blocked.has(o.track) ? `<p class="jr-off"><i class="bi bi-wifi-off"></i> Suivi en direct indisponible pour le moment. Dernier état connu affiché.</p>` : ""}
        ${o.items?.length ? `<button type="button" class="link-arrow" data-again="${o.track}"><i class="bi bi-arrow-repeat"></i> Commander à nouveau</button>` : ""}
      </article>`;
  }

  function render() {
    $("#journeyList").innerHTML = orders.length ? orders.map(card).join("")
      : `<div class="empty-cart"><i class="bi bi-signpost-split"></i>
           <p class="mt-3 mb-1 display-font fs-5" style="color:var(--bt-fg)">Aucune commande sur cet appareil</p>
           <p class="small mb-0">Vos prochaines commandes s'afficheront ici, étape par étape.</p></div>`;
  }

  const paintButton = () => {
    const b = $("#ordersBtn");
    if (!b) return;
    /* Sur téléphone la barre du haut est pleine : le menu suffit. */
    b.classList.toggle("d-sm-inline-grid", orders.length > 0);
  };

  /* Firestore n'est lu que tiroir ouvert, et jamais pour une commande soldée. */
  function listen() {
    const mine = ++session;
    orders.filter((o) => !FINAL.includes(o.status)).slice(0, LIVE_MAX).forEach((o) => {
      const fail = (err) => {
        if (mine !== session) return;
        console.warn("[suivi]", err?.message || err);
        blocked.add(o.track);
        render();
      };
      window.BT_API.watchTracking(o.track, (data) => {
        if (mine !== session) return;
        const wasBlocked = blocked.delete(o.track);
        const known = data && [...STEPS.map((s) => s.key), "annulee"].includes(data.status);
        const moved = known && data.status !== (o.status || "nouveau");
        if (known) {
          Object.assign(o, { status: data.status, steps: data.steps || {}, ref: o.ref || String(data.ref || "").slice(0, 32) });
          write(orders);
        }
        if (known || wasBlocked) render();
        if (moved) {
          const el = drawer.querySelector(`[data-track="${o.track}"]`);
          el?.classList.add("moved");
          if (navigator.vibrate) navigator.vibrate(12);
        }
      }, fail).then((stop) => { if (mine === session) stops.push(stop); else stop(); }, fail);
    });
  }
  const mute = () => { session++; stops.splice(0).forEach((stop) => stop()); };

  function open() {
    render();
    const show = () => canvas.show();
    const modal = $(".modal.show"), other = $(".offcanvas.show");
    if (other === drawer) return;
    if (modal) { modal.addEventListener("hidden.bs.modal", show, { once: true }); bootstrap.Modal.getInstance(modal).hide(); }
    else if (other) { other.addEventListener("hidden.bs.offcanvas", show, { once: true }); bootstrap.Offcanvas.getInstance(other).hide(); }
    else show();
  }
  drawer.addEventListener("show.bs.offcanvas", listen);
  drawer.addEventListener("hidden.bs.offcanvas", mute);

  document.addEventListener("click", (e) => { if (e.target.closest("[data-journey]")) open(); });

  drawer.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-again]");
    if (!b) return;
    const o = orders.find((x) => x.track === b.dataset.again);
    const rows = (o?.items || []).filter((l) => { const p = shop.findProduct(l.id); return p && !p.hidden; });
    if (!rows.length) { shop.say("Ces modèles ne sont plus au catalogue", "bi-exclamation-circle"); return; }
    b.disabled = true;
    let lines;
    try {
      lines = await Promise.all(rows.map(async (l) => {
        const lamp = isLamp(shop.findProduct(l.id));
        const socle = !lamp ? "" : l.socle && socleReady(l.socle) ? l.socle : firstSocle();
        const design = lamp && BT_CUSTOM.clean(l.design);
        /* L'image n'est pas gardée ici : elle est recomposée sur la photo. */
        return { id: l.id, qty: l.qty, engrave: l.engrave || "", socle, ...(design && { design: await window.BT_STUDIO.compose(l.id, design, socle) }) };
      }));
    } catch (err) {
      console.warn("[suivi] image :", err);
      shop.say("Image introuvable : personnalisez à nouveau la lampe", "bi-exclamation-circle");
      return;
    } finally { b.disabled = false; }
    drawer.addEventListener("hidden.bs.offcanvas", () => shop.openCheckout(lines), { once: true });
    canvas.hide();
  });

  addEventListener("bt:order-saved", ({ detail: o }) => {
    orders.unshift({
      ref: o.ref, track: o.track, at: o.createdAt, total: o.total, status: "nouveau", steps: { nouveau: o.createdAt },
      items: o.items.map(({ id, name, qty, socle, engrave, design }) => ({
        id, name, qty, socle, engrave: engrave || "", ...(design && { design: { ...design, image: "" } })
      }))
    });
    write(orders);
    paintButton();
  });

  /* Lien envoyé par l'atelier : index.html?suivi=JETON */
  const shared = new URLSearchParams(location.search).get("suivi");
  if (isTrackId(shared)) {
    if (!orders.some((o) => o.track === shared)) { orders.unshift({ ref: "", track: shared, at: "", items: [] }); write(orders); }
    setTimeout(open, 700);
  }
  paintButton();
})();
