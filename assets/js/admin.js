/* =====================================================================
   BE_TEECH · بيتك — console d'administration
   Suivi des commandes, demandes de devis, revenus mensuels et édition
   du catalogue. Les données viennent de Firestore ; data.js fournit le
   catalogue de référence et le rendu SVG des lampes.

   01 utilitaires   04 vue d'ensemble   07 produits      09 revenus
   02 état + boot   05 commandes        07b univers      09b archives
   03 navigation    06 devis            08 stock         10 authentification
   ===================================================================== */

(() => {
"use strict";

const { appConfig, COL, ORDER_STATUS, QUOTE_STATUS, SUPPLY_KINDS, CONSUMING_STATUS, FINISHED_STATUS } = window.BT_CONFIG;
const {
  signIn, signOutAdmin, watchAuth, authMessage,
  watchCol, watchProducts, watchCategories, addOrder, addSupply, patchDoc, patchMany,
  setStatus, removeDoc, saveProduct, saveProducts, saveCategory,
  saveProductImage, getProductImages, removeProductImages, publishStock,
  saveArchive, watchArchives, fetchOrdersOfMonth, fetchSuppliesBetween,
  saveStockHistory, watchStockHistory, publishTracking
} = window.BT_API;
const { html: reviewHtml, designsOf } = window.BT_REVIEW;

/* ========================== 01 · UTILITAIRES ========================= */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(num(v)) || lo));

const fmtDate = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "—" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "2-digit" });
};
const fmtDateTime = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "—" : d.toLocaleString("fr-FR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
/* « il y a 2 h », « hier », puis la date : plus parlant sur une carte. */
const ago = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  const min = Math.round((Date.now() - d) / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  if (min < 60 * 24 && new Date().getDate() === d.getDate()) return `il y a ${Math.round(min / 60)} h`;
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (days === 1) return `hier, ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  if (days < 7) return d.toLocaleDateString("fr-FR", { weekday: "long" });
  return fmtDate(iso);
};
/* Numéro tunisien → format international (wa.me, tel:). */
const intlPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "").replace(/^00/, "");
  return d.length === 8 ? `216${d}` : d;
};
const monthKey = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const currentMonth = () => monthKey(new Date());
/* Jour local « AAAA-MM-JJ » (toISOString donnerait le jour UTC). */
const isoDay = (v) => {
  const d = new Date(v);
  return isNaN(d) ? "" : `${monthKey(d)}-${String(d.getDate()).padStart(2, "0")}`;
};
/* « 2026-10 » → bornes locales du mois, pour les requêtes et les libellés. */
const monthStart = (key) => {
  const [y, m] = String(key).split("-").map(Number);
  return new Date(y, m - 1, 1);
};
const shiftMonth = (key, n) => {
  const d = monthStart(key);
  return monthKey(new Date(d.getFullYear(), d.getMonth() + n, 1));
};
const monthLabel = (key) =>
  monthStart(key).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const monthShort = (key) =>
  monthStart(key).toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");

const statusDef = (list, key) => list.find((s) => s.key === key) || list[0];

const pill = (list, key) => {
  const s = statusDef(list, key);
  return `<span class="pill ${s.tone}"><i class="bi ${s.icon}"></i>${s.label}</span>`;
};

const statusSelect = (list, key, attrs) =>
  `<select class="sel-status" ${attrs} aria-label="Changer le statut">${
    list.map((s) => `<option value="${s.key}"${s.key === key ? " selected" : ""}>${s.label}</option>`).join("")
  }</select>`;

const emptyRow = (cols, icon, msg) =>
  `<tr class="empty-row"><td colspan="${cols}"><div class="empty"><i class="bi ${icon}"></i>${esc(msg)}</div></td></tr>`;

const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/* Export CSV compatible Excel (BOM + point-virgule). */
function downloadCsv(name, head, rows) {
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function toast(msg, icon = "bi-check2-circle") {
  const box = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast-bt mb-2";
  el.innerHTML = `<i class="bi ${icon}"></i><span>${esc(msg)}</span>`;
  box.appendChild(el);
  setTimeout(() => {
    el.style.transition = "opacity .4s, transform .4s";
    el.style.opacity = "0";
    el.style.transform = "translateY(10px)";
    setTimeout(() => el.remove(), 420);
  }, 3200);
}

/* Thème partagé avec la boutique */
const THEME_KEY = "beteech.theme";
const applyTheme = (t) => {
  document.documentElement.setAttribute("data-bs-theme", t);
  $$("#themeBtn i, #gateTheme i").forEach((i) => {
    i.className = `bi bi-${t === "dark" ? "sun" : "moon-stars"}`;
  });
};
let savedTheme;
try { savedTheme = localStorage.getItem(THEME_KEY); }
catch (err) { console.warn("Thème local indisponible :", err); }
applyTheme(savedTheme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

$$("#themeBtn, #gateTheme").forEach((b) => b.addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-bs-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); }
  catch { toast("Le thème ne sera pas conservé.", "bi-exclamation-triangle"); }
}));

/* =========================== 02 · ÉTAT + BOOT ======================== */
/* Taille de la fenêtre temps réel. Au-delà, les mois anciens restent
   lisibles grâce à leur clôture (collection « archives ») et à un
   chargement à la demande.                                          */
const WINDOW = 500;

const state = {
  orders: [], quotes: [], products: [], supplies: [], categories: [], stockHistory: [],
  archives: {},                       // "AAAA-MM" → clôture enregistrée
  ready: { orders: false, supplies: false, archives: false, stockHistory: false },
  /* Mois le plus ancien chargé PARTIELLEMENT par la fenêtre temps réel
     ("" = historique complet).                                      */
  edge: { orders: "", supplies: "" },
  archiveBlocked: false,
  view: "overview",
  openOrder: null, openQuote: null, openArch: null,
  orderFilter: "", archFilter: "",
  supplyMonth: currentMonth(), archMonth: currentMonth(),
  live: false
};

/* Détail des mois hors fenêtre, chargés à la demande. */
let monthCache = {};

const itemsOf = (o) => (Array.isArray(o.items) ? o.items : []);
const qtyOf = (o) => itemsOf(o).reduce((a, i) => a + num(i.qty), 0);

/* Une ligne sans socle (article d'un univers « autre produit ») est
   marquée lamp: false ; les commandes plus anciennes sont des lampes. */
const hasSocle = (i) => i.lamp !== false;
const lampQtyOf = (o) => itemsOf(o).filter(hasSocle).reduce((a, i) => a + num(i.qty), 0);

/* Répartition des lampes d'une commande par finition de socle. Les
   commandes antérieures au choix de finition retombent sur la première. */
function socleSplit(o) {
  const split = {};
  itemsOf(o).filter(hasSocle).forEach((i) => {
    const key = socleOf(i.socle).key;
    split[key] = (split[key] || 0) + num(i.qty);
  });
  return split;
}

/* ---------------------------------------------- cycle de vie ----- */
/* Une commande est « en cours » jusqu'à sa livraison ou son annulation ;
   elle est alors SOLDÉE : elle quitte la liste des commandes et rejoint
   l'archive du mois où elle a été soldée (paiement à la livraison).  */
const isFinished = (o) => FINISHED_STATUS.includes(o.status);
const isActive = (o) => !isFinished(o);

const closedAtOf = (o) => (isFinished(o) ? String(o.closedAt || o.statusAt || o.createdAt || "") : "");
const closedMonthOf = (o) => (isFinished(o) ? (o.closedMonth || monthKey(closedAtOf(o))) : "");

/* Horodatages posés à chaque changement de statut :
   · producedAt : entrée en production = sortie des matières du magasin
     (conservée tant que la commande reste consommatrice) ;
   · closedAt / closedMonth : livraison ou annulation = mois comptable. */
function lifecycle(prev, status, at) {
  const wasConsuming = !!prev && CONSUMING_STATUS.includes(prev.status);
  const consuming = CONSUMING_STATUS.includes(status);
  const finished = FINISHED_STATUS.includes(status);
  return {
    status,
    statusAt: at,
    producedAt: consuming
      ? (wasConsuming ? (prev.producedAt || prev.statusAt || prev.createdAt || at) : at)
      : null,
    closedAt: finished ? at : null,
    closedMonth: finished ? monthKey(at) : null
  };
}

/* ---------------------------------------------- comptabilité ------ */
/* Règles de l'atelier :
   · une commande LIVRÉE entre en revenu pour son montant hors
     livraison (la livraison est reversée au transporteur) ;
   · une commande ANNULÉE coûte 5 DT de frais et se déduit du revenu ;
   · un achat de matières est une dépense sèche du mois où il est fait.
   Chaque mois a donc son propre compte ; le mois écoulé est clôturé
   (copie figée dans « archives ») et n'est jamais effacé.            */
const CANCEL_COST = 5;

const isDelivered = (o) => o.status === "livree";
const isCancelled = (o) => o.status === "annulee";

/* Montant encaissé : total moins la livraison (= sous-total). */
function earned(o) {
  if (num(o.subtotal) > 0) return num(o.subtotal);
  const fallback = num(o.total) - num(o.shipping);
  return fallback > 0 ? fallback : num(o.total);
}

const round2 = (n) => Math.round(num(n) * 100) / 100;
const grossRevenue = (rows) => rows.reduce((a, o) => a + earned(o), 0);
const cancelCost = (rows) => rows.length * CANCEL_COST;
const supplyCost = (rows) => rows.reduce((a, s) => a + num(s.total), 0);

/* Compte d'un ensemble de commandes soldées et d'achats. */
function ledgerOf(orders, buys) {
  const done = orders.filter(isDelivered);
  const lost = orders.filter(isCancelled);
  const gross = round2(grossRevenue(done));
  const cost = cancelCost(lost);
  const supplies = round2(supplyCost(buys));
  const byCat = {}, tally = {};
  done.forEach((o) => itemsOf(o).forEach((i) => {
    const line = num(i.line) || num(i.price) * num(i.qty);
    const cat = i.cat || "Autre";
    byCat[cat] = round2((byCat[cat] || 0) + line);
    const k = i.id || i.name || "?";
    tally[k] = tally[k] || { id: i.id || "", name: i.name || k, qty: 0, revenue: 0 };
    tally[k].qty += num(i.qty);
    tally[k].revenue = round2(tally[k].revenue + line);
  }));
  return {
    gross, cost, supplies, net: round2(gross - cost - supplies),
    delivered: done.length, cancelled: lost.length,
    items: done.reduce((a, o) => a + qtyOf(o), 0), buys: buys.length,
    byCat, top: Object.values(tally).sort((a, b) => b.revenue - a.revenue).slice(0, 8)
  };
}
const EMPTY_LEDGER = ledgerOf([], []);

/* Un mois est entièrement présent dans la fenêtre temps réel ? */
const covered = (key) =>
  (!state.edge.orders || key > state.edge.orders) && (!state.edge.supplies || key > state.edge.supplies);

const findOrder = (id) =>
  state.orders.find((o) => o._id === id) ||
  Object.values(monthCache).flatMap((c) => c.orders).find((o) => o._id === id);
const findSupply = (id) =>
  state.supplies.find((s) => s._id === id) ||
  Object.values(monthCache).flatMap((c) => c.supplies).find((s) => s._id === id);

/* Lignes d'un mois : flux temps réel + détail chargé à la demande. */
function monthRows(key) {
  const orders = state.orders.filter((o) => closedMonthOf(o) === key);
  const buys = state.supplies.filter((s) => monthKey(s.createdAt) === key);
  const extra = monthCache[key];
  if (extra?.status === "ok") {
    const seenO = new Set(orders.map((o) => o._id));
    const seenS = new Set(buys.map((s) => s._id));
    extra.orders.forEach((o) => { if (!seenO.has(o._id) && closedMonthOf(o) === key) orders.push(o); });
    extra.supplies.forEach((s) => { if (!seenS.has(s._id) && monthKey(s.createdAt) === key) buys.push(s); });
  }
  return { orders, buys };
}

/* Chiffres d'un mois : calculés en direct quand tout est chargé, sinon
   repris de la clôture enregistrée (qui, elle, ne disparaît jamais). */
function monthFigures(key) {
  const snap = state.archives[key];
  const full = covered(key) || monthCache[key]?.status === "ok";
  if (full || !snap) {
    const { orders, buys } = monthRows(key);
    return { key, source: full ? "live" : "partial", ...ledgerOf(orders, buys) };
  }
  return { key, source: "archive", ...EMPTY_LEDGER, ...snap };
}

/* Tous les mois connus (activité, clôtures, mois en cours), du plus récent. */
function knownMonths() {
  const keys = new Set([currentMonth()]);
  state.orders.forEach((o) => { const k = closedMonthOf(o); if (k) keys.add(k); });
  state.supplies.forEach((s) => { const k = monthKey(s.createdAt); if (k) keys.add(k); });
  Object.keys(state.archives).forEach((k) => keys.add(k));
  return [...keys].sort().reverse();
}

/* --------------------------------------------- clôtures --------- */
/* Chaque mois écoulé est figé dans archives/{AAAA-MM}. La copie est
   réécrite si une correction (statut, achat oublié…) en change les
   totaux, tant que le mois reste dans la fenêtre temps réel.        */
const SNAP_FIELDS = ["gross", "cost", "supplies", "delivered", "cancelled", "items", "buys"];
const snapSig = (f) => SNAP_FIELDS.map((k) => round2(f[k])).join("|");
const pendingSnaps = {};
let snapTimer = 0;

function scheduleArchiveSync() {
  clearTimeout(snapTimer);
  snapTimer = setTimeout(syncArchives, 1500);
}

async function syncArchives() {
  const { orders, supplies, archives } = state.ready;
  if (state.archiveBlocked || !orders || !supplies || !archives) return;
  const now = currentMonth();
  for (const key of knownMonths()) {
    if (key >= now || !covered(key)) continue;
    const { orders: rows, buys } = monthRows(key);
    const live = ledgerOf(rows, buys);
    const sig = snapSig(live);
    const saved = state.archives[key];
    if (saved ? snapSig(saved) === sig : !(live.delivered || live.cancelled || live.buys)) continue;
    if (pendingSnaps[key] === sig) continue;
    pendingSnaps[key] = sig;
    try {
      await saveArchive(key, { ...live, closedAt: saved?.closedAt || new Date().toISOString() });
    } catch (err) {
      delete pendingSnaps[key];
      if (err?.code === "permission-denied") {
        state.archiveBlocked = true;
        safeRender(renderArchives);
      } else {
        console.warn("Clôture du mois", key, err);
      }
      return;
    }
  }
}

/* Les commandes soldées avant cette version n'ont pas de mois comptable
   enregistré : on le pose une fois, à partir de leur dernier statut. */
const stamped = new Set();
async function backfillLifecycle() {
  const fixes = state.orders.filter((o) => !stamped.has(o._id) &&
    (isFinished(o) ? !o.closedMonth : !!o.closedMonth));
  if (!fixes.length) return;
  fixes.forEach((o) => stamped.add(o._id));
  try {
    await patchMany(COL.orders, fixes.map((o) => ({
      id: o._id,
      data: isFinished(o)
        ? { closedAt: closedAtOf(o), closedMonth: monthKey(closedAtOf(o)) }
        : { closedAt: null, closedMonth: null }
    })));
  } catch (err) {
    console.warn("Horodatage des commandes soldées :", err);
  }
}

/* Abonnements temps réel : toute écriture (site ou atelier) se reflète
   instantanément dans le dashboard, sans rechargement.               */
let unsubs = [];

function setLive(on, msg) {
  state.live = on;
  const dot = $("#liveDot");
  if (!dot) return;
  dot.className = `pill ${on ? "ok" : "bad"}`;
  dot.innerHTML = `<i class="bi ${on ? "bi-broadcast" : "bi-wifi-off"}"></i><span>${esc(msg || (on ? "Temps réel" : "Hors ligne"))}</span>`;
}

/* Un flux refusé n'est presque jamais un problème de compte : c'est une
   règle Firestore absente du serveur. On nomme donc la collection, car
   c'est elle qu'il faudra déployer.                                  */
const streamFail = (source) => (err) => {
  setLive(false, `Flux ${source} interrompu`);
  toast(err?.code === "permission-denied"
    ? `Accès refusé à « ${source} » — règle Firestore manquante ou non déployée.`
    : `Flux ${source} interrompu : ${err?.message || "erreur réseau"}`, "bi-exclamation-triangle");
};

const onStreamError = streamFail("Firestore");

/* Les lots demandés en plus ne servent qu'au stock. Ils ne doivent pas
   déclencher de retouches d'anciennes commandes ni de clôtures comptables. */
let stockPages = {};
const stockSource = (key) => state[key].concat(stockPages[key]?.older || []);
const stockReady = () => state.ready.orders && state.ready.supplies &&
  !stockPages.orders?.partial && !stockPages.supplies?.partial;

function watchStockSource(key, label) {
  return watchCol(COL[key], (rows, partial = rows.length >= WINDOW, loadMore) => {
    state[key] = rows.slice(0, WINDOW);
    state.edge[key] = partial || rows.length > WINDOW
      ? monthKey(state[key].at(-1)?.createdAt) || currentMonth() : "";
    stockPages[key] = { older: rows.slice(WINDOW), partial, loadMore };
    state.ready[key] = true;
    if (partial) previousAlerts = null;
    if (key === "orders") setLive(true);
    stockChanged();
    renderAll();
    if (key === "orders") {
      backfillLifecycle();
      dispatchEvent(new CustomEvent("bt:admin-orders", { detail: state.orders }));
    }
  }, (err) => {
    state.ready[key] = false;
    previousAlerts = null;
    streamFail(label)(err);
    safeRender(renderStockViews);
  }, {
    max: WINDOW, confirmed: true,
    onUnconfirmed({ fromCache }) {
      state.ready[key] = false;
      if (fromCache) {
        previousAlerts = null;
        safeRender(renderStockViews);
      }
    }
  });
}

async function subscribeAll() {
  stopStreams();
  try {
    unsubs = await Promise.all([
      watchStockSource("orders", "commandes"),
      watchCol(COL.quotes, (rows) => {
        state.quotes = rows;
        renderAll();
        dispatchEvent(new CustomEvent("bt:admin-quotes", { detail: rows }));
      }, streamFail("devis")),
      watchProducts((rows) => {
        state.products = rows.filter((r) => r.id).sort((a, b) => String(a.id).localeCompare(String(b.id)));
        renderAll();
      }, streamFail("produits")),
      watchStockSource("supplies", "achats"),
      watchCategories((rows) => {
        state.categories = rows.sort((a, b) =>
          (num(a.order) - num(b.order)) || String(a.name).localeCompare(String(b.name), "fr"));
        applyCategories(state.categories);
        renderAll();
      }, streamFail("univers")),
      /* Sans la règle « archives », le reste du dashboard fonctionne :
         on le signale dans la vue Archives au lieu d'alerter partout. */
      watchArchives((rows) => {
        state.archives = Object.fromEntries(rows.map((r) => [r.month, r]));
        state.ready.archives = true;
        renderAll();
      }, (err) => {
        state.ready.archives = true;
        state.archiveBlocked = err?.code === "permission-denied";
        if (!state.archiveBlocked) console.warn("Flux archives :", err);
        renderAll();
      }),
      watchStockHistory((rows) => {
        state.stockHistory = rows;
        state.ready.stockHistory = true;
        renderAll();
      }, (err) => {
        console.warn("Flux historique du stock :", err);
        state.ready.stockHistory = false;
        historyError = err?.message || "flux indisponible";
        renderHistoryStatus();
        toast("Historique du stock indisponible : " + (err?.message || "vérifiez les règles Firestore."), "bi-exclamation-triangle");
      }, () => {
        state.ready.stockHistory = false;
        renderHistoryStatus();
      })
    ]);
    setLive(true);
  } catch (err) {
    onStreamError(err);
  }
}

function stopStreams() {
  state.ready = { orders: false, supplies: false, archives: false, stockHistory: false };
  stockPages = {};
  previousAlerts = null;
  unsubs.forEach((u) => { try { u(); } catch { /* déjà fermé */ } });
  unsubs = [];
}

/* Une vue en panne ne doit pas emporter les autres (ni faire croire
   qu'un enregistrement réussi a échoué).                          */
function safeRender(fn) {
  try { fn(); } catch (err) { console.error(`${fn.name} :`, err); }
}

function renderAll() {
  $("#navOrders").textContent   = state.orders.filter(isActive).length;
  $("#navQuotes").textContent   = state.quotes.filter((q) => q.status === "nouveau").length;
  $("#navProducts").textContent = state.products.length || PRODUCTS.length;
  $("#navCats").textContent     = state.categories.length || ROOMS.length;

  /* Pastilles de la barre d'onglets mobile : ce qui attend l'atelier. */
  const badge = (sel, n, text = String(n)) => {
    const el = $(sel);
    if (!el) return;
    el.hidden = !n;
    if (el.textContent !== text) {
      el.textContent = text;
      el.classList.remove("ping"); void el.offsetWidth; el.classList.add("ping");
    }
  };
  badge("#tabOrders", state.orders.filter(isActive).length);
  badge("#tabMore", state.quotes.filter((q) => q.status === "nouveau").length);

  [renderStockViews, renderOverview, renderOrders, renderQuotes, renderProducts, renderCategories,
    renderSupplies, renderRevenue, renderArchives, refreshOpenForms].forEach(safeRender);
  scheduleArchiveSync();
  scheduleStockHistorySync();
}

$("#refreshBtn").addEventListener("click", async () => {
  const i = $("#refreshBtn i");
  i.classList.add("spin");
  await subscribeAll();
  i.classList.remove("spin");
  toast("Flux temps réel relancé", "bi-broadcast");
});

/* ========================== 03 · NAVIGATION ========================== */
const VIEWS = {
  overview: ["Vue d'ensemble", "Activité de l'atelier en temps réel"],
  orders:   ["Commandes", "Suivez chaque commande jusqu'à la livraison"],
  quotes:   ["Devis sur-mesure", "Demandes reçues depuis le site"],
  products: ["Produits", "Prix, descriptions et visibilité du catalogue"],
  categories: ["Univers", "Les familles de produits affichées en boutique"],
  stock:    ["Stock & achats", "Matières premières et consommation de l'atelier"],
  revenue:  ["Revenus", "Résultat net mois par mois"],
  archives: ["Archives", "Chaque mois clôturé : commandes soldées, achats et résultat"]
};

function goTo(view) {
  if (!VIEWS[view]) return;
  state.view = view;
  $$(".view").forEach((s) => (s.hidden = s.id !== `view-${view}`));
  $$("#admNav button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  /* Barre d'onglets mobile : une vue absente des onglets allume « Plus ». */
  $$("#tabBar [data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $("#moreBtn")?.classList.toggle("active", !$(`#tabBar [data-view="${view}"]`));
  $("#viewTitle").textContent = VIEWS[view][0];
  $("#viewSub").textContent = VIEWS[view][1];
  document.body.classList.remove("nav-open");
  $(".adm-body").scrollTo?.({ top: 0 });
  scrollTo({ top: 0, behavior: motionOk() ? "smooth" : "auto" });
  dispatchEvent(new CustomEvent("bt:admin-view", { detail: view }));
}

window.BT_ADMIN = { goTo, toast, VIEWS };

$("#admNav").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-view]");
  if (b) goTo(b.dataset.view);
});
$("#tabBar")?.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-view]");
  if (b) goTo(b.dataset.view);
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-goto]");
  if (b) goTo(b.dataset.goto);
});

$("#navToggle").addEventListener("click", () => document.body.classList.toggle("nav-open"));
$("#navBackdrop").addEventListener("click", () => document.body.classList.remove("nav-open"));

/* ======================== 04 · VUE D'ENSEMBLE ======================== */
function kpiCard({ icon, label, value, delta, note, tone }) {
  const d = delta
    ? `<div class="delta ${delta.dir}"><i class="bi bi-arrow-${delta.dir === "up" ? "up" : "down"}-right"></i> ${esc(delta.text)}</div>`
    : "";
  const n = note ? `<div class="note">${esc(note)}</div>` : "";
  return `<article class="kpi${tone ? ` ${tone}` : ""}">
      <div class="ico"><i class="bi ${icon}"></i></div>
      <div class="val">${value}</div>
      <div class="lbl">${esc(label)}</div>${d}${n}
    </article>`;
}

/* Évolution du net d'un mois à l'autre. Un pourcentage n'a de sens que
   face à une base positive et significative : sinon, l'écart en DT
   (« +18 558 % » face à −2 DT ne dit rien à personne).             */
function netDelta(now, prev) {
  if (!prev.net) return now.net > 0 ? { dir: "up", text: "Premier mois bénéficiaire" } : null;
  if (prev.net >= 50) {
    const pct = Math.round(((now.net - prev.net) / prev.net) * 100);
    return { dir: pct >= 0 ? "up" : "down", text: `${pct >= 0 ? "+" : ""}${pct}% vs ${monthShort(prev.key)}` };
  }
  const diff = Math.round(now.net - prev.net);
  if (!diff) return null;
  return { dir: diff > 0 ? "up" : "down", text: `${diff > 0 ? "+" : "−"}${money(Math.abs(diff))} vs ${monthShort(prev.key)}` };
}

/* ----------------------------------------- à faire aujourd'hui ---- */
/* L'atelier ouvre la console : on lui dit d'abord ce qui l'attend,
   par ordre d'urgence, chaque ligne menant droit à l'écran utile.  */
const DAY_MS = 86400000;
const daysSince = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso)) / DAY_MS));
let todoActions = [];

function todoItems(stockAlerts) {
  const items = [];
  const active = state.orders.filter(isActive);
  const names = (rows) => rows.slice(0, 3).map((o) => o.customer?.name).filter(Boolean).join(", ");

  const fresh = active.filter((o) => o.status === "nouveau");
  if (fresh.length) items.push({ tone: "hot", icon: "bi-bag-heart", title: `${plural(fresh.length, "nouvelle commande", "nouvelles commandes")} à confirmer`,
    sub: names(fresh) || "Appelez le client pour valider", go: { view: "orders", filter: "nouveau" } });

  const rush = active.filter((o) => o.status !== "expediee" && dueOf(o)?.days <= 3);
  if (rush.length) items.push({ tone: "bad", icon: "bi-calendar-event", title: `${plural(rush.length, "commande")} à livrer avant une date proche`,
    sub: names(rush), go: { view: "orders", filter: "" } });

  const custom = active.filter((o) => ["confirmee", "atelier"].includes(o.status) && designsOf(o).length);
  if (custom.length) items.push({ tone: "info", icon: "bi-magic", title: `${plural(custom.length, "lampe personnalisée", "commandes personnalisées")} à graver`,
    sub: names(custom), go: { view: "orders", filter: custom.every((o) => o.status === "atelier") ? "atelier" : custom.every((o) => o.status === "confirmee") ? "confirmee" : "" } });

  const late = active.filter((o) => ["confirmee", "atelier"].includes(o.status) && daysSince(o.statusAt || o.createdAt) >= 3);
  if (late.length) {
    const oldest = Math.max(...late.map((o) => daysSince(o.statusAt || o.createdAt)));
    items.push({ tone: "warn", icon: "bi-hourglass-split", title: `${plural(late.length, "commande")} en attente depuis ${oldest} jours`,
      sub: names(late), go: { view: "orders", filter: late.every((o) => o.status === "atelier") ? "atelier" : "confirmee" } });
  }

  const road = active.filter((o) => o.status === "expediee" && daysSince(o.statusAt || o.createdAt) >= 4);
  if (road.length) items.push({ tone: "info", icon: "bi-truck", title: `${plural(road.length, "colis", "colis")} en route depuis plus de 4 jours`,
    sub: "Confirmez la livraison ou relancez le livreur", go: { view: "orders", filter: "expediee" } });

  const quotes = state.quotes.filter((q) => q.status === "nouveau");
  if (quotes.length) items.push({ tone: "hot", icon: "bi-chat-square-heart", title: `${plural(quotes.length, "demande")} de devis sans réponse`,
    sub: quotes.slice(0, 3).map((q) => q.name).filter(Boolean).join(", "), go: { view: "quotes", quote: "nouveau" } });

  stockAlerts.slice(0, 3).forEach((r) => {
    const left = Math.round(Math.max(0, r.left) * 100) / 100;
    items.push({ tone: r.state === "out" ? "bad" : "warn", icon: "bi-box-seam",
      title: r.state === "out" ? `${r.label} : rupture de stock` : `${r.label} : bientôt épuisé`,
      sub: r.state === "out"
        ? (r.socle ? "Finition grisée en boutique · à racheter" : "À racheter avant la prochaine commande")
        : `${left} ${unitOf(left, r.unit)} restante${left > 1 ? "s" : ""}${r.runway != null ? ` · ≈ ${plural(r.runway, "commande")} d'autonomie` : ""}`,
      go: { view: "stock" } });
  });

  const bare = catalogRows().filter((p) => p.active !== false && !imageIdsOf(p.images).length && !safeImg(p.cover));
  if (bare.length) items.push({ tone: "info", icon: "bi-camera", title: `${plural(bare.length, "produit")} sans photo`,
    sub: "Une vraie photo de l'atelier vend mieux qu'un rendu", go: { view: "products" } });

  const d = new Date();
  const left = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate();
  if (left <= 2) items.push({ tone: "info", icon: "bi-calendar-check",
    title: left ? `Fin du mois dans ${plural(left, "jour")}` : "Dernier jour du mois",
    sub: "Relevé de stock et clôture se feront automatiquement", go: { view: "archives" } });

  return items;
}

