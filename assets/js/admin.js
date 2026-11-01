/* =====================================================================
   BE_TEECH · بيتك — console d'administration
   Suivi des commandes, demandes de devis, revenus mensuels et édition
   du catalogue. Les données viennent de Firestore ; data.js fournit le
   catalogue de référence et le rendu SVG des lampes.

   01 utilitaires   04 vue d'ensemble   07 produits      09 revenus
   02 état + boot   05 commandes        07b univers      10 authentification
   03 navigation    06 devis            08 stock
   ===================================================================== */

(() => {
"use strict";

const { appConfig, COL, ORDER_STATUS, QUOTE_STATUS, SUPPLY_KINDS, CONSUMING_STATUS } = window.BT_CONFIG;
const {
  signIn, signOutAdmin, watchAuth, authMessage,
  watchCol, watchProducts, watchCategories, addOrder, addSupply, patchDoc,
  setStatus, removeDoc, saveProduct, saveProducts, saveCategory,
  saveProductImage, getProductImages, removeProductImages, publishStock
} = window.BT_API;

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
const monthKey = (iso) => {
  const d = new Date(iso);
  return isNaN(d) ? "" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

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
applyTheme(localStorage.getItem(THEME_KEY) ||
  (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

$$("#themeBtn, #gateTheme").forEach((b) => b.addEventListener("click", () => {
  const next = document.documentElement.getAttribute("data-bs-theme") === "dark" ? "light" : "dark";
  applyTheme(next);
  localStorage.setItem(THEME_KEY, next);
}));

/* =========================== 02 · ÉTAT + BOOT ======================== */
const state = {
  orders: [], quotes: [], products: [], supplies: [], categories: [],
  view: "overview",
  openOrder: null, openQuote: null,
  live: false
};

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

/* ---------------------------------------------- comptabilité ------ */
/* Règles de l'atelier :
   · une commande LIVRÉE entre en revenu pour son montant hors
     livraison (la livraison est reversée au transporteur) ;
   · une commande ANNULÉE coûte 5 DT de frais et se déduit du revenu.  */
const CANCEL_COST = 5;

const isDelivered = (o) => o.status === "livree";
const isCancelled = (o) => o.status === "annulee";

/* Montant encaissé : total moins la livraison (= sous-total). */
function earned(o) {
  if (num(o.subtotal) > 0) return num(o.subtotal);
  const fallback = num(o.total) - num(o.shipping);
  return fallback > 0 ? fallback : num(o.total);
}

const deliveredOrders = () => state.orders.filter(isDelivered);
const cancelledOrders = () => state.orders.filter(isCancelled);

const grossRevenue = (rows = deliveredOrders()) => rows.reduce((a, o) => a + earned(o), 0);
const cancelCost = (rows = cancelledOrders()) => rows.length * CANCEL_COST;

/* Achats de matières premières : dépense sèche déduite du revenu. */
const supplyCost = (rows = state.supplies) => rows.reduce((a, s) => a + num(s.total), 0);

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

async function subscribeAll() {
  stopStreams();
  try {
    unsubs = await Promise.all([
      watchCol(COL.orders, (rows) => { state.orders = rows; setLive(true); renderAll(); }, streamFail("commandes")),
      watchCol(COL.quotes, (rows) => { state.quotes = rows; renderAll(); }, streamFail("devis")),
      watchProducts((rows) => {
        state.products = rows.filter((r) => r.id).sort((a, b) => String(a.id).localeCompare(String(b.id)));
        renderAll();
      }, streamFail("produits")),
      watchCol(COL.supplies, (rows) => { state.supplies = rows; renderAll(); }, streamFail("achats")),
      watchCategories((rows) => {
        state.categories = rows.sort((a, b) =>
          (num(a.order) - num(b.order)) || String(a.name).localeCompare(String(b.name), "fr"));
        applyCategories(state.categories);
        renderAll();
      }, streamFail("univers"))
    ]);
    setLive(true);
  } catch (err) {
    onStreamError(err);
  }
}

function stopStreams() {
  unsubs.forEach((u) => { try { u(); } catch { /* déjà fermé */ } });
  unsubs = [];
}

function renderAll() {
  const stock = stockTable();
  $("#navOrders").textContent   = state.orders.length;
  $("#navQuotes").textContent   = state.quotes.filter((q) => q.status === "nouveau").length;
  $("#navProducts").textContent = state.products.length || PRODUCTS.length;
  $("#navCats").textContent     = state.categories.length || ROOMS.length;
  /* Comme ses voisins, le badge annonce un volume : le nombre de
     matières suivies. Le rouge, lui, signale ce qui manque.        */
  $("#navStock").textContent    = stock.length;
  $("#navStock").classList.toggle("alert", stock.some((r) => r.state !== "ok"));

  /* Une vue en panne ne doit pas emporter les autres (ni faire croire
     qu'un enregistrement réussi a échoué).                          */
  [renderOverview, renderOrders, renderQuotes, renderProducts, renderCategories, renderStock, renderRevenue]
    .forEach((fn) => {
      try { fn(); } catch (err) { console.error(`${fn.name} :`, err); }
    });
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
  revenue:  ["Revenus", "Résultat net mois par mois"]
};

function goTo(view) {
  if (!VIEWS[view]) return;
  state.view = view;
  $$(".view").forEach((s) => (s.hidden = s.id !== `view-${view}`));
  $$("#admNav button").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $("#viewTitle").textContent = VIEWS[view][0];
  $("#viewSub").textContent = VIEWS[view][1];
  document.body.classList.remove("nav-open");
  $(".adm-body").scrollTo?.({ top: 0 });
  scrollTo({ top: 0, behavior: "smooth" });
}

$("#admNav").addEventListener("click", (e) => {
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
function kpiCard({ icon, label, value, delta }) {
  const d = delta
    ? `<div class="delta ${delta.dir}"><i class="bi bi-arrow-${delta.dir === "up" ? "up" : "down"}-right"></i> ${esc(delta.text)}</div>`
    : "";
  return `<article class="kpi">
      <div class="ico"><i class="bi ${icon}"></i></div>
      <div class="val">${value}</div>
      <div class="lbl">${esc(label)}</div>${d}
    </article>`;
}

function monthTotals(offset = 0) {
  const n = new Date();
  const d = new Date(n.getFullYear(), n.getMonth() - offset, 1);
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const rows = state.orders.filter((o) => monthKey(o.createdAt) === key);
  const done = rows.filter(isDelivered);
  const lost = rows.filter(isCancelled);
  const buys = state.supplies.filter((s) => monthKey(s.createdAt) === key);
  return {
    revenue: grossRevenue(done) - cancelCost(lost) - supplyCost(buys),
    gross: grossRevenue(done),
    cost: cancelCost(lost),
    supplies: supplyCost(buys),
    count: rows.length,
    delivered: done.length,
    cancelled: lost.length
  };
}

function renderOverview() {
  const done = deliveredOrders();
  const lost = cancelledOrders();
  const gross = grossRevenue(done);
  const cost = cancelCost(lost);
  const buys = supplyCost();
  const avg = done.length ? Math.round(gross / done.length) : 0;
  const now = monthTotals(0);
  const prev = monthTotals(1);

  let delta = null;
  if (prev.revenue > 0) {
    const pct = Math.round(((now.revenue - prev.revenue) / prev.revenue) * 100);
    delta = { dir: pct >= 0 ? "up" : "down", text: `${pct >= 0 ? "+" : ""}${pct}% vs mois dernier` };
  } else if (now.revenue > 0) {
    delta = { dir: "up", text: "Premier mois encaissé" };
  }

  const newQuotes = state.quotes.filter((q) => q.status === "nouveau").length;
  const toShip = state.orders.filter((o) => ["nouveau", "confirmee", "atelier"].includes(o.status)).length;

  $("#kpis").innerHTML = [
    kpiCard({ icon: "bi-cash-coin",        label: "Résultat net",         value: money(Math.round(gross - cost - buys)), delta }),
    kpiCard({ icon: "bi-calendar-month",   label: "Net ce mois-ci",       value: money(Math.round(now.revenue)) }),
    kpiCard({ icon: "bi-truck",            label: "Encaissé (livré, HT livraison)", value: money(gross) }),
    kpiCard({ icon: "bi-bag-dash",         label: "Achats matières",      value: money(Math.round(buys)) }),
    kpiCard({ icon: "bi-arrow-down-circle", label: `Annulations (${lost.length}×5 DT)`, value: money(cost) }),
    kpiCard({ icon: "bi-receipt",          label: "Panier moyen livré",   value: money(avg) }),
    kpiCard({ icon: "bi-tools",            label: "À préparer",            value: toShip }),
    kpiCard({ icon: "bi-chat-square-dots", label: "Devis en attente",     value: newQuotes })
  ].join("");

  const series = revenueSeries(12);
  $("#chartHome").innerHTML = barsHtml(series);
  $("#revTotal").textContent = money(series.reduce((a, m) => a + m.revenue, 0));

  /* Meilleures ventes : uniquement ce qui a été réellement livré */
  const tally = {};
  done.forEach((o) => itemsOf(o).forEach((i) => {
    const k = i.id || i.name || "?";
    tally[k] = tally[k] || { name: i.name || k, qty: 0, revenue: 0 };
    tally[k].qty += num(i.qty);
    tally[k].revenue += num(i.line) || num(i.price) * num(i.qty);
  }));
  const top = Object.values(tally).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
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
    : `<div class="empty"><i class="bi bi-graph-up"></i>Aucune vente enregistrée pour le moment.</div>`;

  /* Dernières lignes */
  $("#recentOrders").innerHTML = state.orders.length
    ? state.orders.slice(0, 6).map((o) => `
      <tr>
        <td class="ref" data-label="Référence">${esc(o.ref || "—")}</td>
        <td class="muted" data-label="Date">${fmtDate(o.createdAt)}</td>
        <td data-label="Client">${esc(o.customer?.name || "—")}</td>
        <td class="num" data-label="Total">${money(num(o.total))}</td>
        <td data-label="Statut">${pill(ORDER_STATUS, o.status)}</td>
      </tr>`).join("")
    : emptyRow(5, "bi-bag", "Aucune commande pour l'instant.");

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
fillFilter($("#orderFilter"), ORDER_STATUS, "Tous les statuts");
fillFilter($("#quoteFilter"), QUOTE_STATUS, "Tous les statuts");

function filteredOrders() {
  const q = $("#orderSearch").value.trim().toLowerCase();
  const st = $("#orderFilter").value;
  return state.orders.filter((o) => {
    if (st && o.status !== st) return false;
    if (!q) return true;
    const hay = [o.ref, o.customer?.name, o.customer?.phone, o.customer?.addr,
                 ...itemsOf(o).map((i) => i.name)].join(" ").toLowerCase();
    return hay.includes(q);
  });
}

function orderDetail(o) {
  const lines = itemsOf(o).map((i) => `
    <div class="line-item">
      <span>${esc(i.name)} <span class="muted">· ${hasSocle(i) ? `${esc(socleName(i.socle))} × ` : "× "}${num(i.qty)}</span></span>
      <strong>${money(num(i.line) || num(i.price) * num(i.qty))}</strong>
    </div>`).join("") || `<div class="muted small">Aucun article.</div>`;

  return `<tr class="detail-row"><td colspan="7">
      <div class="detail-grid">
        <div>
          <h4>Client</h4>
          <p><strong>${esc(o.customer?.name || "—")}</strong></p>
          <p><a href="tel:${esc(o.customer?.phone || "")}">${esc(o.customer?.phone || "—")}</a></p>
        </div>
        <div>
          <h4>Livraison</h4>
          <p>${esc(o.customer?.addr || "—")}</p>
        </div>
        <div>
          <h4>Commande</h4>
          <p class="muted">${fmtDateTime(o.createdAt)}</p>
          <p class="muted">Origine : ${esc(o.source || "boutique")} · Paiement à la livraison</p>
        </div>
        <div style="grid-column:1/-1">
          <h4>Articles</h4>
          ${lines}
          <div class="line-item"><span class="muted">Sous-total</span><span>${money(num(o.subtotal))}</span></div>
          <div class="line-item"><span class="muted">Livraison</span><span>${num(o.shipping) ? money(num(o.shipping)) : "Offerte"}</span></div>
          <div class="line-item"><strong>Total</strong><strong>${money(num(o.total))}</strong></div>
        </div>
        <div style="grid-column:1/-1" class="d-flex gap-2 flex-wrap">
          <button class="btn-bt btn-sm-bt" type="button" data-edit-order="${esc(o._id)}">
            <i class="bi bi-pencil"></i> Modifier la commande
          </button>
          <button class="btn-bt btn-danger-soft btn-sm-bt" type="button" data-del-order="${esc(o._id)}">
            <i class="bi bi-trash3"></i> Supprimer la commande
          </button>
        </div>
      </div>
    </td></tr>`;
}

function renderOrders() {
  const rows = filteredOrders();
  $("#ordersBody").innerHTML = rows.length
    ? rows.map((o) => `
      <tr>
        <td class="ref" data-label="Référence">${esc(o.ref || "—")}</td>
        <td class="muted" data-label="Date">${fmtDate(o.createdAt)}</td>
        <td data-label="Client">
          <div class="fw-bold">${esc(o.customer?.name || "—")}</div>
          <div class="muted" style="font-size:.74rem">${esc(o.customer?.phone || "")}</div>
        </td>
        <td class="muted" data-label="Articles">${qtyOf(o)} article${qtyOf(o) > 1 ? "s" : ""}</td>
        <td class="num fw-bold" data-label="Total">${money(num(o.total))}</td>
        <td data-label="Statut">${statusSelect(ORDER_STATUS, o.status, `data-order-status="${esc(o._id)}"`)}</td>
        <td class="acts">
          <button class="icon-btn" type="button" data-open-order="${esc(o._id)}" aria-label="Détails"
                  style="width:32px;height:32px;flex:0 0 32px">
            <i class="bi bi-chevron-${state.openOrder === o._id ? "up" : "down"}"></i>
          </button>
        </td>
      </tr>
      ${state.openOrder === o._id ? orderDetail(o) : ""}`).join("")
    : emptyRow(7, "bi-inbox", "Aucune commande ne correspond à ce filtre.");
}

$("#orderSearch").addEventListener("input", renderOrders);
$("#orderFilter").addEventListener("change", renderOrders);

$("#ordersBody").addEventListener("click", (e) => {
  const open = e.target.closest("[data-open-order]");
  if (open) {
    state.openOrder = state.openOrder === open.dataset.openOrder ? null : open.dataset.openOrder;
    renderOrders();
  }
});

document.addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-order-status]");
  if (!sel) return;
  const id = sel.dataset.orderStatus;
  const value = sel.value;
  sel.disabled = true;
  try {
    await setStatus(COL.orders, id, value);
    const o = state.orders.find((x) => x._id === id);
    if (o) o.status = value;
    toast(`Commande ${o?.ref || ""} → ${statusDef(ORDER_STATUS, value).label}`, "bi-check2-circle");
    renderAll();
  } catch (err) {
    toast("Mise à jour refusée : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  } finally {
    sel.disabled = false;
  }
});

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-del-order]");
  if (!btn) return;
  const o = state.orders.find((x) => x._id === btn.dataset.delOrder);
  if (!confirm(`Supprimer définitivement la commande ${o?.ref || ""} ?`)) return;
  try {
    await removeDoc(COL.orders, btn.dataset.delOrder);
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

  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Référence", "Date", "Statut", "Client", "Téléphone", "Adresse", "Articles", "Sous-total", "Livraison", "Total"];
  const body = rows.map((o) => [
    o.ref, fmtDateTime(o.createdAt), statusDef(ORDER_STATUS, o.status).label,
    o.customer?.name, o.customer?.phone, o.customer?.addr,
    itemsOf(o).map((i) => `${i.name} x${i.qty}`).join(" | "),
    num(o.subtotal), num(o.shipping), num(o.total)
  ].map(cell).join(";"));

  const csv = "\uFEFF" + [head.map(cell).join(";"), ...body].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `beteech-commandes-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast(`${rows.length} commande${rows.length > 1 ? "s" : ""} exportée${rows.length > 1 ? "s" : ""}`, "bi-download");
});

/* ================== 05b · SAISIE D'UNE COMMANDE ===================== */
/* Enregistrer ou corriger une commande à la main (atelier, salon,
   Messenger…) avec exactement la même structure qu'une commande web.
   Tout est libre : nom d'article, prix, livraison. Ce qui n'est pas
   saisi est calculé automatiquement.                                  */
const FREE_SHIP_FROM = 150;
const SHIP_FEE = 7;

const orderModal = new bootstrap.Modal($("#orderModal"));
let draftLines = [];
let editingOrder = null;
/* Vrais dès que l'atelier corrige un montant à la main : on cesse alors
   de l'écraser avec le calcul automatique.                            */
let amountTouched = false;
let shipTouched = false;

function catalogue() {
  const rows = catalogRows();
  return rows.filter((p) => p.active !== false);
}

/* Prix de référence d'un article du catalogue, promo comprise. */
function cataloguePrice(name) {
  const hit = catalogue().find((p) => p.name.toLowerCase() === String(name).trim().toLowerCase());
  if (!hit) return null;
  return { price: hit.promo ? promoPriceOf(hit) : num(hit.price), id: hit.id, cat: hit.cat };
}

function fillOrderForm() {
  /* Le catalogue n'est qu'une aide à la saisie : tout nom reste libre. */
  $("#oCatalog").innerHTML = catalogue()
    .map((p) => {
      const price = p.promo ? promoPriceOf(p) : num(p.price);
      return `<option value="${esc(p.name)}">${money(price)}${p.promo ? " · promo" : ""}</option>`;
    })
    .join("");
  /* Le stock n'interdit rien à l'atelier : il l'avertit seulement. */
  $("#oSocle").innerHTML = socleAvailability()
    .map((s) => {
      const tail = s.available ? `${s.tracked ? ` · ${s.left} en stock` : ""}` : " · rupture";
      return `<option value="${esc(s.key)}">Socle ${esc(socleOf(s.key).n)}${tail}</option>`;
    })
    .join("") + `<option value="">Sans socle (autre article)</option>`;
  $("#oStatus").innerHTML = ORDER_STATUS
    .map((s) => `<option value="${s.key}">${esc(s.label)}</option>`).join("");
}

/* Livraison suggérée : offerte au-delà du seuil, sinon forfait. */
const suggestShipping = (subtotal) => (subtotal >= FREE_SHIP_FROM || !subtotal ? 0 : SHIP_FEE);

function draftTotals() {
  const lines = draftLines.reduce((a, l) => a + l.line, 0);
  const typedAmount = $("#oAmount").value.trim();
  const subtotal = amountTouched && typedAmount !== "" ? Math.max(0, num(typedAmount)) : lines;

  const typedShip = $("#oShipping").value.trim();
  const shipping = shipTouched && typedShip !== "" ? Math.max(0, num(typedShip)) : suggestShipping(subtotal);

  return { lines, subtotal, shipping, total: Math.round((subtotal + shipping) * 100) / 100 };
}

function renderDraft() {
  const { lines, subtotal, shipping, total } = draftTotals();
  if (!amountTouched) $("#oAmount").value = lines || "";
  if (!shipTouched) $("#oShipping").value = shipping || 0;

  $("#oTotal").innerHTML =
    `<span>Total à encaisser</span><strong>${money(total)}</strong>`;

  $("#oLines").innerHTML = draftLines.length
    ? draftLines.map((l, i) => `
      <div class="line-item">
        <span>${esc(l.name)} <span class="muted">· ${l.socleName ? `${esc(l.socleName)} ` : ""}× ${l.qty} à ${money(l.price)}</span></span>
        <span class="d-flex align-items-center gap-2">
          <strong>${money(l.line)}</strong>
          <button class="icon-btn" type="button" data-drop-line="${i}" aria-label="Retirer"
                  style="width:28px;height:28px;flex:0 0 28px"><i class="bi bi-x-lg"></i></button>
        </span>
      </div>`).join("") +
      `${subtotal !== lines ? `<div class="line-item"><span class="muted">Somme des articles</span><span class="muted">${money(lines)}</span></div>` : ""}
       <div class="line-item"><span class="muted">Articles${subtotal !== lines ? " (corrigé)" : ""}</span><span>${money(subtotal)}</span></div>
       <div class="line-item"><span class="muted">Livraison</span><span>${shipping ? money(shipping) : "Offerte"}</span></div>`
    : `<div class="empty" style="padding:14px"><i class="bi bi-basket"></i>Ajoutez au moins un article.</div>`;
}

/* Toute saisie manuelle prend le pas sur le calcul automatique. */
$("#oAmount").addEventListener("input", () => { amountTouched = true; renderDraft(); });
$("#oShipping").addEventListener("input", () => { shipTouched = true; renderDraft(); });

/* Choisir un article connu remplit son prix, sans jamais écraser un
   montant déjà saisi par l'atelier. La finition ne change pas le prix ;
   un article sans socle bascule tout seul sur « Sans socle ».        */
const firstFreeSocle = () => (socleAvailability().find((s) => s.available) || SOCLES[0]).key;
$("#oItem").addEventListener("input", () => {
  const hit = cataloguePrice($("#oItem").value);
  if (hit && !$("#oPrice").value.trim()) $("#oPrice").value = hit.price;
  if (hit) {
    const lamp = isLamp({ cat: hit.cat });
    if (!lamp) $("#oSocle").value = "";
    else if (!$("#oSocle").value) $("#oSocle").value = firstFreeSocle();
  }
});

function openOrderForm(o) {
  editingOrder = o?._id || null;
  draftLines = itemsOf(o || {}).map((i) => {
    const lamp = hasSocle(i);
    return {
      id: i.id || "", name: i.name || "Article", cat: i.cat || "", lamp,
      socle: lamp ? socleOf(i.socle).key : "", socleName: lamp ? socleName(i.socle) : "",
      qty: num(i.qty) || 1, price: num(i.price),
      line: num(i.line) || num(i.price) * (num(i.qty) || 1)
    };
  });

  $("#orderForm").reset();
  fillOrderForm();
  $$("[data-oerr]").forEach((s) => (s.textContent = ""));

  $("#orderModalTitle").textContent = o ? `Modifier · ${o.ref || "commande"}` : "Nouvelle commande";
  $("#orderSave").innerHTML = `<i class="bi bi-check2"></i> ${o ? "Enregistrer les modifications" : "Enregistrer la commande"}`;

  $("#oName").value  = o?.customer?.name || "";
  $("#oPhone").value = o?.customer?.phone || "";
  $("#oAddr").value  = o?.customer?.addr || "";
  $("#oItem").value  = "";
  $("#oPrice").value = "";
  $("#oQty").value   = 1;
  $("#oSocle").value = firstFreeSocle();
  $("#oDate").value  = (o?.createdAt || new Date().toISOString()).slice(0, 10);
  $("#oStatus").value = o?.status || "livree";

  /* Sur une commande existante, les montants déjà enregistrés font foi. */
  const lines = draftLines.reduce((a, l) => a + l.line, 0);
  const booked = o ? (num(o.subtotal) || num(o.total) - num(o.shipping)) : 0;
  amountTouched = !!o && Math.round(booked) !== Math.round(lines);
  shipTouched = !!o && num(o.shipping) !== suggestShipping(booked);
  $("#oAmount").value = o ? booked : "";
  $("#oShipping").value = o ? num(o.shipping) : "";

  renderDraft();
  orderModal.show();
}

$("#newOrder").addEventListener("click", () => openOrderForm(null));

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-edit-order]");
  if (!b) return;
  const found = state.orders.find((x) => x._id === b.dataset.editOrder);
  if (found) openOrderForm(found);
});

$("#oAddLine").addEventListener("click", () => {
  const name = $("#oItem").value.trim();
  const qty = clampInt($("#oQty").value, 1, 99);
  const socle = $("#oSocle").value ? socleOf($("#oSocle").value) : null;
  const known = cataloguePrice(name);
  const price = $("#oPrice").value.trim() !== ""
    ? Math.max(0, num($("#oPrice").value))
    : num(known?.price);

  if (name.length < 2) { $("[data-oerr='items']").textContent = "Donnez un nom à l'article."; return; }
  if (!(price > 0))    { $("[data-oerr='items']").textContent = "Indiquez le prix unitaire de l'article."; return; }

  const sKey = socle ? socle.key : "";
  const existing = draftLines.find((l) => l.name === name && l.socle === sKey && l.price === price);
  if (existing) {
    existing.qty = Math.min(99, existing.qty + qty);
    existing.line = existing.qty * existing.price;
  } else {
    draftLines.push({
      id: known?.id || "", name, cat: known?.cat || "", lamp: !!socle,
      socle: sKey, socleName: socle ? socle.n : "",
      qty, price, line: Math.round(qty * price * 100) / 100
    });
  }

  $("#oItem").value = "";
  $("#oPrice").value = "";
  $("#oQty").value = 1;
  $("[data-oerr='items']").textContent = "";
  renderDraft();
});

$("#oLines").addEventListener("click", (e) => {
  const b = e.target.closest("[data-drop-line]");
  if (!b) return;
  draftLines.splice(Number(b.dataset.dropLine), 1);
  renderDraft();
});

$("#orderForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $$("[data-oerr]").forEach((s) => (s.textContent = ""));

  const name = $("#oName").value.trim();
  const phone = $("#oPhone").value.trim();
  const addr = $("#oAddr").value.trim();
  let bad = false;
  const fail = (k, msg) => { $(`[data-oerr="${k}"]`).textContent = msg; bad = true; };

  if (name.length < 2) fail("name", "Indiquez le nom du client.");
  if (!/^(\+?216)?[\s.-]?[2-59]\d{1}[\s.-]?\d{3}[\s.-]?\d{3}$/.test(phone)) fail("phone", "Numéro tunisien invalide.");
  if (addr.length < 6) fail("addr", "Adresse trop courte.");
  if (!draftLines.length) fail("items", "Ajoutez au moins un article.");

  const { subtotal, shipping, total } = draftTotals();
  if (!(subtotal > 0)) fail("amount", "Le prix des articles doit être supérieur à 0.");
  if (bad) return;

  const day = $("#oDate").value ? new Date(`${$("#oDate").value}T12:00:00`) : new Date();
  const stamp = `${String(day.getFullYear()).slice(2)}${String(day.getMonth() + 1).padStart(2, "0")}${String(day.getDate()).padStart(2, "0")}`;

  const btn = $("#orderSave");
  btn.disabled = true;
  try {
    const record = {
      createdAt: day.toISOString(),
      status: $("#oStatus").value,
      /* La date saisie pilote aussi la consommation du magasin. */
      statusAt: day.toISOString(),
      customer: { name, phone, addr },
      items: draftLines.map((l) => ({ ...l })),
      subtotal, shipping, total,
      payment: "livraison"
    };
    if (editingOrder) {
      await patchDoc(COL.orders, editingOrder, record);
      toast("Commande mise à jour", "bi-check2-circle");
    } else {
      await addOrder({ ...record, ref: `BT-${stamp}-${Math.floor(1000 + Math.random() * 9000)}`, source: "atelier" });
      toast("Commande enregistrée", "bi-bag-check");
    }
    orderModal.hide();
  } catch (err) {
    $("[data-oerr='items']").textContent = "Enregistrement refusé : " + (err?.message || "erreur");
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

/* Le motif gravé n'a de sens que pour une lampe LED : un article
   d'un univers « autre produit » prend l'icône de son univers.     */
function syncProductKind() {
  const lamp = isLamp({ cat: $("#pCat").value });
  $("#pShapeBox").hidden = !lamp;
  $("#pKindHint").hidden = lamp;
  if (!lamp) $("#pKindIcon").className = `bi bi-${roomIcon($("#pCat").value)}`;
}
$("#pCat").addEventListener("change", syncProductKind);

/* Fiche de référence issue de data.js, enrichie par la base. */
function catalogRows() {
  const byId = Object.fromEntries(state.products.map((p) => [p.id, p]));
  const base = PRODUCTS.map((p) => ({
    id: p.id, name: p.name, ar: p.ar, cat: p.cat, shape: p.shape,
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
    : itemSvg({ icon: roomIcon(p.cat), ...skin })}</div>`;
}

function renderProducts() {
  const rows = filteredProducts();
  $("#productsBody").innerHTML = rows.length
    ? rows.map((p) => `
      <tr>
        <td data-label="Lampe">
          <div class="d-flex align-items-center gap-3">
            ${thumb(p)}
            <div class="min-w-0">
              <div class="fw-bold text-truncate" style="max-width:190px">${esc(p.name)}</div>
              <div class="muted text-truncate" style="max-width:190px;font-size:.74rem">${esc(p.blurb || "")}</div>
            </div>
          </div>
        </td>
        <td class="ref" data-label="Référence">${esc(p.id)}</td>
        <td class="muted" data-label="Univers">${esc(p.cat || "—")}</td>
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

function openProduct(p) {
  editingId = p ? p.id : null;
  const ids = imageIdsOf(p?.images);
  draftShots = ids.map((id) => ({ id, src: null, missing: false, failed: false }));
  dropShots = [];
  editingCover = { id: ids[0] || null, data: safeImg(p?.cover) };
  loadDraftShots(ids, ++shotSession);
  $("#prodTitle").textContent = p ? `Modifier · ${p.name}` : "Nouveau produit";
  $$("#prodForm .err-bt").forEach((e) => (e.textContent = ""));
  $$("#prodForm .field-bt").forEach((f) => f.classList.remove("is-bad"));

  /* Les univers peuvent avoir changé depuis le dernier affichage :
     lampes LED et autres articles sont proposés en deux groupes.   */
  const opt = (r) => `<option value="${esc(r.key)}">${esc(r.key)}</option>`;
  const lampRooms = ROOMS.filter((r) => r.lamp !== false);
  const itemRooms = ROOMS.filter((r) => r.lamp === false);
  $("#pCat").innerHTML = itemRooms.length
    ? `<optgroup label="Lampes LED · avec socle">${lampRooms.map(opt).join("")}</optgroup>` +
      `<optgroup label="Autres articles · sans socle">${itemRooms.map(opt).join("")}</optgroup>`
    : ROOMS.map(opt).join("");

  $("#pId").value     = p?.id || "";
  $("#pId").disabled  = !!p;
  $("#pName").value   = p?.name || "";
  $("#pCat").value    = p?.cat || ROOMS[0].key;
  $("#pShape").value  = SHAPES[p?.shape] ? p.shape : (ROOMS.find((r) => r.key === p?.cat)?.shape || "heart");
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

  renderShots();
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
    renderShots();
    return;
  }

  const drop = e.target.closest("[data-shot-drop]");
  if (!drop) return;
  const [gone] = draftShots.splice(Number(drop.dataset.shotDrop), 1);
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
  if (Object.keys(errors).length) { toast("Vérifiez les champs en rouge", "bi-exclamation-circle"); return; }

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
      : (kept[0] && kept[0].id === editingCover.id ? editingCover.data : "");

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
    btn.innerHTML = '<i class="bi bi-check2"></i> Enregistrer';
    btn.disabled = false;
  }

  /* La fiche est enregistrée : plus rien ici ne doit annuler ses photos. */
  forget(dropShots);
  dropShots = [];
  const i = state.products.findIndex((p) => p.id === record.id);
  if (i >= 0) state.products[i] = { ...state.products[i], ...record };
  else state.products.push({ _id: record.id, ...record });
  prodModal.hide();
  toast(`${record.name} enregistré · ${record.images.length} photo(s)`, "bi-cloud-check");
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
let catIcon = ITEM_ICONS[0].key;
let catIdx = 0;

$("#cShape").innerHTML = Object.keys(SHAPES)
  .map((k) => `<option value="${esc(k)}">${esc(k)}</option>`).join("");

$("#cIcons").innerHTML = ITEM_ICONS.map((i) => `
  <button type="button" class="ico-opt" data-icon="${esc(i.key)}" aria-pressed="false" title="${esc(i.n)}">
    <i class="bi bi-${esc(i.key)}"></i><span>${esc(i.n)}</span>
  </button>`).join("");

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
  : `<span class="kind-tag lamp"><i class="bi bi-lightbulb"></i>Lampe LED · socle</span>`;

const catType = () => ($("input[name='cType']:checked")?.value === "other" ? "other" : "lamp");

function paintCatPreview() {
  const c = {
    name: $("#cName").value.trim() || "Nouvel univers",
    type: catType(), icon: catIcon, shape: $("#cShape").value
  };
  $("#cPreviewArt").innerHTML = catArt(c, catIdx);
  $("#cPreviewName").textContent = c.name;
  $("#cPreviewAr").textContent = $("#cAr").value.trim();
  $("#cPreviewNote").innerHTML = c.type === "other"
    ? `<i class="bi bi-box-seam"></i> Vendu sans socle`
    : `<i class="bi bi-lightbulb"></i> Socle au choix · Noir, Blanc, Effet Bois`;
}

/* Lampe → silhouette gravée ; autre produit → icône. */
function syncCatKind() {
  const other = catType() === "other";
  $("#cShapeBox").hidden = other;
  $("#cIconBox").hidden = !other;
  $$("#cIcons .ico-opt").forEach((b) => {
    const on = b.dataset.icon === catIcon;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", String(on));
  });
  paintCatPreview();
}

$$("input[name='cType']").forEach((r) => r.addEventListener("change", syncCatKind));
$("#cIcons").addEventListener("click", (e) => {
  const b = e.target.closest(".ico-opt");
  if (!b) return;
  catIcon = b.dataset.icon;
  syncCatKind();
});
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
  catIcon = other ? itemIconOf(c.icon).key : ITEM_ICONS[0].key;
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
    icon: type === "other" ? catIcon : "",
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

const producedOrders = () => state.orders.filter((o) => CONSUMING_STATUS.includes(o.status));

/* Date à laquelle la commande a puisé dans le magasin : l'horodatage du
   changement de statut si on le connaît, sinon la date de la commande. */
const consumedAt = (o) => String(o.statusAt || o.createdAt || "");

/* Chronologie des sorties, de la plus ancienne à la plus récente. */
function consumptionTimeline() {
  return producedOrders()
    .map((o) => ({ at: consumedAt(o), items: lampQtyOf(o), socles: socleSplit(o) }))
    .filter((e) => e.at)
    .sort((a, b) => a.at.localeCompare(b.at));
}

function production() {
  const timeline = consumptionTimeline();
  const items = timeline.reduce((a, e) => a + e.items, 0);
  return { orders: timeline.length, items, perOrder: timeline.length ? items / timeline.length : 1 };
}

function stockRows() {
  const timeline = consumptionTimeline();
  const lastUse = timeline.length ? timeline[timeline.length - 1].at : "";
  const used = production();

  const byKind = {};
  state.supplies.forEach((s) => {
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
    ].sort((a, b) => a.at.localeCompare(b.at) || (a.buy ? -1 : 1));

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

    const left = stock;
    const avg = qty ? spent / qty : 0;
    /* Autonomie estimée sur le rythme réel de cette finition. */
    const perCommande = perItem * (orders ? lamps / orders : used.perOrder) + perOrder;
    const tracked = perCommande > 0;
    const runway = tracked ? Math.floor(Math.max(0, left) / perCommande) : null;

    let st = "ok";
    if (tracked && (left <= 0 || missing > 0)) st = "out";
    else if (tracked && ((min && left <= min) || (runway !== null && runway <= 3))) st = "low";
    else if (!tracked && min && left <= min) st = "low";

    return {
      key, label: def.label, icon: def.icon, socle: def.socle || "", unit, min, perItem, perOrder,
      qty, spent, out, left, avg, missing, before, fresh, lamps,
      value: Math.max(0, left) * avg, runway, tracked, state: st
    };
  }).sort((a, b) => {
    const rank = { out: 0, low: 1, ok: 2 };
    return rank[a.state] - rank[b.state] || b.value - a.value;
  });
}

/* Coût matière réellement consommé, au prix moyen pondéré. */
function materialCost() {
  const used = production();
  const consumed = stockRows().reduce((a, r) => a + r.out * r.avg, 0);
  return { consumed, perLamp: used.items ? consumed / used.items : 0 };
}

/* ------------------------------- publication vers la boutique ----- */
/* La boutique n'a aucun accès au magasin. Le dashboard lui publie donc
   le strict nécessaire : pour chaque finition de socle, « commandable
   ou non ». Tant qu'aucun socle n'a jamais été acheté, le suivi reste
   inactif et les trois finitions restent proposées.                  */
let publishedStock = "";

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
  const payload = socleAvailability(rows);
  const sig = JSON.stringify(payload);
  if (sig === publishedStock) return;
  publishedStock = sig;
  publishStock(payload).catch(() => { publishedStock = ""; });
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

function renderStock() {
  const rows = stockRows();
  const table = stockTable(rows);
  const used = production();
  const { consumed, perLamp } = materialCost();
  const alerts = table.filter((r) => r.state !== "ok").length;

  publishSocles(rows);

  $("#stockKpis").innerHTML = [
    kpiCard({ icon: "bi-boxes",          label: "Valeur du stock restant", value: money(Math.round(rows.reduce((a, r) => a + r.value, 0))) }),
    kpiCard({ icon: "bi-bag-dash",       label: "Achats matières (total)", value: money(Math.round(supplyCost())) }),
    kpiCard({ icon: "bi-calculator",     label: "Coût matière par lampe",  value: perLamp ? money(Math.round(perLamp * 10) / 10) : "—" }),
    kpiCard({ icon: "bi-exclamation-triangle", label: "Alertes de réassort", value: alerts })
  ].join("");

  $("#stockHint").textContent = used.orders
    ? `${used.items} lampe${used.items > 1 ? "s" : ""} produite${used.items > 1 ? "s" : ""} sur ${used.orders} commande${used.orders > 1 ? "s" : ""} · ${money(Math.round(consumed))} de matière consommée · seuls les achats antérieurs à une commande sont décomptés`
    : "Le magasin se décrémente dès qu'une commande passe en production, et uniquement avec les achats déjà enregistrés à cette date.";

  const badge = { ok: ["ok", "bi-check2-circle", "Disponible"], low: ["warn", "bi-exclamation-triangle", "À réassortir"], out: ["bad", "bi-x-octagon", "Rupture"] };

  $("#stockBody").innerHTML = table.length
    ? table.map((r) => {
      const [tone, icon, label] = badge[r.state];
      return `
      <tr>
        <td data-label="Matière">
          <div class="d-flex align-items-center gap-2">
            <i class="bi ${r.icon}"></i>
            <div>
              <div class="fw-bold">${esc(r.label)}</div>
              <div class="muted" style="font-size:.72rem">${esc(r.unit)}${r.tracked ? ` · ${r.perItem ? `${r.perItem}/lampe` : ""}${r.perItem && r.perOrder ? " + " : ""}${r.perOrder ? `${r.perOrder}/commande` : ""}` : " · hors suivi"}</div>
              ${r.socle ? `<div class="muted" style="font-size:.7rem">${r.lamps} lampe${r.lamps > 1 ? "s" : ""} vendue${r.lamps > 1 ? "s" : ""} dans cette finition</div>` : ""}
            </div>
          </div>
        </td>
        <td class="num muted" data-label="Acheté">${fmtQty(r.qty)}</td>
        <td class="num" data-label="Consommé">
          ${r.tracked ? `<span class="muted">${fmtQty(r.out)}</span>` : `<span class="muted">—</span>`}
          ${r.before ? `<div class="muted" style="font-size:.7rem">${fmtQty(r.before)} avant 1<sup>er</sup> achat</div>` : ""}
          ${r.missing ? `<div class="neg" style="font-size:.7rem">manque ${fmtQty(r.missing)}</div>` : ""}
        </td>
        <td class="num fw-bold ${r.left <= 0 ? "neg" : ""}" data-label="Restant">
          ${fmtQty(r.left)}
          ${r.fresh ? `<div class="muted fw-normal" style="font-size:.7rem">dont ${fmtQty(r.fresh)} neuf</div>` : ""}
        </td>
        <td class="num muted" data-label="Coût moyen">${money(Math.round(r.avg * 100) / 100)}</td>
        <td class="num" data-label="Valeur">${money(Math.round(r.value))}</td>
        <td data-label="Autonomie">${r.runway === null
            ? `<span class="muted">—</span>`
            : `<span class="muted">${r.runway} commande${r.runway > 1 ? "s" : ""}</span>`}</td>
        <td data-label="État">
          <span class="pill ${tone}"><i class="bi ${icon}"></i>${label}</span>
          ${r.socle ? `<div class="muted" style="font-size:.7rem">${r.left > 0
              ? "Proposé en boutique"
              : "Grisé en boutique"}</div>` : ""}
        </td>
      </tr>`;
    }).join("")
    : emptyRow(8, "bi-boxes", "Aucune matière achetée pour le moment.");

  renderSupplies();
}

const fmtQty = (n) => (Number.isInteger(n) ? String(n) : (Math.round(n * 100) / 100).toLocaleString("fr-FR"));

/* ------------------------------------------- journal des achats --- */
fillFilter($("#supplyFilter"), SUPPLY_KINDS, "Toutes les matières");

function filteredSupplies() {
  const q = $("#supplySearch").value.trim().toLowerCase();
  const kind = $("#supplyFilter").value;
  return state.supplies.filter((s) => {
    if (kind && (s.kind || "autre") !== kind) return false;
    if (!q) return true;
    return [s.title, s.supplier, s.note].join(" ").toLowerCase().includes(q);
  });
}

function renderSupplies() {
  const rows = filteredSupplies();
  const timeline = consumptionTimeline();
  const lastUse = timeline.length ? timeline[timeline.length - 1].at : "";

  $("#suppliesBody").innerHTML = rows.length
    ? rows.map((s) => `
      <tr>
        <td class="muted" data-label="Date">${fmtDate(s.createdAt)}</td>
        <td data-label="Désignation">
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
          <button class="icon-btn" type="button" data-edit-supply="${esc(s._id)}" aria-label="Modifier"
                  style="width:32px;height:32px;flex:0 0 32px"><i class="bi bi-pencil"></i></button>
        </td>
      </tr>`).join("")
    : emptyRow(8, "bi-receipt-cutoff", "Aucun achat ne correspond à ce filtre.");
}

$("#supplySearch").addEventListener("input", renderSupplies);
$("#supplyFilter").addEventListener("change", renderSupplies);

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

function openSupply(s) {
  editingSupply = s?._id || null;
  const def = supplyKind(s?.kind);
  $("#supplyTitle").textContent = s ? "Modifier l'achat" : "Nouvel achat";
  $$("[data-serr]").forEach((e) => (e.textContent = ""));

  $("#sKind").value = s?.kind || def.key;
  $("#sTitle").value = s?.title || "";
  $("#sQty").value = s?.qty ?? "";
  $("#sUnit").value = s?.unit || def.unit;
  $("#sPrice").value = s?.price ?? "";
  $("#sDate").value = (s?.createdAt || new Date().toISOString()).slice(0, 10);
  $("#sSupplier").value = s?.supplier || "";
  $("#sMin").value = s?.min || "";
  $("#sPerItem").value = s ? num(s.perItem) : def.perItem;
  $("#sPerOrder").value = s ? num(s.perOrder) : def.perOrder;
  $("#sNote").value = s?.note || "";
  $("#supplyDelete").classList.toggle("d-none", !s);

  refreshSupplyTotal();
  supplyModal.show();
}

$("#newSupply").addEventListener("click", () => openSupply(null));

$("#suppliesBody").addEventListener("click", (e) => {
  const b = e.target.closest("[data-edit-supply]");
  if (b) openSupply(state.supplies.find((s) => s._id === b.dataset.editSupply));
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
  if (bad) return;

  const day = $("#sDate").value ? new Date(`${$("#sDate").value}T12:00:00`) : new Date();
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
    createdAt: day.toISOString()
  };

  const btn = $("#supplySave");
  btn.disabled = true;
  try {
    if (editingSupply) await patchDoc(COL.supplies, editingSupply, record);
    else await addSupply(record);
    supplyModal.hide();
    toast(`${title} · ${money(record.total)} enregistré`, "bi-bag-check");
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
    supplyModal.hide();
    toast("Achat supprimé", "bi-trash3");
  } catch (err) {
    toast("Suppression impossible : " + (err?.message || "erreur"), "bi-exclamation-triangle");
  }
});

/* =========================== 09 · REVENUS ============================ */
function revenueSeries(months) {
  const now = new Date();
  const slots = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    slots.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""),
      full: d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
      isNow: i === 0,
      revenue: 0, gross: 0, cost: 0, supplies: 0, orders: 0, items: 0, cancelled: 0
    });
  }
  const index = Object.fromEntries(slots.map((s) => [s.key, s]));

  /* Un mois cumule le net : livré hors livraison − 5 DT par annulation
     − les achats de matières. Le cumul se reporte sur le mois suivant. */
  state.orders.forEach((o) => {
    const s = index[monthKey(o.createdAt)];
    if (!s) return;
    if (isDelivered(o)) {
      s.gross += earned(o);
      s.orders += 1;
      s.items += qtyOf(o);
    } else if (isCancelled(o)) {
      s.cost += CANCEL_COST;
      s.cancelled += 1;
    }
  });
  state.supplies.forEach((b) => {
    const s = index[monthKey(b.createdAt)];
    if (s) s.supplies += num(b.total);
  });
  slots.forEach((s) => { s.revenue = Math.round(s.gross - s.cost - s.supplies); });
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
  const done = deliveredOrders();
  const net = series.reduce((a, s) => a + s.revenue, 0);
  const gross = series.reduce((a, s) => a + s.gross, 0);
  const cost = series.reduce((a, s) => a + s.cost, 0);
  const buys = series.reduce((a, s) => a + s.supplies, 0);
  const lost = series.reduce((a, s) => a + s.cancelled, 0);

  $("#revKpis").innerHTML = [
    kpiCard({ icon: "bi-cash-stack",       label: `Résultat net sur ${months} mois`, value: money(Math.round(net)) }),
    kpiCard({ icon: "bi-truck",            label: "Encaissé hors livraison",         value: money(gross) }),
    kpiCard({ icon: "bi-bag-dash",         label: "Achats matières",                 value: money(Math.round(buys)) }),
    kpiCard({ icon: "bi-x-octagon",        label: `Annulations (${lost})`,           value: money(cost) })
  ].join("");

  $("#chartRevenue").innerHTML = barsHtml(series);

  let running = 0;
  $("#revBody").innerHTML = [...series].map((s) => {
    running += s.revenue;
    return { s, running };
  }).reverse().map(({ s, running: cum }) => `
    <tr>
      <td class="fw-bold text-capitalize" data-label="Mois">${esc(s.full)}</td>
      <td class="num" data-label="Livrées">${s.orders}</td>
      <td class="num" data-label="Articles">${s.items}</td>
      <td class="num" data-label="Annulations">${s.cost ? `<span class="neg">−${money(s.cost)}</span>` : "—"}</td>
      <td class="num" data-label="Achats">${s.supplies ? `<span class="neg">−${money(Math.round(s.supplies))}</span>` : "—"}</td>
      <td class="num fw-bold ${s.revenue < 0 ? "neg" : ""}" data-label="Net du mois">${money(s.revenue)}</td>
      <td class="num muted" data-label="Cumul">${money(Math.round(cum))}</td>
    </tr>`).join("");

  /* Répartition par univers */
  const byCat = {};
  done.forEach((o) => itemsOf(o).forEach((i) => {
    const k = i.cat || "Autre";
    byCat[k] = (byCat[k] || 0) + (num(i.line) || num(i.price) * num(i.qty));
  }));
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const catMax = cats[0]?.[1] || 1;

  $("#catSplit").innerHTML = cats.length
    ? cats.map(([k, v], i) => `
      <div class="rank">
        <span class="pos">${i + 1}</span>
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex justify-content-between gap-2">
            <span class="fw-bold" style="font-size:.84rem">${esc(k)}</span>
            <span class="muted" style="font-size:.78rem">${money(v)}</span>
          </div>
          <div class="bar-bg"><div class="bar-fill-h" style="width:${Math.round((v / catMax) * 100)}%"></div></div>
        </div>
      </div>`).join("")
    : `<div class="empty"><i class="bi bi-pie-chart"></i>Pas encore de ventes à répartir.</div>`;
}

$("#revRange").addEventListener("change", renderRevenue);

/* ======================= 10 · AUTHENTIFICATION ======================= */
const gate = $("#gate");
const shell = $("#shell");
const gateErr = $("#gateErr");

$("#gateEmail").value = appConfig.adminEmail || "";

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
    state.orders = []; state.quotes = []; state.products = []; state.supplies = []; state.categories = [];
  }
}).catch((err) => {
  showError("Firebase inaccessible : " + (err?.message || "vérifiez votre connexion."));
});

addEventListener("online", () => { if (!state.live && !shell.classList.contains("d-none")) subscribeAll(); });
addEventListener("offline", () => setLive(false));
})();
