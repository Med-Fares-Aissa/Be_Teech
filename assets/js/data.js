/* ============================================================================
   BE_TEECH · بيتك — Lampes 3D LED gravées au laser CO2
   Catalogue + artwork génératif (aucune image externe, tout en SVG)
   ========================================================================= */

/* --------------------------------------------------------------------------
   1 · MOTIFS GRAVÉS
   Chaque motif vit dans la zone x:110→290 / y:70→290 d'un viewBox 400×400.
   Ils n'utilisent que du trait : c'est exactement ce que fait une gravure
   laser CO2 sur du plexiglass.
   ----------------------------------------------------------------------- */
const etching = (path) => `<path d="${path}" fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
const SHAPES = {
  /* Amour — cœur + infini */
  heart: `
    <path d="M200 206 C156 176 138 150 138 128 C138 106 155 94 173 94 C186 94 195 102 200 110
             C205 102 214 94 227 94 C245 94 262 106 262 128 C262 150 244 176 200 206 Z"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M200 206 C156 176 138 150 138 128" fill="none" stroke="var(--line)" stroke-width="2" opacity=".5"/>
    <path d="M166 240 C150 240 142 250 142 258 C142 266 150 276 166 276 C182 276 192 266 200 258
             C208 250 218 240 234 240 C250 240 258 250 258 258 C258 266 250 276 234 276
             C218 276 208 266 200 258 C192 250 182 240 166 240 Z"
          fill="none" stroke="var(--line)" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="200" cy="258" r="4" fill="var(--solid)"/>`,

  /* Amour — rose éternelle */
  rose: `
    <path d="M158 148 C152 114 178 90 206 94 C242 99 258 128 250 156 C242 186 212 199 188 190
             C164 181 155 162 158 150" fill="none" stroke="var(--line)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M202 112 C228 112 243 133 238 153 C233 175 209 183 194 171 C180 160 184 139 200 135
             C212 132 220 141 218 150" fill="none" stroke="var(--line)" stroke-width="4"/>
    <path d="M204 190 L204 286" fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <path d="M204 228 C178 220 166 236 170 248 C190 252 202 241 204 228 Z"
          fill="none" stroke="var(--line)" stroke-width="4" stroke-linejoin="round"/>
    <path d="M204 250 C230 242 242 258 238 270 C218 274 206 263 204 250 Z"
          fill="none" stroke="var(--line)" stroke-width="4" stroke-linejoin="round"/>`,

  /* Couple — deux silhouettes */
  couple: `
    <circle cx="168" cy="146" r="27" fill="none" stroke="var(--line)" stroke-width="5"/>
    <path d="M118 282 C120 240 140 196 168 196 C189 196 205 212 214 234"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <circle cx="240" cy="156" r="25" fill="none" stroke="var(--line)" stroke-width="5"/>
    <path d="M288 286 C286 244 266 206 240 206 C222 206 208 218 199 238"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <path d="M204 92 C197 82 182 82 178 93 C173 104 185 114 204 128 C223 114 235 104 230 93
             C226 82 211 82 204 92 Z"
          fill="var(--solid)" stroke="var(--line)" stroke-width="3" stroke-linejoin="round" opacity=".9"/>`,

  /* Couple — notre histoire (arche + date) */
  story: `
    <path d="M128 288 L128 176 A72 72 0 0 1 272 176 L272 288"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <path d="M148 288 L148 180 A52 52 0 0 1 252 180 L252 288"
          fill="none" stroke="var(--line)" stroke-width="2" opacity=".45"/>
    <path d="M186 196 C180 188 168 188 165 197 C161 207 172 216 188 228 C204 216 215 207 211 197
             C208 188 196 188 190 196 Z"
          fill="none" stroke="var(--line)" stroke-width="4" stroke-linejoin="round"/>
    <path d="M214 170 C209 163 199 163 196 171 C193 179 202 187 215 197 C228 187 237 179 234 171
             C231 163 221 163 216 170 Z"
          fill="var(--solid)" stroke="var(--line)" stroke-width="3" stroke-linejoin="round" opacity=".85"/>
    <path d="M166 256 L234 256" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="200" cy="274" r="3.5" fill="var(--solid)"/>`,

  /* Gaming — manette */
  gamepad: `
    <path d="M142 168 C126 184 112 218 114 244 C116 266 134 276 150 266 C162 258 168 244 180 240
             L220 240 C232 244 238 258 250 266 C266 276 284 266 286 244 C288 218 274 184 258 168
             C248 158 234 152 200 152 C166 152 152 158 142 168 Z"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M152 196 L168 196 L168 180 L184 180 L184 196 L200 196 L200 212 L184 212 L184 228
             L168 228 L168 212 L152 212 Z"
          fill="none" stroke="var(--line)" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="240" cy="188" r="9" fill="none" stroke="var(--line)" stroke-width="4"/>
    <circle cx="262" cy="210" r="9" fill="var(--solid)" opacity=".9"/>
    <circle cx="218" cy="210" r="9" fill="none" stroke="var(--line)" stroke-width="4"/>
    <circle cx="240" cy="232" r="9" fill="none" stroke="var(--line)" stroke-width="4"/>`,

  /* Gaming — casque */
  headset: `
    <path d="M124 234 L124 188 A76 76 0 0 1 276 188 L276 234"
          fill="none" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>
    <rect x="98" y="212" width="54" height="86" rx="18" fill="none" stroke="var(--line)" stroke-width="5"/>
    <rect x="248" y="212" width="54" height="86" rx="18" fill="none" stroke="var(--line)" stroke-width="5"/>
    <rect x="112" y="232" width="26" height="46" rx="10" fill="var(--solid)" opacity=".75"/>
    <rect x="262" y="232" width="26" height="46" rx="10" fill="var(--solid)" opacity=".75"/>
    <path d="M152 282 C176 302 196 300 206 288" fill="none" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <circle cx="210" cy="285" r="7" fill="var(--solid)"/>
    <path d="M166 150 L178 126 M200 142 L200 116 M234 150 L222 126"
          stroke="var(--line)" stroke-width="4" stroke-linecap="round" opacity=".6"/>`,

  /* Anime — nuit sakura */
  sakura: `
    <circle cx="246" cy="126" r="46" fill="none" stroke="var(--line)" stroke-width="3" opacity=".55"/>
    <path d="M112 290 C148 244 164 212 206 184 C240 161 266 140 284 112"
          fill="none" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>
    <path d="M190 196 C176 184 162 182 150 190 M226 170 C222 152 228 140 240 134"
          fill="none" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <g fill="var(--solid)" opacity=".9">
      <circle cx="206" cy="172" r="7"/><circle cx="218" cy="182" r="7"/><circle cx="213" cy="196" r="7"/>
      <circle cx="198" cy="196" r="7"/><circle cx="193" cy="182" r="7"/>
    </g>
    <circle cx="206" cy="184" r="4" fill="none" stroke="var(--line)" stroke-width="2.5"/>
    <g fill="none" stroke="var(--line)" stroke-width="3.5">
      <circle cx="150" cy="222" r="6"/><circle cx="162" cy="232" r="6"/><circle cx="157" cy="246" r="6"/>
      <circle cx="142" cy="246" r="6"/><circle cx="137" cy="232" r="6"/>
    </g>
    <g fill="none" stroke="var(--line)" stroke-width="3.5">
      <circle cx="262" cy="104" r="6"/><circle cx="274" cy="114" r="6"/><circle cx="269" cy="128" r="6"/>
      <circle cx="254" cy="128" r="6"/><circle cx="249" cy="114" r="6"/>
    </g>
    <circle cx="178" cy="150" r="4" fill="var(--solid)" opacity=".7"/>
    <circle cx="262" cy="196" r="3" fill="var(--solid)" opacity=".6"/>`,

  /* Anime — torii */
  torii: `
    <circle cx="200" cy="178" r="68" fill="none" stroke="var(--line)" stroke-width="3" opacity=".5"/>
    <path d="M104 126 C150 112 250 112 296 126" fill="none" stroke="var(--line)" stroke-width="9" stroke-linecap="round"/>
    <path d="M116 142 C154 132 246 132 284 142" fill="none" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <path d="M124 174 L276 174" stroke="var(--line)" stroke-width="7" stroke-linecap="round"/>
    <path d="M146 134 L156 288" stroke="var(--line)" stroke-width="8" stroke-linecap="round"/>
    <path d="M254 134 L244 288" stroke="var(--line)" stroke-width="8" stroke-linecap="round"/>
    <rect x="184" y="146" width="32" height="26" rx="5" fill="var(--solid)" opacity=".85"/>
    <path d="M128 288 L172 288 M228 288 L272 288" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>`,

  /* Famille — arbre */
  tree: `
    <circle cx="200" cy="162" r="76" fill="none" stroke="var(--line)" stroke-width="3" stroke-dasharray="10 9" opacity=".6"/>
    <path d="M200 290 L200 196" stroke="var(--line)" stroke-width="7" stroke-linecap="round"/>
    <path d="M200 224 C172 210 160 190 158 168 M200 236 C228 222 242 200 244 178
             M200 206 C190 190 188 170 194 152 M200 206 C212 190 216 172 212 154"
          fill="none" stroke="var(--line)" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M168 290 C176 272 188 266 200 266 C212 266 224 272 232 290"
          fill="none" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <g stroke="var(--line)" stroke-width="3.5" stroke-linejoin="round">
      <path d="M158 168 C154 162 146 162 144 168 C141 175 148 181 158 190 C168 181 175 175 172 168 C170 162 162 162 158 168 Z" fill="var(--solid)" opacity=".85"/>
      <path d="M244 178 C240 172 232 172 230 178 C227 185 234 191 244 200 C254 191 261 185 258 178 C256 172 248 172 244 178 Z" fill="none"/>
      <path d="M194 152 C190 146 182 146 180 152 C177 159 184 165 194 174 C204 165 211 159 208 152 C206 146 198 146 194 152 Z" fill="none"/>
      <path d="M216 142 C212 136 204 136 202 142 C199 149 206 155 216 164 C226 155 233 149 230 142 C228 136 220 136 216 142 Z" fill="var(--solid)" opacity=".85"/>
    </g>`,

  /* Famille — prénom personnalisé */
  name: `
    <path d="M118 212 C140 162 162 258 184 208 C206 158 228 254 250 206 C266 170 284 192 288 212"
          fill="none" stroke="var(--line)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M114 246 C162 272 240 272 288 242" fill="none" stroke="var(--line)" stroke-width="4" stroke-linecap="round" opacity=".8"/>
    <path d="M288 242 C278 248 272 256 272 264" fill="none" stroke="var(--line)" stroke-width="4" stroke-linecap="round" opacity=".8"/>
    <path d="M164 128 L164 158 M149 143 L179 143" stroke="var(--line)" stroke-width="4" stroke-linecap="round" opacity=".75"/>
    <path d="M246 108 L246 132 M234 120 L258 120" stroke="var(--line)" stroke-width="3.5" stroke-linecap="round" opacity=".6"/>
    <circle cx="202" cy="120" r="5" fill="var(--solid)"/>
    <circle cx="128" cy="180" r="3.5" fill="var(--solid)" opacity=".7"/>
    <circle cx="282" cy="168" r="3.5" fill="var(--solid)" opacity=".7"/>`,

  /* Spirituel — croissant, étoile, calligraphie */
  ayat: `
    <path d="M236 92 A74 74 0 1 0 236 240 A58 58 0 1 1 236 92 Z"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M272 112 L279 130 L298 131 L283 143 L288 161 L272 150 L256 161 L261 143 L246 131 L265 130 Z"
          fill="var(--solid)" stroke="var(--line)" stroke-width="2.5" stroke-linejoin="round" opacity=".9"/>
    <path d="M118 272 C156 250 178 288 214 268 C244 251 266 278 288 262"
          fill="none" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>
    <path d="M140 288 L140 282 M188 290 L188 284 M246 288 L246 282"
          stroke="var(--line)" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    <circle cx="160" cy="146" r="4" fill="var(--solid)" opacity=".6"/>`,

  /* Spirituel — mosquée */
  mosque: `
    <path d="M200 86 L200 104" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <circle cx="200" cy="80" r="6" fill="var(--solid)"/>
    <path d="M142 196 C142 158 168 110 200 104 C232 110 258 158 258 196"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M130 196 L270 196" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <path d="M136 290 L136 196 M264 290 L264 196" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <path d="M166 290 L166 240 A17 17 0 0 1 200 240 L200 290"
          fill="none" stroke="var(--line)" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M200 290 L200 240 A17 17 0 0 1 234 240 L234 290"
          fill="none" stroke="var(--line)" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M118 290 L118 164 M106 290 L106 164" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <path d="M100 164 C100 148 112 140 112 140 C112 140 124 148 124 164" fill="var(--solid)" opacity=".8" stroke="var(--line)" stroke-width="3"/>
    <path d="M282 290 L282 164 M294 290 L294 164" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <path d="M276 164 C276 148 288 140 288 140 C288 140 300 148 300 164" fill="var(--solid)" opacity=".8" stroke="var(--line)" stroke-width="3"/>
    <path d="M110 290 L290 290" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>`,

  /* Mariage — alliances */
  rings: `
    <circle cx="172" cy="214" r="56" fill="none" stroke="var(--line)" stroke-width="6"/>
    <circle cx="172" cy="214" r="44" fill="none" stroke="var(--line)" stroke-width="2" opacity=".5"/>
    <circle cx="238" cy="214" r="56" fill="none" stroke="var(--line)" stroke-width="6"/>
    <circle cx="238" cy="214" r="44" fill="none" stroke="var(--line)" stroke-width="2" opacity=".5"/>
    <path d="M222 158 L238 132 L254 158 L238 182 Z"
          fill="var(--solid)" stroke="var(--line)" stroke-width="3" stroke-linejoin="round" opacity=".92"/>
    <path d="M222 158 L254 158 M238 132 L238 182" stroke="var(--line)" stroke-width="2" opacity=".65"/>
    <path d="M128 120 L128 142 M117 131 L139 131" stroke="var(--line)" stroke-width="4" stroke-linecap="round" opacity=".7"/>
    <path d="M288 182 L288 198 M280 190 L296 190" stroke="var(--line)" stroke-width="3.5" stroke-linecap="round" opacity=".6"/>`,

  /* Déco bois — carte de Tunisie */
  tunisia: `
    <path d="M196 74 L226 80 L238 100 L230 116 L246 132 L240 152 L252 170 L246 190 L256 208
             L244 232 L234 266 L212 294 L188 288 L174 264 L160 240 L164 212 L178 192
             L168 164 L180 136 L172 108 L182 86 Z"
          fill="none" stroke="var(--line)" stroke-width="5" stroke-linejoin="round"/>
    <path d="M208 160 A28 28 0 1 0 208 216 A22 22 0 1 1 208 160 Z"
          fill="var(--solid)" opacity=".85" stroke="var(--line)" stroke-width="2.5"/>
    <path d="M232 178 L236 188 L247 189 L239 196 L242 207 L232 201 L222 207 L225 196 L217 189 L228 188 Z"
          fill="var(--solid)" opacity=".85" stroke="var(--line)" stroke-width="2"/>
    <circle cx="196" cy="118" r="4" fill="var(--solid)"/>
    <circle cx="214" cy="252" r="4" fill="var(--solid)" opacity=".7"/>`,

  /* Déco bois — horloge */
  clock: `
    <circle cx="200" cy="190" r="88" fill="none" stroke="var(--line)" stroke-width="6"/>
    <circle cx="200" cy="190" r="72" fill="none" stroke="var(--line)" stroke-width="2" opacity=".45"/>
    <g stroke="var(--line)" stroke-width="5" stroke-linecap="round">
      <path d="M200 112 L200 126"/><path d="M200 254 L200 268"/>
      <path d="M122 190 L136 190"/><path d="M264 190 L278 190"/>
    </g>
    <g stroke="var(--line)" stroke-width="3" stroke-linecap="round" opacity=".6">
      <path d="M255 125 L247 134"/><path d="M145 255 L153 246"/>
      <path d="M145 125 L153 134"/><path d="M255 255 L247 246"/>
    </g>
    <path d="M200 190 L200 142" stroke="var(--line)" stroke-width="6" stroke-linecap="round"/>
    <path d="M200 190 L240 212" stroke="var(--line)" stroke-width="5" stroke-linecap="round"/>
    <circle cx="200" cy="190" r="8" fill="var(--solid)"/>`,

  orbit: etching("M258 180a58 58 0 1 1-116 0a58 58 0 1 1 116 0 M143 190C72 258 285 161 284 135Q283 124 252 133 M151 94v26m-13-13h26 M258 230v18m-9-9h18"),
  summit: etching("M114 244l68-129 39 70 25-43 43 102z M154 169l23-4 11 13 15-24 M221 185l-21 38 M250 106a15 15 0 1 1-30 0a15 15 0 1 1 30 0 M146 263h108"),
  sprout: etching("M200 268V160c0-32 20-57 55-67 2 34-17 64-55 67 M200 202c-1-43-27-68-75-74 4 44 30 70 75 74 M200 232q6-52 73-57-7 52-73 57 M163 268h74"),
  home: etching("M116 168l84-72 84 72 M136 169v88h128v-88 M200 224c-28-19-35-33-26-44 7-9 20-7 26 4 6-11 19-13 26-4 9 11 2 25-26 44z"),
  jewel: etching("M114 163l38-48h96l38 48-86 93z M114 163h172 M152 115l22 48 26-48 26 48 22-48 M174 163l26 93 26-93 M259 86v20m-10-10h20"),
  melody: etching("M183 232a26 20-15 1 1-1-6l1 6V124l79-25v109a26 20-15 1 1-1-6 M183 149l79-25 M142 124v32m-16-16h32"),
  star: etching("M200 86l26 60 62 7-47 43 13 64-54-33-54 33 13-64-47-43 62-7z M155 105l-14-15 M245 105l14-15 M200 258v20"),
  wave: etching("M133 184a67 67 0 0 1 134 0 M124 205q19-18 38 0t38 0t38 0t38 0 M136 231q16-16 32 0t32 0t32 0t32 0 M200 79v18 M141 101l12 14 M259 101l-12 14")
};

/* --------------------------------------------------------------------------
   2 · SOCLE RGB — 7 couleurs au bouton tactile, identiques sur tous les modèles
   ----------------------------------------------------------------------- */
const LED = [
  { n: "Bleu",   c: "#3b82f6" },
  { n: "Cyan",   c: "#22d3ee" },
  { n: "Blanc",  c: "#ffffff" },
  { n: "Violet", c: "#a855f7" },
  { n: "Vert",   c: "#22c55e" },
  { n: "Jaune",  c: "#facc15" },
  { n: "Rouge",  c: "#ef4444" }
];
const LED_HEX = LED.map((l) => l.c);

/* --------------------------------------------------------------------------
   2b · FINITIONS DU SOCLE — même prix, trois matières
   `kind` relie chaque finition à sa matière première dans le dashboard :
   c'est ce qui permet de griser un socle dès qu'il manque en magasin.
   `finish` porte la palette : illustration du socle et base de la lampe.
   ----------------------------------------------------------------------- */
const SOCLES = [
  {
    key: "noir", kind: "socle_noir", n: "Noir", hint: "L'original",
    finish: { top: ["#39404e", "#171c25"], side: ["#242a35", "#0b0e14"], rim: "#b6c0d0", grain: "" }
  },
  {
    key: "blanc", kind: "socle_blanc", n: "Blanc", hint: "Lumineux",
    finish: { top: ["#ffffff", "#dde3ed"], side: ["#eef1f7", "#b4bdcc"], rim: "#8d97a8", grain: "" }
  },
  {
    key: "bois", kind: "socle_bois", n: "Effet Bois", hint: "Chêne véritable",
    finish: { top: ["#e7c389", "#c99a5e"], side: ["#bb8d53", "#7e5a30"], rim: "#6b4a26", grain: "#9a6f3c" }
  }
];
const socleOf = (key) => SOCLES.find((s) => s.key === key) || SOCLES[0];
const socleName = (key) => socleOf(key).n;

/* Dégradé du socle dans l'illustration de la lampe. */
function socleBase(key) {
  const f = socleOf(key).finish;
  return [f.top[0], f.side[0], f.side[1]];
}

/* Disponibilité publiée par l'atelier (collection `stock`). Tant que rien
   n'est déclaré, les trois finitions restent commandables.               */
const SOCLE_STOCK_KEY = "beteech.stock.cache";
let SOCLE_STOCK = {};

function applySocleStock(map) {
  SOCLE_STOCK = map && typeof map === "object" ? map : {};
  try { localStorage.setItem(SOCLE_STOCK_KEY, JSON.stringify(SOCLE_STOCK)); } catch (_) {}
}

/** Une finition est commandable tant que l'atelier ne l'a pas déclarée vide. */
const socleReady = (key) => SOCLE_STOCK[key]?.available !== false;
const hasAvailableSocle = () => SOCLES.some((s) => socleReady(s.key));

/** Première finition réellement disponible — sert de choix par défaut. */
const firstSocle = () => (SOCLES.find((s) => socleReady(s.key)) || SOCLES[0]).key;

/* Le cache local évite d'afficher un socle disponible qui ne l'est plus,
   le temps que Firestore réponde. */
(function () {
  try {
    const raw = localStorage.getItem(SOCLE_STOCK_KEY);
    if (raw) SOCLE_STOCK = JSON.parse(raw) || {};
  } catch (_) {}
})();

/* --------------------------------------------------------------------------
   3 · CATALOGUE
   Vide à dessein : les lampes sont saisies depuis le dashboard et
   arrivent ici par la section 7. Rien n'est codé en dur.
   ----------------------------------------------------------------------- */
const PRODUCTS = [];

/* Nombre de modèles réellement publiés dans un univers. */
const roomCount = (key) => PRODUCTS.filter((p) => p.cat === key && !p.hidden).length;

/* --------------------------------------------------------------------------
   4 · UNIVERS (catégories)
   Huit univers de départ, remplacés dès que l'atelier en publie depuis
   le dashboard. Tant qu'il n'en crée aucun, ceux-ci font office de
   vitrine.
   ----------------------------------------------------------------------- */
const ROOMS = [
  { key: "Amour",     ar: "حــب",     shape: "heart",   g: ["#0b1a3a", "#1e3a8a"], solid: "#38bdf8", line: "#bae6fd" },
  { key: "Couple",    ar: "ثنائي",    shape: "couple",  g: ["#081330", "#1d4ed8"], solid: "#60a5fa", line: "#dbeafe" },
  { key: "Gaming",    ar: "ڤايمينڤ",  shape: "gamepad", g: ["#050f28", "#1e3a8a"], solid: "#22d3ee", line: "#cffafe" },
  { key: "Anime",     ar: "أنمي",     shape: "sakura",  g: ["#0a1332", "#2743a8"], solid: "#a5b4fc", line: "#e0e7ff" },
  { key: "Famille",   ar: "عائلة",    shape: "tree",    g: ["#08142f", "#1f3f9b"], solid: "#7dd3fc", line: "#e0f2fe" },
  { key: "Spirituel", ar: "روحاني",   shape: "mosque",  g: ["#06102a", "#1b3a92"], solid: "#93c5fd", line: "#eff6ff" },
  { key: "Mariage",   ar: "زفــاف",   shape: "rings",   g: ["#09142f", "#2846aa"], solid: "#c4b5fd", line: "#ede9fe" },
  { key: "Déco Bois", ar: "خــشب",    shape: "tunisia", g: ["#0a1430", "#1e3a8a"], solid: "#38bdf8", line: "#e0f2fe" }
].map((r) => ({ ...r, lamp: true, icon: "" }));

/* Deux natures d'univers :
   · lampe LED   → plaque gravée + choix de la finition du socle ;
   · autre produit (gadget voiture, déco, cadeau…) → pas de socle, une
     icône remplace le motif gravé tant que l'atelier n'a pas de photo.
   `glyph` = point de code Bootstrap Icons, dessiné directement en SVG. */
const ITEM_ICONS = [
  { key: "box-seam",          glyph: "\uf1c7", n: "Article" },
  { key: "car-front",         glyph: "\uf7e1", n: "Voiture" },
  { key: "gift",              glyph: "\uf3ec", n: "Cadeau" },
  { key: "house-heart",       glyph: "\uf776", n: "Maison" },
  { key: "palette",           glyph: "\uf4b1", n: "Déco" },
  { key: "lightbulb",         glyph: "\uf46b", n: "Lumière" },
  { key: "key",               glyph: "\uf44f", n: "Porte-clés" },
  { key: "gem",               glyph: "\uf3e6", n: "Bijoux" },
  { key: "watch",             glyph: "\uf616", n: "Montres" },
  { key: "bag-heart",         glyph: "\uf705", n: "Mode" },
  { key: "phone",             glyph: "\uf4e7", n: "Téléphone" },
  { key: "headphones",        glyph: "\uf413", n: "Audio" },
  { key: "controller",        glyph: "\uf2d4", n: "Gaming" },
  { key: "laptop",            glyph: "\uf456", n: "Bureau" },
  { key: "cup-hot",           glyph: "\uf7eb", n: "Cuisine" },
  { key: "flower1",           glyph: "\uf3cd", n: "Fleurs" },
  { key: "balloon-heart",     glyph: "\uf708", n: "Enfants" },
  { key: "stars",             glyph: "\uf589", n: "Fête" },
  { key: "bicycle",           glyph: "\uf18d", n: "Sport" },
  { key: "tools",             glyph: "\uf5db", n: "Outils" },
  { key: "camera",            glyph: "\uf220", n: "Photo" },
  { key: "music-note-beamed", glyph: "\uf49e", n: "Musique" },
  { key: "book",              glyph: "\uf194", n: "Papeterie" },
  { key: "tree",              glyph: "\uf5e2", n: "Nature" },
  { key: "collection",        glyph: "\uf2cc", n: "Collection" },
  { key: "layers",            glyph: "\uf45b", n: "Série" },
  { key: "boxes",             glyph: "\uf685", n: "Coffret" },
  { key: "tag",               glyph: "\uf5b0", n: "Étiquette" },
  { key: "shop",              glyph: "\uf543", n: "Boutique" },
  { key: "basket",            glyph: "\uf180", n: "Panier" },
  { key: "diamond",           glyph: "\uf2f1", n: "Losange" },
  { key: "hexagon",           glyph: "\uf41d", n: "Géométrie" },
  { key: "infinity",          glyph: "\uf69e", n: "Infini" },
  { key: "heart",             glyph: "\uf417", n: "Amour" },
  { key: "people",            glyph: "\uf4d0", n: "Famille" },
  { key: "person-hearts",     glyph: "\uf77b", n: "Couple" },
  { key: "envelope-paper-heart", glyph: "\uf73c", n: "Invitation" },
  { key: "cake2",             glyph: "\uf6ed", n: "Anniversaire" },
  { key: "calendar-event",    glyph: "\uf1e8", n: "Événement" },
  { key: "balloon",           glyph: "\uf709", n: "Ballon" },
  { key: "award",             glyph: "\uf154", n: "Médaille" },
  { key: "trophy",            glyph: "\uf5e7", n: "Trophée" },
  { key: "mortarboard",       glyph: "\uf6fe", n: "Diplôme" },
  { key: "star",              glyph: "\uf588", n: "Étoile" },
  { key: "moon-stars",        glyph: "\uf496", n: "Lune" },
  { key: "sun",               glyph: "\uf5a2", n: "Soleil" },
  { key: "cloud",             glyph: "\uf2c1", n: "Nuage" },
  { key: "rainbow",           glyph: "\uf50d", n: "Arc-en-ciel" },
  { key: "water",             glyph: "\uf617", n: "Vagues" },
  { key: "feather",           glyph: "\uf7bf", n: "Plume" },
  { key: "snow",              glyph: "\uf56d", n: "Flocon" },
  { key: "flower3",           glyph: "\uf3cf", n: "Jardin" },
  { key: "lamp",              glyph: "\uf454", n: "Lampe" },
  { key: "buildings",         glyph: "\uf87d", n: "Ville" },
  { key: "clock",             glyph: "\uf293", n: "Horloge" },
  { key: "journal",           glyph: "\uf446", n: "Carnet" },
  { key: "pen",               glyph: "\uf4c8", n: "Écriture" },
  { key: "brush",             glyph: "\uf1d8", n: "Création" },
  { key: "easel",             glyph: "\uf310", n: "Tableau" },
  { key: "scissors",          glyph: "\uf528", n: "Découpe" },
  { key: "hammer",            glyph: "\uf3ff", n: "Atelier" },
  { key: "handbag",           glyph: "\uf409", n: "Sac" },
  { key: "wallet2",           glyph: "\uf615", n: "Portefeuille" },
  { key: "backpack",          glyph: "\uf8e0", n: "École" },
  { key: "airplane",          glyph: "\uf7cd", n: "Voyage" },
  { key: "compass",           glyph: "\uf2d1", n: "Boussole" },
  { key: "globe-americas",    glyph: "\uf882", n: "Monde" },
  { key: "geo-alt",           glyph: "\uf3e8", n: "Lieu" },
  { key: "puzzle",            glyph: "\uf503", n: "Jeux" },
  { key: "film",              glyph: "\uf3c3", n: "Cinéma" },
  { key: "display",           glyph: "\uf302", n: "Écran" },
  { key: "keyboard",          glyph: "\uf451", n: "Clavier" },
  { key: "speaker",           glyph: "\uf57e", n: "Enceinte" },
  { key: "robot",             glyph: "\uf6b1", n: "Robot" },
  { key: "rocket-takeoff",    glyph: "\uf845", n: "Espace" },
  { key: "lightning-charge",  glyph: "\uf46d", n: "Énergie" }
];
const ICON_BY_KEY = new Map(ITEM_ICONS.map((i) => [i.key, i]));
const itemIconOf = (key) => ICON_BY_KEY.get(key) || ITEM_ICONS[0];
const iconKey = (key) => ICON_BY_KEY.has(key) ? key : "";

/* Nature de chaque univers publié, même masqué : une fiche rangée dans
   un univers invisible garde sa nature (avec ou sans socle).          */
let ROOM_KINDS = {};

/** Univers d'une fiche (vitrine d'abord, puis univers masqués). */
const roomOf = (cat) => ROOMS.find((r) => r.key === cat) || ROOM_KINDS[cat] || null;

/** Une fiche est une lampe LED — donc vendue avec un socle — sauf si
    son univers est déclaré « autre produit ».                       */
const isLamp = (p) => roomOf(p?.cat)?.lamp !== false;

/** Les fiches sans icône propre héritent de leur univers, même masqué. */
const roomIcon = (cat) => {
  const r = roomOf(cat);
  return iconKey(r?.icon) || (r?.lamp === false ? "box-seam" : "lightbulb");
};
const productIcon = (p) => iconKey(p?.icon) || roomIcon(p?.cat);

/* Ambiances attribuées à tour de rôle aux univers créés au dashboard :
   l'atelier choisit un nom et une silhouette, la couleur suit.       */
const ROOM_SKINS = ROOMS.map(({ g, solid, line }) => ({ g, solid, line }));

/* Vitrine de repli, gardée intacte : si l'atelier supprime son dernier
   univers, la boutique y revient au lieu de rester vide.             */
const ROOMS_FALLBACK = ROOMS.map((r) => ({ ...r }));

const CATEGORIES_CACHE_KEY = "beteech.categories.cache";

/* La liste publiée par l'atelier fait loi dès qu'elle existe. */
function applyCategories(list) {
  const all = (Array.isArray(list) ? list : []).filter((c) => c && c.key && c.name);
  ROOM_KINDS = Object.fromEntries(all.map((c) => [c.name, {
    key: c.name, lamp: c.type !== "other", icon: iconKey(c.icon)
  }]));

  const live = all
    .filter((c) => c.active !== false)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)
      || String(a.name).localeCompare(String(b.name), "fr"));

  ROOMS.length = 0;
  if (!live.length) {
    ROOMS_FALLBACK.forEach((r) => ROOMS.push({ ...r }));
    return ROOMS;
  }

  live.forEach((c, i) => {
    ROOMS.push({
      key: c.name,
      ar: c.ar || "",
      shape: SHAPES[c.shape] ? c.shape : "heart",
      ...ROOM_KINDS[c.name],
      ...ROOM_SKINS[i % ROOM_SKINS.length]
    });
  });
  return ROOMS;
}

/* Les univers mis en cache s'appliquent avant le premier rendu. */
(function () {
  try {
    const raw = localStorage.getItem(CATEGORIES_CACHE_KEY);
    if (raw) applyCategories(JSON.parse(raw));
  } catch (_) {}
})();

/* --------------------------------------------------------------------------
   5 · RENDU DE LA LAMPE
   Panneau acrylique gravé + socle lumineux à bouton tactile + halo LED.
   ----------------------------------------------------------------------- */
let __uid = 0;
const nextId = () => `bt${(++__uid).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function lampSvg(opts) {
  const { shape, from, to, light, line, still, extra = "", base = socleBase() } = opts;
  const u = nextId();
  const motif = SHAPES[shape] || SHAPES.heart;
  const cls = `art-svg${still ? "" : " art-live"}`;

  return `
<svg class="${cls}" viewBox="0 0 400 400" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid slice"
     style="--solid:${light};--line:${line};--glow:${light}">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/>
    </linearGradient>
    <radialGradient id="${u}halo" cx="50%" cy="58%" r="52%">
      <stop offset="0%" stop-color="${light}" stop-opacity=".55"/>
      <stop offset="55%" stop-color="${light}" stop-opacity=".14"/>
      <stop offset="100%" stop-color="${light}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${u}glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity=".20"/>
      <stop offset="48%" stop-color="#ffffff" stop-opacity=".05"/>
      <stop offset="100%" stop-color="${light}" stop-opacity=".16"/>
    </linearGradient>
    <linearGradient id="${u}base" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${base[0]}"/><stop offset="46%" stop-color="${base[1]}"/><stop offset="100%" stop-color="${base[2]}"/>
    </linearGradient>
    <linearGradient id="${u}sheen" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity=".30"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${u}sweep" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#fff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#fff" stop-opacity=".30"/>
      <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${u}beam" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="${light}" stop-opacity=".34"/>
      <stop offset="100%" stop-color="${light}" stop-opacity="0"/>
    </linearGradient>
    <filter id="${u}soft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="6"/>
    </filter>
    <filter id="${u}drop" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#020617" flood-opacity=".55"/>
    </filter>
  </defs>

  <rect width="400" height="400" fill="url(#${u}bg)"/>
  <ellipse cx="200" cy="232" rx="196" ry="186" fill="url(#${u}halo)"/>

  <g class="art-orbit" opacity=".3">
    <circle cx="200" cy="206" r="150" fill="none" stroke="${line}" stroke-width="1" stroke-dasharray="4 14"/>
    <circle cx="200" cy="206" r="116" fill="none" stroke="${line}" stroke-width="1" stroke-dasharray="2 20"/>
  </g>
  <g class="art-drift" opacity=".5" fill="${light}">
    <circle cx="72" cy="104" r="3"/><circle cx="330" cy="150" r="2.5"/>
    <circle cx="308" cy="320" r="3.5"/><circle cx="86" cy="296" r="2"/>
  </g>

  <ellipse class="art-shadow" cx="200" cy="368" rx="104" ry="15" fill="#020617" opacity=".5"/>

  <g class="art-float" filter="url(#${u}drop)">
    <!-- panneau plexiglass -->
    <rect x="92" y="34" width="216" height="274" rx="12" fill="url(#${u}glass)"/>
    <rect x="92" y="34" width="216" height="274" rx="12" fill="none" stroke="${light}" stroke-width="2.5" opacity=".85"/>
    <rect x="99" y="41" width="202" height="260" rx="8" fill="none" stroke="#ffffff" stroke-width="1" opacity=".18"/>

    <!-- gravure : halo + trait net -->
    <g transform="translate(200 170) scale(.86) translate(-200 -180)">
      <g filter="url(#${u}soft)" opacity=".65">${motif}</g>
      <g>${motif}</g>
    </g>

    <!-- socle lumineux avec bouton tactile -->
    <rect x="118" y="304" width="164" height="50" rx="13" fill="url(#${u}base)" stroke="#060b16" stroke-width="1.5" opacity=".97"/>
    <rect x="118" y="304" width="164" height="9" rx="4.5" fill="url(#${u}sheen)" opacity=".5"/>
    <rect x="140" y="301" width="120" height="7" rx="3.5" fill="${light}" opacity=".9"/>
    <rect x="140" y="301" width="120" height="7" rx="3.5" fill="${light}" filter="url(#${u}soft)"/>
    <circle cx="200" cy="333" r="9.5" fill="#0b1120" stroke="${light}" stroke-width="1.6" opacity=".9"/>
    <circle cx="200" cy="333" r="3.4" fill="${light}"/>
    <circle cx="200" cy="333" r="3.4" fill="${light}" filter="url(#${u}soft)"/>
    <path d="M150 346 h100" stroke="#ffffff" stroke-width="1" stroke-linecap="round" opacity=".12"/>

    <!-- faisceau lumineux -->
    <path d="M140 306 L104 44 L296 44 L260 306 Z" fill="url(#${u}beam)"/>
  </g>

  <rect class="art-sweep" x="-120" y="0" width="120" height="400" fill="url(#${u}sweep)"/>
  ${extra}
</svg>`;
}

/* --------------------------------------------------------------------------
   5a · RENDU D'UN ARTICLE SANS SOCLE
   Même ambiance que la lampe (dégradé, halo, orbites) mais l'objet est
   une tuile de verre portant l'icône de l'univers. Le glyphe Bootstrap
   occupe [0, 1em] au-dessus de la ligne de base : on le centre donc avec
   une base à centre + 0,5 em.
   ----------------------------------------------------------------------- */
function itemSvg(opts) {
  const { icon, from, to, light, line, still } = opts;
  const u = nextId();
  const glyph = itemIconOf(icon).glyph;
  const size = 112;
  const cy = 176;
  const cls = `art-svg${still ? "" : " art-live"}`;

  return `
<svg class="${cls}" viewBox="0 0 400 400" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${from}"/><stop offset="100%" stop-color="${to}"/>
    </linearGradient>
    <radialGradient id="${u}halo" cx="50%" cy="46%" r="50%">
      <stop offset="0%" stop-color="${light}" stop-opacity=".5"/>
      <stop offset="60%" stop-color="${light}" stop-opacity=".12"/>
      <stop offset="100%" stop-color="${light}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${u}glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity=".24"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity=".06"/>
      <stop offset="100%" stop-color="${light}" stop-opacity=".2"/>
    </linearGradient>
    <linearGradient id="${u}sweep" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#fff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#fff" stop-opacity=".3"/>
      <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <filter id="${u}soft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="7"/>
    </filter>
    <filter id="${u}drop" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="16" stdDeviation="16" flood-color="#020617" flood-opacity=".55"/>
    </filter>
  </defs>

  <rect width="400" height="400" fill="url(#${u}bg)"/>
  <ellipse cx="200" cy="190" rx="196" ry="186" fill="url(#${u}halo)"/>

  <g class="art-orbit" opacity=".3">
    <circle cx="200" cy="${cy}" r="150" fill="none" stroke="${line}" stroke-width="1" stroke-dasharray="4 14"/>
    <circle cx="200" cy="${cy}" r="122" fill="none" stroke="${line}" stroke-width="1" stroke-dasharray="2 20"/>
  </g>
  <g class="art-drift" opacity=".5" fill="${light}">
    <circle cx="72" cy="104" r="3"/><circle cx="330" cy="150" r="2.5"/>
    <circle cx="308" cy="320" r="3.5"/><circle cx="86" cy="296" r="2"/>
  </g>

  <ellipse class="art-shadow" cx="200" cy="338" rx="92" ry="13" fill="#020617" opacity=".45"/>

  <g class="art-float" filter="url(#${u}drop)">
    <rect x="102" y="${cy - 98}" width="196" height="196" rx="48" fill="url(#${u}glass)"/>
    <rect x="102" y="${cy - 98}" width="196" height="196" rx="48" fill="none" stroke="${light}" stroke-width="2.5" opacity=".85"/>
    <rect x="110" y="${cy - 90}" width="180" height="180" rx="41" fill="none" stroke="#ffffff" stroke-width="1" opacity=".18"/>
    <g font-family="bootstrap-icons" font-size="${size}" text-anchor="middle">
      <text x="200" y="${cy + size / 2}" fill="${light}" filter="url(#${u}soft)" opacity=".85">${glyph}</text>
      <text x="200" y="${cy + size / 2}" fill="${line}">${glyph}</text>
    </g>
  </g>

  <rect class="art-sweep" x="-120" y="0" width="120" height="400" fill="url(#${u}sweep)"/>
</svg>`;
}

function productArt(p, opts = {}) {
  if (!isLamp(p)) {
    return itemSvg({
      icon: productIcon(p), from: p.g[0], to: p.g[1],
      light: opts.solid || p.accent, line: opts.line || "#e0f2fe", still: !!opts.still
    });
  }
  return lampSvg({
    shape: p.shape,
    from: p.g[0],
    to: p.g[1],
    light: opts.solid || p.accent,
    line: opts.line || "#e0f2fe",
    base: socleBase(opts.socle),
    still: !!opts.still
  });
}

/* Échappe une valeur destinée à un attribut HTML. */
const escAttr = (v) => String(v ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* Les photos de l'atelier priment sur le rendu vectoriel : dès qu'une
   fiche en porte une, c'est elle que le client voit. Elles arrivent de
   Firestore sous forme de data URL JPEG : rien d'autre n'est accepté. */
const safeImg = (s) =>
  typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : "";

/** Jeton de suivi : impossible à deviner, contrairement à la référence. */
function newTrackId() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint8Array(22))].map((b) => abc[b % abc.length]).join("");
}
const isTrackId = (t) => typeof t === "string" && /^[A-Za-z0-9]{22}$/.test(t);

