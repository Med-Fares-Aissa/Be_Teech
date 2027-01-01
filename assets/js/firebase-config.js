/* =====================================================================
   BE_TEECH · بيتك — configuration Firebase
   Ce fichier est public par nature : les clés Firebase Web ne sont pas
   des secrets. La sécurité réelle est assurée par les règles Firestore
   (voir firestore.rules) et par Firebase Authentication.
   ===================================================================== */

(() => {
"use strict";

const firebaseConfig = {
  apiKey: "AIzaSyDgKEBfLLfsXqW5uUVU5iDk1z6mJy5ZFXc",
  authDomain: "smallbusiness-d783c.firebaseapp.com",
  projectId: "smallbusiness-d783c",
  messagingSenderId: "83875887274",
  appId: "1:83875887274:web:688620e45217bcbb0af8d3"
};

/* Présentation de la boutique et du tableau de bord. */
const appConfig = {
  brand: "Be_teech",
  tagline: "Tech, refined.",
  supportEmail: "beteech@gmail.com",
  /* Aucun identifiant admin ici : le champ de connexion reste vide et
     c'est le navigateur qui propose les identifiants mémorisés. Le compte
     vit dans Firebase Authentication et est vérifié côté serveur. */
  locale: "fr-FR",
  currency: "TND",
  currencySymbol: "DT",
  /** Émulateurs pour le développement local (`firebase emulators:start`). */
  useEmulators: false,
  emulators: {
    firestore: { host: "127.0.0.1", port: 8080 },
    auth: { url: "http://127.0.0.1:9099" }
  }
};

/* Collections Firestore utilisées par la boutique et le dashboard. */
const COL = {
  orders: "orders",
  quotes: "quotes",
  products: "products",
  /* Lecture publique : photos des produits (une par document). */
  images: "productImages",
  supplies: "supplies",
  /* Lecture publique : les univers du catalogue, pilotés par l'atelier. */
  categories: "categories",
  /* Lecture publique : la boutique y lit la disponibilité des socles. */
  stock: "stock",
  /* Avancement d'une commande, lisible par qui possède son jeton :
     référence et statut seulement, jamais de donnée personnelle.     */
  tracking: "tracking",
  /* Clôtures mensuelles (privé) : un document « AAAA-MM » par mois
     terminé, avec ses totaux. Rien n'y est jamais supprimé.           */
  archives: "archives",
  /* Relevés de stock mensuels (privé), indépendants des clôtures comptables. */
  stockHistory: "stockHistory"
};

/* Matières premières de l'atelier : unité d'achat et consommation type.
   · perItem  : quantité consommée par lampe fabriquée
   · perOrder : quantité consommée une fois par commande (emballage…)
   · socle    : rattache la matière à une finition vendue en boutique
   Ces valeurs servent de proposition ; chaque achat peut les ajuster.  */
const SUPPLY_KINDS = [
  { key: "socle_noir",  label: "Socle Noir",       unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-lightbulb", socle: "noir" },
  { key: "socle_blanc", label: "Socle Blanc",      unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-lightbulb", socle: "blanc" },
  { key: "socle_bois",  label: "Socle Effet Bois", unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-lightbulb", socle: "bois" },
  { key: "plaque",    label: "Plaque acrylique", unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-square" },
  { key: "bois",      label: "Bois stratifié",   unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-tree" },
  { key: "cable",     label: "Câble USB",        unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-usb-symbol" },
  { key: "emballage", label: "Emballage cadeau", unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-box-seam" },
  { key: "carton",    label: "Carton d'expédition", unit: "pièce", perItem: 0, perOrder: 1, icon: "bi-boxes" },
  { key: "consommable", label: "Consommable laser", unit: "unité", perItem: 0, perOrder: 0, icon: "bi-fire" },
  { key: "autre",     label: "Autre dépense",    unit: "unité", perItem: 0, perOrder: 0, icon: "bi-three-dots" },
  /* Achats enregistrés avant la séparation des finitions : conservés pour
     l'historique, retirés des listes de saisie. */
  { key: "socle",     label: "Socle lumineux (avant finitions)", unit: "pièce", perItem: 1, perOrder: 0, icon: "bi-lightbulb", legacy: true }
];

/* Une commande consomme le stock dès qu'elle part en production. */
const CONSUMING_STATUS = ["atelier", "expediee", "livree"];

/* Une commande soldée (livrée ou annulée) quitte la liste de suivi et
   rejoint l'archive du mois où elle a été soldée.                      */
const FINISHED_STATUS = ["livree", "annulee"];

/* Cycle de vie d'une commande. */
const ORDER_STATUS = [
  { key: "nouveau",   label: "Nouvelle",      icon: "bi-stars",          tone: "info" },
  { key: "confirmee", label: "Confirmée",     icon: "bi-check2-circle",  tone: "ok" },
  { key: "atelier",   label: "En production", icon: "bi-tools",          tone: "warn" },
  { key: "expediee",  label: "Expédiée",      icon: "bi-truck",          tone: "info" },
  { key: "livree",    label: "Livrée",        icon: "bi-bag-check-fill", tone: "ok" },
  { key: "annulee",   label: "Annulée",       icon: "bi-x-circle",       tone: "bad" }
];

/* Cycle de vie d'une demande de devis. */
const QUOTE_STATUS = [
  { key: "nouveau",  label: "Nouvelle",   icon: "bi-stars",         tone: "info" },
  { key: "en_cours", label: "En cours",   icon: "bi-hourglass-split", tone: "warn" },
  { key: "envoye",   label: "Devis émis", icon: "bi-send-check",    tone: "ok" },
  { key: "gagne",    label: "Gagnée",     icon: "bi-trophy",        tone: "ok" },
  { key: "perdu",    label: "Perdue",     icon: "bi-x-circle",      tone: "bad" }
];

window.BT_CONFIG = {
  firebaseConfig, appConfig, COL, SUPPLY_KINDS, CONSUMING_STATUS, FINISHED_STATUS, ORDER_STATUS, QUOTE_STATUS
};
})();