function renderToday(stockAlerts) {
  const box = $("#todoList");
  if (!box) return;
  const d = new Date(), h = d.getHours();
  $("#todayHello").textContent = h < 5 ? "Bonne nuit" : h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
  $("#todayDate").textContent = d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

  const today = isoDay(d);
  const mine = state.orders.filter((o) => isoDay(o.createdAt) === today && o.status !== "annulee");
  const cash = mine.reduce((a, o) => a + num(o.total), 0);
  const items = todoItems(stockAlerts);
  todoActions = items.map((i) => i.go);
  $("#todaySub").textContent = mine.length
    ? `${plural(mine.length, "commande")} aujourd'hui · ${money(Math.round(cash))}`
    : "Aucune commande aujourd'hui pour le moment.";

  const n = items.length;
  $("#todayRing").innerHTML = n
    ? `<b>${n}</b><span>à faire</span>`
    : `<i class="bi bi-check2"></i><span>à jour</span>`;
  $("#todayRing").classList.toggle("done", !n);

  box.innerHTML = n
    ? items.map((t, i) => `
      <button type="button" class="todo ${t.tone}" data-todo="${i}" style="--i:${i}">
        <span class="todo-ico"><i class="bi ${t.icon}"></i></span>
        <span class="todo-txt"><b>${esc(t.title)}</b>${t.sub ? `<small>${esc(t.sub)}</small>` : ""}</span>
        <i class="bi bi-chevron-right todo-go"></i>
      </button>`).join("")
    : `<div class="todo-empty"><i class="bi bi-stars"></i>Tout est à jour. Belle journée à l'atelier !</div>`;
}

$("#todoList")?.addEventListener("click", (e) => {
  const b = e.target.closest("[data-todo]");
  const go = b && todoActions[+b.dataset.todo];
  if (!go) return;
  if (go.view === "orders") state.orderFilter = go.filter || "";
  if (go.view === "quotes" && go.quote) $("#quoteFilter").value = go.quote;
  if (go.view === "stock") alertsOnly = true;
  goTo(go.view);
  renderAll();
});

/* Le tableau de bord ne montre que le MOIS EN COURS : chaque mois repart
   de zéro, les mois écoulés restent consultables dans les archives. */
function renderOverview() {
  const key = currentMonth();
  const now = monthFigures(key);
  const prev = monthFigures(shiftMonth(key, -1));
  const avg = now.delivered ? Math.round(now.gross / now.delivered) : 0;
  const cumul = knownMonths().reduce((a, k) => a + monthFigures(k).net, 0);
  const active = state.orders.filter(isActive);
  const newQuotes = state.quotes.filter((q) => q.status === "nouveau").length;
  const toShip = active.filter((o) => ["nouveau", "confirmee", "atelier"].includes(o.status)).length;
  const month = monthLabel(key);

  $("#kpis").innerHTML = [
    kpiCard({ icon: "bi-cash-coin", label: `Net · ${month}`, value: money(Math.round(now.net)),
      delta: netDelta(now, prev), tone: now.net < 0 ? "neg" : "" }),
    kpiCard({ icon: "bi-truck", label: "Encaissé ce mois-ci", value: money(now.gross),
      note: `${plural(now.delivered, "livraison")} · hors frais de port` }),
    kpiCard({ icon: "bi-bag-dash", label: "Achats ce mois-ci", value: money(Math.round(now.supplies)),
      note: plural(now.buys, "achat") }),
    kpiCard({ icon: "bi-arrow-down-circle", label: "Annulations ce mois-ci", value: money(now.cost),
      note: `${now.cancelled} × ${CANCEL_COST} DT` }),
    kpiCard({ icon: "bi-receipt", label: "Panier moyen livré", value: money(avg) }),
    kpiCard({ icon: "bi-tools", label: "À préparer", value: toShip, note: `${plural(active.length, "commande")} en cours` }),
    kpiCard({ icon: "bi-chat-square-dots", label: "Devis en attente", value: newQuotes }),
    kpiCard({ icon: "bi-archive", label: "Cumul toutes périodes", value: money(Math.round(cumul)),
      note: `${plural(Math.max(knownMonths().length - 1, 0), "mois archivé", "mois archivés")}` })
  ].join("");

  const series = revenueSeries(12);
  $("#chartHome").innerHTML = barsHtml(series);
  $("#revTotal").textContent = money(series.reduce((a, m) => a + m.revenue, 0));

  /* Meilleures ventes du mois : uniquement ce qui a été réellement livré */
  const top = (now.top || []).slice(0, 6);
  const max = top[0]?.revenue || 1;

  $("#topProducts").innerHTML = top.length
    ? top.map((t, i) => `
      <div class="rank">
        <span class="pos">${i + 1}</span>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex justify-content-between gap-2">
            <span class="fw-bold text-truncate" style="font-size:.84rem">${esc(t.name)}</span>
            <span class="muted" style="font-size:.76rem;white-space:nowrap">${t.qty} vendus</span>
          </div>
          <div class="bar-bg"><div class="bar-fill-h" style="width:${Math.round((t.revenue / max) * 100)}%"></div></div>
          <div class="muted mt-1" style="font-size:.74rem">${money(t.revenue)}</div>
        </div>
      </div>`).join("")
    : `<div class="empty"><i class="bi bi-graph-up"></i>Aucune livraison ce mois-ci pour le moment.</div>`;

  /* Commandes en cours : les soldées vivent dans les archives */
  $("#recentOrders").innerHTML = active.length
    ? active.slice(0, 6).map((o) => `
      <tr>
        <td class="ref lead" data-label="Référence">${esc(o.ref || "—")}</td>
        <td class="muted" data-label="Date">${fmtDate(o.createdAt)}</td>
        <td data-label="Client">${esc(o.customer?.name || "—")}</td>
        <td class="num" data-label="Total">${money(num(o.total))}</td>
        <td data-label="Statut">${pill(ORDER_STATUS, o.status)}</td>
      </tr>`).join("")
    : emptyRow(5, "bi-check2-all", "Aucune commande en cours : tout est livré.");

  $("#recentQuotes").innerHTML = state.quotes.length
    ? state.quotes.slice(0, 6).map((q) => `
      <tr>
        <td class="ref" data-label="Référence">${esc(q.ref || "—")}</td>
        <td data-label="Nom">${esc(q.name || "—")}</td>
        <td class="muted" data-label="Date">${fmtDate(q.createdAt)}</td>
        <td data-label="Statut">${pill(QUOTE_STATUS, q.status)}</td>
      </tr>`).join("")
    : emptyRow(4, "bi-chat-square", "Aucune demande de devis.");
}

/* ========================== 05 · COMMANDES =========================== */
function fillFilter(sel, list, allLabel) {
  sel.innerHTML = `<option value="">${allLabel}</option>` +
    list.map((s) => `<option value="${s.key}">${s.label}</option>`).join("");
}
fillFilter($("#quoteFilter"), QUOTE_STATUS, "Tous les statuts");

const ACTIVE_STATUS = ORDER_STATUS.filter((s) => !FINISHED_STATUS.includes(s.key));
const ARCH_STATUS = ORDER_STATUS.filter((s) => FINISHED_STATUS.includes(s.key));

const orderMatches = (o, q) => !q || [o.ref, o.customer?.name, o.customer?.phone, o.customer?.addr,
  ...itemsOf(o).map((i) => i.name)].join(" ").toLowerCase().includes(q);

/* Pastilles de filtre avec compteur (plus lisibles qu'une liste
   déroulante, surtout au doigt). */
function chipsHtml(list, rows, active, attr) {
  const chip = (key, label, n) =>
    `<button type="button" class="chip${active === key ? " active" : ""}" ${attr}="${key}" aria-pressed="${active === key}">
      ${esc(label)}<span class="n">${n}</span></button>`;
  return chip("", "Toutes", rows.length) +
    list.map((s) => chip(s.key, s.label, rows.filter((o) => o.status === s.key).length)).join("");
}

/* La liste ne montre que les commandes EN COURS. */
function filteredOrders() {
  const q = $("#orderSearch").value.trim().toLowerCase();
  const st = state.orderFilter;
  return state.orders.filter((o) => isActive(o) && (!st || o.status === st) && orderMatches(o, q));
}

/* ------------------------------ demandes particulières du client --- */
/** Échéance souhaitée : { text, days } ou null. */
function dueOf(o) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.due || "")) return null;
  const day = new Date(`${o.due}T00:00:00`);
  if (isNaN(day)) return null;
  const days = Math.round((day - new Date().setHours(0, 0, 0, 0)) / DAY_MS);
  return { days, date: day.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", ...(day.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) }),
    text: days < 0 ? "date passée" : days === 0 ? "aujourd'hui" : days === 1 ? "demain" : `dans ${days} jours` };
}
const giftOf = (o) => (o.gift && typeof o.gift === "object" ? { message: String(o.gift.message || "").slice(0, 400) } : null);

/** Repères visibles sans ouvrir la commande. */
function orderFlags(o) {
  const due = isActive(o) ? dueOf(o) : null, made = designsOf(o).length;
  const texts = itemsOf(o).filter((i) => i.engrave).length;
  return [
    made ? `<span class="flag custom"><i class="bi bi-magic"></i>Personnalisée</span>` : "",
    texts ? `<span class="flag"><i class="bi bi-vector-pen"></i>Gravure</span>` : "",
    giftOf(o) ? `<span class="flag"><i class="bi bi-gift"></i>Cadeau</span>` : "",
    due ? `<span class="flag${due.days <= 3 ? " hot" : ""}"><i class="bi bi-calendar-event"></i>${esc(due.text)}</span>` : ""
  ].join("");
}

/* Le client suit sa commande par ce document ; sans la règle Firestore
   « tracking », la console continue de fonctionner normalement.     */
let trackWarned = false;
function shareStatus(o, status, at) {
  if (!isTrackId(o?.track)) return;
  publishTracking(o.track, { ref: o.ref, status, at }).catch((err) => {
    console.warn("Suivi client :", err);
    if (trackWarned) return;
    trackWarned = true;
    toast(err?.code === "permission-denied"
      ? "Le client ne voit pas ce statut : publiez les règles Firestore (tracking)."
      : "Le suivi du client n'a pas pu être mis à jour.", "bi-exclamation-triangle");
  });
}

function orderDetail(o, { archived = false } = {}) {
  const lines = itemsOf(o).map((i) => `
    <div class="line-item">
      <span>${esc(i.name)} <span class="muted">· ${hasSocle(i) ? `${esc(socleName(i.socle))} × ` : "× "}${num(i.qty)}</span>
        ${i.engrave ? `<span class="engrave" dir="auto"><i class="bi bi-vector-pen"></i> ${esc(i.engrave)} <button type="button" class="link-btn" data-copy="${esc(i.engrave)}">Copier</button></span>` : ""}</span>
      <strong>${money(num(i.line) || num(i.price) * num(i.qty))}</strong>
    </div>`).join("") || `<div class="muted small">Aucun article.</div>`;
  const gift = giftOf(o), due = dueOf(o);

  const phone = o.customer?.phone || "";
  const addr = o.customer?.addr || "";
  const intl = intlPhone(phone);
  const hello = `Bonjour ${o.customer?.name || ""}, ici BE_TEECH 💡 au sujet de votre commande ${o.ref || ""} (${money(num(o.total))}).`;
  const contact = `
    <div class="contact-row">
      ${intl ? `<a class="c-btn" href="tel:+${esc(intl)}"><i class="bi bi-telephone"></i><span>Appeler</span></a>
      <a class="c-btn wa" href="https://wa.me/${esc(intl)}?text=${encodeURIComponent(hello)}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i><span>WhatsApp</span></a>` : ""}
      ${addr ? `<button class="c-btn" type="button" data-copy="${esc(addr)}"><i class="bi bi-copy"></i><span>Adresse</span></button>
      <a class="c-btn" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(addr)}" target="_blank" rel="noopener"><i class="bi bi-geo-alt"></i><span>Carte</span></a>` : ""}
    </div>`;

  return `<tr class="detail-row"><td colspan="8">
      <div class="detail-grid">
        <div>
          <h4>Client</h4>
          <p><strong>${esc(o.customer?.name || "—")}</strong></p>
          <p><a href="tel:${esc(phone)}">${esc(phone || "—")}</a></p>
        </div>
        <div>
          <h4>Livraison</h4>
          <p>${esc(addr || "—")}</p>
        </div>
        <div style="grid-column:1/-1">${contact}</div>
        <div>
          <h4>Commande</h4>
          <p class="muted">Passée le ${fmtDateTime(o.createdAt)}</p>
          ${isFinished(o) ? `<p class="muted">${isDelivered(o) ? "Livrée" : "Annulée"} le ${fmtDateTime(closedAtOf(o))} · comptée en ${esc(monthLabel(closedMonthOf(o)))}</p>` : ""}
          <p class="muted">Origine : ${esc(o.source || "boutique")} · Paiement à la livraison</p>
        </div>
        ${due ? `<div><h4>Date souhaitée</h4><p><strong>${esc(due.date)}</strong></p><p class="muted">${esc(due.text)}</p></div>` : ""}
        ${gift ? `<div><h4>Cadeau, mot à joindre</h4><p dir="auto">${esc(gift.message || "Sans message")}</p>
          ${gift.message ? `<button type="button" class="link-btn" data-copy="${esc(gift.message)}"><i class="bi bi-copy"></i> Copier le mot</button>` : ""}</div>` : ""}
        ${reviewHtml(o, (id) => state.products.find((p) => p.id === id))}
        <div style="grid-column:1/-1">
          <h4>Articles</h4>
          ${lines}
          <div class="line-item"><span class="muted">Sous-total</span><span>${money(num(o.subtotal))}</span></div>
          <div class="line-item"><span class="muted">Livraison</span><span>${num(o.shipping) ? money(num(o.shipping)) : "Offerte"}</span></div>
          <div class="line-item"><strong>Total</strong><strong>${money(num(o.total))}</strong></div>
        </div>
        <div class="detail-actions">
          <button class="btn-bt btn-sm-bt btn-invoice" type="button" data-invoice="${esc(o._id)}">
            <i class="bi bi-receipt"></i> Bon de livraison
          </button>
          <button class="btn-bt btn-sm-bt" type="button" data-edit-order="${esc(o._id)}">
            <i class="bi bi-pencil"></i> Modifier la commande
          </button>
          ${archived
            ? `<label class="fix-status"><span>Corriger le statut</span>
                ${statusSelect(ORDER_STATUS, o.status, `data-order-status="${esc(o._id)}" aria-label="Corriger le statut"`)}</label>`
            : `<button class="btn-bt btn-danger-soft btn-sm-bt" type="button" data-del-order="${esc(o._id)}">
                <i class="bi bi-trash3"></i> Supprimer</button>`}
        </div>
      </div>
    </td></tr>`;
}

function renderOrders() {
  const active = state.orders.filter(isActive);
  if (state.orderFilter && !ACTIVE_STATUS.some((s) => s.key === state.orderFilter)) state.orderFilter = "";
  $("#orderChips").innerHTML = chipsHtml(ACTIVE_STATUS, active, state.orderFilter, "data-order-chip");
  const closedNow = state.orders.filter((o) => closedMonthOf(o) === currentMonth()).length;
  $("#ordersHint").textContent =
    `${plural(active.length, "commande")} en cours · ${plural(closedNow, "soldée")} ce mois-ci, rangée${closedNow > 1 ? "s" : ""} dans les archives`;

  const rows = filteredOrders();
  const peek = (o) => itemsOf(o).map((i) => `${i.name}${num(i.qty) > 1 ? ` ×${num(i.qty)}` : ""}`).join(" · ");
  const nextBtn = (o, cls) => {
    const to = NEXT_STATUS[o.status];
    if (!to) return "";
    const def = statusDef(ORDER_STATUS, to);
    return `<button class="btn-bt btn-sm-bt next-btn ${cls}" type="button" data-next-order="${esc(o._id)}" data-next="${to}"
              title="Passer à « ${esc(def.label)} »"><i class="bi ${def.icon}"></i><span>${NEXT_LABEL[to]}</span></button>`;
  };
  $("#ordersBody").innerHTML = rows.length
    ? rows.map((o) => `
      <tr class="tone-${statusDef(ORDER_STATUS, o.status).tone}${state.openOrder === o._id ? " is-open" : ""}">
        <td class="ref lead" data-label="Référence">${esc(o.ref || "—")}</td>
        <td class="muted" data-label="Date" title="${esc(fmtDateTime(o.createdAt))}">${ago(o.createdAt)}</td>
        <td data-label="Client">
          <div class="fw-bold">${esc(o.customer?.name || "—")}</div>
          <div class="muted" style="font-size:.74rem">${esc(o.customer?.phone || "")}</div>
        </td>
        <td class="muted" data-label="Articles">
          <div>${qtyOf(o)} article${qtyOf(o) > 1 ? "s" : ""}</div>
          <div class="items-peek" title="${esc(peek(o))}">${esc(peek(o))}</div>
          <div class="flags">${orderFlags(o)}</div>
        </td>
        <td class="num fw-bold" data-label="Total">${money(num(o.total))}</td>
        <td data-label="Statut">${statusSelect(ORDER_STATUS, o.status, `data-order-status="${esc(o._id)}"`)}</td>
        <td class="acts">
          ${nextBtn(o, "in-acts")}
          <button class="icon-btn sm" type="button" data-invoice="${esc(o._id)}"
                  aria-label="Bon de livraison" title="Bon de livraison"><i class="bi bi-receipt"></i></button>
          <button class="icon-btn sm" type="button" data-open-order="${esc(o._id)}"
                  aria-label="Détails" aria-expanded="${state.openOrder === o._id}">
            <i class="bi bi-chevron-${state.openOrder === o._id ? "up" : "down"}"></i>
          </button>
        </td>
        <td class="next-cell">${nextBtn(o, "w-100")}</td>
      </tr>
      ${state.openOrder === o._id ? orderDetail(o) : ""}`).join("")
    : active.length
      ? emptyRow(7, "bi-funnel", "Aucune commande en cours ne correspond à ce filtre.")
      : emptyRow(7, "bi-check2-all", "Aucune commande en cours. Les commandes livrées et annulées sont dans les archives.");
  renderBoard(rows, nextBtn);
}

/* ------------------------------------------ tableau d'atelier ------ */
/* Les mêmes commandes, rangées par étape : ce que le laser doit graver
   se voit d'un coup d'œil, l'échéance la plus proche en premier.    */
const BOARD_KEY = "beteech.admin.board";
let boardOn = false;
try { boardOn = localStorage.getItem(BOARD_KEY) === "on"; } catch { /* préférence indisponible */ }

function boardArt(o) {
  const made = designsOf(o).find((x) => x.design.image);
  if (made) return `<img src="${esc(made.design.image)}" alt="Image du client">`;
  const p = catalogRows().find((x) => itemsOf(o).some((i) => i.id === x.id));
  return p ? thumb(p) : `<i class="bi bi-lightbulb"></i>`;
}

function renderBoard(rows, nextBtn) {
  $("#ordersList").hidden = boardOn;
  $("#ordersBoard").hidden = !boardOn;
  $("#boardToggle").setAttribute("aria-pressed", String(boardOn));
  $("#boardToggle").innerHTML = `<i class="bi bi-${boardOn ? "list-ul" : "kanban"}"></i> ${boardOn ? "Liste" : "Tableau"}`;
  if (!boardOn) { $("#ordersBoard").innerHTML = ""; return; }
  const soon = (o) => dueOf(o)?.days ?? 999;
  const cols = ACTIVE_STATUS.filter((s) => !state.orderFilter || s.key === state.orderFilter);
  $("#ordersBoard").innerHTML = cols.map((s) => {
    const list = rows.filter((o) => o.status === s.key)
      .sort((a, b) => soon(a) - soon(b) || String(a.createdAt).localeCompare(String(b.createdAt)));
    return `
      <section class="bd-col" aria-label="${esc(s.label)}">
        <h3><i class="bi ${s.icon}"></i>${esc(s.label)}<span>${list.length}</span></h3>
        ${list.map((o) => `
          <article class="bd-card">
            <button type="button" class="bd-open" data-board-open="${esc(o._id)}" aria-label="Ouvrir ${esc(o.ref || "la commande")}">
              <span class="bd-art">${boardArt(o)}</span>
              <span class="min-w-0"><b>${esc(o.customer?.name || "—")}</b>
                <small>${esc(itemsOf(o).map((i) => `${i.name}${num(i.qty) > 1 ? ` ×${num(i.qty)}` : ""}`).join(" · "))}</small></span>
            </button>
            <div class="flags">${orderFlags(o)}</div>
            <footer><strong>${money(num(o.total))}</strong>${nextBtn(o, "")}</footer>
          </article>`).join("") || `<p class="bd-none">Rien ici.</p>`}
      </section>`;
  }).join("");
}

/* Étape suivante d'une commande, en un seul geste. */
const NEXT_STATUS = { nouveau: "confirmee", confirmee: "atelier", atelier: "expediee", expediee: "livree" };
const NEXT_LABEL = { confirmee: "Confirmer", atelier: "Produire", expediee: "Expédier", livree: "Livrée" };

$("#orderSearch").addEventListener("input", renderOrders);
$("#boardToggle").addEventListener("click", () => {
  boardOn = !boardOn;
  try { localStorage.setItem(BOARD_KEY, boardOn ? "on" : "off"); } catch { /* valable pour cette page */ }
  renderOrders();
});
$("#ordersBoard").addEventListener("click", (e) => {
  const b = e.target.closest("[data-board-open]");
  if (!b) return;
  boardOn = false;
  state.openOrder = b.dataset.boardOpen;
  renderOrders();
  $("#ordersBody .is-open")?.scrollIntoView({ behavior: motionOk() ? "smooth" : "auto", block: "center" });
});
$("#orderChips").addEventListener("click", (e) => {
  const c = e.target.closest("[data-order-chip]");
  if (!c) return;
  state.orderFilter = c.dataset.orderChip;
  renderOrders();
});

$("#ordersBody").addEventListener("click", (e) => {
  const open = e.target.closest("[data-open-order]");
  if (open) {
    state.openOrder = state.openOrder === open.dataset.openOrder ? null : open.dataset.openOrder;
    renderOrders();
  }
});

/* Changement de statut, depuis la liste déroulante ou le bouton
   « étape suivante » : mêmes règles, mêmes horodatages.          */
async function updateOrderStatus(id, value, control) {
  const o = findOrder(id);
  const wasFinished = !!o && isFinished(o);
  const isSelect = control?.tagName === "SELECT";
  /* Une commande soldée quitte la liste : on confirme pour éviter un
     changement accidentel au doigt. */
  if (o && FINISHED_STATUS.includes(value) && !wasFinished &&
      !confirm(`${o.ref || "Cette commande"} passe « ${statusDef(ORDER_STATUS, value).label} » et sera rangée dans les archives de ${monthLabel(currentMonth())}. Continuer ?`)) {
    if (isSelect) control.value = o.status;
    return;
  }
  if (control) control.disabled = true;
  try {
    const stamps = lifecycle(o, value, new Date().toISOString());
    await setStatus(COL.orders, id, value, stamps);
    shareStatus(o, value, stamps.statusAt);
    if (o) Object.assign(o, stamps);
    const label = statusDef(ORDER_STATUS, value).label;
    if (FINISHED_STATUS.includes(value)) {
      toast(`${o?.ref || "Commande"} → ${label} · archivée dans ${monthLabel(stamps.closedMonth)}`, "bi-archive");
    } else if (wasFinished) {
      toast(`${o?.ref || "Commande"} → ${label} · de retour dans les commandes en cours`, "bi-arrow-counterclockwise");
    } else {
      toast(`${o?.ref || "Commande"} → ${label}`, statusDef(ORDER_STATUS, value).icon);
    }
    if (state.openOrder === id && FINISHED_STATUS.includes(value)) state.openOrder = null;
    if (state.openArch === id && !FINISHED_STATUS.includes(value)) state.openArch = null;
    renderAll();
  } catch (err) {
    toast("Mise à jour refusée : " + (err?.message || "erreur"), "bi-exclamation-triangle");
    if (o && isSelect) control.value = o.status;
  } finally {
    if (control?.isConnected) control.disabled = false;
  }
}

document.addEventListener("change", (e) => {
  const sel = e.target.closest("[data-order-status]");
  if (sel) updateOrderStatus(sel.dataset.orderStatus, sel.value, sel);
});

document.addEventListener("click", (e) => {
  const next = e.target.closest("[data-next-order]");
  if (next) { updateOrderStatus(next.dataset.nextOrder, next.dataset.next, next); return; }

  const copy = e.target.closest("[data-copy]");
  if (!copy) return;
  const text = copy.dataset.copy;
  const done = () => toast("Copié dans le presse-papiers", "bi-clipboard-check");
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => legacyCopy(text) && done());
  else if (legacyCopy(text)) done();
});

function legacyCopy(text) {
  const t = document.createElement("textarea");
  t.value = text;
  t.setAttribute("readonly", "");
  t.style.cssText = "position:fixed;opacity:0;top:0;left:0";
  document.body.appendChild(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  t.remove();
  return ok;
}

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-del-order]");
  if (!btn) return;
  const o = findOrder(btn.dataset.delOrder);
  if (!confirm(`Supprimer définitivement la commande ${o?.ref || ""} ?\nPour une vente perdue, préférez le statut « Annulée » : elle restera dans les archives.`)) return;
  try {
    await removeDoc(COL.orders, btn.dataset.delOrder);
    if (isTrackId(o?.track)) removeDoc(COL.tracking, o.track).catch((err) => console.warn("Suivi client :", err));
    state.orders = state.orders.filter((x) => x._id !== btn.dataset.delOrder);
    state.openOrder = null;
    toast("Commande supprimée", "bi-trash3");
    renderAll();
  } catch (err) {
    toast("Suppression impossible : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  }
});

/* Export CSV des commandes affichées */
$("#exportOrders").addEventListener("click", () => {
  const rows = filteredOrders();
  if (!rows.length) { toast("Rien à exporter", "bi-info-circle"); return; }

  const head = ["Référence", "Date", "Statut", "Client", "Téléphone", "Adresse", "Articles", "Sous-total", "Livraison", "Total"];
  downloadCsv(`beteech-commandes-en-cours-${isoDay(new Date())}.csv`, head, rows.map((o) => [
    o.ref, fmtDateTime(o.createdAt), statusDef(ORDER_STATUS, o.status).label,
    o.customer?.name, o.customer?.phone, o.customer?.addr,
    itemsOf(o).map((i) => `${i.name} x${i.qty}`).join(" | "),
    num(o.subtotal), num(o.shipping), num(o.total)
  ]));
  toast(`${plural(rows.length, "commande")} exportée${rows.length > 1 ? "s" : ""}`, "bi-download");
});

/* ===================== 05a · BON DE LIVRAISON ====================== */
/* Bon de livraison A4 en noir et blanc : la marque seule (sans coordonnées de
   l'atelier), le client, les articles et le montant en toutes lettres.
   « Imprimer » passe par la boîte d'impression du navigateur, qui sait
   aussi enregistrer en PDF — aucun serveur nécessaire.               */
const invoiceModalEl = $("#invoiceModal");
const invoiceModal = invoiceModalEl ? new bootstrap.Modal(invoiceModalEl) : null;
let invoiceOrder = null;

const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix",
  "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function under100(n) {
  if (n < 20) return UNITS[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) return `${TENS[t]}${u === 1 && t === 7 ? "-et-" : "-"}${UNITS[10 + u]}`;
  if (u === 0) return t === 8 ? "quatre-vingts" : TENS[t];
  return `${TENS[t]}${u === 1 && t !== 8 ? "-et-" : "-"}${UNITS[u]}`;
}
function under1000(n) {
  const h = Math.floor(n / 100), r = n % 100;
  const head = h === 0 ? "" : h === 1 ? "cent" : `${UNITS[h]}-cent${r === 0 ? "s" : ""}`;
  return [head, r || !head ? under100(r) : ""].filter(Boolean).join("-");
}
/* Orthographe rectifiée (traits d'union partout). */
function frWords(n) {
  n = Math.floor(Math.abs(n));
  if (n < 1000) return under1000(n);
  const parts = [];
  [[1e9, "milliard"], [1e6, "million"], [1e3, "mille"]].forEach(([size, word]) => {
    const q = Math.floor(n / size);
    if (!q) return;
    n %= size;
    if (word === "mille") parts.push(q === 1 ? "mille" : `${under1000(q).replace(/(cent|vingt)s$/, "$1")}-mille`);
    else parts.push(`${frWords(q)}-${word}${q > 1 ? "s" : ""}`);
  });
  if (n) parts.push(under1000(n));
  return parts.join("-");
}
function amountInWords(total) {
  const millimes = Math.round(num(total) * 1000);
  const dt = Math.floor(millimes / 1000), mm = millimes % 1000;
  const txt = `${frWords(dt)} dinar${dt > 1 ? "s" : ""}`;
  return mm ? `${txt} et ${frWords(mm)} millime${mm > 1 ? "s" : ""}` : txt;
}

const invoiceNo = (o) => `BL-${String(o.ref || o._id || "").replace(/^(BT|DV)-/i, "")}`;
const fmtDay = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "—" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
};

function invoiceHtml(o) {
  const c = o.customer || {};
  const items = itemsOf(o);
  const rows = items.map((i, k) => {
    const qty = num(i.qty) || 1;
    const line = num(i.line) || num(i.price) * qty;
    const unit = num(i.price) || line / qty;
    return `<tr>
        <td class="n">${String(k + 1).padStart(2, "0")}</td>
        <td><span class="inv-item">${esc(i.name || "Article")}</span>${hasSocle(i) && i.socle ? `<small>Socle · ${esc(socleName(i.socle))}</small>` : ""}${i.engrave ? `<small>Gravure · ${esc(i.engrave)}</small>` : ""}${hasSocle(i) && window.BT_CUSTOM.clean(i.design) ? `<small>Personnalisée · ${esc(window.BT_CUSTOM.summary(window.BT_CUSTOM.clean(i.design)))}</small>` : ""}</td>
        <td class="r">${qty}</td>
        <td class="r">${money(round2(unit))}</td>
        <td class="r strong">${money(round2(line))}</td>
      </tr>`;
  }).join("") || `<tr><td colspan="5" class="c">Aucun article.</td></tr>`;
  const subtotal = num(o.subtotal) || items.reduce((a, i) => a + (num(i.line) || num(i.price) * num(i.qty)), 0);
  const shipping = num(o.shipping);
  const total = num(o.total) || subtotal + shipping;
  const pieces = items.reduce((a, i) => a + (num(i.qty) || 1), 0);

  return `<article class="inv">
      <header class="inv-head">
        <div class="inv-brand">BE<span>_</span>TEECH</div>
        <div class="inv-title">
          <h1>Bon de livraison</h1>
          <p class="inv-no">N° ${esc(invoiceNo(o))}</p>
        </div>
      </header>

      <section class="inv-meta">
        <div class="inv-client">
          <h2>Destinataire</h2>
          <p class="inv-name">${esc(c.name || "—")}</p>
          <p>${esc(c.addr || "—")}</p>
          <p>${esc(c.phone || "—")}</p>
        </div>
        <dl class="inv-facts">
          <div><dt>Date</dt><dd>${esc(fmtDay(new Date()))}</dd></div>
          <div><dt>Commande</dt><dd>${esc(o.ref || "—")}</dd></div>
          <div><dt>Passée le</dt><dd>${esc(fmtDay(o.createdAt))}</dd></div>
          <div><dt>Colis</dt><dd>${plural(pieces, "article")}</dd></div>
        </dl>
      </section>

      <table class="inv-table">
        <thead><tr><th class="n">N°</th><th>Désignation</th><th class="r">Qté</th><th class="r">Prix unitaire</th><th class="r">Montant</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="inv-bottom">
        <p class="inv-words">Arrêté le présent bon de livraison à la somme de
          <em>${esc(amountInWords(total))}</em>, à régler à la livraison.</p>
        <div class="inv-sum">
          <div><span>Sous-total</span><span>${money(round2(subtotal))}</span></div>
          <div><span>Livraison</span><span>${shipping ? money(round2(shipping)) : "Offerte"}</span></div>
          <div class="inv-total"><span>Net à payer</span><span>${money(round2(total))}</span></div>
        </div>
      </div>

      <footer class="inv-foot"><span>BE_TEECH</span> Merci pour votre confiance</footer>
    </article>`;
}

function openInvoice(id) {
  const o = findOrder(id);
  if (!o || !invoiceModal) { toast("Commande introuvable", "bi-exclamation-triangle"); return; }
  invoiceOrder = o;
  $("#invoiceTitle").textContent = `Bon de livraison ${invoiceNo(o)}`;
  $("#invoiceSheet").innerHTML = invoiceHtml(o);
  invoiceModal.show();
}

function printInvoice() {
  if (!invoiceOrder) return;
  const root = $("#invoicePrint");
  root.innerHTML = invoiceHtml(invoiceOrder);
  const title = document.title;
  /* Le titre devient le nom proposé pour le PDF. */
  document.title = `Bon de livraison ${invoiceNo(invoiceOrder)} - ${invoiceOrder.customer?.name || "BE_TEECH"}`;
  document.body.classList.add("printing-invoice");
  const done = () => {
    document.body.classList.remove("printing-invoice");
    document.title = title;
    root.innerHTML = "";
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-invoice]");
  if (btn) openInvoice(btn.dataset.invoice);
});
$("#invoicePrintBtn")?.addEventListener("click", printInvoice);

/* ================== 05b · SAISIE D'UNE COMMANDE ===================== */
/* Enregistrer ou corriger une commande à la main (atelier, salon,
   Messenger…) avec exactement la même structure qu'une commande web.
   Pensée pour le pouce : coller le message du client remplit la fiche,
   un client déjà servi est reconnu, un article s'ajoute d'une touche.
   Ce qui n'est pas saisi est calculé automatiquement.                */
const FREE_SHIP_FROM = 150;
const SHIP_FEE = 7;
const ORDER_DRAFT_KEY = "beteech.admin.orderDraft";
const LAST_STATUS_KEY = "beteech.admin.lastStatus";
const PHONE_RE = /^(\+?216)?[\s.-]?[2-59]\d{1}[\s.-]?\d{3}[\s.-]?\d{3}$/;
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const motionOk = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

const orderModalEl = $("#orderModal");
const orderModal = new bootstrap.Modal(orderModalEl);
let draftLines = [];
let editingOrder = null;
/* Vrais dès que l'atelier corrige un montant à la main : on cesse alors
   de l'écraser avec le calcul automatique.                            */
let amountTouched = false;
let shipTouched = false;
let orderDirty = false;
let orderSaved = false;

const catalogue = () => catalogRows().filter((p) => p.active !== false);
const unitPrice = (p) => (p.promo ? promoPriceOf(p) : num(p.price));
const lineSum = (l) => Math.round(num(l.qty) * num(l.price) * 100) / 100;

/* Livraison suggérée : offerte au-delà du seuil, sinon forfait. */
const suggestShipping = (subtotal) => (subtotal >= FREE_SHIP_FROM || !subtotal ? 0 : SHIP_FEE);
/* Le stock n'interdit rien à l'atelier : il l'avertit seulement. */
const firstFreeSocle = () => (socleAvailability().find((s) => s.available) || SOCLES[0]).key;

function draftTotals() {
  const lines = Math.round(draftLines.reduce((a, l) => a + lineSum(l), 0) * 100) / 100;
  const typedAmount = $("#oAmount").value.trim();
  const subtotal = amountTouched && typedAmount !== "" ? Math.max(0, num(typedAmount)) : lines;

  const typedShip = $("#oShipping").value.trim();
  const shipping = shipTouched && typedShip !== "" ? Math.max(0, num(typedShip)) : suggestShipping(subtotal);

  return { lines, subtotal, shipping, total: Math.round((subtotal + shipping) * 100) / 100 };
}

const markDirty = () => { orderDirty = true; };

/* ---------------------------------------- catalogue à la touche --- */
function renderPicker() {
  const raw = $("#oFind").value.trim();
  const q = fold(raw);
  pickerSig = `${catalogueSig()}§${$("#oFind").value}`;
  const rows = catalogue().filter((p) => !q || fold(`${p.name} ${p.cat} ${p.id}`).includes(q));
  $("#oPicker").innerHTML = rows.length
    ? rows.map((p) => `
      <button type="button" class="pick" data-pick="${esc(p.id)}" role="listitem"
              aria-label="Ajouter ${esc(p.name)} · ${money(unitPrice(p))}">
        ${thumb(p)}
        <span class="pick-name">${esc(p.name)}</span>
        <span class="pick-price">${money(unitPrice(p))}${p.promo ? ' <i class="bi bi-tags-fill"></i>' : ""}</span>
        <b class="pick-qty" hidden></b>
      </button>`).join("")
    : `<div class="pick-empty"><i class="bi bi-search"></i> Rien ne correspond à « ${esc(raw)} ».
        <button type="button" class="link-btn" data-custom-from-search>L'ajouter hors catalogue</button></div>`;
  paintPickerBadges();
}

