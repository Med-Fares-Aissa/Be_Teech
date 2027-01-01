/* =====================================================================
   BE_TEECH · بيتك — personnalisation d'une lampe sur sa photo
   Moteur partagé par la boutique (éditeur) et la console (contrôle) :
   mêmes calques, même rendu, donc l'atelier voit ce que le client a vu.

   Une personnalisation = { frame, led, ratio, layers: [...] }
     texte  { t:"text",  v, font, x, y, s, r }   s = corps / largeur
     motif  { t:"shape", v, x, y, s, r }         s = côté / largeur
     zone   { t:"hide",  x, y, w, h, r }         gravure d'origine à retirer
   x et y vont de 0 à 1 dans la photo ; w, h et s sont en largeurs.
   ===================================================================== */
window.BT_CUSTOM = (() => {
  "use strict";

  const SHAPE_NAMES = {
    heart: "Cœur", rose: "Rose", couple: "Couple", story: "Notre histoire", gamepad: "Manette", headset: "Casque",
    sakura: "Sakura", torii: "Torii", tree: "Arbre", name: "Prénom", ayat: "Croissant", mosque: "Mosquée",
    rings: "Alliances", tunisia: "Tunisie", clock: "Horloge", orbit: "Planète", summit: "Sommets",
    sprout: "Feuillage", home: "Maison", jewel: "Diamant", melody: "Mélodie", star: "Étoile", wave: "Horizon"
  };
  const FONTS = [
    { key: "elegant", n: "Élégante",   family: "Fraunces, Georgia, serif", style: "italic", weight: 600 },
    { key: "modern",  n: "Moderne",    family: "'Plus Jakarta Sans', 'Segoe UI', sans-serif", style: "normal", weight: 700 },
    { key: "script",  n: "Manuscrite", family: "'Segoe Script', 'Snell Roundhand', 'Brush Script MT', cursive", style: "normal", weight: 400 },
    { key: "gamer",   n: "Gamer",      family: "Consolas, Menlo, 'Courier New', monospace", style: "normal", weight: 700 }
  ];
  const ARABIC = { family: "'Noto Naskh Arabic', 'Segoe UI', Tahoma, sans-serif", style: "normal", weight: 700 };
  const TEXT_MAX = 40, LAYERS_MAX = 10;
  /* L'image voyage dans la commande (1 Mio maximum par document Firestore). */
  const IMAGE_MAX = 110000, PER_ORDER = 6;

  const isArabic = (s) => /[\u0600-\u06FF]/.test(s);
  const fontOf = (l) => (isArabic(l.v) ? ARABIC : FONTS.find((f) => f.key === l.font) || FONTS[0]);
  const isShape = (k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(SHAPE_NAMES, k);
  const tint = (hex, k = 0.7) =>
    `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + 255 * k).toString(16).padStart(2, "0")).join("")}`;

  /* ------------------------------------------------ validation ----- */
  /* Une commande vient du public : rien n'est dessiné sans passer ici. */
  const between = (v, lo, hi, def) => {
    const n = typeof v === "number" && Number.isFinite(v) ? v : def;
    return Math.round(Math.min(hi, Math.max(lo, n)) * 1e4) / 1e4;
  };
  function cleanLayer(l) {
    if (!l || typeof l !== "object") return null;
    const at = { x: between(l.x, 0, 1, 0.5), y: between(l.y, 0, 1, 0.5), r: between(l.r, -180, 180, 0) };
    if (l.t === "text") {
      const v = [...(typeof l.v === "string" ? l.v : "").replace(/[\u0000-\u001f\u007f]/g, " ")].slice(0, TEXT_MAX).join("");
      return v.trim() ? { t: "text", v, font: FONTS.some((f) => f.key === l.font) ? l.font : FONTS[0].key, ...at, s: between(l.s, 0.02, 0.4, 0.09) } : null;
    }
    if (l.t === "shape") return isShape(l.v) ? { t: "shape", v: l.v, ...at, s: between(l.s, 0.05, 1, 0.3) } : null;
    if (l.t === "hide") return { t: "hide", ...at, w: between(l.w, 0.03, 1, 0.3), h: between(l.h, 0.03, 1, 0.12) };
    return null;
  }
  /** Personnalisation sûre, ou null s'il n'y a rien à graver. */
  function clean(d) {
    if (!d || typeof d !== "object" || !Array.isArray(d.layers)) return null;
    const layers = d.layers.slice(0, LAYERS_MAX).map(cleanLayer).filter(Boolean);
    if (!layers.length) return null;
    const out = {
      frame: imageIdsOf([d.frame])[0] || "",
      led: Number.isInteger(d.led) && d.led >= 0 && d.led < LED.length ? d.led : 1,
      ratio: between(d.ratio, 0.3, 3, 1),
      layers
    };
    const image = safeImg(d.image);
    if (image && image.length <= IMAGE_MAX * 2) out.image = image;
    return out;
  }

  /* -------------------------------------------------- photos -------- */
  const loadImage = (src) => new Promise((ok, ko) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ko(new Error("photo illisible"));
    i.src = src;
  });
  const svgUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  /** Photo de la fiche ; sans photo, l'illustration de la lampe. */
  const photoOf = (p, src, socle) => loadImage(src ||
    svgUrl(productArt(p, { still: true, socle }).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" ')));

  /* --------------------------------------------------- motifs ------- */
  const BOX = { x: 80, y: 65, s: 240 };
  const shapeCache = new Map();
  const shapeKey = (v, led) => `${v}|${led}`;
  async function prepare(d) {
    const jobs = d.layers.map((l) => {
      if (l.t === "text") {
        const f = fontOf(l);
        return document.fonts.load(`${f.style} ${f.weight} 40px ${f.family}`, l.v).catch(() => {});
      }
      if (l.t !== "shape" || shapeCache.has(shapeKey(l.v, d.led))) return null;
      const hex = LED[d.led].c;
      return loadImage(svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX.x} ${BOX.y} ${BOX.s} ${BOX.s}" width="720" height="720" style="--line:${tint(hex)};--solid:${hex}">${SHAPES[l.v]}</svg>`))
        .then((img) => shapeCache.set(shapeKey(l.v, d.led), img));
    });
    await Promise.all(jobs);
  }

  /* ---------------------------------------- zone à effacer ---------- */
  /* La zone est repeinte depuis ses quatre bords : sur un fond de photo
     assez uni, l'ancienne gravure disparaît sans laisser de tache.    */
  const lowRes = new WeakMap();
  function pixelsOf(base) {
    if (lowRes.has(base)) return lowRes.get(base);
    const w = 280, h = Math.max(1, Math.round(w * base.naturalHeight / base.naturalWidth));
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(base, 0, 0, w, h);
    const px = { w, h, data: x.getImageData(0, 0, w, h).data };
    lowRes.set(base, px);
    return px;
  }
  function patchOf(base, l) {
    const N = 28, px = pixelsOf(base), a = l.r * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const sample = (u, v) => {
      const dx = (u - 0.5) * l.w * px.w, dy = (v - 0.5) * l.h * px.w;
      const cx = l.x * px.w + dx * cos - dy * sin, cy = l.y * px.h + dx * sin + dy * cos;
      const out = [0, 0, 0];
      let n = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const X = Math.min(px.w - 1, Math.max(0, Math.round(cx) + i)), Y = Math.min(px.h - 1, Math.max(0, Math.round(cy) + j));
        const k = (Y * px.w + X) * 4;
        for (let c = 0; c < 3; c++) out[c] += px.data[k + c];
        n++;
      }
      return out.map((c) => c / n);
    };
    const at = [...Array(N)].map((_, i) => i / (N - 1));
    const top = at.map((u) => sample(u, 0)), bottom = at.map((u) => sample(u, 1));
    const left = at.map((v) => sample(0, v)), right = at.map((v) => sample(1, v));
    const c = Object.assign(document.createElement("canvas"), { width: N, height: N });
    const x = c.getContext("2d"), img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = at[i], v = at[j];
      const w = [1 / (u + 0.02), 1 / (1.02 - u), 1 / (v + 0.02), 1 / (1.02 - v)], sum = w[0] + w[1] + w[2] + w[3];
      const k = (j * N + i) * 4;
      for (let q = 0; q < 3; q++) img.data[k + q] = (left[j][q] * w[0] + right[j][q] * w[1] + top[i][q] * w[2] + bottom[i][q] * w[3]) / sum;
      img.data[k + 3] = 255 * Math.min(1, Math.min(i, j, N - 1 - i, N - 1 - j) / 2);
    }
    x.putImageData(img, 0, 0);
    return c;
  }

  /* ---------------------------------------------------- rendu -------- */
  const measure = document.createElement("canvas").getContext("2d");
  const setFont = (ctx, l, W) => {
    const f = fontOf(l);
    ctx.font = `${f.style} ${f.weight} ${l.s * W}px ${f.family}`;
    ctx.direction = isArabic(l.v) ? "rtl" : "ltr";
  };
  /** Encombrement d'un calque, en largeurs de photo. */
  function boxOf(l) {
    if (l.t === "hide") return { w: l.w, h: l.h };
    if (l.t === "shape") return { w: l.s, h: l.s };
    setFont(measure, l, 1000);
    return { w: Math.max(l.s * 0.6, measure.measureText(l.v).width / 1000), h: l.s * 1.25 };
  }

  /** Dessine la photo et ses calques. `reveal` anime le passage du laser. */
  function paint(ctx, W, H, base, d, { night = false, reveal = null, outline = false } = {}) {
    const hex = LED[d.led].c;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(base, 0, 0, W, H);
    const place = (l, fn) => { ctx.save(); ctx.translate(l.x * W, l.y * H); ctx.rotate(l.r * Math.PI / 180); fn(); ctx.restore(); };

    d.layers.filter((l) => l.t === "hide").forEach((l) => place(l, () => {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(patchOf(base, l), -l.w * W / 2, -l.h * W / 2, l.w * W, l.h * W);
      if (!outline) return;
      ctx.setLineDash([W * 0.012, W * 0.01]);
      ctx.lineWidth = Math.max(1, W * 0.003);
      ctx.strokeStyle = "rgba(255,255,255,.85)";
      ctx.strokeRect(-l.w * W / 2, -l.h * W / 2, l.w * W, l.h * W);
    }));
    if (night) { ctx.fillStyle = "rgba(2,6,20,.66)"; ctx.fillRect(0, 0, W, H); }

    d.layers.forEach((l, i) => {
      if (l.t === "hide") return;
      place(l, () => {
        const box = boxOf(l), bw = box.w * W, bh = box.h * W, laser = reveal?.i === i ? reveal.k : null;
        if (laser !== null) {
          ctx.beginPath();
          ctx.rect(-bw / 2 - W * 0.04, -bh, bw * laser + W * 0.04, bh * 2);
          ctx.save(); ctx.clip();
        }
        ctx.shadowColor = hex;
        /* Deux passes : une lueur large, puis le trait net. */
        [night ? 0.06 : 0.035, 0.008].forEach((blur) => {
          ctx.shadowBlur = blur * W;
          if (l.t === "text") {
            setFont(ctx, l, W);
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillStyle = tint(hex);
            ctx.fillText(l.v, 0, 0);
          } else {
            const img = shapeCache.get(shapeKey(l.v, d.led));
            if (img) ctx.drawImage(img, -bw / 2, -bh / 2, bw, bh);
          }
        });
        if (laser === null) return;
        ctx.restore();
        const x = -bw / 2 + bw * laser, y = Math.sin(laser * 90) * bh * 0.38;
        const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.05);
        g.addColorStop(0, "#fff"); g.addColorStop(0.18, hex); g.addColorStop(1, `${hex}00`);
        ctx.fillStyle = g;
        ctx.fillRect(x - W * 0.05, y - W * 0.05, W * 0.1, W * 0.1);
      });
    });
    ctx.restore();
  }

  /** Image finale, allégée jusqu'à tenir dans la commande. */
  async function snapshot(base, d) {
    await prepare(d);
    const cv = document.createElement("canvas"), ctx = cv.getContext("2d");
    let last = "";
    for (const side of [960, 800, 640, 480]) {
      const k = side / Math.max(base.naturalWidth, base.naturalHeight);
      cv.width = Math.round(base.naturalWidth * k); cv.height = Math.round(base.naturalHeight * k);
      paint(ctx, cv.width, cv.height, base, d);
      for (const q of [0.86, 0.76, 0.64]) {
        last = cv.toDataURL("image/jpeg", q);
        if (last.length <= IMAGE_MAX) return last;
      }
    }
    return last;
  }

  /* --------------------------------------- lecture par l'atelier ---- */
  const zone = ({ x, y }) => {
    const v = y < 0.36 ? "en haut" : y > 0.64 ? "en bas" : "au milieu";
    const h = x < 0.36 ? "à gauche" : x > 0.64 ? "à droite" : "";
    return !h && v === "au milieu" ? "au centre" : [v, h].filter(Boolean).join(" ");
  };
  /** Liste des travaux à faire, dans l'ordre des calques. */
  function changes(d) {
    return d.layers.map((l) => {
      const turn = Math.abs(l.r) >= 2 ? `, incliné de ${Math.round(l.r)}°` : "";
      if (l.t === "hide") return { kind: "hide", icon: "bi-eraser", title: "Retirer la gravure d'origine", note: `Zone ${zone(l)}` };
      if (l.t === "shape") return { kind: "shape", icon: "bi-vector-pen", title: `Graver le motif ${SHAPE_NAMES[l.v]}`, note: `Placé ${zone(l)}, ${Math.round(l.s * 100)} % de la largeur${turn}` };
      return { kind: "text", icon: "bi-type", title: `Graver « ${l.v.trim()} »`, text: l.v.trim(),
        note: `${isArabic(l.v) ? "Écriture arabe" : `Écriture ${fontOf(l).n.toLowerCase()}`}, placé ${zone(l)}${turn}` };
    });
  }
  const summary = (d) => d.layers.map((l) =>
    l.t === "text" ? `« ${l.v.trim()} »` : l.t === "shape" ? `motif ${SHAPE_NAMES[l.v]}` : "gravure retirée").join(", ");

  /** Tracés seuls, en noir, à l'emplacement choisi sur la photo. */
  function engraving(d) {
    const W = 1000, H = Math.round(W / d.ratio);
    const body = d.layers.filter((l) => l.t !== "hide").map((l) => {
      const at = `translate(${(l.x * W).toFixed(1)} ${(l.y * H).toFixed(1)}) rotate(${l.r})`;
      if (l.t === "shape") {
        const k = l.s * W / BOX.s;
        return `<g transform="${at} scale(${k.toFixed(4)}) translate(${-(BOX.x + BOX.s / 2)} ${-(BOX.y + BOX.s / 2)})">${SHAPES[l.v].replace(/var\(--(?:line|solid)\)/g, "#000")}</g>`;
      }
      const f = fontOf(l);
      return `<text transform="${at}" text-anchor="middle" dominant-baseline="central" font-family="${f.family}" font-size="${(l.s * W).toFixed(1)}" font-style="${f.style}" font-weight="${f.weight}"${isArabic(l.v) ? ' direction="rtl"' : ""}>${escAttr(l.v)}</text>`;
    }).join("\n  ");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n  ${body}\n</svg>`;
  }

  return { SHAPE_NAMES, FONTS, TEXT_MAX, LAYERS_MAX, PER_ORDER, clean, cleanLayer, photoOf, loadImage, prepare, paint, boxOf, snapshot, changes, summary, engraving };
})();
