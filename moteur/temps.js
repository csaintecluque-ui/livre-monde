// Le temps : 60 jours comptés en 120 demi-journées, et la date à la manière du canon.

import { jour } from './etat.js';

const ORDINAUX = ['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième', 'neuvième', 'dixième', 'onzième', 'douzième'];
const LONGUEURS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // année de 365 jours, douze mois sans nom

/** « le 2 du huitième mois de l'an 3000 » */
export function dateCanon(numeroJour, regles) {
  const t = regles.temps;
  let j = t.jour_depart + (numeroJour - 1); let m = t.mois_depart - 1; let an = t.an;
  while (j > LONGUEURS[m]) { j -= LONGUEURS[m]; m += 1; if (m > 11) { m = 0; an += 1; } }
  return `le ${j === 1 ? '1er' : j} du ${ORDINAUX[m]} mois de l'an ${an}`;
}

export function dateDe(e, jeu) { return dateCanon(jour(e, jeu), jeu.regles); }

export function momentDe(e, jeu) {
  const ecoule = jeu.regles.depart.temps - e.temps;
  return ecoule % 2 === 0 ? 'matin' : 'soir';
}

export function joursRestants(e) { return Math.ceil(e.temps / 2); }