/* Les pastilles de quantité se mettent à jour sans redessiner les vignettes. */
function paintPickerBadges() {
  const inDraft = {};
  draftLines.forEach((l) => { if (l.id) inDraft[l.id] = (inDraft[l.id] || 0) + num(l.qty); });
  $$("#oPicker [data-pick]").forEach((b) => {
    const n = inDraft[b.dataset.pick] || 0;
    const tag = $(".pick-qty", b);
    b.classList.toggle("on", n > 0);
    tag.hidden = !n;
    tag.textContent = n;
  });
}

function addCatalogLine(id, from) {
  const p = catalogue().find((x) => x.id === id);
  if (!p) return;
  const price = unitPrice(p);
  const same = draftLines.find((l) => l.id === p.id && l.price === price && !l.design && !l.engrave);
  if (same) {
    same.qty = Math.min(99, num(same.qty) + 1);
    same.line = lineSum(same);
  } else {
    const socle = isLamp(p) ? firstFreeSocle() : "";
    draftLines.push({
      id: p.id, name: p.name, cat: p.cat || "", lamp: !!socle,
      socle, socleName: socle ? socleOf(socle).n : "", qty: 1, price, line: price
    });
  }
  markDirty();
  $("[data-oerr='items']").textContent = "";
  renderDraft({ flash: draftLines.indexOf(same || draftLines[draftLines.length - 1]) });
  if (from && motionOk()) {
    from.animate([{ transform: "scale(1)" }, { transform: "scale(.88)" }, { transform: "scale(1.07)" }, { transform: "none" }],
      { duration: 460, easing: "cubic-bezier(.34,1.56,.64,1)" });
  }
  if (navigator.vibrate) navigator.vibrate(10);
}

function addCustomLine(name = "") {
  const socle = firstFreeSocle();
  draftLines.push({ id: "", name, cat: "", lamp: true, socle, socleName: socleOf(socle).n, qty: 1, price: 0, line: 0, custom: true });
  markDirty();
  renderDraft({ flash: draftLines.length - 1 });
  /* Article libre : on écrit son nom tout de suite. */
  const i = draftLines.length - 1;
  setTimeout(() => $(`[data-line-${name ? "price" : "name"}="${i}"]`)?.focus(), 60);
}

$("#oFind").addEventListener("input", renderPicker);
$("#oPicker").addEventListener("click", (e) => {
  const b = e.target.closest("[data-pick]");
  if (b) { addCatalogLine(b.dataset.pick, b); return; }
  if (e.target.closest("[data-custom-from-search]")) {
    addCustomLine($("#oFind").value.trim());
    $("#oFind").value = "";
    renderPicker();
  }
});
$("#oCustom").addEventListener("click", () => addCustomLine());

/* ------------------------------------------------ lignes ---------- */
const socleDot = (key) => socleOf(key).finish.top[0];

function lineHtml(l, i) {
  const p = l.id ? catalogue().find((x) => x.id === l.id) : null;
  const art = p ? thumb(p) : `<div class="prod-art free"><i class="bi bi-pencil-square"></i></div>`;
  const chips = socleAvailability().map((s) => {
    const def = socleOf(s.key);
    const tip = `Socle ${def.n}${s.tracked ? ` · ${s.left} en stock` : ""}${s.available ? "" : " · rupture"}`;
    return `<button type="button" class="sc${l.socle === s.key ? " on" : ""}${s.available ? "" : " out"}"
              data-line-socle="${i}" data-socle="${esc(s.key)}" title="${esc(tip)}" aria-pressed="${l.socle === s.key}">
              <i style="--c:${socleDot(s.key)}"></i>${esc(def.n)}</button>`;
  }).join("") + `<button type="button" class="sc${l.socle ? "" : " on"}" data-line-socle="${i}" data-socle="" aria-pressed="${!l.socle}">Sans socle</button>`;
  return `
    <div class="o-line" data-line="${i}">
      ${art}
      <div class="o-line-main">
        <input class="o-line-name" type="text" value="${esc(l.name)}" data-line-name="${i}"
               aria-label="Nom de l'article" placeholder="Nom de l'article" enterkeyhint="done">
        <div class="sc-row" role="group" aria-label="Finition du socle">${chips}</div>
      </div>
      <div class="o-line-side">
        <div class="stepper">
          <button type="button" data-line-step="${i}" data-d="-1" aria-label="${l.qty > 1 ? "Un de moins" : "Retirer l'article"}">
            <i class="bi bi-${l.qty > 1 ? "dash" : "trash3"}"></i></button>
          <span>${l.qty}</span>
          <button type="button" data-line-step="${i}" data-d="1" aria-label="Un de plus"><i class="bi bi-plus"></i></button>
        </div>
        <label class="o-line-price">
          <input type="number" min="0" step="0.5" inputmode="decimal" value="${l.price || ""}" data-line-price="${i}"
                 aria-label="Prix unitaire (DT)" placeholder="Prix" enterkeyhint="done"><span>DT</span>
        </label>
        <strong class="o-line-total" data-line-total="${i}">${money(lineSum(l))}</strong>
      </div>
    </div>`;
}

function paintTotals() {
  const { lines, subtotal, shipping, total } = draftTotals();
  if (!amountTouched) $("#oAmount").value = lines || "";
  if (!shipTouched) $("#oShipping").value = "";
  $("#oShipping").placeholder = `Auto · ${shipping ? money(shipping) : "offerte"}`;

  const n = draftLines.reduce((a, l) => a + num(l.qty), 0);
  const deal = amountTouched && subtotal !== lines;
  const totalEl = $("#oTotal strong");
  if (totalEl.textContent !== money(total)) {
    totalEl.textContent = money(total);
    if (motionOk()) totalEl.animate([{ transform: "translateY(-6px) scale(1.08)", opacity: .5 }, { transform: "none", opacity: 1 }],
      { duration: 380, easing: "cubic-bezier(.34,1.56,.64,1)" });
  }
  $("#oTotalSub").textContent = n
    ? `${plural(n, "article")}${deal ? ` · remise ${money(Math.round((lines - subtotal) * 100) / 100)}` : ""} · livraison ${shipping ? money(shipping) : "offerte"}`
    : "Ajoutez un article";
  $("#oCount").textContent = n ? plural(n, "article") : "";
  $("#oShipHint").textContent = shipTouched
    ? "Montant saisi à la main · « Auto » pour revenir au calcul."
    : subtotal >= FREE_SHIP_FROM ? "Offerte : la commande dépasse 150 DT." : `Offerte dès 150 DT${subtotal ? ` (encore ${money(Math.round((FREE_SHIP_FROM - subtotal) * 100) / 100)})` : ""}, sinon 7 DT.`;

  const shipKey = !shipTouched ? "auto" : String(num($("#oShipping").value));
  $$("#oShipChips [data-ship]").forEach((b) => b.classList.toggle("on", b.dataset.ship === shipKey));
  paintSteps();
}

function renderDraft({ flash = -1 } = {}) {
  $("#oLines").innerHTML = draftLines.length
    ? draftLines.map(lineHtml).join("")
    : `<div class="o-empty"><i class="bi bi-hand-index-thumb"></i>Touchez un article du catalogue pour l'ajouter.</div>`;
  if (flash > -1 && motionOk()) $(`#oLines [data-line="${flash}"]`)?.classList.add("flash");
  paintPickerBadges();
  paintTotals();
}

function dropLine(i) {
  const row = $(`#oLines [data-line="${i}"]`);
  const done = () => { draftLines.splice(i, 1); markDirty(); renderDraft(); };
  if (!row || !motionOk()) { done(); return; }
  row.animate([
    { opacity: 1, transform: "none", maxHeight: `${row.offsetHeight}px` },
    { opacity: 0, transform: "translateX(-30px)", maxHeight: "0px", paddingTop: "0px", paddingBottom: "0px", marginTop: "0px" }
  ], { duration: 320, easing: "cubic-bezier(.22,1,.36,1)" }).onfinish = done;
}

$("#oLines").addEventListener("click", (e) => {
  const step = e.target.closest("[data-line-step]");
  if (step) {
    const i = +step.dataset.lineStep;
    const l = draftLines[i];
    if (!l) return;
    const qty = num(l.qty) + Number(step.dataset.d);
    if (qty < 1) { dropLine(i); return; }
    l.qty = Math.min(99, qty);
    l.line = lineSum(l);
    markDirty();
    renderDraft();
    return;
  }
  const sc = e.target.closest("[data-line-socle]");
  if (sc) {
    const l = draftLines[+sc.dataset.lineSocle];
    if (!l) return;
    l.socle = sc.dataset.socle;
    l.lamp = !!l.socle;
    l.socleName = l.socle ? socleOf(l.socle).n : "";
    markDirty();
    renderDraft();
  }
});

/* Nom et prix se corrigent sur place, sans redessiner (le clavier reste). */
$("#oLines").addEventListener("input", (e) => {
  const nameEl = e.target.closest("[data-line-name]");
  const priceEl = e.target.closest("[data-line-price]");
  const l = draftLines[+(nameEl?.dataset.lineName ?? priceEl?.dataset.linePrice)];
  if (!l) return;
  markDirty();
  if (nameEl) { l.name = nameEl.value; paintSteps(); return; }
  l.price = Math.max(0, num(priceEl.value));
  l.line = lineSum(l);
  const cell = $(`[data-line-total="${priceEl.dataset.linePrice}"]`);
  if (cell) cell.textContent = money(l.line);
  paintTotals();
});

/* Un nom du catalogue tapé à la main reprend la fiche (et son prix). */
$("#oLines").addEventListener("change", (e) => {
  const nameEl = e.target.closest("[data-line-name]");
  if (!nameEl) return;
  const l = draftLines[+nameEl.dataset.lineName];
  const hit = l && catalogue().find((p) => fold(p.name) === fold(nameEl.value.trim()));
  if (!hit || l.id === hit.id) return;
  l.id = hit.id; l.cat = hit.cat || ""; l.name = hit.name; delete l.custom;
  if (!(num(l.price) > 0)) { l.price = unitPrice(hit); l.line = lineSum(l); }
  if (!isLamp(hit)) { l.socle = ""; l.lamp = false; l.socleName = ""; }
  renderDraft();
});

/* ---------------------------------------------- statut ----------- */
function paintStatus() {
  const cur = $("#oStatus").value;
  $("#oStatusChips").innerHTML = ORDER_STATUS.map((s) => `
    <button type="button" role="radio" aria-checked="${s.key === cur}" tabindex="${s.key === cur ? 0 : -1}"
            class="st-chip ${s.tone}${s.key === cur ? " on" : ""}" data-status="${s.key}">
      <i class="bi ${s.icon}"></i>${esc(s.label)}</button>`).join("");
  $("#oDateHint").textContent = cur === "livree"
    ? "Vente déjà livrée : comptée dans le mois de cette date."
    : cur === "annulee"
      ? "Annulée : rangée dans les archives du mois de cette date."
      : "À suivre : elle apparaîtra dans « Commandes en cours ».";
}
function pickStatus(key, focus = false) {
  $("#oStatus").value = key;
  markDirty();
  paintStatus();
  if (focus) $(`#oStatusChips [data-status="${key}"]`)?.focus();
}
$("#oStatusChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-status]");
  if (b) pickStatus(b.dataset.status);
});
$("#oStatusChips").addEventListener("keydown", (e) => {
  if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
  e.preventDefault();
  const keys = ORDER_STATUS.map((s) => s.key);
  const i = keys.indexOf($("#oStatus").value);
  const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
  pickStatus(keys[(i + d + keys.length) % keys.length], true);
});

/* ------------------------------------- livraison et remise -------- */
$("#oShipping").addEventListener("input", () => { shipTouched = $("#oShipping").value.trim() !== ""; markDirty(); paintTotals(); });
$("#oShipChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-ship]");
  if (!b) return;
  shipTouched = b.dataset.ship !== "auto";
  $("#oShipping").value = shipTouched ? b.dataset.ship : "";
  markDirty();
  paintTotals();
});

const openDeal = (open) => {
  $("#oDealBox").hidden = !open;
  $("#oDealBtn").setAttribute("aria-expanded", String(open));
};
$("#oDealBtn").addEventListener("click", () => openDeal($("#oDealBox").hidden));
$("#oAmount").addEventListener("input", () => { amountTouched = true; markDirty(); paintTotals(); });
$("#oDealChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-deal]");
  if (!b) return;
  const { lines } = draftTotals();
  if (b.dataset.deal === "reset") { amountTouched = false; $("#oAmount").value = lines || ""; }
  else { amountTouched = true; $("#oAmount").value = Math.round(lines * (1 - Number(b.dataset.deal) / 100)); }
  markDirty();
  paintTotals();
});

/* ------------------------------------- progression des étapes ---- */
function sectionsOk() {
  return {
    oSecClient: $("#oName").value.trim().length >= 2 && PHONE_RE.test($("#oPhone").value.trim()) && $("#oAddr").value.trim().length >= 6,
    oSecItems: draftLines.length > 0 && draftLines.every((l) => l.name.trim().length >= 2 && num(l.price) > 0),
    oSecPay: draftTotals().total > 0
  };
}
function paintSteps() {
  const ok = sectionsOk();
  $$("#oSteps [data-jump]").forEach((b) => b.classList.toggle("done", !!ok[b.dataset.jump]));
  $("#orderSave").classList.toggle("ready", ok.oSecClient && ok.oSecItems);
}
$("#oSteps").addEventListener("click", (e) => {
  const b = e.target.closest("[data-jump]");
  if (b) $(`#${b.dataset.jump}`)?.scrollIntoView({ behavior: motionOk() ? "smooth" : "auto", block: "start" });
});

/* ------------------------------------------ coller un message ---- */
/* « Bonjour, Amine Ben Salah 22 345 678 12 rue de Carthage Tunis » :
   le téléphone se repère au chiffre près, le reste se répartit entre
   nom (court, sans chiffres) et adresse (rue, cité, gouvernorat…).  */
