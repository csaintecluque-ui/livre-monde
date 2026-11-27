// Sauvegardes : localStorage, clés préfixées « alm: », toujours sous try/catch.
// Le schéma porte un numéro de version ; toute évolution vient avec sa migration et son test.

import { VERSION_ETAT, NATIONS } from './etat.js';

export const PREFIXE = 'alm:';
export const VERSION_SAUVEGARDE = VERSION_ETAT;
export const EMPLACEMENTS = [1, 2, 3];
export const MARQUES_MAX = 5;

/**
 * Migrations de l'état, de la version n à la version n + 1.
 * La version 0 est le format des tout premiers essais (avant la phase 1 close) :
 * ni compteur de chutes, ni durée de jeu, ni liste des choix déjà faits.
 */
export const MIGRATIONS = {
  0: (e) => ({ ...e, v: 1, chutes: e.chutes ?? 0, duree: e.duree ?? 0, faits: e.faits ?? [], usages: e.usages ?? {}, cicatrices: e.cicatrices ?? [] }),
  // Version 2 (jeu complet) : le nom donné à l'oasis a changé de variable. Le reste (passages retirés, compagnons
  // ajoutés depuis) se répare au chargement, avec les données du jeu : voir `reprendre` dans partie.js.
  1: (e) => {
    const vars = { ...(e.vars || {}) };
    if ('com_nom_oasis' in vars) { if (!vars.nom_oasis) vars.nom_oasis = vars.com_nom_oasis; delete vars.com_nom_oasis; }
    return { ...e, v: 2, vars };
  },
};

export function migrerEtat(etat) {
  let e = etat;
  if (!e || typeof e !== 'object') throw new Error('sauvegarde illisible');
  let v = e.v ?? 0;
  if (v > VERSION_SAUVEGARDE) throw new Error('cette sauvegarde vient d\'une version plus récente du jeu');
  while (v < VERSION_SAUVEGARDE) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`aucune migration depuis la version ${v}`);
    e = m(e); v = e.v;
  }
  return e;
}

export function resumer(etat, jeu, jourCourant) {
  const pages = NATIONS.filter((n) => etat.pages[n].temoin !== 'aucun').length;
  const chap = jeu?.chapitres?.find((c) => c.id === etat.chapitre);
  return { nom: etat.heros.nom, chapitre: chap?.titre || '', jour: jourCourant, pages, duree: etat.duree || 0, passage: etat.passage };
}

/** Enveloppe un support de type localStorage. Sans support, tout reste en mémoire et `disponible` vaut false. */
export function creerStockage(support) {
  const memoire = new Map();
  let disponible = false;
  try {
    if (support) { support.setItem(`${PREFIXE}essai`, '1'); support.removeItem(`${PREFIXE}essai`); disponible = true; }
  } catch { disponible = false; }
  const lire = (cle) => {
    try {
      const brut = disponible ? support.getItem(PREFIXE + cle) : memoire.get(cle);
      return brut == null ? null : JSON.parse(brut);
    } catch { return null; }
  };
  const ecrire = (cle, valeur) => {
    const brut = JSON.stringify(valeur);
    try { if (disponible) support.setItem(PREFIXE + cle, brut); else memoire.set(cle, brut); return true; }
    catch { memoire.set(cle, brut); return false; }
  };
  const effacer = (cle) => { try { if (disponible) support.removeItem(PREFIXE + cle); memoire.delete(cle); } catch { /* rien */ } };

  const fiche = (etat, jeu, jourCourant, nom) => ({ v: VERSION_SAUVEGARDE, nom: nom || '', date: new Date().toISOString(), resume: resumer(etat, jeu, jourCourant), etat });
  const charger = (cle) => {
    const f = lire(cle);
    if (!f || !f.etat) return null;
    try { return { ...f, etat: migrerEtat(f.etat) }; } catch { return null; }
  };

  return {
    get disponible() { return disponible; },
    lire, ecrire, effacer,
    // Partie automatique
    sauverAuto: (etat, jeu, j) => ecrire('auto', fiche(etat, jeu, j, 'Sauvegarde automatique')),
    chargerAuto: () => charger('auto'),
    effacerAuto: () => effacer('auto'),
    // Emplacements manuels
    sauverEmplacement: (n, etat, jeu, j, nom) => ecrire(`emplacement:${n}`, fiche(etat, jeu, j, nom)),
    chargerEmplacement: (n) => charger(`emplacement:${n}`),
    effacerEmplacement: (n) => effacer(`emplacement:${n}`),
    // Marque-pages : les cinq derniers
    poserMarque: (etat, jeu, j, nom) => {
      const liste = (lire('marques') || []).filter((m) => m.etat?.passage !== etat.passage || m.etat?.graine !== etat.graine);
      liste.unshift(fiche(etat, jeu, j, nom));
      return ecrire('marques', liste.slice(0, MARQUES_MAX));
    },
    marques: () => (lire('marques') || []).map((f) => { try { return { ...f, etat: migrerEtat(f.etat) }; } catch { return null; } }).filter(Boolean),
    // Mémoire d'un appareil : fins vues, fins funestes, d'une partie à l'autre
    meta: () => ({ fins: [], funestes: [], ...(lire('meta') || {}) }),
    noterFin: (genre, id) => {
      const m = { fins: [], funestes: [], ...(lire('meta') || {}) };
      const liste = genre === 'funeste' ? m.funestes : m.fins;
      if (!liste.includes(id)) liste.push(id);
      ecrire('meta', m); return m;
    },
    reglages: () => lire('reglages') || {},
    ecrireReglages: (r) => ecrire('reglages', r),
    // Export et import : parties, codex et compteurs de fins
    exporter: () => ({
      format: 'livre-monde', v: VERSION_SAUVEGARDE, exporte_le: new Date().toISOString(),
      auto: lire('auto'), emplacements: Object.fromEntries(EMPLACEMENTS.map((n) => [n, lire(`emplacement:${n}`)])),
      marques: lire('marques') || [], meta: { fins: [], funestes: [], ...(lire('meta') || {}) },
    }),
    importer: (donnees) => {
      if (!donnees || donnees.format !== 'livre-monde') throw new Error('ce fichier n\'est pas une sauvegarde du Livre-monde');
      const mig = (f) => (f && f.etat ? { ...f, v: VERSION_SAUVEGARDE, etat: migrerEtat(f.etat) } : null);
      const auto = mig(donnees.auto);
      if (auto) ecrire('auto', auto);
      for (const n of EMPLACEMENTS) { const f = mig(donnees.emplacements?.[n]); if (f) ecrire(`emplacement:${n}`, f); }
      ecrire('marques', (donnees.marques || []).map(mig).filter(Boolean).slice(0, MARQUES_MAX));
      const ici = { fins: [], funestes: [], ...(lire('meta') || {}) };
      const la = donnees.meta || {};
      ecrire('meta', { fins: [...new Set([...ici.fins, ...(la.fins || [])])], funestes: [...new Set([...ici.funestes, ...(la.funestes || [])])] });
      return { auto: !!auto };
    },
  };
}
