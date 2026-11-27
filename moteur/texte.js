// Rendu du texte compilé d'un passage. Un texte est une liste de paragraphes ; un paragraphe est une
// liste de segments : une chaîne, {g:[masculin, féminin]}, {v:'nom'}, {si, c:[...]} ou {o:[origines], c:[...]}.

import { evaluer } from './conditions.js';
import { lire } from './etat.js';

function segments(e, jeu, segs) {
  let s = '';
  for (const seg of segs) {
    if (typeof seg === 'string') s += seg;
    else if (seg.g) s += seg.g[e.heros.genre === 'm' ? 0 : 1];
    else if (seg.v) s += seg.v === 'nom' ? (e.heros.nom || 'Porte-Page') : String(lire(e, seg.v, jeu) ?? '');
    else if (seg.si) { if (evaluer(seg.si, (n) => lire(e, n, jeu))) s += segments(e, jeu, seg.c); }
    else if (seg.o) { if (seg.o.includes(e.heros.origine)) s += segments(e, jeu, seg.c); }
  }
  return s;
}

/** Rend les paragraphes d'un texte pour l'état donné. */
export function rendre(e, jeu, texte) {
  const out = [];
  for (const par of texte || []) {
    const s = segments(e, jeu, par).replace(/[ \t]+/g, ' ').replace(/ ([,.])/g, '$1').trim();
    if (s) out.push(s);
  }
  return out;
}

/** Rend une chaîne courte qui peut contenir {m|f}. */
export function accorder(e, s) {
  return String(s).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (e.heros.genre === 'm' ? m : f));
}

const MOT = /[A-Za-zÀ-ÿŒœ0-9]+(?:[’'\-][A-Za-zÀ-ÿŒœ0-9]+)*/g;
export function compterMots(s) { return (s.match(MOT) || []).length; }

/** Compte les mots : `base` (hors fragments conditionnels, variante masculine) et `total` (tout). */
export function motsDuTexte(texte) {
  let base = 0; let total = 0;
  const voir = (segs, cond) => {
    for (const seg of segs) {
      let n = 0;
      if (typeof seg === 'string') n = compterMots(seg);
      else if (seg.g) n = compterMots(seg.g[0]);
      else if (seg.v) n = 1;
      else if (seg.c) { voir(seg.c, true); continue; }
      total += n; if (!cond) base += n;
    }
  };
  for (const par of texte || []) voir(par, false);
  return { base, total };
}

/** Texte brut, tous fragments compris (pour les contrôles de noms et de style). */
export function texteBrut(texte) {
  const voir = (segs) => segs.map((seg) => (typeof seg === 'string' ? seg : seg.g ? seg.g[0] : seg.c ? voir(seg.c) : '')).join('');
  return (texte || []).map(voir).join('\n');
}