const GREETING = /^(bonjour|bonsoir|salut|salam|slm|cc|coucou|hello|hi|hey|merci|svp|stp|s'il vous plait|aslema|عسلامة|السلام عليكم|مرحبا|شكرا)\b[\s!,.]*$/i;
const ADDR_HINT = /\b(rue|avenue|av|bd|boulevard|cite|route|rte|residence|immeuble|imm|appartement|appt|etage|lotissement|impasse|place|km|cp|code postal|gouvernorat|delegation|zone|quartier|pres de|en face)\b|شارع|نهج|حي|عمارة|ولاية|قرب/i;
const GOV_HINT = /\b(tunis|ariana|ben arous|manouba|nabeul|zaghouan|bizerte|beja|jendouba|kef|siliana|sousse|monastir|mahdia|sfax|kairouan|kasserine|sidi bouzid|gabes|medenine|tataouine|gafsa|tozeur|kebili|marsa|hammamet|djerba|carthage|menzah|manar|ennasr|lac|bardo|mourouj|rades|ezzahra|soukra|raoued|msaken|kelibia|korba|zarzis|megrine|mornag|tebourba|sahline|ksar hellal|moknine|jemmal)\b/i;
const FIELD_LABEL = /^\s*(nom et pr[ée]nom|nom complet|nom|pr[ée]nom|full name|name|client|الاسم الكامل|الاسم|الإسم|t[ée]l[ée]phone|t[ée]l|phone|num[ée]ro|num|mobile|gsm|رقم الهاتف|الهاتف|رقم|adresse|address|adr|العنوان|livraison|ville|city)\s*[:：\-–=]\s*/i;
const CHATTY = /\b(je|j'|veux|voudrais|souhaite|commande|commander|svp|stp|merci|prix|combien|livraison possible|possible)\b/i;

function parseClientText(raw) {
  const out = { name: "", phone: "", addr: "" };
  let text = String(raw || "").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/\r/g, "");
  const m = text.match(/(?:\+|00)?(?:216[\s.\-]*)?([2-59]\d)[\s.\-]*(\d{3})[\s.\-]*(\d{3})(?!\d)/);
  if (m) { out.phone = `${m[1]} ${m[2]} ${m[3]}`; text = text.replace(m[0], "\n"); }

  let lines = text.split(/\n+/).map((l) => l.trim().replace(/^[-•*·]+\s*/, "")).filter(Boolean);
  if (lines.length === 1) lines = lines[0].split(/\s*[,;|]\s*|\s+[-–]\s+/).map((l) => l.trim()).filter(Boolean);

  const rest = [];
  lines.forEach((line) => {
    const lab = line.match(FIELD_LABEL);
    const value = (lab ? line.slice(lab[0].length) : line).trim().replace(/[.,;]+$/, "");
    if (!value || GREETING.test(value) || GREETING.test(fold(value))) return;
    const key = lab ? fold(lab[1]) : "";
    if (/^(nom|prenom|full name|name|client|الاسم|الإسم)/.test(key)) { if (!out.name) out.name = value; }
    else if (/^(adresse|address|adr|العنوان|livraison|ville|city)/.test(key)) out.addr = out.addr ? `${out.addr}, ${value}` : value;
    else if (/^(telephone|tel|phone|numero|num|mobile|gsm|رقم|الهاتف)/.test(key)) { /* déjà repéré */ }
    else rest.push(value);
  });

  const placeLike = (l) => ADDR_HINT.test(fold(l)) || GOV_HINT.test(fold(l));
  const nameLike = (l) => !/\d/.test(l) && !placeLike(l) && !CHATTY.test(fold(l)) && l.length >= 3 && l.length <= 40 && l.split(/\s+/).length <= 4;
  if (!out.name) {
    const i = rest.findIndex(nameLike);
    if (i > -1) out.name = rest.splice(i, 1)[0];
  }
  if (!out.addr && rest.length) {
    const places = rest.filter((l) => placeLike(l) || /\d/.test(l));
    /* Sans indice de lieu, une seule ligne courte et non bavarde passe
       pour l'adresse ; une phrase (« je veux la lampe… ») jamais.     */
    const lone = rest.length === 1 && rest[0].split(/\s+/).length <= 8 && !CHATTY.test(fold(rest[0])) ? rest : [];
    out.addr = (places.length ? places : lone).join(", ");
  }
  out.name = out.name.replace(/^(bonjour|bonsoir|salut|salam|cc|hello|je suis|moi c'est)[,!\s]+/i, "").trim();
  if (out.name && out.name === out.name.toLowerCase()) out.name = out.name.replace(/(^|[\s'-])(\p{L})/gu, (_, a, c) => a + c.toUpperCase());
  return out;
}

function applyParsed(found) {
  const filled = [];
  [["name", "#oName", "nom"], ["phone", "#oPhone", "téléphone"], ["addr", "#oAddr", "adresse"]].forEach(([k, sel, label]) => {
    if (!found[k]) return;
    $(sel).value = found[k];
    filled.push(label);
    flashField($(sel));
  });
  if (!filled.length) { toast("Aucun nom, téléphone ou adresse reconnu dans ce texte", "bi-question-circle"); return false; }
  markDirty();
  recogniseCustomer();
  paintSteps();
  toast(`Fiche remplie : ${filled.join(" · ")}`, "bi-stars");
  return true;
}
const flashField = (el) => { el.classList.remove("filled"); void el.offsetWidth; el.classList.add("filled"); };

$("#oPasteBtn").addEventListener("click", async () => {
  /* Presse-papiers lisible : on remplit tout de suite ; sinon, zone de collage. */
  try {
    const text = navigator.clipboard?.readText ? await navigator.clipboard.readText() : "";
    if (text && parseClientText(text).phone && applyParsed(parseClientText(text))) return;
  } catch { /* lecture refusée : collage manuel */ }
  $("#oPasteBox").hidden = false;
  $("#oPaste").focus();
});
$("#oPasteApply").addEventListener("click", () => {
  if (applyParsed(parseClientText($("#oPaste").value))) { $("#oPaste").value = ""; $("#oPasteBox").hidden = true; }
});
$("#oPasteCancel").addEventListener("click", () => { $("#oPasteBox").hidden = true; });

/* Coller un message entier dans le nom ou l'adresse le répartit aussi. */
["#oName", "#oAddr"].forEach((sel) => $(sel).addEventListener("paste", (e) => {
  const t = e.clipboardData?.getData("text") || "";
  if (!/\n/.test(t.trim()) || !parseClientText(t).phone) return;
  e.preventDefault();
  applyParsed(parseClientText(t));
}));

/* ------------------------------------------ clients connus ------- */
/* Les commandes déjà reçues forment le carnet d'adresses de l'atelier. */
const phoneKey = (p) => String(p || "").replace(/\D/g, "").slice(-8);
function customerBook() {
  const book = new Map();
  state.orders.forEach((o) => {
    if (editingOrder && o._id === editingOrder._id) return;
    const c = o.customer || {};
    const key = phoneKey(c.phone);
    if (key.length < 8) return;
    const at = String(o.createdAt || "");
    const cur = book.get(key);
    if (!cur) {
      book.set(key, { name: c.name || "", phone: c.phone || "", addr: c.addr || "", count: 1, last: at, spent: isDelivered(o) ? num(o.total) : 0 });
      return;
    }
    cur.count++;
    if (isDelivered(o)) cur.spent += num(o.total);
    if (at > cur.last) Object.assign(cur, { last: at, name: c.name || cur.name, addr: c.addr || cur.addr, phone: c.phone || cur.phone });
  });
  return [...book.values()].sort((a, b) => b.last.localeCompare(a.last));
}

function recogniseCustomer() {
  const key = phoneKey($("#oPhone").value);
  const box = $("#oKnownBox");
  const hit = key.length === 8 ? customerBook().find((c) => phoneKey(c.phone) === key) : null;
  box.hidden = !hit;
  if (!hit) return;
  const auto = [];
  if (!$("#oName").value.trim() && hit.name) { $("#oName").value = hit.name; flashField($("#oName")); auto.push("nom"); }
  if (!$("#oAddr").value.trim() && hit.addr) { $("#oAddr").value = hit.addr; flashField($("#oAddr")); auto.push("adresse"); }
  const otherAddr = hit.addr && fold(hit.addr) !== fold($("#oAddr").value.trim());
  $("#oKnown").innerHTML = `
    <i class="bi bi-person-check-fill"></i>
    <div class="min-w-0">
      <b>Client fidèle · ${plural(hit.count, "commande")}</b>
      <small>Dernière ${ago(hit.last)}${hit.spent ? ` · ${money(Math.round(hit.spent))} encaissés` : ""}${auto.length ? ` · ${auto.join(" et ")} repris automatiquement` : ""}</small>
    </div>
    ${otherAddr ? `<button type="button" class="link-btn ms-auto" data-known-addr>Reprendre son adresse</button>` : ""}`;
  $("#oKnown").dataset.addr = hit.addr;
  paintSteps();
}

function paintSuggest() {
  const q = fold($("#oName").value.trim());
  const box = $("#oSuggest");
  const hits = q.length >= 2 ? customerBook().filter((c) => fold(c.name).includes(q)).slice(0, 4) : [];
  box.hidden = !hits.length;
  box.innerHTML = hits.map((c, i) => `
    <button type="button" class="sg" role="option" data-sg="${i}" data-phone="${esc(c.phone)}" data-name="${esc(c.name)}" data-addr="${esc(c.addr)}">
      <i class="bi bi-person"></i><span class="min-w-0"><b>${esc(c.name)}</b><small>${esc(c.phone)} · ${plural(c.count, "commande")}</small></span>
    </button>`).join("");
}

$("#oName").addEventListener("input", () => { markDirty(); paintSuggest(); paintSteps(); });
$("#oName").addEventListener("blur", () => setTimeout(() => { $("#oSuggest").hidden = true; }, 160));
$("#oName").addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#oSuggest").hidden) { e.stopPropagation(); $("#oSuggest").hidden = true; } });
$("#oSuggest").addEventListener("mousedown", (e) => e.preventDefault());
$("#oSuggest").addEventListener("click", (e) => {
  const b = e.target.closest("[data-sg]");
  if (!b) return;
  $("#oName").value = b.dataset.name;
  $("#oPhone").value = b.dataset.phone;
  if (!$("#oAddr").value.trim()) $("#oAddr").value = b.dataset.addr;
  [$("#oName"), $("#oPhone"), $("#oAddr")].forEach(flashField);
  $("#oSuggest").hidden = true;
  markDirty();
  recogniseCustomer();
});
$("#oPhone").addEventListener("input", () => { markDirty(); recogniseCustomer(); paintSteps(); });
$("#oAddr").addEventListener("input", () => { markDirty(); paintSteps(); });
$("#oKnown").addEventListener("click", (e) => {
  if (!e.target.closest("[data-known-addr]")) return;
  $("#oAddr").value = $("#oKnown").dataset.addr || "";
  flashField($("#oAddr"));
  markDirty();
  recogniseCustomer();
});
$("#oDate").addEventListener("input", markDirty);

/* Entrée : champ suivant (jamais d'envoi accidentel au milieu de la fiche). */
$("#orderForm").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
  const t = e.target;
  if (t.id === "oFind") {
    e.preventDefault();
    const first = $("#oPicker [data-pick]");
    if (first) { addCatalogLine(first.dataset.pick, first); t.select(); }
    return;
  }
  if (t.tagName === "TEXTAREA" || t.tagName === "BUTTON") return;
  e.preventDefault();
  if (t.id === "oName") $("#oPhone").focus();
  else if (t.id === "oPhone") $("#oAddr").focus();
  else t.blur();
});

/* ----------------------------------------- brouillon ------------- */
/* Une saisie interrompue (appel, fermeture par erreur…) n'est jamais
   perdue : la prochaine « Nouvelle commande » la reprend.          */
function snapshotDraft() {
  return {
    name: $("#oName").value, phone: $("#oPhone").value, addr: $("#oAddr").value,
    lines: draftLines, status: $("#oStatus").value, date: $("#oDate").value,
    amount: $("#oAmount").value, shipping: $("#oShipping").value, amountTouched, shipTouched, at: Date.now()
  };
}
const hasContent = (d) => !!d && !!(d.name?.trim() || d.phone?.trim() || d.addr?.trim() || d.lines?.length);
function readDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(ORDER_DRAFT_KEY));
    return hasContent(d) && Date.now() - num(d.at) < 7 * DAY_MS ? d : null;
  } catch { return null; }
}
const clearDraft = () => localStorage.removeItem(ORDER_DRAFT_KEY);

orderModalEl.addEventListener("hide.bs.modal", (e) => {
  if (orderSaved || !orderDirty) return;
  if (!editingOrder) {
    const d = snapshotDraft();
    if (hasContent(d)) {
      localStorage.setItem(ORDER_DRAFT_KEY, JSON.stringify(d));
      toast("Brouillon conservé : il vous attend à la prochaine saisie", "bi-cloud-arrow-down");
    }
    return;
  }
  if (!confirm("Quitter sans enregistrer les modifications de cette commande ?")) e.preventDefault();
});
orderModalEl.addEventListener("shown.bs.modal", () => {
  if (matchMedia("(hover: hover)").matches && !editingOrder && !$("#oName").value) $("#oName").focus();
});

$("#oDraftClear").addEventListener("click", () => {
  clearDraft();
  orderDirty = false;
  openOrderForm(null, { fresh: true });
});

/* ------------------------------------------- ouverture ----------- */
/* Libellé court sur téléphone : le total garde toute la place. */
const saveLabel = (edit) =>
  `<i class="bi bi-check2"></i> <span>Enregistrer<span class="d-none d-sm-inline">${edit ? " les modifications" : " la commande"}</span></span>`;

function openOrderForm(o, { fresh = false } = {}) {
  editingOrder = o || null;
  orderSaved = false;
  orderDirty = false;
  draftLines = itemsOf(o || {}).map((i) => {
    const lamp = hasSocle(i);
    return {
      id: i.id || "", name: i.name || "Article", cat: i.cat || "", lamp,
      socle: lamp ? socleOf(i.socle).key : "", socleName: lamp ? socleName(i.socle) : "",
      qty: num(i.qty) || 1, price: num(i.price),
      line: num(i.line) || num(i.price) * (num(i.qty) || 1),
      /* Le travail demandé par le client survit à une correction. */
      ...(i.engrave && { engrave: i.engrave }),
      ...(i.design && { design: i.design })
    };
  });

  $("#orderForm").reset();
  $("#oStatus").innerHTML = ORDER_STATUS.map((s) => `<option value="${s.key}">${esc(s.label)}</option>`).join("");
  $$("[data-oerr]").forEach((s) => (s.textContent = ""));
  $$("#orderForm .field-bt").forEach((f) => f.classList.remove("is-bad", "filled"));
  ["#oPasteBox", "#oKnownBox", "#oSuggest", "#oDraftNote"].forEach((s) => { $(s).hidden = true; });
  $("#oFind").value = "";

  $("#orderModalTitle").textContent = o ? `Modifier · ${o.ref || "commande"}` : "Nouvelle commande";
  $("#orderSave").innerHTML = saveLabel(!!o);
  $("#orderSave").classList.remove("saved");

  $("#oName").value  = o?.customer?.name || "";
  $("#oPhone").value = o?.customer?.phone || "";
  $("#oAddr").value  = o?.customer?.addr || "";
  $("#oDate").value  = isoDay(o?.createdAt || new Date());
  const remembered = localStorage.getItem(LAST_STATUS_KEY);
  $("#oStatus").value = o?.status || (ORDER_STATUS.some((s) => s.key === remembered) ? remembered : "livree");

  /* Sur une commande existante, les montants déjà enregistrés font foi. */
  const lines = draftLines.reduce((a, l) => a + l.line, 0);
  const booked = o ? (num(o.subtotal) || num(o.total) - num(o.shipping)) : 0;
  amountTouched = !!o && Math.round(booked) !== Math.round(lines);
  shipTouched = !!o && num(o.shipping) !== suggestShipping(booked);
  $("#oAmount").value = o ? booked : "";
  $("#oShipping").value = shipTouched ? num(o.shipping) : "";

  /* Brouillon d'une saisie interrompue : on le reprend tel quel. */
  const draft = !o && !fresh ? readDraft() : null;
  if (draft) {
    $("#oName").value = draft.name || "";
    $("#oPhone").value = draft.phone || "";
    $("#oAddr").value = draft.addr || "";
    draftLines = Array.isArray(draft.lines) ? draft.lines.filter((l) => l && typeof l.name === "string") : [];
    if (ORDER_STATUS.some((s) => s.key === draft.status)) $("#oStatus").value = draft.status;
    if (draft.date) $("#oDate").value = draft.date;
    amountTouched = !!draft.amountTouched;
    shipTouched = !!draft.shipTouched;
    $("#oAmount").value = draft.amount || "";
    $("#oShipping").value = draft.shipping || "";
    $("#oDraftNote").hidden = false;
    orderDirty = true;
  }
  if (!o && !draft) clearDraft();

  openDeal(amountTouched);
  paintStatus();
  renderPicker();
  renderDraft();
  recogniseCustomer();
  orderModal.show();
}

$("#newOrder").addEventListener("click", () => openOrderForm(null));

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-edit-order]");
  if (!b) return;
  const found = findOrder(b.dataset.editOrder);
  if (found) openOrderForm(found);
});

/* ---------------------------------------------- envoi ------------ */
$("#orderForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $$("[data-oerr]").forEach((s) => (s.textContent = ""));
  $$("#orderForm .field-bt").forEach((f) => f.classList.remove("is-bad"));

  const name = $("#oName").value.trim();
  const phone = $("#oPhone").value.trim();
  const addr = $("#oAddr").value.trim();
  let firstBad = null;
  const fail = (k, msg, field) => {
    $(`[data-oerr="${k}"]`).textContent = msg;
    field?.classList.add("is-bad");
    firstBad ||= field || $(`[data-oerr="${k}"]`);
  };

  if (name.length < 2) fail("name", "Indiquez le nom du client.", $("#oName"));
  if (!PHONE_RE.test(phone)) fail("phone", "Numéro tunisien à 8 chiffres — ex. 22 345 678.", $("#oPhone"));
  if (addr.length < 6) fail("addr", "Adresse trop courte : rue, ville ou gouvernorat.", $("#oAddr"));
  if (!draftLines.length) fail("items", "Touchez au moins un article du catalogue.");
  else {
    const i = draftLines.findIndex((l) => l.name.trim().length < 2 || !(num(l.price) > 0));
    if (i > -1) {
      const l = draftLines[i];
      fail("items", l.name.trim().length < 2 ? "Donnez un nom à l'article hors catalogue." : `Indiquez le prix de « ${l.name.trim()} ».`,
        $(`[data-line-${l.name.trim().length < 2 ? "name" : "price"}="${i}"]`));
    }
  }

  const { subtotal, shipping, total } = draftTotals();
  if (!(subtotal > 0) && draftLines.length) fail("amount", "Le prix des articles doit être supérieur à 0.", $("#oAmount"));
  if (firstBad) {
    if ($("#oDealBox").contains(firstBad)) openDeal(true);
    firstBad.scrollIntoView({ behavior: motionOk() ? "smooth" : "auto", block: "center" });
    if (motionOk()) firstBad.closest(".f-sec")?.animate(
      [{ transform: "none" }, { transform: "translateX(-7px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-3px)" }, { transform: "none" }],
      { duration: 420, easing: "ease-in-out" });
    if (firstBad.matches?.("input, textarea")) setTimeout(() => firstBad.focus({ preventScroll: true }), 250);
    return;
  }

  const typed = $("#oDate").value;
  const today = isoDay(new Date());
  const prev = editingOrder;
  const status = $("#oStatus").value;
  const dateChanged = !!prev && typed !== isoDay(prev.createdAt);
  /* Saisie du jour : l'heure réelle ; autre jour : midi (évite tout
     glissement de date entre fuseaux). */
  const day = !typed || typed === today ? new Date() : new Date(`${typed}T12:00:00`);
  const dayIso = day.toISOString();
  const stamp = `${String(day.getFullYear()).slice(2)}${String(day.getMonth() + 1).padStart(2, "0")}${String(day.getDate()).padStart(2, "0")}`;

  /* Horodatages du cycle de vie : la date saisie fixe le mois comptable
     d'une vente déjà livrée ; un simple changement de statut prend la
     date du jour ; sinon on garde l'historique existant.             */
  let stamps = {};
  if (!prev) stamps = lifecycle(null, status, dayIso);
  else if (dateChanged) stamps = lifecycle(null, status, dayIso);
  else if (prev.status !== status) stamps = lifecycle(prev, status, new Date().toISOString());

  const btn = $("#orderSave");
  btn.disabled = true;
  btn.innerHTML = `<i class="bi bi-arrow-repeat spin"></i> <span>Enregistrement…</span>`;
  try {
    const record = {
      createdAt: !prev || dateChanged ? dayIso : prev.createdAt,
      status,
      ...stamps,
      customer: { name, phone, addr },
      items: draftLines.map(({ custom, ...l }) => ({ ...l, name: l.name.trim(), line: lineSum(l) })),
      subtotal, shipping, total,
      payment: "livraison"
    };
    const closedIn = FINISHED_STATUS.includes(status)
      ? (record.closedMonth || closedMonthOf({ ...prev, ...record }))
      : "";
    const where = closedIn ? ` · archivée dans ${monthLabel(closedIn)}` : "";
    if (prev) {
      await patchDoc(COL.orders, prev._id, record);
      if (prev.status !== status) shareStatus(prev, status, stamps.statusAt);
      Object.assign(prev, record);
      toast(`Commande mise à jour${where}`, closedIn ? "bi-archive" : "bi-check2-circle");
      renderAll();
    } else {
      await addOrder({ ...record, ref: `BT-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`, source: "atelier" });
      localStorage.setItem(LAST_STATUS_KEY, status);
      clearDraft();
      toast(`Commande de ${name} enregistrée · ${money(total)}${where}`, closedIn ? "bi-archive" : "bi-bag-check");
    }
    orderSaved = true;
    btn.classList.add("saved");
    btn.innerHTML = `<i class="bi bi-check2-circle"></i> <span>Enregistrée</span>`;
    setTimeout(() => orderModal.hide(), motionOk() ? 520 : 0);
  } catch (err) {
    $("[data-oerr='items']").textContent = "Enregistrement refusé : " + (err?.message || "erreur");
    btn.innerHTML = saveLabel(!!prev);
  } finally {
    btn.disabled = false;
  }
});

/* ============================ 06 · DEVIS ============================= */
function filteredQuotes() {
  const q = $("#quoteSearch").value.trim().toLowerCase();
  const st = $("#quoteFilter").value;
  return state.quotes.filter((r) => {
    if (st && r.status !== st) return false;
    if (!q) return true;
    return [r.ref, r.name, r.email, r.phone, r.need, r.addr].join(" ").toLowerCase().includes(q);
  });
}

function renderQuotes() {
  const rows = filteredQuotes();
  $("#quotesBody").innerHTML = rows.length
    ? rows.map((r) => `
      <tr>
        <td class="ref" data-label="Référence">${esc(r.ref || "—")}</td>
        <td class="muted" data-label="Date">${fmtDate(r.createdAt)}</td>
        <td data-label="Nom">${esc(r.name || "—")}</td>
        <td data-label="Contact">
          <div style="font-size:.78rem"><a href="mailto:${esc(r.email || "")}">${esc(r.email || "—")}</a></div>
          <div class="muted" style="font-size:.74rem">${esc(r.phone || "")}</div>
        </td>
        <td data-label="Statut">${statusSelect(QUOTE_STATUS, r.status, `data-quote-status="${esc(r._id)}"`)}</td>
        <td class="acts">
          <button class="icon-btn" type="button" data-open-quote="${esc(r._id)}" aria-label="Détails"
                  style="width:32px;height:32px;flex:0 0 32px">
            <i class="bi bi-chevron-${state.openQuote === r._id ? "up" : "down"}"></i>
          </button>
        </td>
      </tr>
      ${state.openQuote === r._id ? `
      <tr class="detail-row"><td colspan="6">
        <div class="detail-grid">
          <div><h4>Reçue le</h4><p class="muted">${fmtDateTime(r.createdAt)}</p></div>
          <div><h4>Adresse</h4><p>${esc(r.addr || "—")}</p></div>
          <div style="grid-column:1/-1"><h4>Besoin exprimé</h4><p>${esc(r.need || "—")}</p></div>
          <div style="grid-column:1/-1" class="d-flex gap-2 flex-wrap">
            <a class="btn-bt btn-sm-bt text-decoration-none"
               href="mailto:${esc(r.email || "")}?subject=${encodeURIComponent(`Votre devis ${r.ref || ""} — BE_TEECH`)}">
              <i class="bi bi-envelope"></i> Répondre par e-mail
            </a>
            <button class="btn-bt btn-danger-soft btn-sm-bt" type="button" data-del-quote="${esc(r._id)}">
              <i class="bi bi-trash3"></i> Supprimer
            </button>
          </div>
        </div>
      </td></tr>` : ""}`).join("")
    : emptyRow(6, "bi-chat-square", "Aucune demande ne correspond à ce filtre.");
}

$("#quoteSearch").addEventListener("input", renderQuotes);
$("#quoteFilter").addEventListener("change", renderQuotes);

$("#quotesBody").addEventListener("click", (e) => {
  const open = e.target.closest("[data-open-quote]");
  if (open) {
    state.openQuote = state.openQuote === open.dataset.openQuote ? null : open.dataset.openQuote;
    renderQuotes();
  }
});

document.addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-quote-status]");
  if (!sel) return;
  const id = sel.dataset.quoteStatus;
  sel.disabled = true;
  try {
    await setStatus(COL.quotes, id, sel.value);
    const q = state.quotes.find((x) => x._id === id);
    if (q) q.status = sel.value;
    toast("Statut du devis mis à jour", "bi-check2-circle");
    renderAll();
  } catch (err) {
    toast("Mise à jour refusée : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  } finally {
    sel.disabled = false;
  }
});

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-del-quote]");
  if (!btn) return;
  if (!confirm("Supprimer définitivement cette demande de devis ?")) return;
  try {
    await removeDoc(COL.quotes, btn.dataset.delQuote);
    state.quotes = state.quotes.filter((x) => x._id !== btn.dataset.delQuote);
    state.openQuote = null;
    toast("Demande supprimée", "bi-trash3");
    renderAll();
  } catch (err) {
    toast("Suppression impossible : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  }
});

/* =========================== 07 · PRODUITS =========================== */
const prodModalEl = $("#prodModal");
const prodModal = new bootstrap.Modal(prodModalEl);
let editingId = null;
/* Photos de la fiche en cours d'édition : { id, src, missing }.
   · id absent : photo choisie mais pas encore enregistrée ;
   · src null   : photo enregistrée, en cours de chargement.
   Rien n'est écrit dans la base avant « Enregistrer », et les photos
   retirées ne sont effacées qu'après : « Annuler » ne casse rien.   */
let draftShots = [];
let dropShots = [];
let editingCover = { id: null, data: "" };
let encoding = false;
let shotSession = 0;
const MAX_SHOTS = 12;

const forget = (ids) => removeProductImages(ids).catch(() => { /* orphelin, invisible en boutique */ });

prodModalEl.addEventListener("hidden.bs.modal", () => {
  shotSession++;
  draftShots = [];
  dropShots = [];
});

$("#pShape").innerHTML = Object.keys(SHAPES)
  .map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join("");

/* ------------------------------------- fiche guidée : aides ------ */
const SHAPE_LABEL = {
  heart: "Cœur", rose: "Rose", couple: "Couple", story: "Notre histoire", gamepad: "Manette", headset: "Casque",
  sakura: "Sakura", torii: "Torii", tree: "Arbre", name: "Prénom", ayat: "Croissant", mosque: "Mosquée",
  rings: "Alliances", tunisia: "Tunisie", clock: "Horloge", orbit: "Planète", summit: "Sommets",
  sprout: "Feuillage", home: "Maison", jewel: "Diamant", melody: "Mélodie", star: "Étoile", wave: "Horizon"
};
const BADGE_IDEAS = ["Best-seller", "Nouveau", "Coup de cœur", "Édition limitée", "Exclusif"];
const roomFor = (cat) => ROOMS.find((r) => r.key === cat) || ROOMS[0];
let prodDirty = false;
let prodSaved = false;
let blurbIdea = 0;
let previewArtKey = "";

/* La recherche ne modifie pas la fiche. Une valeur vide suit l'univers,
   même s'il change d'icône après la publication du produit. */
function iconPicker(grid, autoLabel, onPick) {
  const box = grid.closest("details");
  const summary = $("summary", box);
  summary.insertAdjacentHTML("beforeend", '<span class="ico-selected" aria-live="polite"></span>');
  grid.insertAdjacentHTML("beforebegin", `
    <div class="ico-tools">
      <div class="search-bt"><i class="bi bi-search"></i>
        <input type="search" autocomplete="off" placeholder="Filtrer…" aria-label="Rechercher une icône" aria-controls="${grid.id}">
      </div>
      <button type="button" class="mini-chip" data-auto><i class="bi bi-arrow-counterclockwise"></i> ${autoLabel}</button>
    </div>
    <small class="ico-info muted"></small>`);
  const search = $("input", box);
  const auto = $("[data-auto]", box);
  grid.innerHTML = ITEM_ICONS.map((i) => `
    <button type="button" class="ico-opt" data-icon="${i.key}" aria-pressed="false" title="${esc(i.n)}">
      <i class="bi bi-${i.key}" aria-hidden="true"></i><span>${esc(i.n)}</span>
    </button>`).join("");
  grid.insertAdjacentHTML("afterend", '<small class="ico-empty muted" role="status"></small>');
  const buttons = $$(".ico-opt", grid);
  let key = "", fallback = "", changed = false;

  function paint() {
    const icon = itemIconOf(key || fallback);
    $(".ico-selected", box).innerHTML = `<i class="bi bi-${icon.key}"></i>${key ? esc(icon.n) : autoLabel}`;
    auto.classList.toggle("on", !key);
    auto.setAttribute("aria-pressed", String(!key));
    const query = fold(search.value.trim());
    let first, selected;
    buttons.forEach((b, i) => {
      const item = ITEM_ICONS[i];
      const on = item.key === key;
      b.hidden = !fold(`${item.n} ${item.key}`).includes(query);
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
      b.tabIndex = -1;
      if (!b.hidden) {
        first ||= b;
        if (on) selected = b;
      }
    });
    if (first) (selected || first).tabIndex = 0;
    $(".ico-empty", box).textContent = first ? "" : "Aucune icône trouvée. Essayez un autre mot.";
  }

  function choose(next) {
    if (key === next) return;
    key = next;
    changed = true;
    paint();
    onPick();
  }
  auto.addEventListener("click", () => choose(""));
  grid.addEventListener("click", (e) => {
    const b = e.target.closest("[data-icon]");
    if (b) choose(b.dataset.icon);
  });
  search.addEventListener("input", (e) => { e.stopPropagation(); paint(); grid.scrollTop = 0; });
  search.addEventListener("change", (e) => e.stopPropagation());
  search.addEventListener("keydown", (e) => {
    if (!["Enter", "ArrowDown"].includes(e.key) || e.isComposing) return;
    e.preventDefault();
    $(".ico-opt:not([hidden])", grid)?.focus();
  });
  grid.addEventListener("keydown", (e) => {
    const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (!step) return;
    e.preventDefault();
    const visible = buttons.filter((b) => !b.hidden);
    const i = visible.indexOf(e.target);
    visible[Math.min(visible.length - 1, Math.max(0, i + step))]?.focus();
  });
  return {
    get value() { return key; },
    get changed() { return changed; },
    reset(value) {
      key = iconKey(value);
      changed = false;
      search.value = "";
      grid.scrollTop = 0;
    },
    sync(defaultIcon, lamp) {
      fallback = defaultIcon;
      box.open = !lamp;
      $(".ico-info", box).textContent = lamp
        ? "Emblème de la boutique. Le motif gravé reste inchangé."
        : "Sans socle : cette icône remplace la photo si elle manque.";
      paint();
    }
  };
}

const productIcons = iconPicker($("#pIcons"), "Univers", () => { prodDirty = true; paintProdForm(); });

/* Référence suivante : bt-16 après bt-15, sans jamais réutiliser un numéro. */
function nextRef() {
  const nums = catalogRows().map((p) => /^bt-(\d+)$/.exec(String(p.id))?.[1]).filter(Boolean).map(Number);
  return `bt-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, "0")}`;
}

/* Prix habituel d'un univers : la médiane des fiches existantes. */
function usualPrice(cat) {
  const prices = catalogRows().filter((p) => p.cat === cat && p.id !== editingId && num(p.price) > 0)
    .map((p) => num(p.price)).sort((a, b) => a - b);
  return prices.length ? prices[Math.floor(prices.length / 2)] : 0;
}

function renderShapes() {
  const room = roomFor($("#pCat").value);
  const cur = $("#pShape").value;
  $("#pShapes").innerHTML = Object.keys(SHAPES).map((k) => `
    <button type="button" class="shape-pick${k === cur ? " on" : ""}" role="radio" aria-checked="${k === cur}"
            tabindex="${k === cur ? 0 : -1}" data-shape="${esc(k)}" title="${esc(SHAPE_LABEL[k] || k)}">
      <svg viewBox="100 60 200 240" style="--line:${room.line};--solid:${room.solid}" aria-hidden="true">${SHAPES[k]}</svg>
      <span>${esc(SHAPE_LABEL[k] || k)}</span>
    </button>`).join("");
}

function pickShape(k, focus = false) {
  if (!SHAPES[k]) return;
  $("#pShape").value = k;
  prodDirty = true;
  renderShapes();
  paintProdForm();
  if (focus) $(`#pShapes [data-shape="${k}"]`)?.focus();
}
$("#pShapes").addEventListener("click", (e) => {
  const b = e.target.closest("[data-shape]");
  if (b) pickShape(b.dataset.shape);
});
$("#pShapes").addEventListener("keydown", (e) => {
  if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
  e.preventDefault();
  const keys = Object.keys(SHAPES);
  const i = keys.indexOf($("#pShape").value);
  pickShape(keys[(i + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + keys.length) % keys.length], true);
});

