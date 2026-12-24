/* =====================================================================
   BE_TEECH · بيتك — pont boutique ↔ Firestore
   Chargé en module sur index.html et product.html. Expose window.BT_DB
   pour app.js (script classique) et garde une file d'attente locale :
   une commande n'est jamais perdue, même hors connexion.
   ===================================================================== */

(() => {
"use strict";

const { addOrder, addQuote, watchProducts, watchCategories, watchStock, getProductImages } = window.BT_API;

const QUEUE_KEY = "beteech.queue";
const CACHE_KEY = "beteech.products.cache";
const CATS_KEY = "beteech.categories.cache";

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

/* ------------------------------------------- file d'attente ------- */
function enqueue(kind, payload) {
  const q = read(QUEUE_KEY, []);
  q.push({ kind, payload, queuedAt: new Date().toISOString() });
  write(QUEUE_KEY, q.slice(-80));
}

const push = (kind, payload) => (kind === "order" ? addOrder(payload) : addQuote(payload));

let flushing = false;

/** Rejoue les écritures en attente dès que le réseau revient. */
async function flush() {
  if (flushing || !navigator.onLine) return;
  const q = read(QUEUE_KEY, []);
  if (!q.length) return;

  flushing = true;
  const rest = [];
  for (const item of q) {
    try { await push(item.kind, item.payload); }
    catch { rest.push(item); }
  }
  write(QUEUE_KEY, rest);
  flushing = false;
}

/* ----------------------------------------------- API publique ----- */
async function save(kind, payload) {
  try {
    const id = await push(kind, payload);
    flush();
    return { ok: true, id };
  } catch (err) {
    enqueue(kind, payload);
    console.warn("[BT_DB] écriture différée :", err?.message || err);
    return { ok: false, queued: true };
  }
}

window.BT_DB = {
  saveOrder: (order) => save("order", order),
  saveQuote: (quote) => save("quote", quote),
  pending: () => read(QUEUE_KEY, []).length,
  productImages,
  flush
};

/* ------------------------------------- photos pleine taille ------- */
/* Lues seulement sur la fiche produit, une fois par visite : chaque
   photo est un document Firestore, donc une lecture du quota gratuit. */
const shotCache = new Map();

function productImages(ids) {
  return Promise.all(ids.map((id) => {
    if (!shotCache.has(id)) {
      shotCache.set(id, getProductImages([id])
        .then(([data]) => data)
        .catch((err) => { shotCache.delete(id); throw err; }));
    }
    return shotCache.get(id);
  }));
}

/* ------------------------------- synchronisation du catalogue ----- */
/* Écoute permanente : un prix ou une promo modifiés dans le dashboard
   arrivent ici en direct, sont mis en cache pour le prochain premier
   affichage, puis diffusés à app.js via l'événement « bt:products ». */
async function syncCatalog() {
  try {
    await watchProducts((rows) => {
      const map = {};
      rows.forEach((r) => {
        if (!r.id) return;
        map[r.id] = {
          id: r.id, name: r.name, cat: r.cat, ar: r.ar, shape: r.shape, icon: iconKey(r.icon),
          price: r.price, old: r.old, rating: r.rating,
          badge: r.badge, blurb: r.blurb, active: r.active !== false,
          images: Array.isArray(r.images) ? r.images.filter((x) => typeof x === "string") : [],
          cover: typeof r.cover === "string" ? r.cover : "",
          promo: !!r.promo, promoPrice: r.promoPrice || 0, promoLabel: r.promoLabel || ""
        };
      });

      /* Les vignettes pèsent : au-delà d'un budget raisonnable, le cache
         s'en passe pour laisser de la place au panier et aux favoris.  */
      const full = { at: Date.now(), map };
      const lite = () => ({
        at: full.at,
        map: Object.fromEntries(Object.entries(map).map(([k, v]) => [k, { ...v, cover: "" }]))
      });
      if (JSON.stringify(full).length > 1.5e6 || !write(CACHE_KEY, full)) {
        if (!write(CACHE_KEY, lite())) { try { localStorage.removeItem(CACHE_KEY); } catch { /* indisponible */ } }
      }
      dispatchEvent(new CustomEvent("bt:products", { detail: map }));
    }, (err) => console.warn("[BT_DB] flux catalogue interrompu :", err?.message || err));
  } catch (err) {
    console.warn("[BT_DB] catalogue non synchronisé :", err?.message || err);
  }
}

/* ---------------------------------- univers du catalogue ---------- */
/* Les univers créés au dashboard redessinent les vignettes et les
   filtres de la boutique, sans toucher au code.                     */
async function syncCategories() {
  try {
    await watchCategories((rows) => {
      const live = rows
        .filter((r) => r.key && r.name)
        .map((r) => ({
          key: r.key, name: r.name, ar: r.ar || "", shape: r.shape || "",
          type: r.type === "other" ? "other" : "lamp", icon: r.icon || "",
          order: Number(r.order) || 0, active: r.active !== false
        }));

      write(CATS_KEY, live);
      dispatchEvent(new CustomEvent("bt:categories", { detail: live }));
    }, (err) => console.warn("[BT_DB] flux univers interrompu :", err?.message || err));
  } catch (err) {
    console.warn("[BT_DB] univers non synchronisés :", err?.message || err);
  }
}

/* ------------------------------ disponibilité des socles ---------- */
/* L'atelier publie, pour chaque finition, un simple « commandable ou
   non ». La boutique grise alors le socle épuisé, en direct.         */
async function syncStock() {
  try {
    await watchStock((rows) => {
      if (!rows.length) return;

      const map = {};
      rows.forEach((r) => {
        if (!r.key) return;
        map[r.key] = { label: r.label || "", available: r.available !== false };
      });

      dispatchEvent(new CustomEvent("bt:stock", { detail: map }));
    }, (err) => console.warn("[BT_DB] flux magasin interrompu :", err?.message || err));
  } catch (err) {
    console.warn("[BT_DB] magasin non synchronisé :", err?.message || err);
  }
}

addEventListener("online", flush);
flush();
syncCatalog();
syncCategories();
syncStock();
})();