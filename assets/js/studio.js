/* =====================================================================
   BE_TEECH · بيتك — studio : personnaliser une lampe sur sa photo
   Réservé aux lampes LED du catalogue. S'ouvre depuis tout élément
   [data-customize="id"] ; le rendu vient de custom.js.
   ===================================================================== */
(() => {
  "use strict";

  const shop = window.BT_SHOP, C = window.BT_CUSTOM;
  if (!shop || !C) return;

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

  /* ---------------------------------------------- fenêtre ---------- */
  const el = document.createElement("div");
  el.className = "modal fade";
  el.id = "studio-editor";
  el.tabIndex = -1;
  el.setAttribute("aria-labelledby", "edTitle");
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `
    <div class="modal-dialog modal-xl modal-dialog-centered modal-fullscreen-lg-down">
      <div class="modal-content ed">
        <header class="ed-head">
          <div class="min-w-0"><h3 class="display-font" id="edTitle">Personnaliser</h3><span id="edSub"></span></div>
          <button class="icon-btn" type="button" data-bs-dismiss="modal" aria-label="Fermer"><i class="bi bi-x-lg"></i></button>
        </header>

        <div class="ed-stage" id="edStage">
          <div class="ed-frame" id="edFrame">
            <canvas id="edCanvas" tabindex="0" role="img" aria-label="Photo de la lampe à personnaliser"></canvas>
            <i class="ed-guide" id="edGuide" hidden></i>
            <div class="ed-box" id="edBox" hidden>
              <button type="button" class="ed-del" id="edDel" aria-label="Supprimer cet élément"><i class="bi bi-trash3"></i></button>
              <span class="ed-turn" id="edTurn" aria-hidden="true"><i class="bi bi-arrows-angle-expand"></i></span>
            </div>
          </div>
          <div class="lab-tools">
            <button type="button" id="edNight" aria-pressed="false" aria-label="Voir dans le noir"><i class="bi bi-moon-stars-fill"></i><span>Voir dans le noir</span></button>
            <button type="button" id="edUndo" aria-label="Annuler la dernière action" title="Annuler"><i class="bi bi-arrow-counterclockwise"></i></button>
          </div>
          <p class="ed-hint" id="edHint"></p>
        </div>

        <div class="ed-panel">
          <div class="ed-add" role="group" aria-label="Ajouter un élément">
            <button type="button" data-new="text"><i class="bi bi-type"></i>Texte</button>
            <button type="button" data-new="shape"><i class="bi bi-vector-pen"></i>Motif</button>
            <button type="button" data-new="hide"><i class="bi bi-eraser"></i>Effacer</button>
          </div>
          <div id="edProps"></div>
          <div class="lab-field" id="edPhotosBox"><span class="lab-lbl" id="edPhotosLbl">Photo de départ</span>
            <div class="ed-photos" id="edPhotos" role="group" aria-labelledby="edPhotosLbl"></div></div>
          <div class="lab-field"><span class="lab-lbl" id="edLedLbl">Lumière de la gravure</span>
            <div class="lab-leds" id="edLeds" role="group" aria-labelledby="edLedLbl"></div></div>
          <div class="lab-field"><span class="lab-lbl" id="edSocleLbl">Socle</span>
            <div class="lab-socles" id="edSocles" role="group" aria-labelledby="edSocleLbl"></div></div>
          <p class="lab-note">Aperçu indicatif. L'atelier reçoit cette image et ajuste le tracé avant de graver.</p>
        </div>

        <footer class="ed-foot">
          <strong id="edPrice"></strong>
          <button type="button" class="btn-bt btn-ghost" id="edCart"><i class="bi bi-bag-plus"></i> <span>Panier</span></button>
          <button type="button" class="btn-bt btn-glow" id="edBuy"><i class="bi bi-lightning-charge-fill"></i> Commander</button>
        </footer>
      </div>
    </div>`;
  document.body.appendChild(el);
  const modal = new bootstrap.Modal(el);
  const cv = $("#edCanvas"), ctx = cv.getContext("2d"), box = $("#edBox"), stage = $("#edStage"), frameEl = $("#edFrame");

  /* ------------------------------------------------ état ------------ */
  let p = null, d = null, base = null, photos = [], socle = "", qty = 1, line = "";
  let sel = -1, night = false, history = [], reveal = null, raf = 0, session = 0, busy = false, W = 0, H = 0;
  const drafts = new Map();

  const cur = () => d?.layers[sel];
  const remember = () => { history.push(JSON.stringify(d)); if (history.length > 40) history.shift(); };

  /* ------------------------------------------------ photos ---------- */
  /** Photos de la fiche : pleine taille si possible, sinon la vignette. */
  async function photosOf(prod) {
    const ids = (prod.images || []).slice(0, 8);
    if (ids.length && window.BT_DB?.productImages) {
      try {
        const wait = new Promise((_, ko) => setTimeout(() => ko(new Error("délai dépassé")), 9000));
        const srcs = await Promise.race([window.BT_DB.productImages(ids), wait]);
        const list = ids.map((id, i) => ({ id, src: safeImg(srcs[i]) })).filter((x) => x.src);
        if (list.length) return list;
      } catch (err) { console.warn("[studio] photos :", err?.message || err); }
    }
    return [{ id: "", src: prod.cover || "" }];
  }

  /** Recompose l'image d'une personnalisation existante (recommande). */
  async function compose(id, design, soc) {
    const prod = shop.findProduct(id), list = await photosOf(prod);
    const photo = list.find((x) => x.id === design.frame);
    if (!photo) throw new Error("photo d'origine absente");
    const img = await C.photoOf(prod, photo.src, soc);
    return { ...design, image: await C.snapshot(img, design) };
  }

  /* ------------------------------------------------- rendu ---------- */
  function fit() {
    if (!base) return;
    const s = getComputedStyle(stage), ratio = base.naturalWidth / base.naturalHeight;
    const aw = stage.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const ah = stage.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
    if (aw <= 0 || ah <= 0) return;
    W = Math.min(aw, ah * ratio); H = W / ratio;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    frameEl.style.width = `${W}px`; frameEl.style.height = `${H}px`;
    draw();
  }

  function draw() {
    if (raf) return;
    raf = requestAnimationFrame((t) => {
      raf = 0;
      if (!base || !d || !W) return;
      if (reveal) {
        reveal.t0 ??= t;
        reveal.k = Math.min(1, (t - reveal.t0) / reveal.dur);
      }
      C.paint(ctx, cv.width, cv.height, base, d, { night, reveal, outline: cur()?.t === "hide" });
      placeBox();
      if (reveal) { if (reveal.k >= 1) reveal = null; draw(); }
    });
  }
  /* Les motifs et polices se chargent : on dessine tout de suite, puis net. */
  function refresh() { draw(); C.prepare(d).then(draw, (err) => console.warn("[studio] motif :", err)); }

  function placeBox() {
    const l = cur();
    box.hidden = !l || !!reveal;
    if (!l) return;
    const b = C.boxOf(l);
    box.style.width = `${Math.max(26, b.w * W + 10)}px`;
    box.style.height = `${Math.max(26, b.h * W + 6)}px`;
    box.style.transform = `translate(${l.x * W}px, ${l.y * H}px) translate(-50%, -50%) rotate(${l.r}deg)`;
  }

  /** Le laser grave le calque `i`. */
  function laser(i) {
    if (reduceMotion || d.layers[i]?.t === "hide") { refresh(); return; }
    C.prepare(d).then(() => { reveal = { i, k: 0, dur: 1100 }; draw(); }, draw);
  }

  /* --------------------------------------------- panneau ------------ */
  const range = (key, label, min, max, step, value) =>
    `<label class="ed-range"><span class="lab-lbl">${label}</span><input type="range" data-num="${key}" min="${min}" max="${max}" step="${step}" value="${value}"></label>`;

  function paintProps() {
    const l = cur(), host = $("#edProps");
    $("#edHint").textContent = l ? "Glissez pour déplacer, tirez la poignée pour agrandir et tourner."
      : d.layers.length ? "Touchez un élément pour le modifier." : "Ajoutez un texte ou un motif, ou effacez une gravure existante.";
    if (!l) { host.innerHTML = ""; return; }
    if (l.t === "text") host.innerHTML = `
      <label class="lab-field d-block"><span class="lab-lbl">Votre texte</span>
        <input class="lab-input" id="edText" type="text" maxlength="${C.TEXT_MAX}" autocomplete="off" enterkeyhint="done" dir="auto" value="${escAttr(l.v)}"></label>
      <div class="lab-fonts" role="group" aria-label="Écriture">${C.FONTS.map((f) => `
        <button type="button" class="lab-font${l.font === f.key ? " on" : ""}" data-font="${f.key}" aria-pressed="${l.font === f.key}"
          style="font-family:${escAttr(f.family)};font-style:${f.style};font-weight:${f.weight}">${f.n}</button>`).join("")}</div>
      <div class="lab-two">${range("s", "Taille", 0.02, 0.4, 0.005, l.s)}${range("r", "Rotation", -180, 180, 1, l.r)}</div>`;
    else if (l.t === "shape") host.innerHTML = `
      <div class="lab-shapes" role="group" aria-label="Motif">${Object.entries(C.SHAPE_NAMES).map(([k, n]) => `
        <button type="button" class="lab-shape${l.v === k ? " on" : ""}" data-shape="${k}" aria-pressed="${l.v === k}">
          <svg viewBox="90 60 220 240" aria-hidden="true" style="--line:currentColor;--solid:currentColor">${SHAPES[k]}</svg><span>${n}</span></button>`).join("")}</div>
      <div class="lab-two">${range("s", "Taille", 0.05, 1, 0.01, l.s)}${range("r", "Rotation", -180, 180, 1, l.r)}</div>`;
    else host.innerHTML = `
      <p class="ed-tip"><i class="bi bi-eraser"></i> Posez ce cadre sur la gravure à retirer, puis ajoutez la vôtre par-dessus.</p>
      <div class="lab-two">${range("w", "Largeur", 0.03, 1, 0.01, l.w)}${range("h", "Hauteur", 0.03, 1, 0.01, l.h)}</div>`;
    const on = $(".lab-shape.on", host);
    if (on) on.parentElement.scrollLeft = on.offsetLeft - 90;
  }
  const mark = (sel2, on) => $$(sel2, el).forEach((b) => { const v = on(b); b.classList.toggle("on", v); b.setAttribute("aria-pressed", String(v)); });

  function paintPanel() {
    $("#edLeds").innerHTML = LED.map((x, i) =>
      `<button type="button" class="lab-led${d.led === i ? " on" : ""}" data-led="${i}" aria-pressed="${d.led === i}" style="--c:${x.c}" aria-label="${x.n}" title="${x.n}"></button>`).join("");
    $("#edSocles").innerHTML = SOCLES.map((s) => `
      <button type="button" class="lab-socle${socle === s.key ? " on" : ""}" data-ed-socle="${s.key}" aria-pressed="${socle === s.key}"
        ${socleReady(s.key) ? "" : 'disabled title="Momentanément épuisé"'}><i style="background:linear-gradient(${s.finish.top[0]}, ${s.finish.side[1]})"></i>${s.n}</button>`).join("");
    $("#edPhotosBox").hidden = photos.length < 2;
    $("#edPhotos").innerHTML = photos.map((x, i) =>
      `<button type="button" class="${x.id === d.frame ? "on" : ""}" data-photo="${i}" aria-pressed="${x.id === d.frame}" aria-label="Photo ${i + 1}"><img src="${escAttr(x.src)}" alt=""></button>`).join("");
    $("#edPrice").textContent = money(livePrice(p) * qty);
    paintProps();
    paintButtons();
  }
  function paintButtons() {
    $("#edUndo").disabled = !history.length;
    $("#edBuy").hidden = !!line;
    $("#edCart span").textContent = line ? "Enregistrer" : "Panier";
    $("#edCart").classList.toggle("btn-glow", !!line);
    $("#edCart").classList.toggle("btn-ghost", !line);
    $("#edCart").disabled = $("#edBuy").disabled = busy || !base || !C.clean(d);
    $$("[data-new]", el).forEach((b) => { b.disabled = !base || d.layers.length >= C.LAYERS_MAX; });
  }
  function select(i) { sel = i; paintProps(); paintButtons(); draw(); }

  /* ------------------------------------------- modifications -------- */
  function add(t) {
    remember();
    const n = d.layers.length, y = clamp(0.42 + (n % 4) * 0.09, 0, 0.8);
    d.layers.push(C.cleanLayer(t === "text" ? { t, v: "Votre prénom", font: "elegant", x: 0.5, y, s: 0.09 }
      : t === "shape" ? { t, v: C.SHAPE_NAMES[p.shape] ? p.shape : "heart", x: 0.5, y: 0.38, s: 0.32 }
        : { t, x: 0.5, y: 0.5, w: 0.36, h: 0.14 }));
    select(n);
    laser(n);
    if (t === "text" && matchMedia("(hover: hover)").matches) $("#edText").select();
  }
  function drop() {
    if (!cur()) return;
    remember();
    d.layers.splice(sel, 1);
    select(-1);
  }
  $$("[data-new]", el).forEach((b) => b.addEventListener("click", () => add(b.dataset.new)));
  $("#edDel").addEventListener("click", drop);
  $("#edUndo").addEventListener("click", () => {
    if (!history.length) return;
    const frame = d.frame;
    d = JSON.parse(history.pop());
    sel = -1; reveal = null;
    if (d.frame !== frame) setPhoto(photos.findIndex((x) => x.id === d.frame));
    paintPanel();
    refresh();
  });
  $("#edNight").addEventListener("click", (e) => {
    night = !night;
    e.currentTarget.setAttribute("aria-pressed", String(night));
    $("i", e.currentTarget).className = `bi bi-${night ? "brightness-high-fill" : "moon-stars-fill"}`;
    $("span", e.currentTarget).textContent = night ? "Rallumer" : "Voir dans le noir";
    draw();
  });

  /* Un geste continu (frappe, curseur) ne compte que pour une annulation. */
  let burst = 0;
  const once = () => { if (!burst) remember(); clearTimeout(burst); burst = setTimeout(() => { burst = 0; }, 900); };
  $("#edProps").addEventListener("input", (e) => {
    const l = cur();
    if (!l) return;
    if (e.target.id === "edText") { once(); l.v = e.target.value; refresh(); }
    else if (e.target.dataset.num) { once(); l[e.target.dataset.num] = +e.target.value; draw(); }
    paintButtons();
  });
  $("#edProps").addEventListener("click", (e) => {
    const f = e.target.closest("[data-font]"), s = e.target.closest("[data-shape]");
    if (!f && !s) return;
    remember();
    if (f) { cur().font = f.dataset.font; mark("[data-font]", (b) => b === f); }
    else { cur().v = s.dataset.shape; mark("[data-shape]", (b) => b === s); }
    laser(sel);
    paintButtons();
  });
  $("#edLeds").addEventListener("click", (e) => {
    const b = e.target.closest("[data-led]");
    if (!b) return;
    remember();
    d.led = +b.dataset.led;
    mark("[data-led]", (x) => x === b);
    refresh(); paintButtons();
  });
  $("#edSocles").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-ed-socle]");
    if (!b || b.disabled) return;
    socle = b.dataset.edSocle;
    mark("[data-ed-socle]", (x) => x === b);
    /* L'illustration de repli montre le socle ; une vraie photo, non. */
    if (!photos.find((x) => x.id === d.frame)?.src) { const mine = session, img = await C.photoOf(p, "", socle); if (mine === session) { base = img; draw(); } }
  });
  $("#edPhotos").addEventListener("click", (e) => {
    const b = e.target.closest("[data-photo]");
    if (!b || photos[b.dataset.photo].id === d.frame) return;
    remember();
    setPhoto(+b.dataset.photo);
  });

  async function setPhoto(i) {
    const mine = session, photo = photos[i] || photos[0];
    d.frame = photo.id;
    mark("[data-photo]", (b) => photos[b.dataset.photo] === photo);
    const img = await C.photoOf(p, photo.src, socle);
    if (mine !== session || d.frame !== photo.id) return;
    base = img;
    d.ratio = img.naturalWidth / img.naturalHeight;
    fit();
    refresh();
    paintButtons();
  }

  /* ------------------------------------------------- gestes --------- */
  const pointers = new Map();
  let grip = null;
  const at = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  function hit(pt) {
    for (let i = d.layers.length - 1; i >= 0; i--) {
      const l = d.layers[i], b = C.boxOf(l), a = -l.r * Math.PI / 180;
      const dx = pt.x - l.x * W, dy = pt.y - l.y * H, pad = 10;
      const u = dx * Math.cos(a) - dy * Math.sin(a), v = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(u) <= b.w * W / 2 + pad && Math.abs(v) <= b.h * W / 2 + pad) return i;
    }
    return -1;
  }
  const scale = (l, from, k) => {
    if (l.t === "hide") { l.w = clamp(from.w * k, 0.03, 1); l.h = clamp(from.h * k, 0.03, 1); }
    else l.s = clamp(from.s * k, l.t === "text" ? 0.02 : 0.05, l.t === "text" ? 0.4 : 1);
  };
  const turn = (deg) => { let r = ((deg + 540) % 360) - 180; [-180, -90, 0, 90, 180].forEach((s) => { if (Math.abs(r - s) < 4) r = s; }); return r; };
  const pair = () => { const [a, b] = [...pointers.values()]; return { len: Math.hypot(b.x - a.x, b.y - a.y) || 1, ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI }; };

  cv.addEventListener("pointerdown", (e) => {
    if (!base) return;
    const pt = at(e);
    pointers.set(e.pointerId, pt);
    cv.setPointerCapture(e.pointerId);
    if (pointers.size === 2 && cur()) { grip = { kind: "pinch", from: { ...cur() }, ...pair() }; return; }
    if (pointers.size > 1) return;
    const i = hit(pt);
    if (i !== sel) select(i);
    grip = i < 0 ? null : { kind: "move", from: { ...d.layers[i] }, x: pt.x, y: pt.y, state: JSON.stringify(d) };
  });
  cv.addEventListener("pointermove", (e) => {
    const pt = at(e);
    if (!pointers.has(e.pointerId)) { if (e.pointerType === "mouse" && base) cv.style.cursor = hit(pt) >= 0 ? "move" : ""; return; }
    pointers.set(e.pointerId, pt);
    const l = cur();
    if (!grip || !l) return;
    if (grip.kind === "pinch" && pointers.size === 2) {
      const now = pair();
      scale(l, grip.from, now.len / grip.len);
      l.r = turn(grip.from.r + now.ang - grip.ang);
    } else if (grip.kind === "move") {
      if (!grip.moved && Math.hypot(pt.x - grip.x, pt.y - grip.y) < 4) return;
      grip.moved = true;
      l.x = clamp(grip.from.x + (pt.x - grip.x) / W, 0, 1);
      l.y = clamp(grip.from.y + (pt.y - grip.y) / H, 0, 1);
      const centred = Math.abs(l.x - 0.5) < 0.012;
      if (centred) l.x = 0.5;
      $("#edGuide").hidden = !centred;
    }
    draw();
  });
  const lift = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    $("#edGuide").hidden = true;
    if (grip?.moved) { history.push(grip.state); paintButtons(); }
    if (grip?.kind === "pinch") paintProps();
    grip = null;
  };
  cv.addEventListener("pointerup", lift);
  cv.addEventListener("pointercancel", lift);

  /* La poignée agrandit et tourne autour du centre de l'élément. */
  const knob = $("#edTurn");
  knob.addEventListener("pointerdown", (e) => {
    const l = cur();
    if (!l) return;
    e.preventDefault();
    knob.setPointerCapture(e.pointerId);
    remember();
    const polar = (ev) => { const q = at(ev), dx = q.x - l.x * W, dy = q.y - l.y * H; return { len: Math.hypot(dx, dy) || 1, ang: Math.atan2(dy, dx) * 180 / Math.PI }; };
    const from = { ...l }, start = polar(e);
    const move = (ev) => { const now = polar(ev); scale(l, from, now.len / start.len); l.r = turn(from.r + now.ang - start.ang); draw(); };
    const end = () => { knob.removeEventListener("pointermove", move); paintProps(); paintButtons(); };
    knob.addEventListener("pointermove", move);
    knob.addEventListener("lostpointercapture", end, { once: true });
  });

  cv.addEventListener("keydown", (e) => {
    const l = cur(), k = e.shiftKey ? 0.05 : 0.01;
    const go = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key];
    if (e.key === "Enter" && d.layers.length) { e.preventDefault(); select((sel + 1) % d.layers.length); return; }
    if (!l) return;
    if (go) { e.preventDefault(); once(); l.x = clamp(l.x + go[0], 0, 1); l.y = clamp(l.y + go[1], 0, 1); draw(); paintButtons(); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); drop(); }
  });

  /* --------------------------------------- ouverture, validation ---- */
  async function open({ id, soc = "", n = 1, key = "", frame = "" }) {
    const prod = shop.findProduct(id);
    if (!prod || prod.hidden || !isLamp(prod)) { shop.say("Seules les lampes LED se personnalisent", "bi-exclamation-circle"); return; }
    const row = key && shop.store.cart.find((l) => l.key === key);
    const mine = ++session;
    p = prod; line = row ? key : ""; qty = row ? row.qty : n;
    socle = row?.socle || soc || firstSocle();
    if (!socleReady(socle)) socle = firstSocle();
    const saved = C.clean(row?.design) || (!row && drafts.get(id));
    d = saved ? JSON.parse(JSON.stringify({ ...saved, image: undefined })) : { frame, led: 1, ratio: 1, layers: [] };
    /* Un texte déjà saisi au panier devient le premier élément. */
    if (row?.engrave && !row.design) d.layers.push(C.cleanLayer({ t: "text", v: row.engrave, x: 0.5, y: 0.45, s: 0.09 }));
    d.layers = d.layers.filter(Boolean);
    sel = -1; history = []; base = null; photos = []; reveal = null; busy = false;
    $("#edTitle").textContent = p.name;
    $("#edSub").textContent = "Composez directement sur la photo";
    stage.classList.add("is-loading");
    paintPanel();
    leaveOthers(() => modal.show());
    const list = await photosOf(prod);
    if (mine !== session) return;
    photos = list;
    try { await setPhoto(Math.max(0, photos.findIndex((x) => x.id === d.frame))); }
    catch (err) { console.warn("[studio]", err); shop.say("Photo illisible, réessayez", "bi-exclamation-circle"); }
    if (mine !== session) return;
    stage.classList.remove("is-loading");
    paintPanel();
  }

  function leaveOthers(then) {
    const m = $(".modal.show"), o = $(".offcanvas.show");
    if (m && m !== el) { m.addEventListener("hidden.bs.modal", then, { once: true }); bootstrap.Modal.getInstance(m).hide(); }
    else if (o) { o.addEventListener("hidden.bs.offcanvas", then, { once: true }); bootstrap.Offcanvas.getInstance(o).hide(); }
    else then();
  }

  async function finish(done) {
    const design = C.clean(d);
    if (busy || !design) return;
    busy = true;
    paintButtons();
    try {
      design.image = await C.snapshot(base, design);
      if (!done(design)) return;
      drafts.delete(p.id);
      d.layers = [];
      modal.hide();
    } catch (err) {
      console.warn("[studio] image :", err);
      shop.say("L'image n'a pas pu être créée, réessayez", "bi-exclamation-circle");
    } finally { busy = false; paintButtons(); }
  }
  $("#edCart").addEventListener("click", () => finish((design) => shop.saveDesign({ id: p.id, socle, qty, design, line })));
  $("#edBuy").addEventListener("click", () => finish((design) => {
    const lines = [{ id: p.id, socle, qty, design }];
    el.addEventListener("hidden.bs.modal", () => shop.openCheckout(lines), { once: true });
    return true;
  }));

  el.addEventListener("shown.bs.modal", fit);
  el.addEventListener("hidden.bs.modal", () => {
    /* Fermer sans valider garde le travail pour la prochaine ouverture. */
    if (!line && C.clean(d)) drafts.set(p.id, C.clean(d));
    session++;
    base = null;
  });
  new ResizeObserver(fit).observe(stage);

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-customize]");
    if (!b) return;
    e.preventDefault();
    const pdpQty = b.id === "pdpCustom" ? Number($("#pdpQtyVal")?.textContent) || 1 : 1;
    open({ id: b.dataset.customize, soc: b.dataset.socle, n: pdpQty, key: b.dataset.line, frame: b.dataset.frame });
  });

  /* ------------------------------------- vitrine de l'accueil ------- */
  const rail = $("#labRail");
  function paintRail() {
    if (!rail) return;
    const lamps = PRODUCTS.filter((x) => !x.hidden && isLamp(x)).sort((a, b) => b.rating - a.rating).slice(0, 12);
    $("#createur").classList.toggle("d-none", !lamps.length || !hasAvailableSocle());
    rail.innerHTML = lamps.map((x, i) => `
      <button type="button" class="lab-pick" data-customize="${escAttr(x.id)}" style="--i:${i}">
        <span class="lab-pick-art">${productShot(x, { still: true })}<span class="lab-pick-go"><i class="bi bi-magic"></i> Personnaliser</span></span>
        <b>${escAttr(x.name)}</b><small>${money(livePrice(x))}</small>
      </button>`).join("");
  }
  paintRail();
  ["bt:products", "bt:categories", "bt:stock"].forEach((n) => addEventListener(n, () => setTimeout(paintRail, 0)));

  window.BT_STUDIO = { open, compose };
})();