function paintStars() {
  const v = clampInt($("#pRating").value || 5, 1, 5);
  $("#pStars").innerHTML = [1, 2, 3, 4, 5].map((n) => `
    <button type="button" role="radio" aria-checked="${n === v}" aria-label="${n} sur 5" data-star="${n}" class="${n <= v ? "on" : ""}">
      <i class="bi bi-star${n <= v ? "-fill" : ""}"></i></button>`).join("") + `<span class="stars-val">${v}/5</span>`;
}
$("#pStars").addEventListener("click", (e) => {
  const b = e.target.closest("[data-star]");
  if (!b) return;
  $("#pRating").value = b.dataset.star;
  prodDirty = true;
  paintStars();
  if (motionOk()) $$("#pStars [data-star]").forEach((s, i) => { if (i < +b.dataset.star) s.animate([{ transform: "scale(.6)" }, { transform: "scale(1.25)" }, { transform: "none" }], { duration: 380, delay: i * 45, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "backwards" }); });
});

function paintBadges() {
  const cur = fold($("#pBadge").value.trim());
  $("#pBadgeChips").innerHTML = BADGE_IDEAS.map((b) =>
    `<button type="button" class="mini-chip${fold(b) === cur ? " on" : ""}" data-badge="${esc(b)}" aria-pressed="${fold(b) === cur}">${esc(b)}</button>`).join("");
}
$("#pBadgeChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-badge]");
  if (!b) return;
  $("#pBadge").value = fold($("#pBadge").value.trim()) === fold(b.dataset.badge) ? "" : b.dataset.badge;
  prodDirty = true;
  paintProdForm();
});

/* Gras / italique : la syntaxe que la boutique sait afficher. */
$(".txt-tools").addEventListener("click", (e) => {
  const b = e.target.closest("[data-fmt]");
  if (!b) return;
  const ta = $("#pBlurb"), mark = b.dataset.fmt;
  const a = ta.selectionStart, z = ta.selectionEnd;
  const inner = ta.value.slice(a, z) || "texte";
  ta.setRangeText(`${mark}${inner}${mark}`, a, z, "end");
  ta.focus();
  ta.setSelectionRange(a + mark.length, a + mark.length + inner.length);
  ta.dispatchEvent(new Event("input", { bubbles: true }));
});

/* Une première description prête à publier, à partir du nom et de l'univers. */
function blurbIdeas(name, cat, lamp) {
  const n = name || "Cette pièce";
  if (!lamp) return [
    `🎁 **${n}** — une création de l'univers ${cat}, fabriquée à la main dans notre atelier en Tunisie.\nPersonnalisable sur demande : un prénom, une date ou le message de votre choix.\n🚚 Livraison 24/48 h partout en Tunisie · paiement à la livraison.`,
    `✨ **${n}**, le détail qui fait plaisir.\nChaque pièce est préparée à la main et peut être personnalisée gratuitement.\n🇹🇳 Fait main en Tunisie · livraison rapide · paiement à la livraison.`
  ];
  return [
    `💡 **${n}** — une lampe 3D gravée au laser dans le plexiglass, pensée pour l'univers ${cat}.\nAllumée, la gravure prend vie en 7 couleurs LED, d'une simple touche sur le socle.\n🎁 Gravure offerte : un prénom, une date ou un message rien que pour vous.\n🇹🇳 Fabriquée à la main en Tunisie · livraison 24/48 h · paiement à la livraison.`,
    `✨ **${n}** : la lumière qui raconte votre histoire.\nGravure laser précise, socle tactile et 7 ambiances LED pour chaque moment.\n🎁 Le cadeau parfait : nous personnalisons la gravure gratuitement.\n🚚 Livraison partout en Tunisie · paiement à la livraison.`,
    `🌙 **${n}** — idéale en veilleuse, en déco ou en cadeau.\nUne gravure 3D fine qui s'illumine en 7 couleurs, alimentée par USB.\n*Ajoutez un prénom ou une date :* c'est offert.\n🇹🇳 Fait main dans notre atelier tunisien.`
  ];
}
$("#pSuggest").addEventListener("click", () => {
  const ta = $("#pBlurb");
  if (ta.value.trim() && !confirm("Remplacer la description actuelle par une suggestion ?")) return;
  const ideas = blurbIdeas($("#pName").value.trim(), $("#pCat").value, isLamp({ cat: $("#pCat").value }));
  ta.value = ideas[blurbIdea++ % ideas.length];
  $("#pSuggest").innerHTML = `<i class="bi bi-magic"></i> Autre suggestion`;
  flashField(ta);
  ta.dispatchEvent(new Event("input", { bubbles: true }));
});

/* Prix affiché en boutique : promo, prix barré, ou prix simple. */
function draftPricing() {
  const price = num($("#pPrice").value);
  const promo = $("#pPromo").checked;
  const promoPrice = num($("#pPromoPrice").value);
  const live = promo ? (promoPrice > 0 ? promoPrice : Math.round(price * 0.8)) : price;
  const strike = promo ? price : num($("#pOld").value);
  const off = strike > live && live > 0 ? Math.round((1 - live / strike) * 100) : 0;
  return { price, live, strike: strike > live ? strike : 0, off, promo };
}

function paintPreview() {
  const cat = $("#pCat").value;
  const lamp = isLamp({ cat });
  const icon = productIcons.value || roomIcon(cat);
  const cover = draftShots.find((s) => s.src)?.src || (!editingCover.id && editingCover.data) || "";
  const artKey = `${cat}|${lamp}|${icon}|${$("#pShape").value}|${cover.length}:${cover.slice(-24)}`;
  if (artKey !== previewArtKey) {
    previewArtKey = artKey;
    const room = roomFor(cat);
    const skin = { from: room.g[0], to: room.g[1], light: room.solid, line: room.line, still: true };
    $("#pPreview").dataset.art = "1";
    $("#pPreview").innerHTML = `
      <div class="pv-art">${cover ? `<img src="${esc(cover)}" alt="">`
        : lamp ? lampSvg({ shape: SHAPES[$("#pShape").value] ? $("#pShape").value : room.shape, ...skin }) : itemSvg({ icon, ...skin })}</div>
      <div class="pv-body"></div><span class="pv-tag">Aperçu boutique</span>`;
  }
  const { live, strike, off, promo } = draftPricing();
  const badge = promo ? ($("#pPromoLabel").value.trim() || (off ? `−${off}%` : "Promo")) : $("#pBadge").value.trim();
  $(".pv-body", $("#pPreview")).innerHTML = `
    <span class="pv-cat"><i class="bi bi-${icon}"></i> ${esc(cat)}${badge ? ` · <b class="pv-badge${promo ? " hot" : ""}">${esc(badge)}</b>` : ""}</span>
    <b class="pv-name">${esc($("#pName").value.trim() || "Nom du produit")}</b>
    ${$("#pAr").value.trim() ? `<span class="pv-ar" dir="rtl">${esc($("#pAr").value.trim())}</span>` : ""}
    <span class="pv-price">${live ? money(live) : "— DT"}${strike ? ` <s>${money(strike)}</s>` : ""}</span>
    <span class="pv-stars">${starHtml(clampInt($("#pRating").value || 5, 1, 5))}${$("#pActive").checked ? "" : ' <em class="pv-off"><i class="bi bi-eye-slash"></i> Masqué</em>'}</span>`;
}

function paintProdForm() {
  const cat = $("#pCat").value;
  const usual = usualPrice(cat);
  const price = num($("#pPrice").value);
  const hint = $("#pPriceHint");
  hint.hidden = !usual || price === usual;
  hint.innerHTML = usual ? `<i class="bi bi-lightbulb"></i> Habituel en ${esc(cat)} : ${money(usual)}` : "";

  const { live, strike, off, promo } = draftPricing();
  $("#pOldHint").textContent = !promo && strike && off ? `Affiché « −${off} % » en boutique` : "";
  $("#pPromoLive").innerHTML = promo && num($("#pPrice").value) > 0
    ? `<i class="bi bi-stars"></i> Prix promo : <b>${money(live)}</b>${off ? ` (−${off} %)` : ""} · visible dans « Promos »` : "";

  const n = $("#pBlurb").value.trim().length;
  $("#pBlurbCount").textContent = n ? `${n} caractères${n < 60 ? " · un peu court" : ""}` : "";
  $("#pBlurbCount").classList.toggle("warn", n > 0 && n < 60);
  const shots = draftShots.length;
  $("#pShotCount").textContent = shots ? plural(shots, "photo") : "Aucune photo";

  $("#pFootPrice").textContent = live ? money(live) : "—";
  $("#pFootSub").textContent = [strike ? `au lieu de ${money(strike)}` : "", $("#pActive").checked ? "visible" : "masqué", plural(shots, "photo")]
    .filter(Boolean).join(" · ");

  const id = $("#pId").value.trim().toLowerCase().replace(/\s+/g, "-");
  const ok = {
    pSecMain: $("#pName").value.trim().length > 0 && price > 0 && /^[a-z0-9][a-z0-9-]{1,31}$/.test(id),
    pSecLook: shots > 0 || !!productIcons.value || !isLamp({ cat }),
    pSecText: n >= 20
  };
  $$("#pSteps [data-jump]").forEach((b) => b.classList.toggle("done", !!ok[b.dataset.jump]));
  $("#prodSave").classList.toggle("ready", ok.pSecMain && ok.pSecText);
  paintBadges();
  paintPreview();
}

$("#pPriceHint").addEventListener("click", () => {
  $("#pPrice").value = usualPrice($("#pCat").value);
  flashField($("#pPrice"));
  prodDirty = true;
  paintProdForm();
});
$("#prodForm").addEventListener("input", () => { prodDirty = true; paintProdForm(); });
$("#prodForm").addEventListener("change", () => { prodDirty = true; paintProdForm(); });
$("#pSteps").addEventListener("click", (e) => {
  const b = e.target.closest("[data-jump]");
  if (b) $(`#${b.dataset.jump}`)?.scrollIntoView({ behavior: motionOk() ? "smooth" : "auto", block: "start" });
});
/* Entrée dans un champ simple : champ suivant, pas d'envoi prématuré. */
$("#prodForm").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.target.tagName !== "INPUT" || e.target.type === "checkbox") return;
  e.preventDefault();
  const fields = $$("#prodForm input:not([hidden]):not([type=checkbox]):not([type=file]), #prodForm select, #prodForm textarea")
    .filter((f) => f.offsetParent);
  fields[fields.indexOf(e.target) + 1]?.focus();
});
prodModalEl.addEventListener("hide.bs.modal", (e) => {
  if (prodDirty && !prodSaved && !confirm("Quitter sans enregistrer cette fiche ?")) e.preventDefault();
});

function syncProductKind() {
  const lamp = isLamp({ cat: $("#pCat").value });
  $("#pShapeBox").hidden = !lamp;
  productIcons.sync(roomIcon($("#pCat").value), lamp);
  if (lamp) renderShapes();
}
$("#pCat").addEventListener("change", syncProductKind);

/* Fiche de référence issue de data.js, enrichie par la base. */
function catalogRows() {
  const byId = Object.fromEntries(state.products.map((p) => [p.id, p]));
  const base = PRODUCTS.map((p) => ({
    id: p.id, name: p.name, ar: p.ar, cat: p.cat, shape: p.shape, icon: p.icon,
    images: p.images, cover: p.cover,
    price: p.price, old: p.old, badge: p.badge, rating: p.rating,
    blurb: p.blurb, active: true, _saved: false,
    ...(byId[p.id] ? { ...byId[p.id], _saved: true } : {})
  }));
  const extra = state.products.filter((p) => !PRODUCTS.some((x) => x.id === p.id))
    .map((p) => ({ ...p, _saved: true }));
  return [...base, ...extra];
}

function filteredProducts() {
  const q = $("#productSearch").value.trim().toLowerCase();
  const rows = catalogRows();
  return q ? rows.filter((p) => `${p.id} ${p.name} ${p.cat}`.toLowerCase().includes(q)) : rows;
}

/* Prix promo : saisi manuellement, sinon −20% arrondi. */
const promoPriceOf = (p) =>
  num(p.promoPrice) > 0 ? num(p.promoPrice) : Math.round(num(p.price) * 0.8);

function thumb(p) {
  const cover = safeImg(p.cover);
  if (cover) return `<div class="prod-art"><img class="product-shot" src="${esc(cover)}" alt=""></div>`;

  const room = ROOMS.find((r) => r.key === p.cat) || ROOMS[0];
  const skin = { from: room.g[0], to: room.g[1], light: room.solid, line: room.line, still: true };
  return `<div class="prod-art">${isLamp(p)
    ? lampSvg({ shape: SHAPES[p.shape] ? p.shape : room.shape, ...skin })
    : itemSvg({ icon: productIcon(p), ...skin })}</div>`;
}

function renderProducts() {
  const rows = filteredProducts();
  $("#productsBody").innerHTML = rows.length
    ? rows.map((p) => `
      <tr>
        <td data-label="Produit">
          <div class="d-flex align-items-center gap-3">
            ${thumb(p)}
            <div class="min-w-0">
              <div class="fw-bold text-truncate" style="max-width:190px">${esc(p.name)}</div>
              <div class="muted text-truncate" style="max-width:190px;font-size:.74rem">${esc(p.blurb || "")}</div>
            </div>
          </div>
        </td>
        <td class="ref" data-label="Référence">${esc(p.id)}</td>
        <td class="muted" data-label="Univers"><i class="bi bi-${productIcon(p)}"></i> ${esc(p.cat || "—")}</td>
        <td class="num fw-bold" data-label="Prix">${money(num(p.price))}</td>
        <td class="num" data-label="Promo">${p.promo
            ? `<span class="pill promo"><i class="bi bi-tags-fill"></i>${money(promoPriceOf(p))}</span>`
            : `<span class="muted">—</span>`}</td>
        <td data-label="Badge">${p.badge ? `<span class="pill">${esc(p.badge)}</span>` : `<span class="muted">—</span>`}</td>
        <td data-label="État">${p.active === false
            ? `<span class="pill bad"><i class="bi bi-eye-slash"></i>Masqué</span>`
            : p._saved
              ? `<span class="pill ok"><i class="bi bi-cloud-check"></i>En base</span>`
              : `<span class="pill warn"><i class="bi bi-cloud-slash"></i>Local</span>`}</td>
        <td class="acts">
          <button class="icon-btn" type="button" data-edit="${esc(p.id)}" aria-label="Modifier"
                  style="width:32px;height:32px;flex:0 0 32px"><i class="bi bi-pencil"></i></button>
        </td>
      </tr>`).join("")
    : emptyRow(8, "bi-lightbulb", "Aucun produit ne correspond à cette recherche.");
}

$("#productSearch").addEventListener("input", renderProducts);

/* Univers du formulaire : lampes LED et autres articles en deux groupes. */
function fillCatSelect() {
  const opt = (r) => `<option value="${esc(r.key)}">${esc(r.key)}</option>`;
  const lampRooms = ROOMS.filter((r) => r.lamp !== false);
  const itemRooms = ROOMS.filter((r) => r.lamp === false);
  $("#pCat").innerHTML = itemRooms.length
    ? `<optgroup label="Lampes LED · avec socle">${lampRooms.map(opt).join("")}</optgroup>` +
      `<optgroup label="Autres articles · sans socle">${itemRooms.map(opt).join("")}</optgroup>`
    : ROOMS.map(opt).join("");
  $("#pCat").dataset.sig = roomsSig();
}
const roomsSig = () => ROOMS.map((r) => `${r.key}:${r.lamp}:${r.icon}`).join("|");

let refTouched = false;
$("#pId").addEventListener("input", () => { refTouched = true; });

/* Une saisie ouverte avant l'arrivée des données se met à jour toute
   seule (univers, référence suivante, catalogue), sans rien perdre. */
let pickerSig = "";
const catalogueSig = () => catalogue().map((p) => `${p.id}:${p.name}:${unitPrice(p)}:${productIcon(p)}:${String(p.cover || "").length}`).join("|");
function refreshOpenForms() {
  if (orderModalEl.classList.contains("show") && `${catalogueSig()}§${$("#oFind").value}` !== pickerSig) renderPicker();
  if (!prodModalEl.classList.contains("show") || editingId) return;
  let changed = false;
  if ($("#pCat").dataset.sig !== roomsSig()) {
    const cur = $("#pCat").value;
    fillCatSelect();
    $("#pCat").value = ROOMS.some((r) => r.key === cur) ? cur : ROOMS[0].key;
    syncProductKind();
    changed = true;
  }
  if (!refTouched && $("#pId").value !== nextRef()) { $("#pId").value = nextRef(); changed = true; }
  if (changed) paintProdForm();
}

function openProduct(p) {
  editingId = p ? p.id : null;
  refTouched = false;
  const ids = imageIdsOf(p?.images);
  draftShots = ids.map((id) => ({ id, src: null, missing: false, failed: false }));
  dropShots = [];
  editingCover = { id: ids[0] || null, data: safeImg(p?.cover) };
  loadDraftShots(ids, ++shotSession);
  $("#prodTitle").textContent = p ? `Modifier · ${p.name}` : "Nouveau produit";
  $$("#prodForm .err-bt").forEach((e) => (e.textContent = ""));
  $$("#prodForm .field-bt").forEach((f) => f.classList.remove("is-bad"));

  /* Les univers peuvent avoir changé depuis le dernier affichage. */
  fillCatSelect();
  if (p?.cat && !ROOMS.some((r) => r.key === p.cat)) $("#pCat").add(new Option(p.cat, p.cat));

  $("#pId").value     = p?.id || nextRef();
  $("#pId").disabled  = !!p;
  $("#pIdHint").textContent = p ? "La référence d'une fiche publiée ne change plus." : "Proposée automatiquement · modifiable";
  $("#pName").value   = p?.name || "";
  $("#pCat").value    = p?.cat || ROOMS[0].key;
  $("#pShape").value  = SHAPES[p?.shape] ? p.shape : (ROOMS.find((r) => r.key === p?.cat)?.shape || "heart");
  productIcons.reset(p?.icon);
  syncProductKind();
  $("#pPrice").value  = p?.price ?? "";
  $("#pOld").value    = p?.old || "";
  $("#pRating").value = p?.rating || 5;
  $("#pBadge").value  = p?.badge || "";
  $("#pAr").value     = p?.ar || "";
  $("#pBlurb").value  = p?.blurb || "";
  $("#pActive").checked = p ? p.active !== false : true;
  $("#pPromo").checked = !!p?.promo;
  $("#pPromoPrice").value = p?.promoPrice || "";
  $("#pPromoLabel").value = p?.promoLabel || "";
  $("#pPromoRow").hidden = !$("#pPromo").checked;
  $("#prodDelete").classList.toggle("d-none", !(p && p._saved));
  $("[data-perr='images']").textContent = "";

  prodDirty = false;
  prodSaved = false;
  blurbIdea = 0;
  previewArtKey = "";
  $("#pSuggest").innerHTML = `<i class="bi bi-magic"></i> Suggérer un texte`;
  $("#prodSave").classList.remove("saved");
  $("#prodSave").innerHTML = `<i class="bi bi-check2"></i> <span>Enregistrer</span>`;
  paintStars();
  renderShots();
  paintProdForm();
  prodModal.show();
}

/* ------------------------------------ photos de produit ----------- */
/* Firebase Storage est payant : chaque photo est réduite et
   compressée en JPEG ici, puis rangée dans son propre document
   Firestore (1 Mio maximum). La fiche reçoit la liste des
   identifiants et une petite vignette pour la grille de la boutique. */
const FULL_PX = 1280;
const FULL_MAX = 900000;  /* caractères : marge sous la limite Firestore */
const COVER_PX = 600;
const COVER_MAX = 120000; /* la vignette voyage avec chaque fiche : légère */

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/* Réduit puis compresse jusqu'à tenir dans `budget` caractères. */
function encodeJpeg(img, maxPx, budget) {
  let px = maxPx, q = 0.82;
  for (let i = 0; i < 10; i++) {
    const scale = Math.min(1, px / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; /* le JPEG n'a pas de transparence : fond blanc plutôt que noir */
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL("image/jpeg", q);
    if (data.length <= budget && safeImg(data)) return data;
    if (q > 0.6) q -= 0.1; else px = Math.round(px * 0.8);
  }
  return null;
}

async function fileToShot(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    /* Illisible ici = illisible pour les clients de la boutique. */
    return img ? encodeJpeg(img, FULL_PX, FULL_MAX) : null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function coverOf(src) {
  const img = src ? await loadImg(src) : null;
  return img ? encodeJpeg(img, COVER_PX, COVER_MAX) || "" : "";
}

async function loadDraftShots(ids, session) {
  if (!ids.length) return;
  try {
    const srcs = await getProductImages(ids);
    if (session !== shotSession) return;
    const byId = Object.fromEntries(ids.map((id, i) => [id, safeImg(srcs[i])]));
    draftShots.forEach((s) => {
      if (!s.id || s.src || !(s.id in byId)) return;
      s.src = byId[s.id] || null;
      s.missing = !byId[s.id];
    });
    renderShots();
  } catch (err) {
    if (session !== shotSession) return;
    /* Les photos restent sur la fiche : on peut quand même enregistrer. */
    draftShots.forEach((s) => { if (s.id && !s.src && !s.missing) s.failed = true; });
    renderShots();
    $("[data-perr='images']").textContent = "Aperçus non chargés (" + (err?.message || "réseau") +
      ") : les photos restent sur la fiche.";
  }
}

function renderShots() {
  $("#pImgList").innerHTML = draftShots.map((s, i) => `
    <div class="shot${i === 0 ? " is-cover" : ""}">
      ${s.src ? `<img src="${esc(s.src)}" alt="Photo ${i + 1}">`
        : s.missing ? '<div class="shot-wait" title="Photo introuvable : elle sera retirée à l\'enregistrement"><i class="bi bi-image-alt"></i></div>'
        : s.failed ? '<div class="shot-wait" title="Aperçu indisponible"><i class="bi bi-cloud-slash"></i></div>'
        : '<div class="shot-wait"><i class="bi bi-arrow-repeat spin"></i></div>'}
      ${i === 0 ? '<span class="shot-tag">Vignette</span>' : ""}
      ${i > 0 ? `<button class="shot-act" type="button" data-shot-left="${i}" title="Avancer" aria-label="Avancer"><i class="bi bi-arrow-left"></i></button>` : ""}
      <button class="shot-act" type="button" data-shot-drop="${i}" title="Retirer" aria-label="Retirer"><i class="bi bi-x"></i></button>
    </div>`).join("");
  paintProdForm();
}

$("#pPick").addEventListener("click", () => {
  if (draftShots.length >= MAX_SHOTS) {
    $("[data-perr='images']").textContent = `${MAX_SHOTS} photos au maximum par produit.`;
    return;
  }
  $("[data-perr='images']").textContent = "";
  $("#pImages").click();
});

$("#pImages").addEventListener("change", () => {
  const files = [...$("#pImages").files];
  $("#pImages").value = "";
  addShots(files);
});

/* Glisser-déposer : plusieurs photos d'un coup depuis l'explorateur. */
const dropZone = $(".shot-drop");
["dragenter", "dragover"].forEach((t) => dropZone.addEventListener(t, (e) => {
  if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
  e.preventDefault();
  dropZone.classList.add("is-drag");
}));
["dragleave", "drop"].forEach((t) => dropZone.addEventListener(t, () => dropZone.classList.remove("is-drag")));
/* Une photo lâchée à côté de la zone ne doit pas quitter le dashboard. */
["dragover", "drop"].forEach((t) => prodModalEl.addEventListener(t, (e) => {
  if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault();
}));
dropZone.addEventListener("drop", (e) => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  addShots([...e.dataTransfer.files].filter((f) => f.type.startsWith("image/") || !f.type));
});

async function addShots(all) {
  if (encoding || !all.length) return;
  const room = MAX_SHOTS - draftShots.length;
  const files = all.slice(0, Math.max(0, room));
  $("[data-perr='images']").textContent = all.length > files.length
    ? `${MAX_SHOTS} photos au maximum par produit : ${all.length - files.length} ignorée(s).` : "";
  if (!files.length) return;

  const btn = $("#pPick");
  const session = shotSession;
  btn.disabled = true;
  encoding = true;

  for (const [n, file] of files.entries()) {
    btn.innerHTML = `<i class="bi bi-arrow-repeat spin"></i> Préparation ${n + 1}/${files.length}…`;
    const src = await fileToShot(file).catch(() => null);
    if (session !== shotSession) break;
    if (!src) {
      $("[data-perr='images']").textContent =
        `« ${file.name} » n'est pas lisible par le navigateur (HEIC ?) : exportez-la en JPEG ou PNG.`;
      continue;
    }
    draftShots.push({ id: null, src, missing: false, failed: false });
    prodDirty = true;
    renderShots();
  }

  btn.innerHTML = '<i class="bi bi-images"></i> Ajouter des photos';
  btn.disabled = false;
  encoding = false;
}

$("#pImgList").addEventListener("click", async (e) => {
  const left = e.target.closest("[data-shot-left]");
  if (left) {
    const i = Number(left.dataset.shotLeft);
    [draftShots[i - 1], draftShots[i]] = [draftShots[i], draftShots[i - 1]];
    prodDirty = true;
    renderShots();
    return;
  }

  const drop = e.target.closest("[data-shot-drop]");
  if (!drop) return;
  const [gone] = draftShots.splice(Number(drop.dataset.shotDrop), 1);
  prodDirty = true;
  renderShots();
  /* Déjà enregistrée : la fiche publiée y renvoie encore, on ne
     l'efface qu'après l'enregistrement.                          */
  if (gone?.id) dropShots.push(gone.id);
});

$("#pPromo").addEventListener("change", () => {
  $("#pPromoRow").hidden = !$("#pPromo").checked;
});

$("#newProduct").addEventListener("click", () => openProduct(null));

$("#productsBody").addEventListener("click", (e) => {
  const b = e.target.closest("[data-edit]");
  if (b) openProduct(catalogRows().find((p) => p.id === b.dataset.edit));
});

$("#prodForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (encoding) { toast("Patientez : des photos sont en cours de préparation.", "bi-hourglass-split"); return; }
  if (draftShots.some((s) => s.id && !s.src && !s.missing && !s.failed)) {
    toast("Patientez : les photos de la fiche se chargent encore.", "bi-hourglass-split");
    return;
  }

  const record = {
    id: $("#pId").value.trim().toLowerCase().replace(/\s+/g, "-"),
    name: $("#pName").value.trim(),
    ar: $("#pAr").value.trim(),
    cat: $("#pCat").value,
    shape: $("#pShape").value,
    ...(productIcons.changed ? { icon: productIcons.value } : {}),
    price: Number($("#pPrice").value),
    old: Number($("#pOld").value) || 0,
    rating: Math.min(5, Math.max(1, Number($("#pRating").value) || 5)),
    badge: $("#pBadge").value.trim(),
    blurb: $("#pBlurb").value.trim(),
    images: [],
    cover: "",
    active: $("#pActive").checked,
    promo: $("#pPromo").checked,
    promoPrice: Number($("#pPromoPrice").value) || 0,
    promoLabel: $("#pPromoLabel").value.trim()
  };

  const errors = {};
  if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(record.id)) errors.id = "Référence invalide (lettres, chiffres et tirets).";
  if (!record.name) errors.name = "Indiquez un nom de produit.";
  if (!(record.price > 0)) errors.price = "Indiquez un prix supérieur à 0.";
  if (!record.blurb) errors.blurb = "Ajoutez une description.";
  if (record.promo && record.promoPrice && record.promoPrice >= record.price)
    errors.promoPrice = "Le prix promo doit être inférieur au prix normal.";
  if (!editingId && catalogRows().some((p) => p.id === record.id)) errors.id = "Cette référence existe déjà.";

  $$("#prodForm [data-perr]").forEach((el) => {
    const key = el.dataset.perr;
    el.textContent = errors[key] || "";
    el.previousElementSibling?.classList.toggle("is-bad", !!errors[key]);
  });
  if (Object.keys(errors).length) {
    /* On amène le premier champ fautif sous les yeux, avec un petit signe. */
    const first = $$("#prodForm [data-perr]").find((el) => errors[el.dataset.perr]);
    if (first) {
      if (first.dataset.perr === "promoPrice") $("#pPromoRow").hidden = false;
      first.scrollIntoView({ behavior: motionOk() ? "smooth" : "auto", block: "center" });
      if (motionOk()) first.closest(".f-sec")?.animate(
        [{ transform: "none" }, { transform: "translateX(-7px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-3px)" }, { transform: "none" }],
        { duration: 420, easing: "ease-in-out" });
      const field = first.previousElementSibling;
      if (field?.matches?.("input, textarea") && !field.disabled) setTimeout(() => field.focus({ preventScroll: true }), 250);
    }
    toast("Vérifiez les champs en rouge", "bi-exclamation-circle");
    return;
  }

  const btn = $("#prodSave");
  btn.disabled = true;
  const session = shotSession;
  const kept = draftShots.filter((s) => !s.missing);
  const written = [];
  try {
    /* 1 · nouvelles photos, 2 · fiche, 3 · nettoyage des photos retirées :
       à aucun moment la boutique ne pointe vers une photo absente.  */
    for (const [n, s] of kept.entries()) {
      if (s.id) continue;
      btn.innerHTML = `<i class="bi bi-arrow-repeat spin"></i> Photo ${n + 1}/${kept.length}…`;
      s.id = await saveProductImage(record.id, s.src);
      written.push(s.id);
    }
    record.images = kept.map((s) => s.id);
    record.cover = kept[0]?.src ? await coverOf(kept[0].src)
      : ((kept[0]?.id || null) === editingCover.id ? editingCover.data : "");

    await saveProduct(record);
  } catch (err) {
    /* Fiche non enregistrée : les photos tout juste écrites n'ont plus
       de raison d'être ; elles seront réécrites au prochain essai.   */
    if (written.length) {
      forget(written);
      if (session === shotSession) draftShots.forEach((s) => { if (written.includes(s.id)) s.id = null; });
    }
    toast(err?.code === "permission-denied"
      ? "Écriture refusée : déployez les règles Firestore (collections « products » et « productImages »)."
      : "Enregistrement impossible : " + (err?.message || "erreur"), "bi-exclamation-triangle");
    return;
  } finally {
    if (!prodSaved) btn.innerHTML = '<i class="bi bi-check2"></i> <span>Enregistrer</span>';
    btn.disabled = false;
  }

  /* La fiche est enregistrée : plus rien ici ne doit annuler ses photos. */
  forget(dropShots);
  dropShots = [];
  const i = state.products.findIndex((p) => p.id === record.id);
  if (i >= 0) state.products[i] = { ...state.products[i], ...record };
  else state.products.push({ _id: record.id, ...record });
  prodSaved = true;
  btn.classList.add("saved");
  btn.innerHTML = `<i class="bi bi-check2-circle"></i> <span>Enregistré</span>`;
  setTimeout(() => prodModal.hide(), motionOk() ? 480 : 0);
  toast(`${record.name} enregistré · ${plural(record.images.length, "photo")}${record.active ? "" : " · masqué en boutique"}`, "bi-cloud-check");
  renderAll();
});