/* Identifiants des documents photo d'une fiche. */
const imageIdsOf = (list) => (Array.isArray(list) ? list : [])
  .filter((id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id));

/* Photos pleine taille si chargées (fiche produit), sinon la vignette. */
const shotsOf = (p) => {
  const full = (Array.isArray(p?.shots) ? p.shots : []).filter(Boolean);
  if (full.length) return full;
  return p?.cover ? [p.cover] : [];
};

const shotHtml = (src, alt) =>
  `<img class="product-shot" src="${escAttr(src)}" alt="${escAttr(alt)}" loading="lazy" decoding="async">`;

function productShot(p, opts = {}) {
  const shots = shotsOf(p);
  if (!shots.length) return productArt(p, opts);
  return shotHtml(shots[Math.min(opts.frame || 0, shots.length - 1)], p.name);
}

/* Les photos d'atelier sont montrées telles quelles, sans filtre de
   couleur. Faute de photo, une seule illustration de la lampe.      */
function productGallery(p, socle) {
  const shots = shotsOf(p);
  if (shots.length) return shots.map((s) => shotHtml(s, p.name));
  return [isLamp(p) ? productArt(p, { socle }) : productArt(p)];
}

function sceneArt(s) {
  let art;
  if (s.lamp === false) {
    art = itemSvg({ icon: s.icon, from: s.g[0], to: s.g[1], light: s.solid, line: s.line, still: false });
  } else {
    art = lampSvg({
      shape: s.shape,
      from: s.g[0],
      to: s.g[1],
      light: s.solid,
      line: s.line,
      still: false
    });
  }
  const icon = roomIcon(s.key);
  return `${art}
    <span class="scene-emblem" style="--scene-color:${s.solid}" aria-hidden="true">
      <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28"/><circle cx="32" cy="32" r="21"/>
        <path d="M32 9v7M55 32h-7M32 55v-7M9 32h7"/></svg>
      <i class="bi bi-${icon}"></i>
    </span>`;
}

