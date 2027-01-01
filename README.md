# Be_Teech · بيتك

Boutique de lampes 3D LED gravées au laser et console d'administration de l'atelier,
en HTML, CSS et JavaScript, sans framework ni étape de compilation.

## Utilisation : aucun serveur nécessaire

Ouvrez simplement les fichiers dans le navigateur (double-clic dans l'explorateur) :

| Page            | Fichier                                      |
| --------------- | -------------------------------------------- |
| Boutique        | `index.html`                                 |
| Fiche produit   | `product.html?id=bt-01` (depuis la boutique) |
| Console atelier | `admin.html`                                 |

- Rien à installer : pas de `npm`, pas de serveur Python ou Node. Les scripts sont des
  scripts classiques (aucun module ES local) et Bootstrap, les icônes et les polices
  sont fournis dans `assets/vendor`.
- Une connexion Internet est nécessaire pour les données en direct : Firebase
  (Firestore et Authentication) est chargé depuis le CDN de Google.
- À la première ouverture, `admin.html` demande de se connecter ; le navigateur garde
  ensuite la session.
- Navigateurs conseillés : Chrome, Edge ou Firefox récents ; sur téléphone, Chrome ou Safari.

## Stock de l'atelier

Dans **Stock & achats → Réglages des alertes**, activez ou suspendez les alertes,
puis choisissez **Appliquer**. Les réglages restent dans ce navigateur, sans écriture
dans Firebase : configurez séparément le PC et le téléphone. Si le stockage local est
bloqué, les réglages ne durent que le temps de la page. Pour repartir de zéro,
choisissez **Rétablir les valeurs par défaut**, puis **Appliquer**.

- Par défaut : ruptures, seuils par matière, autonomie de **3 commandes ou moins**
  et prévisions à 21 jours. Une matière ne compte qu'une fois, avec priorité à la
  rupture. Les prévisions sont des conseils hors compteur.
- **Réglages par matière** : décochez une matière pour la mettre en sourdine.
  Laissez le seuil vide pour reprendre le plus élevé de ses achats ; `0` désactive
  uniquement son seuil en unités.
- La **bannière en direct** est facultative. Console ouverte, elle signale une nouvelle
  alerte ou le passage en rupture, pas le stock déjà connu au démarrage.
  La cloche de l'en-tête concerne uniquement les commandes et devis.
- Filtrez sur **Alertes** pour préparer le réassort. Le bouton panier d'une matière
  ouvre un nouvel achat prérempli, à vérifier et enregistrer. Un **manque passé**
  n'est pas déduit d'un achat ultérieur.

Ces préférences ne modifient ni les quantités, ni les disponibilités en boutique,
ni les relevés clôturés ou leur export CSV. Une finition épuisée reste signalée
au client, qui doit choisir lui-même son remplacement dans le panier.

**Historique et quota Firestore.** La console attend des commandes et achats confirmés.
Elle charge les 500 derniers documents de chaque flux et vérifie s'il en reste un
de plus. Si l'historique est incomplet, le calcul, les alertes, les nouveaux relevés
et la publication des disponibilités sont suspendus. Utilisez **Charger la suite**
jusqu'à obtenir le stock complet. Chaque lot demandé lit au plus 501 documents
au chargement, avec un léger recouvrement entre lots. Les mises à jour en direct et
les reconnexions peuvent aussi consommer le quota. Aucune migration n'est nécessaire.

## Accueil : la boutique tient dans l'écran

Le catalogue se feuillette par pages latérales (flèches, clavier, ou glissement du doigt)
au lieu d'allonger la page : le nombre de fiches par page s'adapte à l'écran. Le bouton
**mosaïque** réduit les fiches à leur photo pour en voir davantage ; ce choix est mémorisé.
Chaque onglet d'univers montre la photo de son premier modèle publié. Studio, promos,
atelier et avis partagent un espace à onglets, accessible par `#createur`, `#offer`,
`#studio` et `#stories`. Le calcul est dans `assets/js/app.js` (section 16), les styles
dans `assets/css/vitrine.css`.

## Personnaliser une lampe sur sa photo

Les lampes LED du catalogue se composent directement sur leur photo : depuis la section
**Studio lumière** de l'accueil, l'aperçu rapide, la fiche produit ou le panier. Le client
ajoute un texte (français ou arabe) ou un motif, efface une gravure existante, choisit la
lumière, puis déplace, agrandit et tourne chaque élément à la souris ou au doigt. Les
articles sans socle ne sont pas concernés.

L'image composée (JPEG de 110 Ko au plus) est enregistrée **dans la commande**, avec le
détail de chaque élément : aucune règle Firestore supplémentaire n'est nécessaire. Une
commande accepte 6 lampes personnalisées au maximum, pour rester sous la limite de 1 Mio
par document.

Dans la console, ouvrez la commande : l'image du client se compare à la photo du
catalogue en la faisant glisser, et la liste **À personnaliser** indique quoi retirer et
quoi graver. **Télécharger l'image** et **Tracés à graver** (SVG noir, à convertir en
courbes avant le laser) servent à la production. Le bouton **Tableau** de la page
Commandes range les commandes par étape, les dates les plus proches en premier.

## Suivi de commande par le client

Chaque changement de statut est publié dans la collection `tracking`, sous un jeton
aléatoire : référence et statut, aucune donnée personnelle. **Publiez `firestore.rules`**
pour l'activer ; sans cela le client garde le dernier état connu et la console le signale.

## Icônes du catalogue

Dans **Univers** ou **Produits**, ouvrez le sélecteur d'icônes et filtrez les 76 choix
par nom. Sur une fiche produit, le bouton **Univers** rétablit l'icône héritée.
La photo reste prioritaire ; sans photo, les lampes gardent leur silhouette gravée
et les autres articles utilisent leur icône. Les anciennes fiches restent utilisables
sans modification.

## Mise en ligne

Le dossier se publie tel quel sur n'importe quel hébergement statique
(Firebase Hosting, GitHub Pages, Netlify…).

## Règles Firestore (à publier)

Les règles d'accès sont dans `firestore.rules` : la boutique peut seulement déposer une
commande ou un devis et lire le catalogue ; commandes, devis, achats, clôtures et
relevés de stock restent réservés au compte atelier. Elles ne protègent les données
qu'une fois publiées sur le projet Firebase, au choix :

- **Sans rien installer** : console Firebase → Firestore Database → Règles → coller le
  contenu de `firestore.rules` → Publier.
- **En ligne de commande**, depuis ce dossier :

  ```
  firebase login
  firebase deploy --only firestore:rules
  ```
## Recommended next improvements
These are my highest-priority recommendations for the next version:

Priority	Feature	Benefit
High	  Smart purchasing assistant	Suggest quantities based on consumption and supplier delivery times.
High	  Consolidated shopping list	Group materials needing replenishment by supplier.
High	  Reserved versus available stock	Anticipate shortages before production begins.
Medium	QR/barcode scanning	Accelerate material intake on mobile.
Medium	Physical inventory reconciliation	Record corrections without losing movement history.
Medium	Stock health dashboard	Show trends and estimated depletion dates visually.
I recommend keeping the existing navy-and-cyan identity, with cleaner cards, contextual animations, and color reserved for meaningful operational changes.