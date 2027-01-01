/* =====================================================================
   BE_TEECH · بيتك — trouveur de cadeau (accueil)
   Trois questions, trois modèles réels du catalogue.
   ===================================================================== */
(() => {
  "use strict";

  const shop = window.BT_SHOP;
  const $ = (s, r = document) => r.querySelector(s);
  const el = $("#finder");
  if (!shop || !el) return;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const stage = $("#fdStage"), title = $("#fdTitle");
  const modal = new bootstrap.Modal(el);

  /* Les univers sont libres dans la console : on reconnaît leur thème
     par mots, et le motif gravé sert de second indice.              */
  const WHO = [
    { k: "love", icon: "heart-fill", n: "Mon amour", re: /amour|couple|coeur|love|mari|fianc|rose|story|histoire/, sh: ["heart", "rose", "couple", "story", "rings"] },
    { k: "parents", icon: "house-heart-fill", n: "Mes parents", re: /famil|maman|papa|\bmere|\bpere|parent|spirit|arbre|mosque/, sh: ["tree", "home", "ayat", "mosque"] },
    { k: "gamer", icon: "controller", n: "Un gamer", re: /gam(e|ing)|manette|console|casque|stream|manga|anime/, sh: ["gamepad", "headset", "torii"] },
    { k: "friend", icon: "emoji-smile-fill", n: "Un(e) ami(e)", re: /anime|manga|music|musique|voyage|etoile|amiti|sport/, sh: ["sakura", "torii", "melody", "summit", "star", "wave"] },
    { k: "kid", icon: "balloon-fill", n: "Un enfant", re: /enfant|bebe|prenom|veilleuse|planete|espace|anime|naissance/, sh: ["name", "orbit", "star", "sprout"] },
    { k: "home", icon: "lamp-fill", n: "Ma maison", re: /deco|bois|maison|horloge|tunis|salon/, sh: ["tunisia", "clock", "home", "wave", "summit"] }
  ];
  const WHY = [
    { k: "birthday", icon: "cake2-fill", n: "Un anniversaire", re: /anniv|prenom|personnal|date/, sh: ["name", "star", "heart"] },
    { k: "wedding", icon: "gem", n: "Un mariage", re: /mariage|alliance|fianc|couple|noce/, sh: ["rings", "couple", "story"] },
    { k: "valentine", icon: "balloon-heart-fill", n: "La Saint-Valentin", re: /amour|coeur|rose|valentin|couple/, sh: ["heart", "rose", "couple"] },
    { k: "birth", icon: "stars", n: "Une naissance", re: /naissance|bebe|prenom|enfant|famil/, sh: ["name", "orbit", "sprout", "tree"] },
    { k: "faith", icon: "moon-stars-fill", n: "Ramadan ou l'Aïd", re: /spirit|ramadan|aid\b|mosque|islam|coran|ayat|croissant/, sh: ["ayat", "mosque"] },
    { k: "just", icon: "magic", n: "Juste comme ça", re: null, sh: [] }
  ];

  let answers = {}, step = 0;
  const live = () => PRODUCTS.filter((p) => !p.hidden && !(isLamp(p) && !hasAvailableSocle()));

  /* Les paliers de budget viennent des prix réels du catalogue. */
  function budgets() {
    const prices = [...new Set(live().map(livePrice))].sort((a, b) => a - b);
    const at = (q) => prices[Math.min(prices.length - 1, Math.floor(prices.length * q))];
    const caps = prices.length > 2 ? [...new Set([at(0.34), at(0.67)])].filter((c) => c < prices[prices.length - 1]) : [];
    return [...caps.map((c, i) => ({ k: String(c), icon: i ? "wallet2" : "piggy-bank-fill", n: `Jusqu'à ${money(c)}`, max: c })),
      { k: "any", icon: "infinity", n: "Peu importe", max: Infinity }];
  }

  const steps = [
    { key: "who", title: "C'est pour qui ?", options: () => WHO },
    { key: "why", title: "Pour quelle occasion ?", options: () => WHY },
    { key: "max", title: "Quel budget ?", options: budgets }
  ];

  function match() {
    const who = WHO.find((x) => x.k === answers.who), why = WHY.find((x) => x.k === answers.why);
    const score = (p, r, w) => (!r?.re ? 0
      : w * ((r.re.test(fold(p.cat)) ? 5 : 0) + (isLamp(p) && r.sh.includes(p.shape) ? 3 : 0) + (r.re.test(fold(`${p.name} ${p.blurb} ${p.badge}`)) ? 2 : 0)));
    const list = live().filter((p) => livePrice(p) <= answers.max).map((p) => {
      const a = score(p, who, 1), b = score(p, why, 0.8);
      return { p, a, b, fit: a + b, rank: a + b + p.rating * 0.2 + (p.promo ? 0.4 : 0) };
    }).sort((x, y) => y.rank - x.rank);
    return { who, why, list: list.slice(0, 3), exact: list[0]?.fit > 0 };
  }

  function results() {
    const { who, why, list, exact } = match();
    title.textContent = !list.length ? "Rien pour le moment" : exact ? "Nos trois idées" : "À découvrir";
    const cards = list.map(({ p, a, b }, i) => {
      const reasons = [a > 0 && who.n, b > 0 && why.n, answers.max !== Infinity && "Dans votre budget", p.promo && "En promo"].filter(Boolean);
      return `
      <article class="fd-card" style="--i:${i}">
        <button type="button" class="fd-shot" data-fd-open="${escAttr(p.id)}" aria-label="Voir ${escAttr(p.name)}">${productShot(p, { still: true })}</button>
        <div class="fd-info">
          <span class="product-cat">${escAttr(p.cat)}</span>
          <b>${escAttr(p.name)}</b>
          <span class="fd-why">${reasons.map((w) => `<span><i class="bi bi-check2"></i> ${escAttr(w)}</span>`).join("")}</span>
          <div class="fd-buy"><strong>${money(livePrice(p))}</strong><span>
            ${isLamp(p) ? `<button type="button" class="icon-btn" data-customize="${escAttr(p.id)}" aria-label="Personnaliser ${escAttr(p.name)}" title="Personnaliser"><i class="bi bi-magic"></i></button>` : ""}
            <button type="button" class="icon-btn" data-add="${escAttr(p.id)}" aria-label="Ajouter ${escAttr(p.name)} au panier" title="Ajouter au panier"><i class="bi bi-bag-plus"></i></button></span></div>
        </div>
      </article>`;
    }).join("");
    return `
      ${list.length ? `<p class="text-muted-bt">${exact ? "Choisis dans le catalogue du moment, d'après vos réponses." : "Rien d'évident pour ces réponses, mais ces modèles sont très bien notés."}</p><div class="fd-grid">${cards}</div>`
        : `<p class="text-muted-bt">Aucun modèle disponible ne correspond. Élargissez le budget ou demandez un devis à l'atelier.</p>`}
      <div class="fd-foot"><button type="button" class="btn-bt btn-ghost" data-fd-restart><i class="bi bi-arrow-repeat"></i> Recommencer</button></div>`;
  }

  function render(dir = 1) {
    $("#fdBar").style.width = `${(step / steps.length) * 100}%`;
    if (step >= steps.length) stage.innerHTML = results();
    else {
      title.textContent = steps[step].title;
      stage.innerHTML = `<div class="fd-options">${steps[step].options().map((o) => `
        <button type="button" class="fd-option" data-fd="${o.k}"><i class="bi bi-${o.icon}" aria-hidden="true"></i><span>${escAttr(o.n)}</span></button>`).join("")}</div>
        ${step ? `<button type="button" class="link-arrow mt-4" data-fd-back><i class="bi bi-arrow-left"></i> Retour</button>` : ""}`;
    }
    $(".modal-content", el).scrollTop = 0;
    if (!reduceMotion) stage.animate([{ opacity: 0, transform: `translateX(${dir * 36}px)` }, { opacity: 1, transform: "none" }],
      { duration: 420, easing: "cubic-bezier(.22,1,.36,1)" });
  }

  stage.addEventListener("click", (e) => {
    const opt = e.target.closest("[data-fd]");
    if (opt) {
      const cur = steps[step];
      answers[cur.key] = cur.key === "max" ? budgets().find((b) => b.k === opt.dataset.fd)?.max ?? Infinity : opt.dataset.fd;
      step++;
      render();
      title.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest("[data-fd-back]")) { step--; render(-1); title.focus({ preventScroll: true }); return; }
    if (e.target.closest("[data-fd-restart]")) { answers = {}; step = 0; render(-1); return; }
    const open = e.target.closest("[data-fd-open]");
    if (open) { el.addEventListener("hidden.bs.modal", () => shop.openQuickView(open.dataset.fdOpen), { once: true }); modal.hide(); }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-finder]")) return;
    answers = {}; step = 0;
    render();
    const drawer = $(".offcanvas.show");
    if (drawer) {
      drawer.addEventListener("hidden.bs.offcanvas", () => modal.show(), { once: true });
      bootstrap.Offcanvas.getInstance(drawer).hide();
    } else modal.show();
  });
})();