/* Petit sceau dessiné à partir du motif réel du produit — illustration
   secondaire, discrète, qui ne masque jamais la photo de l'atelier. */
function productSigil(p) {
  const mark = isLamp(p) && !iconKey(p.icon)
    ? (SHAPES[p.shape] || SHAPES.heart)
    : `<text x="200" y="234" text-anchor="middle" font-family="bootstrap-icons" font-size="108">${itemIconOf(productIcon(p)).glyph}</text>`;
  const accent = p.accent || "#38bdf8";
  return `<span class="product-sigil" style="--sigil:${accent}" aria-hidden="true">
    <svg viewBox="100 60 200 240" style="--solid:${accent};--line:#e0f2fe">${mark}</svg>
    <span class="sigil-ring"></span>
  </span>`;
}

/* --------------------------------------------------------------------------
   5b · PORTRAIT DU SOCLE
   Un rendu vectoriel plutôt qu'une photo : le contour et l'ombre
   empruntent les variables du thème, donc le socle reste lisible sur
   fond clair comme sur fond sombre.
   ----------------------------------------------------------------------- */
function socleArt(key) {
  const s = socleOf(key);
  const f = s.finish;
  const glow = "#38bdf8";
  const u = nextId();

  const grain = f.grain ? `
    <g clip-path="url(#${u}c)" opacity=".34" fill="none" stroke="${f.grain}" stroke-width="1.1" stroke-linecap="round">
      <path d="M18 38 Q60 28 102 38"/>
      <path d="M16 46 Q60 34 104 46"/>
      <path d="M22 54 Q60 43 98 54"/>
      <path d="M30 60 Q60 51 90 60"/>
    </g>` : "";

  return `
<svg class="socle-art" viewBox="0 0 120 100" role="img" aria-label="Socle ${s.n}">
  <defs>
    <linearGradient id="${u}t" x1=".15" y1="0" x2=".7" y2="1">
      <stop offset="0%" stop-color="${f.top[0]}"/><stop offset="100%" stop-color="${f.top[1]}"/>
    </linearGradient>
    <linearGradient id="${u}s" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${f.side[1]}"/>
      <stop offset="28%" stop-color="${f.side[0]}"/>
      <stop offset="64%" stop-color="${f.side[0]}"/>
      <stop offset="100%" stop-color="${f.side[1]}"/>
    </linearGradient>
    <radialGradient id="${u}h" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${glow}" stop-opacity=".55"/>
      <stop offset="100%" stop-color="${glow}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${u}c"><ellipse cx="60" cy="44" rx="46" ry="24"/></clipPath>
    <filter id="${u}b" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="3.2"/>
    </filter>
  </defs>

  <ellipse cx="60" cy="40" rx="56" ry="30" fill="url(#${u}h)"/>
  <ellipse cx="60" cy="80" rx="42" ry="8" fill="var(--socle-shade)" filter="url(#${u}b)"/>

  <path d="M14 44 V62 A46 24 0 0 0 106 62 V44 Z" fill="url(#${u}s)"
        stroke="var(--socle-edge)" stroke-width="1"/>
  <ellipse cx="60" cy="44" rx="46" ry="24" fill="url(#${u}t)"
           stroke="var(--socle-edge)" stroke-width="1"/>
  ${grain}
  <ellipse cx="60" cy="44" rx="39" ry="18" fill="none" stroke="#ffffff" stroke-width="1" opacity=".13"/>

  <!-- fente de la plaque acrylique -->
  <rect x="31" y="39" width="58" height="6" rx="3" fill="${glow}" opacity=".75" filter="url(#${u}b)"/>
  <rect x="31" y="39" width="58" height="6" rx="3" fill="${glow}"/>
  <rect x="33" y="40" width="54" height="2" rx="1" fill="#ffffff" opacity=".6"/>

  <!-- bouton tactile -->
  <circle cx="60" cy="57" r="5.4" fill="none" stroke="${f.rim}" stroke-width="1.3" opacity=".5"/>
  <path d="M57.4 55 a3.4 3.4 0 1 0 5.2 0" fill="none" stroke="${f.rim}" stroke-width="1.3"
        stroke-linecap="round" opacity=".75"/>
  <path d="M60 53.4 V56.4" stroke="${f.rim}" stroke-width="1.3" stroke-linecap="round" opacity=".75"/>
</svg>`;
}

