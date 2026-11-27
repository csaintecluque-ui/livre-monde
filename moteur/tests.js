// Le test à trois issues (section 5.3) et l'Élan (section 5.4).

import { lire, modDomaine, rang } from './etat.js';
import { de } from './alea.js';

/** Issue d'un jet. `elan` non nul : chaque dé de défi strictement inférieur à l'Élan est annulé. */
export function issueDe(score, d1, d2, elan = 0) {
  const bat = (d) => score > d || d < elan;
  const n = (bat(d1) ? 1 : 0) + (bat(d2) ? 1 : 0);
  return n === 2 ? 'franche' : n === 1 ? 'cout' : 'revers';
}

/** Chances exactes, en pourcentages. Avec `elan`, suppose que le joueur brûle toujours son Élan. */
export function chances(bonus, regles, elan = 0) {
  const t = regles.test;
  const compte = { franche: 0, cout: 0, revers: 0 };
  for (let a = 1; a <= t.de_action; a++) {
    const score = Math.min(t.plafond, a + bonus);
    for (let d1 = 1; d1 <= t.de_defi; d1++) for (let d2 = 1; d2 <= t.de_defi; d2++) compte[issueDe(score, d1, d2, elan)]++;
  }
  const total = t.de_action * t.de_defi * t.de_defi;
  return { franche: (100 * compte.franche) / total, cout: (100 * compte.cout) / total, revers: (100 * compte.revers) / total };
}

/** Lit « adresse+survie » ou « vigueur ». */
export function lireFormule(formule) {
  const [attribut, competence] = formule.split('+').map((s) => s.trim());
  return { attribut, competence: competence || null };
}

/** Calcule le bonus d'un test, avec son détail pour l'affichage. */
export function bonusTest(e, jeu, spec) {
  const r = jeu.regles; const detail = [];
  const a = lire(e, spec.attribut, jeu) || 0;
  detail.push({ nom: r.attributs[spec.attribut] || spec.attribut, v: a });
  if (spec.competence) {
    const c = e.heros.competences[spec.competence] || 0;
    if (c) detail.push({ nom: r.competences[spec.competence], v: c });
  }
  const diff = typeof spec.difficulte === 'number' ? spec.difficulte : (r.test.difficultes[spec.difficulte] ?? 0);
  if (diff) detail.push({ nom: diff > 0 ? 'Facile' : diff === -1 ? 'Ardue' : 'Héroïque', v: diff });
  if (spec.echelle) {
    const m = r.test.echelle[Math.max(0, rang(e, jeu) - 1)] || 0;
    if (m) detail.push({ nom: 'Rang de chapitre', v: -m });
  }
  for (const d of modDomaine(e, jeu, spec.domaine)) detail.push(d);
  if (spec.bonus) detail.push({ nom: 'Circonstance', v: spec.bonus });
  if (spec.attribut === 'resonance' && e.dette >= r.magie.dette_malus) detail.push({ nom: 'Dette tellurique', v: -1 });
  if (e.marques.includes('manque') && !e.cristal) detail.push({ nom: 'Le manque', v: -1 });
  return { total: detail.reduce((s, d) => s + d.v, 0), detail };
}

/** Lance les dés. Modifie `e` (compteur de tirages). */
export function lancer(e, jeu, bonus) {
  const t = jeu.regles.test;
  const a = de(e, t.de_action); const d1 = de(e, t.de_defi); const d2 = de(e, t.de_defi);
  const score = Math.min(t.plafond, a + bonus);
  return { a, d1, d2, score, issue: issueDe(score, d1, d2), rebond: d1 === d2 };
}

const ORDRE = { revers: 0, cout: 1, franche: 2 };
export const meilleure = (a, b) => ORDRE[a] > ORDRE[b];
