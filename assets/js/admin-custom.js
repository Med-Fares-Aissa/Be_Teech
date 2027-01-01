/* =====================================================================
   BE_TEECH · بيتك — console : contrôle des lampes personnalisées
   Montre l'image composée par le client, la compare à la photo du
   catalogue et liste ce que l'atelier doit changer. Chargé avant
   admin.js, qui appelle window.BT_REVIEW dans le détail d'une commande.
   ===================================================================== */
(() => {
  "use strict";

  const C = window.BT_CUSTOM, { getProductImages } = window.BT_API;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = escAttr;

  const shown = new Map();     // clé → { design, item, ref }
  const origins = new Map();   // photo d'origine → promesse d'image

  const designsOf = (o) => (Array.isArray(o.items) ? o.items : [])
    .map((item, i) => ({ item, i, design: item.lamp === false ? null : C.clean(item.design) }))
    .filter((x) => x.design);

  /** Photo du catalogue sur laquelle le client a travaillé. */
  function originOf({ design, item }, product) {
    const key = design.frame || `fiche:${item.id}:${item.socle}`;
    if (!origins.has(key)) {
      const job = (async () => {
        if (design.frame) {
          const src = safeImg((await getProductImages([design.frame]))[0]);
          if (!src) throw new Error("photo retirée du catalogue");
          return C.loadImage(src);
        }
        if (!product) throw new Error("fiche retirée du catalogue");
        const p = recordToProduct(product);
        return C.photoOf(p, p.cover, item.socle);
      })();
      job.catch(() => origins.delete(key));
      origins.set(key, job);
    }
    return origins.get(key);
  }

  function reviewHtml(x, o) {
    const { design, item, i } = x, key = `${o._id}:${i}`, led = LED[design.led];
    shown.set(key, { design, item, ref: o.ref || "commande", i });
    return `
      <article class="rv" data-rv="${esc(key)}">
        <div class="rv-compare" style="--cut:0%;aspect-ratio:${design.ratio}">
          ${design.image ? `<img class="rv-after" src="${esc(design.image)}" alt="Image composée par le client pour ${esc(item.name)}">` : `<img class="rv-after" alt="" hidden>`}
          <img class="rv-before" alt="" hidden>
          <span class="rv-tag l" hidden>Catalogue</span><span class="rv-tag r">Client</span>
          <i class="rv-bar" hidden></i>
          <input type="range" min="0" max="100" value="0" hidden aria-label="Comparer avec la photo du catalogue">
        </div>
        <div class="rv-work">
          <h5>${esc(item.name)}${Number(item.qty) > 1 ? ` × ${Number(item.qty)}` : ""}</h5>
          <p class="rv-note" data-rv-note>${design.image ? "Faites glisser sur l'image pour comparer avec la photo du catalogue." : "Image non transmise, reconstitution en cours…"}</p>
          <ol>${C.changes(design).map((c) => `
            <li class="${c.kind}"><i class="bi ${c.icon}"></i><span><b dir="auto">${esc(c.title)}</b><small>${esc(c.note)}</small></span>
              ${c.text ? `<button type="button" class="icon-btn sm" data-copy="${esc(c.text)}" aria-label="Copier le texte" title="Copier le texte"><i class="bi bi-copy"></i></button>` : ""}</li>`).join("")}
          </ol>
          <p class="rv-specs"><span><i class="rv-led" style="background:${led.c}"></i>Lumière ${esc(led.n.toLowerCase())}</span><span>Socle ${esc(socleName(item.socle).toLowerCase())}</span></p>
          <div class="rv-files">
            <a class="btn-bt btn-ghost btn-sm-bt${design.image ? "" : " d-none"}" data-rv-image download="${esc(`${o.ref || "commande"}-${i + 1}.jpg`)}" href="${esc(design.image || "#")}"><i class="bi bi-image"></i> Télécharger l'image</a>
            ${design.layers.some((l) => l.t !== "hide") ? `<button type="button" class="btn-bt btn-ghost btn-sm-bt" data-rv-svg><i class="bi bi-filetype-svg"></i> Tracés à graver</button>` : ""}
          </div>
        </div>
      </article>`;
  }

  /** Bloc à insérer dans le détail ; la photo d'origine arrive ensuite. */
  function html(o, findProduct) {
    const list = designsOf(o);
    if (!list.length) return "";
    list.forEach((x) => {
      const key = `${o._id}:${x.i}`;
      originOf(x, findProduct(x.item.id)).then(
        async (img) => reveal(key, img, x.design.image || await C.snapshot(img, x.design)),
        (err) => note(key, `Comparaison impossible : ${err?.message || "photo illisible"}.`)
      ).catch((err) => note(key, `Image impossible à reconstituer : ${err?.message || "erreur"}.`));
    });
    return `<div class="rv-list"><h4>À personnaliser</h4>${list.map((x) => reviewHtml(x, o)).join("")}</div>`;
  }
  const cardOf = (key) => document.querySelector(`[data-rv="${CSS.escape(key)}"]`);
  function note(key, text) { const n = $("[data-rv-note]", cardOf(key) || undefined); if (cardOf(key) && n) n.textContent = text; }
  function reveal(key, img, image) {
    const card = cardOf(key);
    if (!card) return;
    const after = $(".rv-after", card), before = $(".rv-before", card);
    if (after.hidden) {
      after.src = image; after.hidden = false;
      Object.assign($("[data-rv-image]", card), { href: image }).classList.remove("d-none");
      note(key, "Image reconstituée à partir des choix du client.");
    }
    before.src = img.src;
    card.querySelectorAll(".rv-compare [hidden]").forEach((x) => { x.hidden = false; });
  }

  document.addEventListener("input", (e) => {
    const box = e.target.closest?.(".rv-compare");
    if (box) box.style.setProperty("--cut", `${e.target.value}%`);
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-rv-svg]");
    const x = b && shown.get(b.closest("[data-rv]").dataset.rv);
    if (!x) return;
    const url = URL.createObjectURL(new Blob([C.engraving(x.design)], { type: "image/svg+xml" }));
    Object.assign(document.createElement("a"), { href: url, download: `${x.ref}-${x.i + 1}-gravure.svg` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });

  window.BT_REVIEW = { html, designsOf };
})();