/* --------------------------------------------------------------------------
   6 · UTILITAIRES
   ----------------------------------------------------------------------- */
const money = (n) => `${Number(n).toLocaleString("fr-FR")} DT`;

const starHtml = (r) =>
  Array.from({ length: 5 }, (_, i) =>
    `<i class="bi bi-star${i < Math.floor(r) ? "-fill" : (i < r ? "-half" : "")}"></i>`).join("");

/* Libellé de note honnête : on n'annonce jamais « 0 avis » à côté de 5 étoiles. */
const reviewLabel = (p) => {
  const n = Number(p?.reviews) || 0;
  const r = Number(p?.rating) || 5;
  return n ? `${r.toLocaleString("fr-FR")} · ${n} avis` : `Note atelier ${r}/5`;
};

/* Descriptions saisies au dashboard : texte échappé, puis seulement
   **gras**, *italique* et retours à la ligne sont interprétés.       */
const richText = (s) => escAttr(s)
  .replace(/'/g, "&#39;")
  .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[^*])\*(?!\s)([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>")
  .replace(/\r?\n/g, "<br>");
const plainText = (s) => String(s ?? "").replace(/\*\*?([^*]+)\*\*?/g, "$1");

/* --------------------------------------------------------------------------
   7 · CATALOGUE PILOTÉ PAR LE DASHBOARD
   Les fiches éditées dans admin.html sont mises en cache par
   store-bridge.js, puis fusionnées ici avant le premier rendu.
   ----------------------------------------------------------------------- */
const PRODUCTS_CACHE_KEY = "beteech.products.cache";

function recordToProduct(o) {
  const room = ROOMS.find((r) => r.key === o.cat) || ROOMS[0];
  return {
    id: String(o.id),
    name: o.name || "Nouvelle lampe",
    ar: o.ar || "",
    cat: o.cat || room.key,
    icon: iconKey(o.icon),
    shape: SHAPES[o.shape] ? o.shape : room.shape,
    price: Number(o.price) || 0,
    old: Number(o.old) || 0,
    badge: o.badge || "",
    rating: Number(o.rating) || 5,
    reviews: Number(o.reviews) || 0,
    g: room.g,
    accent: room.solid,
    blurb: o.blurb || "",
    images: imageIdsOf(o.images),
    cover: safeImg(o.cover),
    shots: [],
    hidden: o.active === false,
    promo: !!o.promo,
    promoPrice: Number(o.promoPrice) || 0,
    promoLabel: o.promoLabel || ""
  };
}

/* Le catalogue appartient au dashboard : la liste reçue fait foi, y
   compris quand elle est vide ou qu'une fiche a été supprimée.      */
function applyProductOverrides(map) {
  if (!map || typeof map !== "object") return PRODUCTS;

  PRODUCTS.length = 0;
  Object.values(map).forEach((o) => {
    if (o && o.id) PRODUCTS.push(recordToProduct(o));
  });

  return PRODUCTS;
}

/* Prix réellement payé : promo si la fiche est en promotion. */
function livePrice(p) {
  if (!p?.promo) return Number(p?.price) || 0;
  const promo = Number(p.promoPrice) || 0;
  return promo > 0 ? promo : Math.round((Number(p.price) || 0) * 0.8);
}

/* Prix barré à afficher à côté du prix courant. */
function strikePrice(p) {
  if (p?.promo) return Number(p.price) || 0;
  return Number(p?.old) || 0;
}

/* Métadonnées de partage (WhatsApp, Facebook, Google) d'une fiche. */
function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) { el = document.createElement("meta"); el.setAttribute(attr, key); document.head.appendChild(el); }
  el.setAttribute("content", value);
}
function absUrl(path) {
  try { return new URL(path, location.href).href; } catch { return path; }
}
function paintSeo(p) {
  if (!p) return;
  const url = absUrl(`product.html?id=${encodeURIComponent(p.id)}`);
  const desc = plainText(p.blurb || "").replace(/\s+/g, " ").trim().slice(0, 155)
    || `${p.name} — lampe 3D LED gravée au laser, fabriquée à la main en Tunisie.`;
  const cover = (p.shots && p.shots[0]) || "";
  const image = cover.startsWith("data:") ? absUrl("assets/img/post.png") : absUrl(cover || "assets/img/post.png");
  setMeta("name", "description", desc);
  setMeta("property", "og:type", "product");
  setMeta("property", "og:title", `${p.name} · ${money(livePrice(p))} — BE_TEECH`);
  setMeta("property", "og:description", desc);
  setMeta("property", "og:url", url);
  setMeta("property", "og:image", image);
  setMeta("property", "product:price:amount", String(livePrice(p)));
  setMeta("property", "product:price:currency", "TND");
  setMeta("name", "twitter:card", "summary_large_image");

  let canon = document.head.querySelector('link[rel="canonical"]');
  if (!canon) { canon = document.createElement("link"); canon.rel = "canonical"; document.head.appendChild(canon); }
  canon.href = url;

  let ld = document.getElementById("pdpJsonLd");
  if (!ld) { ld = document.createElement("script"); ld.type = "application/ld+json"; ld.id = "pdpJsonLd"; document.head.appendChild(ld); }
  const data = {
    "@context": "https://schema.org", "@type": "Product",
    name: p.name, sku: String(p.id).toUpperCase(), category: p.cat, description: desc, image: [image],
    brand: { "@type": "Brand", name: "BE_TEECH" },
    offers: {
      "@type": "Offer", url, priceCurrency: "TND", price: livePrice(p),
      availability: isLamp(p) && !hasAvailableSocle() ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "BE_TEECH · بيتك" }
    }
  };
  if (Number(p.reviews) > 0) data.aggregateRating = { "@type": "AggregateRating", ratingValue: Number(p.rating) || 5, reviewCount: Number(p.reviews) };
  ld.textContent = JSON.stringify(data).replace(/</g, "\\u003c");
}

(() => {
  try {
    const cache = JSON.parse(localStorage.getItem(PRODUCTS_CACHE_KEY));
    applyProductOverrides(cache?.map);
  } catch { /* cache illisible : on garde le catalogue d'origine */ }
})();