$("#prodDelete").addEventListener("click", async () => {
  if (!editingId) return;
  if (!confirm(`Supprimer définitivement « ${editingId} » ?\nLa lampe disparaîtra immédiatement de la boutique.`)) return;
  try {
    const old = catalogRows().find((p) => p.id === editingId);
    await removeDoc(COL.products, editingId);
    /* La fiche n'existe plus : ses photos non plus. */
    forget([...new Set([...imageIdsOf(old?.images), ...draftShots.map((s) => s.id), ...dropShots].filter(Boolean))]);
    dropShots = [];
    state.products = state.products.filter((p) => p.id !== editingId);
    prodSaved = true;
    prodModal.hide();
    toast("Fiche supprimée", "bi-trash3");
    renderAll();
  } catch (err) {
    toast("Suppression impossible : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  }
});

/* =========================== 07b · UNIVERS =========================== */
/* Les univers décident des vignettes, des filtres et du choix proposé
   sur la fiche produit. Tant qu'aucun n'est créé, ceux de data.js
   tiennent la boutique ; le premier enregistré prend la main.        */
const catModal = new bootstrap.Modal($("#catModal"));
let editingCat = null;
const categoryIcons = iconPicker($("#cIcons"), "Auto", paintCatPreview);
let catIdx = 0;

$("#cShape").innerHTML = Object.keys(SHAPES)
  .map((k) => `<option value="${esc(k)}">${esc(SHAPE_LABEL[k] || k)}</option>`).join("");

const byCatOrder = (a, b) => num(a.order) - num(b.order)
  || String(a.name).localeCompare(String(b.name), "fr");

/* Vignette d'un univers : mêmes couleurs qu'en boutique s'il y est
   publié, sinon la teinte que lui donnera son rang.                */
function catArt(c, idx) {
  const live = ROOMS.find((r) => r.key === c.name);
  const s = live?.g ? live : ROOM_SKINS[idx % ROOM_SKINS.length];
  const skin = { from: s.g[0], to: s.g[1], light: s.solid, line: s.line, still: true };
  return c.type === "other"
    ? itemSvg({ icon: itemIconOf(c.icon).key, ...skin })
    : lampSvg({ shape: SHAPES[c.shape] ? c.shape : "heart", ...skin });
}

const kindTag = (c) => c.type === "other"
  ? `<span class="kind-tag item"><i class="bi bi-${esc(itemIconOf(c.icon).key)}"></i>Autre · sans socle</span>`
  : `<span class="kind-tag lamp"><i class="bi bi-${iconKey(c.icon) || "lightbulb"}"></i>Lampe LED · socle</span>`;

const catType = () => ($("input[name='cType']:checked")?.value === "other" ? "other" : "lamp");

function paintCatPreview() {
  const c = {
    name: $("#cName").value.trim() || "Nouvel univers",
    type: catType(), icon: categoryIcons.value, shape: $("#cShape").value
  };
  $("#cPreviewArt").innerHTML = catArt(c, catIdx);
  $("#cPreviewName").textContent = c.name;
  $("#cPreviewAr").textContent = $("#cAr").value.trim();
  $("#cPreviewNote").innerHTML = c.type === "other"
    ? `<i class="bi bi-${c.icon || "box-seam"}"></i> Vendu sans socle`
    : `<i class="bi bi-${c.icon || "lightbulb"}"></i> Socle au choix · Noir, Blanc, Effet Bois`;
}

/* Lampe → silhouette gravée ; autre produit → icône. */
function syncCatKind() {
  const other = catType() === "other";
  $("#cShapeBox").hidden = other;
  categoryIcons.sync(other ? "box-seam" : "lightbulb", !other);
  paintCatPreview();
}

$$("input[name='cType']").forEach((r) => r.addEventListener("change", syncCatKind));
["#cName", "#cAr"].forEach((s) => $(s).addEventListener("input", paintCatPreview));
$("#cShape").addEventListener("change", paintCatPreview);

/* Référence technique : stable, elle survit aux changements de nom. */
const slugify = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);

function renderCategories() {
  const rows = [...state.categories].sort(byCatOrder);
  $("#catsBody").innerHTML = rows.length
    ? rows.map((c, i) => {
        const count = catalogRows().filter((p) => p.cat === c.name).length;
        return `
      <tr>
        <td data-label="Univers">
          <div class="d-flex align-items-center gap-2">
            <div class="prod-art cat-art">${catArt(c, i)}</div>
            <strong>${esc(c.name)}</strong>
          </div>
        </td>
        <td data-label="Arabe"><span class="ar">${esc(c.ar || "—")}</span></td>
        <td data-label="Type">${kindTag(c)}</td>
        <td class="num" data-label="Ordre">${num(c.order)}</td>
        <td class="num" data-label="Articles">${count}</td>
        <td data-label="État">${c.active === false
          ? `<span class="pill bad"><i class="bi bi-eye-slash"></i>Masqué</span>`
          : `<span class="pill ok"><i class="bi bi-eye"></i>Visible</span>`}</td>
        <td class="acts">
          <button class="icon-btn" type="button" data-edit-cat="${esc(c.key)}" aria-label="Modifier"
                  style="width:32px;height:32px;flex:0 0 32px"><i class="bi bi-pencil"></i></button>
        </td>
      </tr>`;
      }).join("")
    : emptyRow(7, "bi-collection", "Aucun univers créé : la boutique affiche les huit univers d'origine.");
}

function openCategory(c) {
  editingCat = c?.key || null;
  $("#catTitle").textContent = c ? `Modifier · ${c.name}` : "Nouvel univers";
  $$("#catForm .err-bt").forEach((e) => (e.textContent = ""));
  $$("#catForm .field-bt").forEach((f) => f.classList.remove("is-bad"));

  $("#cName").value = c?.name || "";
  $("#cAr").value = c?.ar || "";
  $("#cShape").value = SHAPES[c?.shape] ? c.shape : "heart";
  $("#cOrder").value = c ? num(c.order) : state.categories.reduce((m, x) => Math.max(m, num(x.order) + 1), 0);
  $("#cActive").checked = c ? c.active !== false : true;
  $("#cSlug").textContent = c ? `Référence : ${c.key}` : "";
  $("#catDelete").classList.toggle("d-none", !c);

  const other = c?.type === "other";
  $(`input[name='cType'][value='${other ? "other" : "lamp"}']`).checked = true;
  categoryIcons.reset(c?.icon);
  const sorted = [...state.categories].sort(byCatOrder);
  catIdx = c ? Math.max(0, sorted.findIndex((x) => x.key === c.key)) : sorted.length;
  syncCatKind();

  catModal.show();
}

$("#newCat").addEventListener("click", () => openCategory(null));

$("#catsBody").addEventListener("click", (e) => {
  const b = e.target.closest("[data-edit-cat]");
  if (b) openCategory(state.categories.find((c) => c.key === b.dataset.editCat));
});

$("#catForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = $("#cName").value.trim();
  const key = editingCat || slugify(name);
  const err = !name ? "Indiquez un nom d'univers."
    : !key ? "Ce nom ne produit aucune référence utilisable."
    : (!editingCat && state.categories.some((c) => c.key === key)) ? "Cet univers existe déjà."
    : "";

  $("[data-cerr='name']").textContent = err;
  $("#cName").classList.toggle("is-bad", !!err);
  if (err) return;

  const before = state.categories.find((c) => c.key === key)?.name;
  const type = catType();
  const record = {
    key, name,
    ar: $("#cAr").value.trim(),
    type,
    ...(!editingCat || categoryIcons.changed ? { icon: categoryIcons.value } : {}),
    shape: $("#cShape").value,
    order: num($("#cOrder").value),
    active: $("#cActive").checked
  };

  const btn = $("#catSave");
  btn.disabled = true;
  try {
    await saveCategory(record);

    /* Univers renommé : les articles qui le portaient suivent le nouveau
       nom, sinon elles disparaîtraient des filtres de la boutique.   */
    const moved = before && before !== name
      ? state.products.filter((p) => p.cat === before)
      : [];
    if (moved.length) await saveProducts(moved.map((p) => ({ id: p.id, cat: name })));

    /* La table ne doit pas attendre l'aller-retour du flux. */
    const i = state.categories.findIndex((c) => c.key === key);
    if (i >= 0) state.categories[i] = { ...state.categories[i], ...record };
    else state.categories.push(record);
    moved.forEach((p) => (p.cat = name));
    applyCategories(state.categories);

    catModal.hide();
    toast(moved.length
      ? `${name} enregistré · ${moved.length} article${moved.length > 1 ? "s" : ""} déplacé${moved.length > 1 ? "s" : ""}`
      : `${name} enregistré`, "bi-cloud-check");
    renderAll();
  } catch (e2) {
    toast(e2?.code === "permission-denied"
      ? "Écriture refusée : déployez les règles Firestore (collection « univers »)."
      : "Enregistrement impossible : " + (e2?.message || "erreur"), "bi-exclamation-triangle");
  } finally {
    btn.disabled = false;
  }
});

