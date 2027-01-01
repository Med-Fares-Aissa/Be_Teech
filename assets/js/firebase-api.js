/* =====================================================================
   BE_TEECH · بيتك — couche d'accès Firestore
   Module ES partagé par la boutique (store-bridge.js) et le tableau de
   bord (admin.js). Le SDK est chargé à la demande depuis le CDN Google,
   ce qui évite d'alourdir la boutique quand la base n'est pas sollicitée.
   ===================================================================== */

(() => {
"use strict";

const { firebaseConfig, appConfig, COL } = window.BT_CONFIG;

const SDK = "https://www.gstatic.com/firebasejs/10.12.2";

/* ------------------------------------------------- amorçage ------- */
let corePromise = null;

/** Initialise l'app + Firestore une seule fois, puis réutilise. */
function boot() {
  if (corePromise) return corePromise;

  corePromise = (async () => {
    const [{ initializeApp, getApps, getApp }, fs] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-firestore.js`)
    ]);

    const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
    const db = fs.getFirestore(app);

    if (appConfig.useEmulators) {
      const { host, port } = appConfig.emulators.firestore;
      fs.connectFirestoreEmulator(db, host, port);
    }
    return { app, db, fs };
  })();

  return corePromise;
}

let authPromise = null;

/** Charge Firebase Authentication à la demande (dashboard uniquement). */
function bootAuth() {
  if (authPromise) return authPromise;

  authPromise = (async () => {
    const { app } = await boot();
    const auth = await import(`${SDK}/firebase-auth.js`);
    /* initializeAuth sans gestionnaire popup/redirect : fonctionne aussi
       quand la page est ouverte directement en file://. */
    const au = auth.initializeAuth(app, { persistence: auth.browserLocalPersistence });

    if (appConfig.useEmulators) {
      auth.connectAuthEmulator(au, appConfig.emulators.auth.url, { disableWarnings: true });
    }
    return { au, auth };
  })();

  return authPromise;
}

/* --------------------------------------------- authentification --- */
async function signIn(email, password) {
  const { au, auth } = await bootAuth();
  const cred = await auth.signInWithEmailAndPassword(au, email, password);
  return cred.user;
}

async function signOutAdmin() {
  const { au, auth } = await bootAuth();
  await auth.signOut(au);
}

async function watchAuth(cb) {
  const { au, auth } = await bootAuth();
  return auth.onAuthStateChanged(au, cb);
}

/** Messages d'erreur lisibles pour l'écran de connexion. */
function authMessage(code) {
  const map = {
    "auth/invalid-email": "Adresse e-mail invalide.",
    "auth/missing-password": "Saisissez votre mot de passe.",
    "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
    "auth/wrong-password": "E-mail ou mot de passe incorrect.",
    "auth/user-not-found": "Aucun compte ne correspond à cet e-mail.",
    "auth/user-disabled": "Ce compte a été désactivé.",
    "auth/too-many-requests": "Trop de tentatives. Réessayez dans quelques minutes.",
    "auth/network-request-failed": "Connexion impossible. Vérifiez votre réseau."
  };
  return map[code] || "Connexion impossible. Réessayez.";
}

/* ------------------------------------------------- écritures ------ */
/** Enregistre une commande. Retourne l'identifiant du document. */
async function addOrder(order) {
  const { db, fs } = await boot();
  const ref = await fs.addDoc(fs.collection(db, COL.orders), {
    ...order,
    createdAt: order.createdAt || new Date().toISOString(),
    serverAt: fs.serverTimestamp()
  });
  return ref.id;
}

/** Enregistre une demande de devis. */
async function addQuote(quote) {
  const { db, fs } = await boot();
  const ref = await fs.addDoc(fs.collection(db, COL.quotes), {
    ...quote,
    createdAt: quote.createdAt || new Date().toISOString(),
    serverAt: fs.serverTimestamp()
  });
  return ref.id;
}

/** Enregistre un achat de matière première. */
async function addSupply(supply) {
  const { db, fs } = await boot();
  const ref = await fs.addDoc(fs.collection(db, COL.supplies), {
    ...supply,
    createdAt: supply.createdAt || new Date().toISOString(),
    serverAt: fs.serverTimestamp()
  });
  return ref.id;
}

/** Met à jour un achat existant. */
async function patchDoc(col, id, data) {
  const { db, fs } = await boot();
  await fs.updateDoc(fs.doc(db, col, id), { ...data, updatedAt: new Date().toISOString() });
}

/* ----------------------------------------------- temps réel ------- */
/* onSnapshot pousse chaque changement immédiatement : le dashboard et
   la boutique restent synchronisés sans rechargement ni bouton.      */
async function watchCol(name, onData, onError, { order = "createdAt", max = 500, confirmed = false, onUnconfirmed } = {}) {
  const { db, fs } = await boot();
  const pages = [];
  let stopSync, dirty = false;
  const closeFrom = (i) => pages.splice(i).forEach((page) => page.stop());

  /* Un témoin distingue 500 documents de plus de 500. La suite n'est
     jamais demandée sans clic. Les pages restent suivies en temps réel. */
  function deliver() {
    const rows = [];
    for (const [i, page] of pages.entries()) {
      const { docs } = page;
      if (!docs) return;
      const partial = docs.length > max;
      const cursor = pages[i + 1]?.after;
      const cut = partial && cursor
        ? docs.findIndex((d) => d.id === cursor.id && d.get(order) === cursor.get(order)) : -1;
      if (cut >= 0) {
        rows.push(...docs.slice(0, cut + 1));
        continue;
      }
      /* Si le curseur a disparu (suppression, changement de date ou
         déplacement de la fenêtre), ne pas réunir deux lots disjoints. */
      closeFrom(i + 1);
      rows.push(...docs.slice(0, max));
      const loadMore = partial ? () => {
        if (pages[i] !== page || page.docs !== docs || pages[i + 1]) return;
        /* Un léger chevauchement absorbe les nouvelles commandes sans
           relire tout le lot. Le curseur ci-dessus évite les doublons. */
        listen(docs[max - 1 - Math.floor(max / 20)]);
      } : null;
      onData(rows.map((d) => ({ _id: d.id, ...d.data() })), partial, loadMore);
      return;
    }
  }

  function listen(after) {
    /* Un achat redaté peut passer d'un lot à l'autre. Attendre que les
       deux écouteurs aient reçu le changement avant de refaire le total. */
    if (after && !stopSync) {
      stopSync = fs.onSnapshotsInSync(db, () => {
        if (!dirty) return;
        dirty = false;
        deliver();
      });
    }
    const constraints = [fs.orderBy(order, "desc")];
    if (after) constraints.push(fs.startAfter(after));
    constraints.push(fs.limit(confirmed ? max + 1 : max));
    const q = fs.query(fs.collection(db, name), ...constraints);
    const page = { after, docs: null };
    const i = pages.push(page) - 1;
    page.stop = fs.onSnapshot(q, { includeMetadataChanges: confirmed }, (snap) => {
      if (pages[i] !== page) return;
      if (confirmed && (snap.metadata.fromCache || snap.metadata.hasPendingWrites)) {
        if (page.docs) onUnconfirmed?.(snap.metadata);
        page.docs = null;
        return;
      }
      page.docs = snap.docs;
      if (pages.length === 1) deliver();
      else dirty = true;
    }, (err) => {
      if (pages[i] !== page) return;
      closeFrom(i);
      onError?.(err);
      if (i) deliver();
    });
  }

  listen();
  return () => { stopSync?.(); closeFrom(0); };
}

/* Catalogue : trié côté client, donc aucun index composite requis. */
async function watchProducts(onData, onError) {
  const { db, fs } = await boot();
  return fs.onSnapshot(
    fs.collection(db, COL.products),
    (snap) => onData(snap.docs.map((d) => ({ _id: d.id, ...d.data() }))),
    (err) => onError?.(err)
  );
}

/* --------------------------------------------------- mises à jour - */
/* `statusAt` horodate le changement : c'est la date à laquelle la
   commande a réellement puisé dans le stock de l'atelier.            */
async function setStatus(col, id, status, extra = {}) {
  const { db, fs } = await boot();
  const now = new Date().toISOString();
  await fs.updateDoc(fs.doc(db, col, id), {
    status,
    statusAt: now,
    ...extra,
    updatedAt: now
  });
}

/** Corrige plusieurs documents d'une collection en lots de 400. */
async function patchMany(col, rows) {
  if (!rows.length) return 0;
  const { db, fs } = await boot();
  for (let i = 0; i < rows.length; i += 400) {
    const batch = fs.writeBatch(db);
    rows.slice(i, i + 400).forEach((r) => batch.update(fs.doc(db, col, r.id), r.data));
    await batch.commit();
  }
  return rows.length;
}

async function removeDoc(col, id) {
  const { db, fs } = await boot();
  await fs.deleteDoc(fs.doc(db, col, id));
}

/** Crée ou met à jour une fiche produit (l'identifiant sert de clé). */
async function saveProduct(product) {
  const { db, fs } = await boot();
  const id = String(product.id).trim();
  await fs.setDoc(fs.doc(db, COL.products, id), {
    ...product,
    id,
    updatedAt: new Date().toISOString()
  }, { merge: true });
  return id;
}

/** Écrit plusieurs produits d'un coup (import initial du catalogue). */
async function saveProducts(products) {
  const { db, fs } = await boot();
  const batch = fs.writeBatch(db);
  products.forEach((p) => {
    const id = String(p.id).trim();
    batch.set(fs.doc(db, COL.products, id), { ...p, id, updatedAt: new Date().toISOString() }, { merge: true });
  });
  await batch.commit();
  return products.length;
}

/* ------------------------------------------- univers du catalogue - */
/* Les catégories sont en lecture publique : la boutique construit ses
   filtres et ses vignettes d'univers à partir de cette collection.   */
async function saveCategory(category) {
  const { db, fs } = await boot();
  const key = String(category.key).trim();
  await fs.setDoc(fs.doc(db, COL.categories, key), {
    ...category,
    key,
    updatedAt: new Date().toISOString()
  }, { merge: true });
  return key;
}

async function watchCategories(onData, onError) {
  const { db, fs } = await boot();
  return fs.onSnapshot(
    fs.collection(db, COL.categories),
    (snap) => onData(snap.docs.map((d) => ({ key: d.id, ...d.data() }))),
    (err) => onError?.(err)
  );
}

/* ------------------------------------------- photos de produit ---- */
/* Firebase Storage exige le forfait payant Blaze : les photos vivent
   donc dans Firestore (gratuit sur le forfait Spark). Chaque photo,
   compressée en JPEG, occupe son propre document de « productImages »
   (limite Firestore : 1 Mio par document). La fiche produit ne garde
   que leurs identifiants et une petite vignette de couverture.       */

/** Enregistre une photo (data URL JPEG) et renvoie son identifiant. */
async function saveProductImage(productId, data) {
  const { db, fs } = await boot();
  const ref = fs.doc(fs.collection(db, COL.images));
  await fs.setDoc(ref, { productId, data, createdAt: new Date().toISOString() });
  return ref.id;
}

/** Lit des photos ; `null` pour une photo qui n'existe plus. */
async function getProductImages(ids) {
  const { db, fs } = await boot();
  const snaps = await Promise.all(ids.map((id) => fs.getDoc(fs.doc(db, COL.images, id))));
  return snaps.map((s) => (s.exists() ? s.data().data || null : null));
}

/** Supprime des photos. L'absence d'un document n'est pas une erreur. */
async function removeProductImages(ids) {
  if (!ids.length) return;
  const { db, fs } = await boot();
  const batch = fs.writeBatch(db);
  ids.forEach((id) => batch.delete(fs.doc(db, COL.images, id)));
  await batch.commit();
}

/* ------------------------------------------- magasin public ------- */
/* Le dashboard publie ici l'état des finitions de socle. C'est la seule
   information de stock visible par la boutique : aucun prix d'achat,
   aucun fournisseur, juste « disponible ou non ».                     */
async function publishStock(rows) {
  if (!rows.length) return 0;
  const { db, fs } = await boot();
  const batch = fs.writeBatch(db);
  const now = new Date().toISOString();
  rows.forEach((r) => {
    batch.set(fs.doc(db, COL.stock, String(r.key)), { ...r, updatedAt: now }, { merge: true });
  });
  await batch.commit();
  return rows.length;
}

/* ------------------------------------------- archives mensuelles -- */
/* Une clôture par mois terminé (« 2026-10 ») : totaux encaissés, achats,
   annulations. Les commandes et achats eux-mêmes ne sont jamais effacés ;
   la clôture garde les chiffres même quand ils sortent du flux temps réel.
   Écriture complète (sans fusion) : une catégorie disparue après
   correction ne doit pas survivre dans la répartition.              */
async function saveArchive(month, data) {
  const { db, fs } = await boot();
  await fs.setDoc(fs.doc(db, COL.archives, String(month)), {
    ...data,
    month: String(month),
    updatedAt: new Date().toISOString()
  });
}

async function watchArchives(onData, onError) {
  const { db, fs } = await boot();
  return fs.onSnapshot(
    fs.collection(db, COL.archives),
    (snap) => onData(snap.docs.map((d) => ({ month: d.id, ...d.data() }))),
    (err) => onError?.(err)
  );
}

/* Lecture à la demande d'un mois ancien, hors du flux temps réel.
   Requêtes sur un seul champ : aucun index composite à déployer.   */
async function fetchOrdersOfMonth(month) {
  const { db, fs } = await boot();
  const snap = await fs.getDocs(fs.query(fs.collection(db, COL.orders), fs.where("closedMonth", "==", String(month))));
  return snap.docs.map((d) => ({ _id: d.id, ...d.data() }));
}

async function fetchSuppliesBetween(fromIso, toIso) {
  const { db, fs } = await boot();
  const snap = await fs.getDocs(fs.query(fs.collection(db, COL.supplies),
    fs.where("createdAt", ">=", fromIso), fs.where("createdAt", "<", toIso)));
  return snap.docs.map((d) => ({ _id: d.id, ...d.data() }));
}

async function watchStock(onData, onError) {
  const { db, fs } = await boot();
  return fs.onSnapshot(
    fs.collection(db, COL.stock),
    (snap) => onData(snap.docs.map((d) => ({ key: d.id, ...d.data() }))),
    (err) => onError?.(err)
  );
}

/* ------------------------------------------- suivi client -------- */
/* L'atelier publie l'avancement sous un jeton aléatoire ; le client lit
   ce seul document. Les commandes elles-mêmes restent privées.       */
async function publishTracking(token, { ref, status, at }) {
  const { db, fs } = await boot();
  await fs.setDoc(fs.doc(db, COL.tracking, token), {
    ref: String(ref || ""), status, steps: { [status]: at }, updatedAt: new Date().toISOString()
  }, { merge: true });
}

async function watchTracking(token, onData, onError) {
  const { db, fs } = await boot();
  return fs.onSnapshot(fs.doc(db, COL.tracking, token),
    (snap) => onData(snap.exists() ? snap.data() : null),
    (err) => onError?.(err));
}

/* Un relevé de stock mensuel figé, identifié par son mois civil. */
async function saveStockHistory(month, data) {
  const { db, fs } = await boot();
  const ref = fs.doc(db, COL.stockHistory, String(month));
  /* Une autre console peut avoir clôturé le mois depuis le calcul. */
  await fs.runTransaction(db, async (tx) => {
    const saved = (await tx.get(ref)).data();
    if (saved && (saved.status === "clôturé" || (saved.status === data.status && saved.sig === data.sig))) return;
    tx.set(ref, { ...data, month: String(month), updatedAt: new Date().toISOString() }, { merge: true });
  });
}

async function watchStockHistory(onData, onError, onUnconfirmed) {
  const { db, fs } = await boot();
  return fs.onSnapshot(
    fs.collection(db, COL.stockHistory), { includeMetadataChanges: true },
    (snap) => {
      if (snap.metadata.fromCache) { onUnconfirmed?.(); return; }
      if (snap.metadata.hasPendingWrites) return;
      onData(snap.docs.map((d) => ({ month: d.id, ...d.data() })));
    },
    (err) => onError?.(err)
  );
}

window.BT_API = {
  boot, bootAuth, signIn, signOutAdmin, watchAuth, authMessage,
  addOrder, addQuote, addSupply, patchDoc, watchCol, watchProducts,
  setStatus, patchMany, removeDoc, saveProduct, saveProducts, saveCategory, watchCategories,
  saveProductImage, getProductImages, removeProductImages, publishStock, watchStock,
  saveArchive, watchArchives, fetchOrdersOfMonth, fetchSuppliesBetween,
  saveStockHistory, watchStockHistory, publishTracking, watchTracking, COL
};
})();
