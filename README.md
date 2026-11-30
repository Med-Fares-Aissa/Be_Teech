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
