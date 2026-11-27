// Phase 11 : illustrations de tête de chapitre. Dessins au trait, écrits à la main, dans la couleur du thème.
// Aucune image, aucun fichier : le dessin est dans la page, et il s'imprime comme le texte.

const cadre = (dessin) => `<svg viewBox="0 0 320 96" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${dessin}<path d="M8 90h118M194 90h118" opacity=".45"/><path d="M152 90l8-5 8 5-8 5z"/></svg>`;

const DESSINS = {
  // Le scriptorium : un livre ouvert, une plume, la boîte de cuivre.
  prologue: '<path d="M160 30c-22-10-48-10-70-2v46c22-8 48-8 70 2 22-10 48-10 70-2V28c-22-8-48-8-70 2z"/><path d="M160 30v46"/><path d="M102 40c14-4 30-4 46 1M102 50c14-4 30-4 46 1M102 60c14-4 30-4 46 1M172 41c16-5 32-5 46-1M172 51c16-5 32-5 46-1" opacity=".55"/><path d="M236 14c-16 10-30 26-40 48l-4 10 9-6c18-12 30-28 35-52z"/><path d="M196 62l22-30"/><rect x="42" y="56" width="34" height="20" rx="2"/><path d="M42 62h34M56 56v-4h6v4"/>',
  // Verdantis : un Arbre-Titan, des ponts de corde, une échelle.
  verdantis: '<g transform="translate(0 5)"><path d="M150 82c2-22 0-40-6-56M170 82c-2-22 0-40 6-56"/><path d="M144 26c-26 4-44-6-46-18 16-8 34-4 46 6 4-10 16-12 28-8 14-10 36-8 46 4-6 14-24 20-42 16"/><path d="M98 34c-18 2-32-2-38-10M222 30c16 4 30 2 40-6" opacity=".6"/><path d="M60 46c28 10 58 10 86 2M174 48c28 8 56 8 86-2"/><path d="M76 50v8M92 53v8M108 55v8M124 54v8M192 53v8M208 54v8M224 53v8M240 50v8" opacity=".6"/><path d="M156 34v48M164 34v48M156 42h8M156 50h8M156 58h8M156 66h8M156 74h8" opacity=".7"/><path d="M118 82h84"/></g>',
  // Ferros : cheminées, engrenage, la voie.
  ferros: '<path d="M40 82V44h18v38M70 82V30h14v52M96 82V52h22v30"/><path d="M48 44c0-8 6-8 6-16M77 30c0-8 7-10 5-20" opacity=".55"/><circle cx="196" cy="50" r="20"/><circle cx="196" cy="50" r="6"/><path d="M196 24v6M196 70v6M170 50h6M216 50h6M178 32l4 4M210 64l4 4M178 68l4-4M210 36l4-4"/><path d="M240 82V40l22-10 22 10v42"/><path d="M252 82V60h20v22M250 46h24" opacity=".7"/><path d="M20 82h280M20 88h280" opacity=".8"/><path d="M36 82v6M60 82v6M84 82v6M108 82v6M132 82v6M156 82v6M180 82v6M204 82v6M228 82v6M252 82v6M276 82v6" opacity=".45"/>',
  // Zephyria : îles dans le vent, un dirigeable, des carrés de lin.
  zephyria: '<path d="M52 52h52l-8 12-10 4-8 12-8-12-10-4z"/><path d="M64 52V40l14-8 14 8v12" opacity=".7"/><path d="M206 62h62l-10 10-12 2-8 10-8-10-14-2z"/><path d="M222 62V46h10v16M240 62V52h14v10" opacity=".7"/><ellipse cx="160" cy="28" rx="34" ry="12"/><path d="M146 40l4 8h20l4-8M150 48h20v5h-20z"/><path d="M194 28l10-6v12z"/><path d="M20 22c14-6 26 6 40 0M110 74c16-6 28 6 44 0s28 6 40 0M250 24c12-5 22 5 36 0" opacity=".55"/><path d="M124 58l6-2 2 6-6 2zM288 46l6-2 2 6-6 2zM30 72l6-2 2 6-6 2z" opacity=".7"/>',
  // Marisol : le phare, la houle, les dômes sous l'eau.
  marisol: '<path d="M70 70l6-42h12l6 42"/><path d="M74 28h16v-8H74zM78 20l4-8 4 8"/><path d="M73 44h18M72 56h20" opacity=".6"/><path d="M90 24l34-8M90 26l34 4M74 24l-30-8M74 26l-30 4" opacity=".45"/><path d="M16 72c12-8 24-8 36 0s24 8 36 0 24-8 36 0 24 8 36 0 24-8 36 0 24 8 36 0 24-8 36 0 24 8 36 0"/><path d="M172 88c0-12 10-20 22-20s22 8 22 20M222 88c0-9 7-15 16-15s16 6 16 15M262 88c0-7 5-11 12-11s12 4 12 11" opacity=".8"/><path d="M194 68v-6M238 73v-5" opacity=".6"/><path d="M130 82c8-4 16-4 24 0M20 84c10-4 20-4 30 0" opacity=".5"/>',
  // Glacialis : les aiguilles de glace, les portes, une étoile au nord.
  glacialis: '<path d="M30 82l26-48 14 22 18-40 22 46 12-18 18 38"/><path d="M56 34l6 20-8 6M88 16l-6 26 10 8M110 62l8 6" opacity=".55"/><path d="M186 82V46c0-12 10-22 24-22s24 10 24 22v36"/><path d="M210 24v58M196 52h8M216 52h8" opacity=".7"/><path d="M250 82l10-26 10 14 12-30 14 42"/><path d="M160 10v12M154 16h12M156 12l8 8M164 12l-8 8"/><path d="M20 82h280"/><path d="M130 30h1M270 18h1M40 14h1M150 44h1" stroke-width="2.4"/>',
  // La Communion : les dunes, le soleil, la Marche.
  communion: '<circle cx="232" cy="30" r="14"/><path d="M232 8v4M232 48v4M210 30h4M250 30h4M216 14l3 3M245 43l3 3M216 46l3-3M245 17l3-3" opacity=".6"/><path d="M12 70c30-22 56-22 82-4 20-16 44-18 66-6 22-14 50-14 74 0 20-10 44-8 74 8"/><path d="M12 84c40-12 76-12 110-2s70 10 104 0 54-8 82 0" opacity=".6"/><path d="M96 62v-8M100 62v-10M104 63v-8M110 64v-11M116 64v-8M122 65v-10M128 65v-8M136 66v-12M142 66v-8"/><path d="M134 54l8-3" opacity=".7"/><path d="M40 40l8 10-8 10-8-10zM286 52l6 8-6 8-6-8z" opacity=".6"/>',
  // Premier interlude : l'encre qui bouge.
  interludes: '<path d="M132 58c0-10 12-12 12-22h32c0 10 12 12 12 22v18c0 4-4 6-8 6h-40c-4 0-8-2-8-6z"/><path d="M144 36v-8h32v8M132 62h56" opacity=".7"/><path d="M216 12c-14 12-24 26-30 44"/><path d="M216 12c4 10 2 22-8 34l-22 10"/><path d="M30 48h60M30 58h44M30 68h52" opacity=".5"/><path d="M90 48c8 0 8 8 16 6M74 58c10 2 10 10 20 6M82 68c8 2 10 8 18 4"/><path d="M230 52h60M230 62h48M230 72h56" opacity=".5"/><path d="M252 30c-4 6-6 9-6 12a6 6 0 0 0 12 0c0-3-2-6-6-12z"/>',
  // Second interlude : le pupitre du Doyen.
  interlude2: '<path d="M118 40l84-14v8l-84 14z"/><path d="M130 44v-6l60-10v6" opacity=".6"/><path d="M160 41v41M140 82h40M150 82l10-14 10 14"/><path d="M136 36l48-8M138 31l40-7" opacity=".5"/><path d="M226 82V40h34v42M226 50h34M226 60h34M226 70h34" opacity=".7"/><path d="M232 40v-6h22v6" opacity=".5"/><path d="M60 82V54M52 54h16l-2-10h-12zM60 44v-8"/><path d="M60 30c-3 3-4 5-4 7a4 4 0 0 0 8 0c0-2-1-4-4-7z"/><path d="M30 82h260"/>',
  // Le chapitre final : sept bannières, la salle du Conseil.
  final: '<path d="M30 82V34c40-26 220-26 260 0v48"/><path d="M30 82h260"/><path d="M58 30v30l8-6 8 6V26M92 22v32l8-6 8 6V19M126 18v34l8-6 8 6V16M152 16v38l8-6 8 6V16M178 16v36l8-6 8 6V18M212 19v35l8-6 8 6V22M246 26v34l8-6 8 6V30"/><path d="M146 82V66h28v16M152 66v-4h16v4" opacity=".7"/><path d="M60 82v-8M84 82v-8M108 82v-8M212 82v-8M236 82v-8M260 82v-8" opacity=".5"/>',
  // L'épilogue : le livre refermé, sept cadres au mur.
  epilogue: '<rect x="118" y="52" width="84" height="26" rx="3"/><path d="M118 58h84M130 52v26" opacity=".6"/><path d="M150 65h36" opacity=".5"/><path d="M40 14h22v26H40zM74 14h22v26H74zM108 14h22v26h-22zM149 14h22v26h-22zM190 14h22v26h-22zM224 14h22v26h-22zM258 14h22v26h-22z" opacity=".8"/><path d="M51 10v4M85 10v4M119 10v4M160 10v4M201 10v4M235 10v4M269 10v4" opacity=".5"/><path d="M60 82h200"/>',
};

/** Les chapitres qui ont une tête de chapitre. */
export const CHAPITRES_ILLUSTRES = Object.keys(DESSINS);

/** Le dessin d'un chapitre, ou une chaîne vide s'il n'en a pas. */
export function vignette(chapitre) { return DESSINS[chapitre] ? cadre(DESSINS[chapitre]) : ''; }