$("#catDelete").addEventListener("click", async () => {
  if (!editingCat) return;
  const used = catalogRows().filter((p) => p.cat === state.categories.find((c) => c.key === editingCat)?.name).length;
  if (used) {
    toast(`Impossible : ${used} article${used > 1 ? "s" : ""} appartien${used > 1 ? "nent" : "t"} à cet univers.`, "bi-exclamation-circle");
    return;
  }
  if (!confirm("Supprimer cet univers de la boutique ?")) return;
  try {
    await removeDoc(COL.categories, editingCat);
    state.categories = state.categories.filter((c) => c.key !== editingCat);
    applyCategories(state.categories);
    catModal.hide();
    toast("Univers supprimé", "bi-trash3");
    renderAll();
  } catch (err) {
    toast("Suppression impossible : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  }
});

/* ====================== 08 · STOCK & ACHATS ========================= */
/* Le magasin n'est jamais saisi à la main : il se déduit tout seul,
   et il le fait dans l'ordre du calendrier.
   Entrées  = achats, à leur date d'achat.
   Sorties  = commandes parties en production, à leur date de passage.
   Un achat enregistré APRÈS une commande n'a donc pas pu servir à
   cette commande : il reste neuf dans le magasin.                    */
const supplyKind = (key) => SUPPLY_KINDS.find((k) => k.key === key) || SUPPLY_KINDS.find((k) => k.key === "autre");

/* Matières encore proposées à la saisie (l'historique garde les autres). */
const LIVE_KINDS = SUPPLY_KINDS.filter((k) => !k.legacy);

/* Les relevés et la boutique ne dépendent jamais des préférences locales. */
const STOCK_ALERT_KEY = "beteech.admin.stock-alerts.v1";
const DEFAULT_ALERTS = {
  enabled: true, out: true, min: true, runway: true, limit: 3, forecast: true, banner: false,
  muted: [], thresholds: {}
};
const ALERT_SWITCHES = {
  enabled: "#saEnabled", out: "#saOut", min: "#saMin", runway: "#saRunway",
  forecast: "#saForecast", banner: "#saBanner"
};
const validRunwayLimit = (n) => Number.isInteger(n) && n >= 0 && n <= 999;

function readStockAlerts() {
  try {
    const saved = JSON.parse(localStorage.getItem(STOCK_ALERT_KEY));
    if (!saved) return DEFAULT_ALERTS;
    const settings = { ...DEFAULT_ALERTS };
    for (const key of Object.keys(ALERT_SWITCHES)) {
      if (typeof saved[key] === "boolean") settings[key] = saved[key];
    }
    if (validRunwayLimit(saved.limit)) settings.limit = saved.limit;
    if (Array.isArray(saved.muted)) settings.muted = saved.muted.filter((k) => typeof k === "string");
    settings.thresholds = Object.fromEntries(Object.entries(saved.thresholds || {})
      .filter(([, n]) => Number.isFinite(n) && n >= 0));
    return settings;
  } catch (err) {
    console.warn("Réglages des alertes de stock illisibles, valeurs par défaut utilisées :", err);
    return DEFAULT_ALERTS;
  }
}

let stockPrefs = readStockAlerts();
let previousAlerts = null;
let alertsOnly = false;

function syncAlertControls() {
  $("#saRules").disabled = !$("#saEnabled").checked;
  $("#saLimit").disabled = !$("#saRunway").checked;
  $$("#saMaterials .field-bt").forEach((input) => {
    input.disabled = !$("#saMin").checked || !$("input[type=checkbox]", input.parentElement).checked;
  });
}

function fillAlertForm(settings) {
  for (const [key, sel] of Object.entries(ALERT_SWITCHES)) $(sel).checked = settings[key];
  $("#saLimit").value = settings.limit;
  const rows = stockReady() ? stockTable() : [];
  const kinds = SUPPLY_KINDS.filter((k) => !k.legacy || rows.some((r) => r.key === k.key));
  $("#saMaterials").innerHTML = kinds.map(({ key, label }) => {
    const row = rows.find((r) => r.key === key);
    return `<div class="stock-rule" data-material="${esc(key)}">
      <label class="switch-row"><input class="form-check-input" type="checkbox" role="switch"${settings.muted.includes(key) ? "" : " checked"}>
        <span><b>${esc(label)}</b>${row ? `<small>Restant : ${fmtQty(row.left)} ${esc(unitOf(row.left, row.unit))}</small>` : ""}</span></label>
      <input class="field-bt" type="number" min="0" step="any" inputmode="decimal" aria-label="Seuil en unités · ${esc(label)}"
        placeholder="${row?.min || "Auto"}" value="${settings.thresholds[key] ?? ""}">
    </div>`;
  }).join("");
  syncAlertControls();
}

$("#stockAlertModal").addEventListener("show.bs.modal", () => {
  $(".stock-materials").open = false;
  fillAlertForm(stockPrefs);
});
$("#stockAlertForm").addEventListener("change", syncAlertControls);
$("#saMaterials").addEventListener("invalid", () => { $(".stock-materials").open = true; }, true);
$("#saReset").addEventListener("click", () => fillAlertForm(DEFAULT_ALERTS));
$("#stockAlertForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const settings = { muted: [], thresholds: {}, limit: $("#saLimit").valueAsNumber };
  for (const [key, sel] of Object.entries(ALERT_SWITCHES)) settings[key] = $(sel).checked;
  if (!validRunwayLimit(settings.limit)) settings.limit = stockPrefs.limit;
  for (const el of $$("#saMaterials [data-material]")) {
    const key = el.dataset.material;
    if (!$("input[type=checkbox]", el).checked) settings.muted.push(key);
    const input = $(".field-bt", el);
    if (input.value && input.valueAsNumber >= 0) settings.thresholds[key] = input.valueAsNumber;
  }
  stockPrefs = settings;
  try {
    localStorage.setItem(STOCK_ALERT_KEY, JSON.stringify(settings));
    toast(settings.enabled ? "Réglages de stock enregistrés sur cet appareil" : "Alertes de stock en pause sur cet appareil",
      settings.enabled ? "bi-bell" : "bi-bell-slash");
  } catch {
    toast("Stockage local indisponible : réglages appliqués pour cette page uniquement.", "bi-exclamation-triangle");
  }
  bootstrap.Modal.getInstance($("#stockAlertModal")).hide();
  applyStockPreferences();
});

function applyStockPreferences() {
  alertsOnly = false;
  previousAlerts = stockReady() ? alertLevels(stockTable().map(stockViewRow)) : null;
  renderStockViews();
}
addEventListener("storage", (e) => {
  if (e.key !== STOCK_ALERT_KEY && e.key !== null) return;
  stockPrefs = readStockAlerts();
  if (!$("#shell").classList.contains("d-none")) applyStockPreferences();
});

const producedOrders = () => stockSource("orders").filter((o) => CONSUMING_STATUS.includes(o.status));

/* Date à laquelle la commande a puisé dans le magasin : son entrée en
   production si on la connaît, sinon son dernier statut ou sa date. */
const consumedAt = (o) => String(o.producedAt || o.statusAt || o.createdAt || "");

/* Chronologie des sorties, de la plus ancienne à la plus récente. */
function consumptionTimeline() {
  return producedOrders()
    .map((o) => ({ at: consumedAt(o), items: lampQtyOf(o), socles: socleSplit(o) }))
    .filter((e) => e.at)
    .sort((a, b) => a.at.localeCompare(b.at));
}

function production(timeline = consumptionTimeline()) {
  const items = timeline.reduce((a, e) => a + e.items, 0);
  return { orders: timeline.length, items, perOrder: items && timeline.length ? items / timeline.length : 1 };
}

/* `until` (ISO, exclusif) rejoue le magasin tel qu'il était à cette date :
   c'est ce qui permet de reconstituer n'importe quel mois passé.     */
function stockRows(until = "") {
  const before = (at) => !until || String(at || "") < until;
  const timeline = consumptionTimeline().filter((e) => before(e.at));
  const lastUse = timeline.length ? timeline[timeline.length - 1].at : "";
  const used = production(timeline);

  const byKind = Object.create(null);
  stockSource("supplies").filter((s) => before(s.createdAt)).forEach((s) => {
    const key = s.kind || "autre";
    (byKind[key] || (byKind[key] = [])).push(s);
  });

  return Object.entries(byKind).map(([key, buys]) => {
    const def = supplyKind(key);
    /* Un socle noir n'est pas consommé par une lampe commandée en bois :
       chaque finition ne compte que les lampes qui l'ont choisie.      */
    const unitsOf = (ev) => (def.socle ? (ev.socles[def.socle] || 0) : ev.items);
    const lamps = timeline.reduce((a, e) => a + unitsOf(e), 0);
    const orders = def.socle ? timeline.filter((e) => unitsOf(e) > 0).length : timeline.length;

    /* Achats et sorties fusionnés sur un même axe du temps. À date
       égale, l'achat est enregistré avant la consommation.           */
    const events = [
      ...buys.map((s) => ({ at: String(s.createdAt || ""), buy: s })),
      ...timeline.map((e) => ({ at: e.at, use: e }))
    ].sort((a, b) => a.at.localeCompare(b.at) || Number(!!b.buy) - Number(!!a.buy));

    let stock = 0, qty = 0, spent = 0, out = 0, missing = 0, before = 0, fresh = 0;
    let unit = def.unit, min = 0, perItem = def.perItem, perOrder = def.perOrder;

    events.forEach((ev) => {
      if (ev.buy) {
        const s = ev.buy;
        stock += num(s.qty);
        qty   += num(s.qty);
        spent += num(s.total);
        unit = s.unit || unit;
        min = Math.max(min, num(s.min));
        /* La règle de consommation du dernier achat fait foi ensuite. */
        perItem = num(s.perItem);
        perOrder = num(s.perOrder);
        /* Acheté après la dernière sortie : stock encore intact. */
        if (lastUse && ev.at > lastUse) fresh += num(s.qty);
        return;
      }

      const units = unitsOf(ev.use);
      if (def.socle && units <= 0) return;   /* finition non commandée ce jour-là */

      const need = perItem * units + perOrder;
      if (need <= 0) return;
      if (qty <= 0) { before += need; return; }  /* rien d'acheté à cette date */

      const take = Math.min(need, Math.max(0, stock));
      stock -= take;
      out += take;
      missing += need - take;
    });

    /* Des dixièmes consommés successivement ne doivent pas laisser
       une quantité fantôme (ni une fausse rupture au réassort). */
    const left = Number(stock.toFixed(8));
    missing = Number(missing.toFixed(8));
    const avg = qty ? spent / qty : 0;
    /* Autonomie estimée sur le rythme réel de cette finition. */
    const perCommande = perItem * (orders && lamps ? lamps / orders : used.perOrder) + perOrder;
    const tracked = perCommande > 0;
    const runway = tracked ? Math.floor(Math.max(0, left) / perCommande + 1e-9) : null;
    /* Un manque passé est une information historique, pas un retrait
       sur les lots achetés ensuite. Même arrondi que la boutique. */
    const empty = def.socle ? Math.round(left) <= 0 : left <= 0 && (tracked || min > 0);
    const low = (min > 0 && left <= min) || (runway !== null && runway <= DEFAULT_ALERTS.limit);

    return {
      key, label: def.label, icon: def.icon, socle: def.socle || "", unit, min, perItem, perOrder,
      qty, spent, out, left, avg, missing, before, fresh, lamps,
      value: Math.max(0, left) * avg, runway, tracked, state: empty ? "out" : low ? "low" : "ok"
    };
  }).sort((a, b) => {
    const rank = { out: 0, low: 1, ok: 2 };
    return rank[a.state] - rank[b.state] || b.value - a.value;
  });
}

/* Coût matière réellement consommé, au prix moyen pondéré. */
function materialCost(rows, used) {
  const consumed = rows.reduce((a, r) => a + r.out * r.avg, 0);
  return { consumed, perLamp: used.items ? consumed / used.items : 0 };
}

/* ------------------------------- publication vers la boutique ----- */
/* La boutique n'a aucun accès au magasin. Le dashboard lui publie donc
   le strict nécessaire : pour chaque finition de socle, « commandable
   ou non ». Tant qu'aucun socle n'a jamais été acheté, le suivi reste
   inactif et les trois finitions restent proposées.                  */
const publishedStock = new Map();

/* Disponibilité de chaque finition, telle que la boutique la verra. */
function socleAvailability(rows = stockRows()) {
  const anyTracked = SOCLES.some((s) => rows.some((r) => r.key === s.kind));
  return SOCLES.map((s) => {
    const row = rows.find((r) => r.key === s.kind);
    const left = row ? Math.max(0, Math.round(row.left)) : 0;
    return {
      key: s.key,
      label: s.n,
      left,
      tracked: !!row,
      available: !anyTracked || left > 0
    };
  });
}

function publishSocles(rows) {
  const changed = socleAvailability(rows).filter((s) => {
    const prev = publishedStock.get(s.key);
    return !prev || prev.left !== s.left || prev.tracked !== s.tracked || prev.available !== s.available;
  });
  if (!changed.length) return;
  changed.forEach((s) => publishedStock.set(s.key, s));
  publishStock(changed).catch((err) => {
    changed.forEach((s) => { if (publishedStock.get(s.key) === s) publishedStock.delete(s.key); });
    toast(`Disponibilité non publiée : ${err?.message || "relancez le flux."}`, "bi-exclamation-triangle");
  });
}

/* Lignes affichées : le magasin réel, précédé des finitions grisées en
   boutique faute d'avoir jamais été achetées. Sans cela, l'atelier ne
   voit nulle part ce que le client ne peut plus commander.          */
function stockTable(rows = stockRows()) {
  const blind = socleAvailability(rows)
    .filter((s) => !s.available && !s.tracked)
    .map((s) => {
      const def = supplyKind(socleOf(s.key).kind);
      return {
        key: def.key, label: def.label, icon: def.icon, socle: s.key, unit: def.unit,
        min: 0, perItem: def.perItem, perOrder: def.perOrder,
        qty: 0, spent: 0, out: 0, left: 0, avg: 0, missing: 0, before: 0, fresh: 0,
        lamps: 0, value: 0, runway: 0, tracked: true, state: "out"
      };
    });
  return [...blind, ...rows];
}

/* Une seule alerte par matière. Une rupture désactivée ne doit jamais
   revenir déguisée en autonomie faible ou en conseil de réassort. */
function stockViewRow(row) {
  const min = stockPrefs.thresholds[row.key] ?? row.min;
  const out = row.state === "out";
  const byMin = min > 0 && row.left <= min;
  const byRunway = row.runway != null && row.runway <= stockPrefs.limit;
  const watched = stockPrefs.enabled && !stockPrefs.muted.includes(row.key);
  const active = watched && (out ? stockPrefs.out : (stockPrefs.min && byMin) || (stockPrefs.runway && byRunway));
  return {
    ...row, min, active, forecast: watched && stockPrefs.forecast && !out,
    state: out ? "out" : byMin || byRunway ? "low" : "ok",
    reason: !active || out ? "" : stockPrefs.min && byMin
      ? `Seuil : ${fmtQty(min)} ${unitOf(min, row.unit)}` : `Autonomie ≤ ${plural(stockPrefs.limit, "commande")}`
  };
}

const alertLevels = (table) => new Map(table.filter((r) => r.active).map((r) => [r.key, r.state]));

/* Seuls les mouvements confirmés déclenchent une publication ou une bannière. */
function stockChanged() {
  if (!stockReady()) return;
  const rows = stockRows();
  publishSocles(rows);
  const table = stockTable(rows).map(stockViewRow);
  if (stockPrefs.banner && previousAlerts) {
    const fresh = table.filter((r) => r.active && (!previousAlerts.has(r.key) ||
      (r.state === "out" && previousAlerts.get(r.key) !== "out")));
    if (fresh.length) toast(fresh.map((r) => `${r.label} : ${STATE_BADGE[r.state][2]}`).join(" · "), "bi-bell");
  }
  previousAlerts = alertLevels(table);
}

function alertKpi(alerts) {
  const out = alerts.filter((r) => r.state === "out").length;
  const enabled = stockPrefs.enabled && stockReady();
  return kpiCard({
    icon: enabled ? "bi-bell" : "bi-bell-slash", label: "Alertes de réassort",
    value: enabled ? alerts.length : "—", tone: out ? "bad" : alerts.length ? "warn" : "",
    note: !stockReady() ? "Données incomplètes" : !enabled ? "En pause sur cet appareil"
      : `${plural(out, "rupture")} · ${alerts.length - out} à réassortir`
  });
}

function renderStockViews() {
  const ready = stockReady();
  const rows = ready ? stockRows() : [];
  const table = stockTable(rows).map(stockViewRow).sort((a, b) =>
    Number(b.active) - Number(a.active) || Number(b.state === "out") - Number(a.state === "out"));
  const alerts = table.filter((r) => r.active);
  const nav = $("#navStock"), tab = $("#tabStock");
  nav.textContent = ready ? alerts.length || table.length : "—";
  nav.classList.toggle("alert", alerts.length > 0);
  nav.title = alerts.length ? plural(alerts.length, "alerte de stock") : plural(table.length, "matière");
  tab.hidden = !alerts.length;
  tab.textContent = alerts.length;
  tab.setAttribute("aria-label", plural(alerts.length, "alerte de stock"));
  tab.classList.toggle("bad", alerts.some((r) => r.state === "out"));
  $("#stockSettings i").className = `bi bi-bell${stockPrefs.enabled ? "" : "-slash"}`;
  $("#stockAlertsOnly").disabled = !ready || !stockPrefs.enabled;
  $("#stockAll .n").textContent = ready ? table.length : "—";
  $("#stockAlertsOnly .n").textContent = $("#stockAlertsOnly").disabled ? "—" : alerts.length;
  $("#stockStatus").textContent = !ready ? "Alertes suspendues" : !stockPrefs.enabled ? "Alertes en pause"
    : alerts.length ? plural(alerts.length, "alerte active", "alertes actives") : "Aucune alerte active";
  renderToday(alerts);
  renderStock(rows, table, alerts);
  renderStockHistory(table);
}

function renderStock(rows, table, alerts) {
  const ready = stockReady();
  const filtered = alertsOnly && ready && stockPrefs.enabled;
  for (const [sel, active] of [["#stockAll", !filtered], ["#stockAlertsOnly", filtered]]) {
    $(sel).classList.toggle("active", active);
    $(sel).setAttribute("aria-pressed", String(active));
  }
  const more = ["orders", "supplies"].find((key) => state.ready[key] && stockPages[key]?.partial);
  $("#stockMore").hidden = !stockPages[more]?.loadMore;
  if (more) {
    const btn = $("#stockMore button");
    btn.dataset.source = more;
    btn.disabled = !!stockPages[more].loading;
    btn.textContent = btn.disabled ? "Chargement…" : `Charger la suite des ${more === "orders" ? "commandes" : "achats"}`;
    $("#stockMore small").textContent = `Sur demande · jusqu'à ${WINDOW + 1} documents par lot, suivis pendant cette session.`;
  }
  if (!ready) {
    $("#stockKpis").innerHTML = "";
    $("#stockHint").textContent = more
      ? `Historique incomplet (${WINDOW + stockPages[more].older.length} ${more === "orders" ? "commandes" : "achats"}). Relevés et publication en pause pour protéger le stock.`
      : "En attente des commandes et des achats confirmés.";
    $("#stockBody").innerHTML = emptyRow(9, "bi-cloud-slash", more
      ? "Le stock ne peut pas être calculé à partir d'un historique partiel."
      : "Stock en attente de synchronisation.");
    return;
  }
  const used = production();
  const { consumed, perLamp } = materialCost(rows, used);

  /* Le magasin compte TOUS les achats ; la dépense, elle, est mensuelle. */
  const now = monthFigures(currentMonth());
  const prev = monthFigures(shiftMonth(currentMonth(), -1));

  $("#stockKpis").innerHTML = [
    kpiCard({ icon: "bi-boxes",          label: "Valeur du stock restant", value: money(Math.round(rows.reduce((a, r) => a + r.value, 0))),
      note: "Tous achats confondus" }),
    kpiCard({ icon: "bi-bag-dash",       label: "Achats ce mois-ci", value: money(Math.round(now.supplies)),
      note: `${plural(now.buys, "achat")} · ${money(Math.round(prev.supplies))} en ${monthShort(prev.key)}` }),
    kpiCard({ icon: "bi-calculator",     label: "Coût matière par lampe",  value: perLamp ? money(Math.round(perLamp * 10) / 10) : "—" }),
    alertKpi(alerts)
  ].join("");

  $("#stockHint").textContent = used.orders
    ? `${plural(used.items, "lampe")} · ${plural(used.orders, "commande")} en production ou terminée${used.orders > 1 ? "s" : ""} · ${money(Math.round(consumed))} de matières consommées`
    : "Les matières sont décomptées au passage en production.";

  const visible = filtered ? alerts : table;
  $("#stockBody").innerHTML = visible.length
    ? visible.map((r) => {
      const [tone, icon, label] = STATE_BADGE[r.state];
      const quiet = !r.active && r.state !== "ok";
      return `
      <tr class="stock-row${r.active ? ` ${tone}` : ""}">
        <td class="lead" data-label="Matière">
          <div class="d-flex align-items-center gap-2">
            <span class="mat-ico"><i class="bi ${r.icon}"></i></span>
            <div>
              <div class="fw-bold">${esc(r.label)}</div>
              <small>${esc(r.unit)}${r.tracked ? ` · ${r.perItem ? `${r.perItem}/lampe` : ""}${r.perItem && r.perOrder ? " + " : ""}${r.perOrder ? `${r.perOrder}/commande` : ""}` : " · hors suivi"}</small>
              ${r.socle ? `<small>${plural(r.lamps, "lampe")} avec cette finition</small>` : ""}
            </div>
          </div>
        </td>
        <td class="num muted" data-label="Acheté">${fmtQty(r.qty)}</td>
        <td class="num" data-label="Consommé">
          <span>${r.tracked || r.out ? fmtQty(r.out) : "—"}
          ${r.before ? `<small>${fmtQty(r.before)} avant 1<sup>er</sup> achat</small>` : ""}
          ${r.missing ? `<small>Manque passé : ${fmtQty(r.missing)}</small>` : ""}</span>
        </td>
        <td class="num stock-left" data-label="Restant">
          <span><b>${fmtQty(r.left)}</b>${r.fresh ? `<small>dont ${fmtQty(r.fresh)} neuf</small>` : ""}</span>
        </td>
        <td class="num muted" data-label="Coût moyen">${money(Math.round(r.avg * 100) / 100)}</td>
        <td class="num" data-label="Valeur">${money(Math.round(r.value))}</td>
        <td data-label="Autonomie">${r.runway === null
            ? `<span class="muted">—</span>`
            : `<span class="muted">${r.runway} commande${r.runway > 1 ? "s" : ""}</span>`}</td>
        <td class="stock-state" data-label="État">
          <div><span class="pill ${quiet ? "" : tone}"><i class="bi ${quiet ? "bi-bell-slash" : icon}"></i>${quiet && r.state === "low" ? "Stock bas" : label}</span>
          ${r.reason ? `<small>${esc(r.reason)}</small>` : ""}
          ${r.socle ? `<small>${r.state === "out" ? "Grisé" : "Proposé"} en boutique</small>` : ""}</div>
        </td>
        <td class="acts">${LIVE_KINDS.some((k) => k.key === r.key) ? `
          <button type="button" class="icon-btn" data-buy-kind="${esc(r.key)}" title="Nouvel achat · ${esc(r.label)}" aria-label="Acheter · ${esc(r.label)}"><i class="bi bi-cart-plus"></i></button>` : ""}</td>
      </tr>`;
    }).join("")
    : emptyRow(9, filtered ? "bi-check2-circle" : "bi-boxes", filtered
      ? "Aucune alerte active. Choisissez « Tout » pour voir le stock." : "Aucune matière achetée pour le moment.");
}

$("#stockAll").addEventListener("click", () => { alertsOnly = false; renderStockViews(); });
$("#stockAlertsOnly").addEventListener("click", () => { alertsOnly = true; renderStockViews(); });
$("#stockMore button").addEventListener("click", (e) => {
  const page = stockPages[e.currentTarget.dataset.source];
  if (!page?.loadMore || page.loading) return;
  page.loading = true;
  e.currentTarget.disabled = true;
  e.currentTarget.textContent = "Chargement…";
  page.loadMore();
});
$("#stockBuy").addEventListener("click", () => openSupply(null));
$("#stockBody").addEventListener("click", (e) => {
  const b = e.target.closest("[data-buy-kind]");
  if (b) openSupply(null, b.dataset.buyKind);
});

const fmtQty = (n) => (Number.isInteger(n) ? String(n) : (Math.round(n * 100) / 100).toLocaleString("fr-FR"));

/* ---------------------------- historique mensuel automatique --- */
/* Aucun bouton à presser : dès que la console est ouverte, chaque mois
   est relevé tout seul dans Firestore (collection « stockHistory »).
   • Le mois en cours est tenu à jour à chaque mouvement du magasin.
   • Un mois terminé est clôturé automatiquement, recalculé à sa date de
     fin, puis figé : il n'est plus jamais réécrit sans vous.
   • Les mois manquants sont reconstitués depuis les achats et les
     commandes datés, et signalés comme tels.                         */
const HISTORY_MAX_MONTHS = 36;
let historyMonth = "";            // mois affiché ("" = mois en cours)
let historyTimer = 0;
let historySyncing = false;
let historyLastSync = "";
let historyError = "";

const monthEndIso = (key) => monthStart(shiftMonth(key, 1)).toISOString();
const monthStartIso = (key) => monthStart(key).toISOString();
const daysInMonth = (key) => {
  const d = monthStart(key);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
};

/* Empreinte stable d'un relevé, pour n'écrire que ce qui a changé. */
function stableText(v) {
  if (Array.isArray(v)) return `[${v.map(stableText).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${k}:${stableText(v[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
function hashText(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/* Relevé d'un mois, calculé depuis la chronologie du magasin. */
function buildStockSnapshot(month) {
  const live = month === currentMonth();
  const end = live ? "" : monthEndIso(month);
  const start = monthStartIso(month);
  const rows = stockTable(stockRows(end));
  const opening = Object.fromEntries(stockRows(start).map((r) => [r.key, r]));
  const consumed = (r) => num(r?.out) + num(r?.missing) + num(r?.before);

  const inMonth = (at) => monthKey(at) === month;
  const purchases = stockSource("supplies").filter((s) => inMonth(s.createdAt));
  const bought = {};
  purchases.forEach((s) => { const k = s.kind || "autre"; bought[k] = num(bought[k]) + num(s.qty); });
  const events = consumptionTimeline().filter((e) => inMonth(e.at));

  const snapRows = rows.map((r) => {
    const o = opening[r.key];
    return {
      key: r.key, label: r.label, unit: r.unit || "", icon: r.icon || "bi-box",
      opening: round2(o ? o.left : 0),
      purchased: round2(bought[r.key] || 0),
      used: round2(Math.max(0, consumed(r) - consumed(o))),
      left: round2(r.left), avg: round2(r.avg), value: round2(r.value),
      min: round2(r.min), runway: r.runway ?? null, tracked: !!r.tracked, state: r.state || "ok"
    };
  });
  const totals = {
    openingValue: round2(snapRows.reduce((a, r) => a + Math.max(0, r.opening) * r.avg, 0)),
    stockValue: round2(snapRows.reduce((a, r) => a + r.value, 0)),
    purchaseCount: purchases.length,
    purchasesValue: round2(supplyCost(purchases)),
    producedOrders: events.length,
    producedLamps: events.reduce((a, e) => a + num(e.items), 0),
    reorderCount: snapRows.filter((r) => r.state !== "ok").length,
    outCount: snapRows.filter((r) => r.state === "out").length
  };
  return { rows: snapRows, totals, sig: hashText(stableText({ rows: snapRows, totals })) };
}

/* Mois couverts par des données complètes (la fenêtre temps réel peut
   tronquer les plus anciens : ceux-là ne sont pas reconstitués).    */
function historyMonths() {
  const now = currentMonth();
  const floor = shiftMonth(now, -(HISTORY_MAX_MONTHS - 1));
  if (!stockReady()) {
    const saved = state.stockHistory.map((r) => r.month).filter((m) => m >= floor && m < now);
    return [...new Set([...saved, now])].sort();
  }
  const dates = [
    ...stockSource("supplies").map((s) => monthKey(s.createdAt)),
    ...consumptionTimeline().map((e) => monthKey(e.at)),
    ...state.stockHistory.map((r) => r.month)
  ].filter(Boolean).sort();
  let first = dates[0] || now;
  if (first < floor) first = floor;
  const list = [];
  for (let m = first; m <= now; m = shiftMonth(m, 1)) list.push(m);
  return list;
}

function scheduleStockHistorySync(delay = 2500) {
  clearTimeout(historyTimer);
  historyTimer = setTimeout(syncStockHistory, delay);
}

async function syncStockHistory() {
  if (historySyncing) return;
  if (!stockReady() || !state.ready.stockHistory) return;
  historySyncing = true;
  renderHistoryStatus();
  const known = Object.fromEntries(state.stockHistory.map((r) => [r.month, r]));
  const now = currentMonth();
  try {
    for (const month of historyMonths()) {
      if (!stockReady() || !state.ready.stockHistory) return;
      const rec = known[month];
      if (rec?.status === "clôturé") continue;   // figé
      const snap = buildStockSnapshot(month);
      const closing = month < now;
      if (!closing && rec?.sig === snap.sig) continue;          // rien n'a bougé
      const stamp = new Date().toISOString();
      await saveStockHistory(month, {
        ...snap,
        status: closing ? "clôturé" : "en cours",
        source: rec ? (rec.source || "auto") : (closing ? "reconstitué" : "auto"),
        capturedAt: stamp,
        closedAt: closing ? stamp : null,
        firstSeenAt: rec?.firstSeenAt || rec?.capturedAt || stamp
      });
    }
    historyError = "";
    historyLastSync = new Date().toISOString();
  } catch (err) {
    historyError = err?.message || "synchronisation impossible";
    console.warn("Historique du stock :", err);
  } finally {
    historySyncing = false;
    renderHistoryStatus();
  }
}

/* Le changement de mois arrive aussi console ouverte. */
setInterval(() => scheduleStockHistorySync(0), 10 * 60 * 1000);

/* Le relevé courant peut être en retard sur le dernier mouvement. */
function historyRecord(month) {
  const saved = state.stockHistory.find((r) => r.month === month);
  if (saved && (month < currentMonth() || saved.status === "clôturé")) return saved;
  if (!stockReady()) return null;
  const snap = buildStockSnapshot(month);
  if (saved?.sig === snap.sig) return saved;
  return { month, ...snap, status: month < currentMonth() ? "clôturé" : "en cours", source: "calcul", pending: true };
}

const unitOf = (n, unit) => (Math.abs(num(n)) > 1 && unit && !/[sx]$/.test(unit) ? `${unit}s` : unit || "");
const relTime = (iso) => {
  const s = Math.round((Date.now() - new Date(iso)) / 1000);
  if (!Number.isFinite(s)) return "";
  if (s < 45) return "à l'instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`;
  return `le ${fmtDate(iso)}`;
};

function renderHistoryStatus() {
  const el = $("#stockHistorySync");
  if (!el) return;
  let tone = "ok", icon = "bi-cloud-check", text = "Enregistrement automatique actif";
  if (historySyncing) { tone = "busy"; icon = "bi-arrow-repeat"; text = "Synchronisation de l'historique…"; }
  else if (historyError) { tone = "bad"; icon = "bi-cloud-slash"; text = `Historique non synchronisé : ${historyError}`; }
  else if (!stockReady() || !state.ready.stockHistory) { tone = "busy"; icon = "bi-hourglass-split"; text = "En attente de données complètes"; }
  else if (historyLastSync) text = `Synchronisé ${relTime(historyLastSync)}`;
  el.className = `history-sync ${tone}`;
  el.innerHTML = `<i class="bi ${icon}"></i><span>${esc(text)}</span>`;
}

const STATE_BADGE = {
  ok: ["ok", "bi-check2-circle", "Disponible"],
  low: ["warn", "bi-exclamation-triangle", "À réassortir"],
  out: ["bad", "bi-x-octagon", "Rupture"]
};
const liveRecord = (r) => r.month === currentMonth() && r.status !== "clôturé";

/* Analyse lisible du mois : tendances, ruptures et commandes conseillées. */
function historyInsights(rec, prev) {
  const tips = [];
  const t = rec.totals || {};
  const rows = Array.isArray(rec.rows) ? rec.rows : [];
  const live = liveRecord(rec);
  const prevRows = Object.fromEntries((prev?.rows || []).map((r) => [r.key, r]));

  if (prev) {
    const dv = num(t.stockValue) - num(prev.totals?.stockValue);
    if (Math.abs(dv) >= 1) tips.push({ tone: dv > 0 ? "up" : "down", icon: dv > 0 ? "bi-graph-up-arrow" : "bi-graph-down-arrow",
      text: `Valeur du magasin ${dv > 0 ? "en hausse" : "en baisse"} de <b>${money(Math.round(Math.abs(dv)))}</b> par rapport à ${esc(monthLabel(prev.month))}.` });
    const dl = num(t.producedLamps) - num(prev.totals?.producedLamps);
    if (dl && num(prev.totals?.producedLamps)) {
      const pct = Math.round((dl / num(prev.totals.producedLamps)) * 100);
      tips.push({ tone: dl > 0 ? "up" : "info", icon: "bi-lightning-charge",
        text: `Production ${dl > 0 ? "en hausse" : "en recul"} de <b>${Math.abs(pct)} %</b> (${plural(num(t.producedLamps), "lampe")} contre ${num(prev.totals.producedLamps)}).` });
    }
  }

  const top = rows.filter((r) => r.used > 0).sort((a, b) => b.used * b.avg - a.used * a.avg)[0];
  if (top) tips.push({ tone: "info", icon: "bi-fire",
    text: `Matière la plus consommée : <b>${esc(top.label)}</b> (${fmtQty(top.used)} ${esc(unitOf(top.used, top.unit))}${prevRows[top.key] ? `, contre ${fmtQty(prevRows[top.key].used)} le mois précédent` : ""}).` });

  rows.filter((r) => r.state === "out" && (!live || r.active)).forEach((r) => tips.push({ tone: "bad", icon: "bi-x-octagon",
    text: `<b>${esc(r.label)}</b> ${live
      ? `est en rupture${supplyKind(r.key).socle ? " : la finition est grisée en boutique" : ""}`
      : "était en rupture à la clôture"}${r.left < 0 ? " (consommé sans stock enregistré)" : ""}.` }));

  if (live) {
    const now = new Date();
    const elapsed = Math.max(1, now.getDate());
    rows.filter((r) => r.forecast && r.tracked && r.used > 0).forEach((r) => {
      const daily = r.used / elapsed;
      const days = Math.floor(Math.max(0, r.left) / daily);
      const need = Math.ceil(daily * 30 + num(r.min) - Math.max(0, r.left));
      if (days <= 21) {
        const when = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
        tips.push({ tone: days <= 7 ? "bad" : "warn", icon: "bi-cart-plus",
          text: `<b>${esc(r.label)}</b> : épuisement estimé ${days ? `vers le <b>${when.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</b>` : "<b>dès maintenant</b>"} au rythme actuel${need > 0 ? ` — commander environ <b>${need} ${esc(unitOf(need, r.unit))}</b> pour tenir 30 jours` : ""}.` });
      }
    });
  }
  if (!tips.length) tips.push({ tone: "info", icon: "bi-info-circle", text: "Pas de tendance à signaler pour ce mois." });
  return tips.slice(0, 6);
}

function renderStockHistory(currentTable) {
  const strip = $("#stockHistoryMonths");
  if (!strip) return;
  renderHistoryStatus();
  const months = historyMonths();
  const now = currentMonth();
  if (!historyMonth || !months.includes(historyMonth)) historyMonth = now;

  const records = months.map(historyRecord).filter(Boolean);
  const peak = Math.max(1, ...records.map((r) => num(r.totals?.stockValue)));
  strip.innerHTML = records.slice().reverse().map((r) => {
    const v = num(r.totals?.stockValue);
    const live = liveRecord(r);
    const alert = num(r.totals?.reorderCount) > 0;
    const d = monthStart(r.month);
    return `<button type="button" role="tab" class="month-chip${r.month === historyMonth ? " active" : ""}${live ? " live" : ""}"
        data-month="${r.month}" aria-selected="${r.month === historyMonth}" title="${esc(monthLabel(r.month))} · ${money(Math.round(v))}">
        <span class="bar"><i style="height:${Math.max(6, Math.round((v / peak) * 100))}%"></i></span>
        <span class="m">${esc(monthShort(r.month))}</span><span class="y">${d.getFullYear()}</span>
        <span class="dot ${live ? "live" : alert ? "warn" : "ok"}"></span>
      </button>`;
  }).join("");

  const rec = records.find((r) => r.month === historyMonth);
  const prevKey = shiftMonth(historyMonth, -1);
  const prev = records.find((r) => r.month === prevKey);
  const title = $("#stockHistoryTitle");
  const meta = $("#stockHistoryAt");
  $("#historyExport").disabled = !rec;
  $("#historyPrev").disabled = !records.some((r) => r.month < historyMonth);
  $("#historyNext").disabled = !months.some((m) => m > historyMonth);
  if (!rec) {
    title.textContent = monthLabel(historyMonth);
    meta.textContent = "En attente des données complètes du magasin.";
    $("#stockHistorySummary").innerHTML = "";
    $("#stockHistoryInsights").innerHTML = "";
    $("#stockHistoryBody").innerHTML = emptyRow(8, "bi-hourglass-split", "Préparation de l'historique…");
    return;
  }

  const live = liveRecord(rec);
  title.innerHTML = `${esc(monthLabel(rec.month))} <span class="pill ${live ? "info" : "ok"}"><i class="bi ${live ? "bi-broadcast" : "bi-lock"}"></i>${live ? "En cours" : "Clôturé"}</span>${
    rec.source === "reconstitué" ? ` <span class="pill"><i class="bi bi-magic"></i>Reconstitué</span>` : ""}`;
  meta.textContent = rec.pending ? "Calcul en direct · relevé non synchronisé"
    : live ? `Mis à jour automatiquement ${relTime(rec.capturedAt)} · se clôturera seul le 1er ${monthLabel(shiftMonth(rec.month, 1))}`
    : rec.source === "reconstitué" ? `Reconstitué depuis les achats et commandes datés · clôturé le ${fmtDateTime(rec.closedAt || rec.capturedAt)}`
    : `Clôturé automatiquement le ${fmtDateTime(rec.closedAt || rec.capturedAt)} · valeurs figées`;

  const t = rec.totals || {};
  /* Vue locale uniquement : le CSV et les relevés conservent l'état de référence. */
  const rawRows = Array.isArray(rec.rows) ? rec.rows : [];
  /* Les valeurs arrondies du relevé ne doivent pas franchir un seuil
     différent de celui du tableau de l'atelier. */
  const current = live ? currentTable || stockTable().map(stockViewRow) : [];
  const displayRows = live ? rawRows.map((r) => ({ ...r, ...current.find((row) => row.key === r.key) })) : rawRows;
  const dv = num(t.stockValue) - num(t.openingValue);
  const days = live ? new Date().getDate() : daysInMonth(rec.month);
  $("#stockHistorySummary").innerHTML = [
    kpiCard({ icon: "bi-boxes", label: live ? "Valeur actuelle du stock" : "Valeur à la clôture", value: money(Math.round(num(t.stockValue))),
      delta: Math.abs(dv) >= 1 ? { dir: dv >= 0 ? "up" : "down", text: `${dv >= 0 ? "+" : "−"}${money(Math.round(Math.abs(dv)))} depuis le 1er` } : null,
      note: `Ouverture : ${money(Math.round(num(t.openingValue)))}` }),
    kpiCard({ icon: "bi-bag-plus", label: "Achats du mois", value: money(Math.round(num(t.purchasesValue))), note: plural(num(t.purchaseCount), "achat") }),
    kpiCard({ icon: "bi-lightning-charge", label: "Production du mois", value: plural(num(t.producedLamps), "lampe"),
      note: `${plural(num(t.producedOrders), "commande")} · ${(num(t.producedLamps) / Math.max(1, days)).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}/jour` }),
    live ? alertKpi(displayRows.filter((r) => r.active))
      : kpiCard({ icon: "bi-exclamation-triangle", label: "À réassortir à la clôture", value: num(t.reorderCount),
      tone: num(t.outCount) ? "bad" : num(t.reorderCount) ? "warn" : "", note: num(t.outCount) ? plural(num(t.outCount), "rupture") : "Aucune rupture" })
  ].join("");

  $("#stockHistoryInsights").innerHTML = historyInsights({ ...rec, rows: displayRows }, prev).map((tip, i) =>
    `<li class="insight ${tip.tone}" style="--i:${i}"><i class="bi ${tip.icon}"></i><span>${tip.text}</span></li>`).join("");

  const prevRows = Object.fromEntries((prev?.rows || []).map((r) => [r.key, r]));
  const rows = displayRows.filter((r) =>
    r.opening || r.purchased || r.used || r.left || r.state !== "ok");
  $("#stockHistoryBody").innerHTML = rows.length ? rows.map((r) => {
    const [tone, icon, label] = STATE_BADGE[r.state] || STATE_BADGE.ok;
    const quiet = live && !r.active && r.state !== "ok";
    const cap = Math.max(1, num(r.opening) + num(r.purchased));
    const fill = Math.max(0, Math.min(100, Math.round((Math.max(0, num(r.left)) / cap) * 100)));
    const p = prevRows[r.key];
    const trend = p && (p.used || r.used)
      ? (() => {
          const d = num(r.used) - num(p.used);
          if (Math.abs(d) < 0.01) return `<span class="trend flat"><i class="bi bi-dash"></i>stable</span>`;
          return `<span class="trend ${d > 0 ? "up" : "down"}"><i class="bi bi-arrow-${d > 0 ? "up" : "down"}-right"></i>${d > 0 ? "+" : "−"}${fmtQty(Math.abs(d))}</span>`;
        })()
      : `<span class="trend flat">—</span>`;
    return `<tr>
      <td data-label="Matière"><div class="d-flex align-items-center gap-2"><span class="mat-ico"><i class="bi ${esc(r.icon)}"></i></span>
        <div><div class="fw-bold">${esc(r.label)}</div><div class="muted">${esc(r.unit)}</div></div></div></td>
      <td class="num" data-label="Ouverture">${fmtQty(num(r.opening))}</td>
      <td class="num in" data-label="Entrées">${r.purchased ? `+${fmtQty(num(r.purchased))}` : "0"}</td>
      <td class="num out" data-label="Sorties">${r.used ? `−${fmtQty(num(r.used))}` : "0"}</td>
      <td class="num" data-label="${live ? "Actuel" : "Clôture"}"><div class="fw-bold">${fmtQty(num(r.left))}</div>
        <div class="fill-meter ${quiet ? "quiet" : tone}" aria-hidden="true"><i style="width:${fill}%"></i></div></td>
      <td class="num" data-label="Valeur">${money(Math.round(num(r.value) * 10) / 10)}</td>
      <td class="num" data-label="vs mois précédent">${trend}</td>
      <td data-label="État"><span class="pill ${quiet ? "" : tone}"><i class="bi ${quiet ? "bi-bell-slash" : icon}"></i>${quiet && r.state === "low" ? "Stock bas" : label}</span></td>
    </tr>`;
  }).join("") : emptyRow(8, "bi-boxes", "Aucun mouvement de matière ce mois-là.");
}

function selectHistoryMonth(month) {
  historyMonth = month;
  renderStockHistory();
  $(`#stockHistoryMonths [data-month="${month}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: motionOk() ? "smooth" : "auto" });
}

$("#stockHistoryMonths")?.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-month]");
  if (chip) selectHistoryMonth(chip.dataset.month);
});
$("#stockHistoryMonths")?.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  e.preventDefault();
  const months = historyMonths();
  const i = months.indexOf(historyMonth) + (e.key === "ArrowLeft" ? -1 : 1);
  if (months[i]) { selectHistoryMonth(months[i]); $(`#stockHistoryMonths [data-month="${months[i]}"]`)?.focus(); }
});
function moveHistory(step) {
  const months = historyMonths();
  const target = months[months.indexOf(historyMonth) + step];
  if (target) selectHistoryMonth(target);
}
$("#historyPrev")?.addEventListener("click", () => moveHistory(-1));
$("#historyNext")?.addEventListener("click", () => moveHistory(1));
$("#historyToday")?.addEventListener("click", () => selectHistoryMonth(currentMonth()));

$("#historyExport")?.addEventListener("click", () => {
  const rec = historyRecord(historyMonth);
  if (!rec) return;
  const head = ["Matière", "Unité", "Ouverture", "Entrées", "Sorties", "Clôture", "Coût moyen", "Valeur", "État"];
  const lines = (rec.rows || []).map((r) => [r.label, r.unit, r.opening, r.purchased, r.used, r.left, r.avg, r.value,
    (STATE_BADGE[r.state] || STATE_BADGE.ok)[2]]);
  const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = `stock-${rec.month}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

/* ------------------------------------------- journal des achats --- */
/* Le journal affiche le mois choisi (par défaut le mois en cours) ; les
   achats plus anciens restent dans le magasin et dans les archives.  */
fillFilter($("#supplyFilter"), SUPPLY_KINDS, "Toutes les matières");

function fillSupplyMonths() {
  const now = currentMonth();
  const keys = new Set([now, ...state.supplies.map((s) => monthKey(s.createdAt)).filter(Boolean)]);
  if (state.supplyMonth !== "all") keys.add(state.supplyMonth);
  const list = [...keys].sort().reverse();
  const html = list.map((k) =>
    `<option value="${k}">${k === now ? `Ce mois-ci · ${monthLabel(k)}` : monthLabel(k)}</option>`).join("") +
    `<option value="all">Tout l'historique</option>`;
  const sel = $("#supplyMonth");
  if (sel.innerHTML !== html) sel.innerHTML = html;
  sel.value = state.supplyMonth;
}

function filteredSupplies() {
  const q = $("#supplySearch").value.trim().toLowerCase();
  const kind = $("#supplyFilter").value;
  const month = state.supplyMonth;
  return state.supplies.filter((s) => {
    if (month !== "all" && monthKey(s.createdAt) !== month) return false;
    if (kind && (s.kind || "autre") !== kind) return false;
    if (!q) return true;
    return [s.title, s.supplier, s.note].join(" ").toLowerCase().includes(q);
  });
}

function lastUseAt() {
  const timeline = consumptionTimeline();
  return timeline.length ? timeline[timeline.length - 1].at : "";
}

function supplyRow(s, lastUse) {
  return `
      <tr>
        <td class="muted" data-label="Date">${fmtDate(s.createdAt)}</td>
        <td class="lead" data-label="Désignation">
          <div class="fw-bold">${esc(s.title || "—")}
            ${lastUse && String(s.createdAt) > lastUse
              ? `<span class="pill ok"><i class="bi bi-stars"></i>Neuf</span>` : ""}
          </div>
          ${s.note ? `<div class="muted" style="font-size:.72rem">${esc(s.note)}</div>` : ""}
        </td>
        <td class="muted" data-label="Matière">${esc(supplyKind(s.kind).label)}</td>
        <td class="muted" data-label="Fournisseur">${esc(s.supplier || "—")}</td>
        <td class="num" data-label="Quantité">${fmtQty(num(s.qty))} ${esc(s.unit || "")}</td>
        <td class="num muted" data-label="Prix unitaire">${money(num(s.price))}</td>
        <td class="num fw-bold" data-label="Total">${money(num(s.total))}</td>
        <td class="acts">
          <button class="icon-btn sm" type="button" data-edit-supply="${esc(s._id)}" aria-label="Modifier l'achat">
            <i class="bi bi-pencil"></i></button>
        </td>
      </tr>`;
}

function renderSupplies() {
  fillSupplyMonths();
  const rows = filteredSupplies();
  const lastUse = lastUseAt();
  const month = state.supplyMonth;
  const now = currentMonth();
  const total = supplyCost(rows);
  const period = month === "all" ? "sur tout l'historique" : month === now ? "ce mois-ci" : `en ${monthLabel(month)}`;

  $("#supplySum").innerHTML = `
    <span><i class="bi bi-receipt"></i> ${plural(rows.length, "achat")} ${period}</span>
    <strong>${money(Math.round(total * 100) / 100)}</strong>
    ${month !== "all" && month !== now
      ? `<button type="button" class="link-btn" data-arch-open="${month}"><i class="bi bi-archive"></i> Voir l'archive du mois</button>`
      : ""}`;

  const any = state.supplies.some((s) => month === "all" || monthKey(s.createdAt) === month);
  $("#suppliesBody").innerHTML = rows.length
    ? rows.map((s) => supplyRow(s, lastUse)).join("")
    : any
      ? emptyRow(8, "bi-funnel", "Aucun achat ne correspond à ce filtre.")
      : emptyRow(8, "bi-receipt-cutoff", month === now
        ? "Aucun achat ce mois-ci. Les achats précédents restent comptés dans le magasin."
        : "Aucun achat sur cette période.");
}

$("#supplySearch").addEventListener("input", renderSupplies);
$("#supplyFilter").addEventListener("change", renderSupplies);
$("#supplyMonth").addEventListener("change", (e) => {
  state.supplyMonth = e.target.value || currentMonth();
  renderSupplies();
});

/* ------------------------------------------------ saisie achat --- */
const supplyModal = new bootstrap.Modal($("#supplyModal"));
let editingSupply = null;

$("#sKind").innerHTML = LIVE_KINDS
  .map((k) => `<option value="${k.key}">${esc(k.label)}</option>`).join("");

function supplyTotal() {
  return Math.round(num($("#sQty").value) * num($("#sPrice").value) * 100) / 100;
}

function refreshSupplyTotal() {
  const t = supplyTotal();
  $("#sTotal").textContent = t > 0 ? `Total de l'achat : ${money(t)}` : "Total : —";
}

$$("#sQty, #sPrice").forEach((f) => f.addEventListener("input", refreshSupplyTotal));

/* Changer de matière propose l'unité et la consommation habituelles. */
$("#sKind").addEventListener("change", () => {
  const def = supplyKind($("#sKind").value);
  if (!$("#sTitle").value.trim()) $("#sTitle").value = def.label;
  $("#sUnit").value = def.unit;
  $("#sPerItem").value = def.perItem;
  $("#sPerOrder").value = def.perOrder;
});

function openSupply(s, kind = "") {
  editingSupply = s?._id || null;
  const def = supplyKind(s?.kind || kind);
  const current = kind && stockReady() ? stockRows().find((r) => r.key === kind) : null;
  $("#supplyTitle").textContent = s ? "Modifier l'achat" : "Nouvel achat";
  $$("[data-serr]").forEach((e) => (e.textContent = ""));

  /* L'ancienne matière « socle » n'est plus proposée à la création,
     mais modifier un ancien achat doit conserver sa clé. */
  $("#sKind option[data-legacy]")?.remove();
  if (s?.kind && !LIVE_KINDS.some((k) => k.key === s.kind)) {
    const option = new Option(def.legacy ? def.label : s.kind, s.kind);
    option.dataset.legacy = "";
    $("#sKind").add(option);
  }
  $("#sKind").value = s?.kind || def.key;
  $("#sTitle").value = s?.title || (kind ? def.label : "");
  $("#sQty").value = s?.qty ?? "";
  $("#sUnit").value = s?.unit || current?.unit || def.unit;
  $("#sPrice").value = s?.price ?? "";
  $("#sDate").value = isoDay(s?.createdAt || new Date());
  $("#sSupplier").value = s?.supplier || "";
  $("#sMin").value = s?.min ?? "";
  $("#sPerItem").value = s ? num(s.perItem) : current?.perItem ?? def.perItem;
  $("#sPerOrder").value = s ? num(s.perOrder) : current?.perOrder ?? def.perOrder;
  $("#sNote").value = s?.note || "";
  $("#supplyDelete").classList.toggle("d-none", !s);

  refreshSupplyTotal();
  supplyModal.show();
}

$("#newSupply").addEventListener("click", () => openSupply(null));

/* Modifier un achat depuis le journal ou depuis les archives. */
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-edit-supply]");
  if (!b) return;
  const s = findSupply(b.dataset.editSupply);
  if (s) openSupply(s);
});

$("#supplyForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $$("[data-serr]").forEach((el) => (el.textContent = ""));

  const title = $("#sTitle").value.trim();
  const qty = num($("#sQty").value);
  const price = num($("#sPrice").value);
  let bad = false;
  const fail = (k, msg) => { $(`[data-serr="${k}"]`).textContent = msg; bad = true; };

  if (title.length < 2) fail("title", "Donnez un nom à cet achat.");
  if (!(qty > 0)) fail("qty", "Quantité supérieure à 0.");
  if (!(price > 0)) fail("price", "Prix unitaire supérieur à 0.");
  if (!$("#sMin").validity.valid) fail("min", "Le seuil doit être positif ou nul.");
  if ([$("#sPerItem"), $("#sPerOrder")].some((f) => f.validity.badInput || f.validity.rangeUnderflow))
    fail("consumption", "La consommation doit être positive ou nulle.");
  if (bad) return;

  const typed = $("#sDate").value;
  const prevSupply = editingSupply ? findSupply(editingSupply) : null;
  /* Date inchangée : on garde l'horodatage d'origine (ordre du magasin). */
  const createdAt = prevSupply && typed === isoDay(prevSupply.createdAt)
    ? prevSupply.createdAt
    : (!typed || typed === isoDay(new Date()) ? new Date() : new Date(`${typed}T12:00:00`)).toISOString();
  const record = {
    kind: $("#sKind").value,
    title,
    unit: $("#sUnit").value.trim() || supplyKind($("#sKind").value).unit,
    qty, price,
    total: Math.round(qty * price * 100) / 100,
    supplier: $("#sSupplier").value.trim(),
    min: num($("#sMin").value),
    perItem: num($("#sPerItem").value),
    perOrder: num($("#sPerOrder").value),
    note: $("#sNote").value.trim(),
    createdAt
  };

  const btn = $("#supplySave");
  btn.disabled = true;
  try {
    if (editingSupply) {
      await patchDoc(COL.supplies, editingSupply, record);
      if (prevSupply) Object.assign(prevSupply, record);
    } else {
      await addSupply(record);
    }
    supplyModal.hide();
    /* Le journal suit l'achat saisi, même daté d'un autre mois. */
    const month = monthKey(createdAt);
    if (state.supplyMonth !== "all") state.supplyMonth = month;
    toast(`${title} · ${money(record.total)} enregistré${month !== currentMonth() ? ` en ${monthLabel(month)}` : ""}`, "bi-bag-check");
    renderAll();
  } catch (err) {
    $("[data-serr='title']").textContent = "Enregistrement refusé : " + (err?.message || "erreur");
  } finally {
    btn.disabled = false;
  }
});

$("#supplyDelete").addEventListener("click", async () => {
  if (!editingSupply) return;
  if (!confirm("Supprimer définitivement cet achat ? Le stock sera recalculé.")) return;
  try {
    await removeDoc(COL.supplies, editingSupply);
    const gone = editingSupply;
    state.supplies = state.supplies.filter((s) => s._id !== gone);
    Object.values(monthCache).forEach((c) => { c.supplies = c.supplies.filter((s) => s._id !== gone); });
    supplyModal.hide();
    toast("Achat supprimé", "bi-trash3");
    renderAll();
  } catch (err) {
    toast("Suppression impossible : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  }
});

/* =========================== 09 · REVENUS ============================ */
/* Chaque mois a son propre compte : livré hors livraison − 5 DT par
   annulation − achats de matières. Une vente compte dans le mois où
   elle a été livrée (paiement à la livraison).                      */
function revenueSeries(months) {
  const end = currentMonth();
  const slots = [];
  for (let i = months - 1; i >= 0; i--) {
    const key = shiftMonth(end, -i);
    const f = monthFigures(key);
    slots.push({ ...f, label: monthShort(key), full: monthLabel(key), isNow: i === 0, revenue: Math.round(f.net) });
  }
  return slots;
}

function barsHtml(series) {
  const max = Math.max(...series.map((s) => Math.abs(s.revenue)), 1);
  return `<div class="bars">${series.map((s) => `
    <div class="bar-col ${s.isNow ? "is-now" : ""} ${s.revenue < 0 ? "is-down" : ""}" title="${esc(s.full)} — ${money(s.revenue)}${s.cost ? ` · ${money(s.cost)} d'annulations` : ""}${s.supplies ? ` · ${money(Math.round(s.supplies))} d'achats` : ""}">
      <span class="bar-val">${s.revenue ? money(s.revenue) : ""}</span>
      <div class="bar-track"><i class="bar-fill" style="--h:${Math.round((Math.abs(s.revenue) / max) * 100)}%"></i></div>
      <span class="bar-x">${esc(s.label)}</span>
    </div>`).join("")}</div>`;
}

function renderRevenue() {
  const months = Number($("#revRange").value) || 12;
  const series = revenueSeries(months);
  const net = series.reduce((a, s) => a + s.revenue, 0);
  const gross = series.reduce((a, s) => a + s.gross, 0);
  const cost = series.reduce((a, s) => a + s.cost, 0);
  const buys = series.reduce((a, s) => a + s.supplies, 0);
  const lost = series.reduce((a, s) => a + s.cancelled, 0);
  const done = series.reduce((a, s) => a + s.delivered, 0);

  $("#revKpis").innerHTML = [
    kpiCard({ icon: "bi-cash-stack", label: `Résultat net sur ${months} mois`, value: money(Math.round(net)), tone: net < 0 ? "neg" : "" }),
    kpiCard({ icon: "bi-truck",      label: "Encaissé hors livraison", value: money(Math.round(gross)), note: plural(done, "livraison") }),
    kpiCard({ icon: "bi-bag-dash",   label: "Achats matières", value: money(Math.round(buys)) }),
    kpiCard({ icon: "bi-x-octagon",  label: "Annulations", value: money(cost), note: `${lost} × ${CANCEL_COST} DT` })
  ].join("");

  $("#chartRevenue").innerHTML = barsHtml(series);

  let running = 0;
  $("#revBody").innerHTML = series.map((s) => {
    running += s.revenue;
    return { s, cum: running };
  }).reverse().map(({ s, cum }) => {
    const tag = s.isNow
      ? `<span class="pill info"><i class="bi bi-broadcast"></i>En cours</span>`
      : state.archives[s.key]
        ? `<span class="pill ok"><i class="bi bi-lock"></i>Clôturé</span>`
        : "";
    return `
    <tr class="row-link" data-arch-open="${s.key}" tabindex="0" title="Ouvrir l'archive de ${esc(s.full)}">
      <td class="lead" data-label="Mois"><span class="fw-bold text-capitalize">${esc(s.full)}</span> ${tag}</td>
      <td class="num" data-label="Livrées">${s.delivered}</td>
      <td class="num" data-label="Encaissé">${s.gross ? money(Math.round(s.gross)) : "—"}</td>
      <td class="num" data-label="Annulations">${s.cost ? `<span class="neg">−${money(s.cost)}</span>` : "—"}</td>
      <td class="num" data-label="Achats">${s.supplies ? `<span class="neg">−${money(Math.round(s.supplies))}</span>` : "—"}</td>
      <td class="num fw-bold ${s.revenue < 0 ? "neg" : ""}" data-label="Net du mois">${money(s.revenue)}</td>
      <td class="num muted" data-label="Cumul">${money(Math.round(cum))}</td>
      <td class="acts"><span class="icon-btn sm" aria-hidden="true"><i class="bi bi-archive"></i></span></td>
    </tr>`;
  }).join("");

  /* Répartition par univers sur la période choisie */
  const byCat = {};
  series.forEach((s) => Object.entries(s.byCat || {}).forEach(([k, v]) => {
    byCat[k] = (byCat[k] || 0) + num(v);
  }));
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const catMax = cats[0]?.[1] || 1;
  $("#catSplitHint").textContent = `${months} derniers mois`;

  $("#catSplit").innerHTML = cats.length
    ? cats.map(([k, v], i) => `
      <div class="rank">
        <span class="pos">${i + 1}</span>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex justify-content-between gap-2">
            <span class="fw-bold" style="font-size:.84rem">${esc(k)}</span>
            <span class="muted" style="font-size:.78rem">${money(Math.round(v))}</span>
          </div>
          <div class="bar-bg"><div class="bar-fill-h" style="width:${Math.round((v / catMax) * 100)}%"></div></div>
        </div>
      </div>`).join("")
    : `<div class="empty"><i class="bi bi-pie-chart"></i>Pas encore de ventes à répartir sur cette période.</div>`;
}

$("#revRange").addEventListener("change", renderRevenue);

/* Ouvrir l'archive d'un mois (tableau des revenus, journal des achats). */
function openArchive(key) {
  state.archMonth = key;
  state.openArch = null;
  state.archFilter = "";
  $("#archSearch").value = "";
  goTo("archives");
  safeRender(renderArchives);
}
document.addEventListener("click", (e) => {
  const r = e.target.closest("[data-arch-open]");
  if (r) openArchive(r.dataset.archOpen);
});
$("#revBody").addEventListener("keydown", (e) => {
  const r = e.target.closest("[data-arch-open]");
  if (r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openArchive(r.dataset.archOpen); }
});

/* ========================== 09b · ARCHIVES ========================== */
/* Rien n'est jamais effacé : chaque mois garde ses commandes soldées,
   ses achats et sa clôture. Le mois en cours y figure aussi, en direct. */
async function ensureMonth(key) {
  if (!key || key === "all" || covered(key) || monthCache[key]) return;
  monthCache[key] = { status: "loading", orders: [], supplies: [] };
  safeRender(renderArchives);
  try {
    const from = monthStart(key).toISOString();
    const to = monthStart(shiftMonth(key, 1)).toISOString();
    const [orders, supplies] = await Promise.all([fetchOrdersOfMonth(key), fetchSuppliesBetween(from, to)]);
    monthCache[key] = { status: "ok", orders, supplies };
  } catch (err) {
    monthCache[key] = { status: "error", orders: [], supplies: [], message: err?.message || "erreur réseau" };
  }
  renderAll();
}

/* Lignes et chiffres de la période affichée. */
function archiveScope() {
  const key = state.archMonth;
  if (key !== "all") {
    const { orders, buys } = monthRows(key);
    return { orders, buys, figures: monthFigures(key) };
  }
  const seenO = new Set();
  const orders = [...state.orders, ...Object.values(monthCache).flatMap((c) => c.orders)]
    .filter((o) => isFinished(o) && !seenO.has(o._id) && seenO.add(o._id));
  const seenS = new Set();
  const buys = [...state.supplies, ...Object.values(monthCache).flatMap((c) => c.supplies)]
    .filter((s) => !seenS.has(s._id) && seenS.add(s._id));
  const figures = knownMonths().map(monthFigures).reduce((a, f) => {
    ["gross", "cost", "supplies", "net", "delivered", "cancelled", "items", "buys"]
      .forEach((k) => { a[k] = round2(num(a[k]) + num(f[k])); });
    return a;
  }, { key: "all", source: "live" });
  return { orders, buys, figures };
}

function archiveStateText(key, f) {
  const now = currentMonth();
  const cache = monthCache[key];
  if (key === "all") return `${plural(knownMonths().length, "mois", "mois")} d'activité · totaux de toutes les clôtures`;
  if (cache?.status === "loading") return "Chargement du détail de ce mois…";
  if (cache?.status === "error") return `Détail indisponible (${cache.message}) · totaux de la clôture affichés`;
  if (key === now) return `Mois en cours · mis à jour en temps réel, clôture automatique le 1er ${monthLabel(shiftMonth(key, 1))}`;
  if (key > now) return "Mois à venir · achats datés par avance";
  const snap = state.archives[key];
  if (snap) {
    const closed = String(snap.closedAt || snap.updatedAt || "");
    const fixed = String(snap.updatedAt || "");
    return `Clôturé le ${fmtDate(closed)}${fixed && isoDay(fixed) !== isoDay(closed) ? ` · corrigé le ${fmtDate(fixed)}` : ""}`;
  }
  if (state.archiveBlocked) return "Clôture non enregistrée : déployez les règles Firestore (collection « archives »)";
  return f.delivered || f.cancelled || f.buys ? "Clôture en cours d'enregistrement…" : "Aucune activité enregistrée ce mois-là";
}

function renderArchives() {
  const now = currentMonth();
  const months = knownMonths();
  const key = state.archMonth;
  if (key !== "all" && !months.includes(key)) {
    months.push(key);
    months.sort().reverse();
  }
  if (key !== "all" && !covered(key) && !monthCache[key]) queueMicrotask(() => ensureMonth(key));

  /* Sélecteur de période + navigation mois par mois */
  const sel = $("#archMonth");
  const html = months.map((k) =>
    `<option value="${k}">${monthLabel(k)}${k === now ? " · en cours" : ""}</option>`).join("") +
    `<option value="all">Toutes les périodes</option>`;
  if (sel.innerHTML !== html) sel.innerHTML = html;
  sel.value = key;
  const idx = months.indexOf(key);
  $("#archPrev").disabled = key === "all" || idx >= months.length - 1;
  $("#archNext").disabled = key === "all" || idx <= 0;

  const { orders, buys, figures: f } = archiveScope();
  $("#archTitle").textContent = key === "all" ? "Toutes les périodes" : `Archive · ${monthLabel(key)}`;
  $("#archState").textContent = archiveStateText(key, f);
  $("#archState").classList.toggle("warn-text",
    key !== "all" && key < now && !state.archives[key] && state.archiveBlocked);

  $("#archKpis").innerHTML = [
    kpiCard({ icon: "bi-cash-coin", label: "Résultat net", value: money(Math.round(f.net)), tone: f.net < 0 ? "neg" : "" }),
    kpiCard({ icon: "bi-truck", label: "Encaissé hors livraison", value: money(Math.round(f.gross)),
      note: `${plural(num(f.delivered), "livraison")} · ${plural(num(f.items), "article")}` }),
    kpiCard({ icon: "bi-bag-dash", label: "Achats matières", value: money(Math.round(f.supplies)), note: plural(num(f.buys), "achat") }),
    kpiCard({ icon: "bi-x-octagon", label: "Annulations", value: money(f.cost), note: `${num(f.cancelled)} × ${CANCEL_COST} DT` })
  ].join("");

  /* Commandes soldées */
  if (state.archFilter && !ARCH_STATUS.some((s) => s.key === state.archFilter)) state.archFilter = "";
  $("#archChips").innerHTML = chipsHtml(ARCH_STATUS, orders, state.archFilter, "data-arch-chip");
  const q = $("#archSearch").value.trim().toLowerCase();
  const rows = orders
    .filter((o) => (!state.archFilter || o.status === state.archFilter) && orderMatches(o, q))
    .sort((a, b) => closedAtOf(b).localeCompare(closedAtOf(a)));

  $("#archOrdersBody").innerHTML = rows.length
    ? rows.map((o) => `
      <tr class="${state.openArch === o._id ? "is-open" : ""}">
        <td class="ref lead" data-label="Référence">${esc(o.ref || "—")}</td>
        <td class="muted" data-label="Soldée le">${fmtDate(closedAtOf(o))}</td>
        <td data-label="Client">
          <div class="fw-bold">${esc(o.customer?.name || "—")}</div>
          <div class="muted" style="font-size:.74rem">${esc(o.customer?.phone || "")}</div>
        </td>
        <td class="muted" data-label="Articles">${plural(qtyOf(o), "article")}</td>
        <td class="num fw-bold" data-label="Encaissé">${isDelivered(o)
          ? money(earned(o))
          : `<span class="neg">−${money(CANCEL_COST)}</span>`}</td>
        <td data-label="Statut">${pill(ORDER_STATUS, o.status)}</td>
        <td class="acts">
          <button class="icon-btn sm" type="button" data-open-arch="${esc(o._id)}"
                  aria-label="Détails" aria-expanded="${state.openArch === o._id}">
            <i class="bi bi-chevron-${state.openArch === o._id ? "up" : "down"}"></i>
          </button>
        </td>
      </tr>
      ${state.openArch === o._id ? orderDetail(o, { archived: true }) : ""}`).join("")
    : orders.length
      ? emptyRow(7, "bi-funnel", "Aucune commande soldée ne correspond à ce filtre.")
      : emptyRow(7, "bi-archive", f.source === "archive"
        ? "Le détail de ce mois n'est plus disponible ; ses totaux restent conservés dans la clôture."
        : key === now
          ? "Aucune commande livrée ou annulée ce mois-ci pour le moment."
          : "Aucune commande soldée sur cette période.");

  /* Achats de la période */
  const lastUse = lastUseAt();
  const sortedBuys = [...buys].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  $("#archBuysTotal").textContent =
    `${plural(sortedBuys.length, "achat")} · ${money(Math.round(supplyCost(sortedBuys) * 100) / 100)}`;
  $("#archSuppliesBody").innerHTML = sortedBuys.length
    ? sortedBuys.map((s) => supplyRow(s, lastUse)).join("")
    : emptyRow(8, "bi-receipt-cutoff", "Aucun achat sur cette période.");
}

$("#archMonth").addEventListener("change", (e) => openArchive(e.target.value || currentMonth()));
$("#archPrev").addEventListener("click", () => {
  const months = knownMonths();
  const i = months.indexOf(state.archMonth);
  if (i >= 0 && i < months.length - 1) openArchive(months[i + 1]);
});
$("#archNext").addEventListener("click", () => {
  const months = knownMonths();
  const i = months.indexOf(state.archMonth);
  if (i > 0) openArchive(months[i - 1]);
});
$("#archSearch").addEventListener("input", renderArchives);
$("#archChips").addEventListener("click", (e) => {
  const c = e.target.closest("[data-arch-chip]");
  if (!c) return;
  state.archFilter = c.dataset.archChip;
  renderArchives();
});
$("#archOrdersBody").addEventListener("click", (e) => {
  const open = e.target.closest("[data-open-arch]");
  if (!open) return;
  state.openArch = state.openArch === open.dataset.openArch ? null : open.dataset.openArch;
  renderArchives();
});

/* Export de la période : commandes soldées et achats, une ligne chacun. */
$("#archExport").addEventListener("click", () => {
  const { orders, buys } = archiveScope();
  if (!orders.length && !buys.length) { toast("Rien à exporter sur cette période", "bi-info-circle"); return; }
  const head = ["Type", "Date", "Référence / Désignation", "Client / Fournisseur", "Statut / Matière",
    "Détail", "Encaissé", "Dépense"];
  const rows = [
    ...orders.map((o) => [
      "Commande", fmtDateTime(closedAtOf(o)), o.ref, o.customer?.name, statusDef(ORDER_STATUS, o.status).label,
      itemsOf(o).map((i) => `${i.name} x${i.qty}`).join(" | "),
      isDelivered(o) ? earned(o) : 0, isCancelled(o) ? CANCEL_COST : 0
    ]),
    ...buys.map((s) => [
      "Achat", fmtDate(s.createdAt), s.title, s.supplier, supplyKind(s.kind).label,
      `${fmtQty(num(s.qty))} ${s.unit || ""} à ${num(s.price)} DT`, 0, num(s.total)
    ])
  ];
  downloadCsv(`beteech-archive-${state.archMonth}.csv`, head, rows);
  toast(`${plural(rows.length, "ligne")} exportée${rows.length > 1 ? "s" : ""}`, "bi-download");
});

/* ======================= 10 · AUTHENTIFICATION ======================= */
const gate = $("#gate");
const shell = $("#shell");
const gateErr = $("#gateErr");

$("#gateEye").addEventListener("click", () => {
  const f = $("#gatePass");
  const show = f.type === "password";
  f.type = show ? "text" : "password";
  $("#gateEye i").className = `bi bi-eye${show ? "-slash" : ""}`;
});

function showError(msg) {
  gateErr.textContent = msg;
  gateErr.classList.remove("d-none");
}

$("#gateForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  gateErr.classList.add("d-none");

  const email = $("#gateEmail").value.trim();
  const pass = $("#gatePass").value;
  if (!email || !pass) { showError("Renseignez votre e-mail et votre mot de passe."); return; }

  const btn = $("#gateBtn");
  btn.disabled = true;
  btn.innerHTML = `<i class="bi bi-arrow-repeat spin"></i> Connexion…`;
  try {
    await signIn(email, pass);
    $("#gatePass").value = "";
  } catch (err) {
    showError(authMessage(err?.code));
  } finally {
    btn.disabled = false;
    btn.innerHTML = `<i class="bi bi-box-arrow-in-right"></i> Entrer`;
  }
});

$("#signOut").addEventListener("click", async () => {
  try { await signOutAdmin(); } catch { /* déjà déconnecté */ }
});

watchAuth((user) => {
  if (user) {
    gate.classList.add("d-none");
    shell.classList.remove("d-none");
    $("#whoAmI").textContent = user.email || "compte atelier";
    goTo(state.view);
    renderAll();
    subscribeAll();
  } else {
    stopStreams();
    shell.classList.add("d-none");
    gate.classList.remove("d-none");
    dispatchEvent(new CustomEvent("bt:admin-signout"));
    state.orders = []; state.quotes = []; state.products = []; state.supplies = []; state.categories = [];
    state.stockHistory = [];
    clearTimeout(historyTimer);
    historyMonth = "";
    historyError = historyLastSync = "";
    publishedStock.clear();
    alertsOnly = false;
    bootstrap.Modal.getInstance($("#stockAlertModal"))?.hide();
    state.archives = {};
    state.edge = { orders: "", supplies: "" };
    state.archiveBlocked = false;
    monthCache = {};
    stamped.clear();
    clearTimeout(snapTimer);
  }
}).catch((err) => {
  showError("Firebase inaccessible : " + (err?.message || "vérifiez votre connexion."));
});

addEventListener("online", () => { if (!state.live && !shell.classList.contains("d-none")) subscribeAll(); });
addEventListener("offline", () => setLive(false));
})();
