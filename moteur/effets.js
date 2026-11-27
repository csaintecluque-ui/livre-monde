// Mini-langage des effets : une liste séparée par des virgules.
//   provisions-1, estime.ferros+1, page.verdantis.temoin=veritable, objet+corde_boussole,
//   cristal+vert, compagnon+brume, temps+2 (deux demi-journées passent), repos, sommeil, restitution.

import { borner, maxima, mod, NATIONS } from './etat.js';

const cache = new Map();

export function analyserEffets(src) {
  if (!src) return [];
  if (cache.has(src)) return cache.get(src);
  const out = [];
  for (const brut of src.split(',')) {
    const s = brut.trim();
    if (!s) continue;
    const m = /^([A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ0-9_.]*)\s*([+\-=])\s*(.*)$/.exec(s);
    if (m) {
      const txt = m[3].trim();
      const val = /^-?\d+$/.test(txt) ? Number(txt) : txt;
      if (val === '') throw new Error(`effet sans valeur : « ${s} »`);
      out.push({ chemin: m[1], op: m[2], valeur: val });
    } else if (/^[a-z_]+$/.test(s)) out.push({ chemin: s, op: '!', valeur: null });
    else throw new Error(`effet illisible : « ${s} »`);
  }
  cache.set(src, out);
  return out;
}

const JAUGES = ['elan', 'dette', 'ombre', 'provisions', 'fers'];
const MOTS = ['repos', 'sommeil', 'restitution', 'alteration', 'lecture'];
const LECTURE = ['conviction', 'aplomb'];
const COLLECTIONS = ['objet', 'cristal', 'compagnon', 'codex', 'cicatrice', 'marque'];
const HEROS = ['origine', 'archetype', 'trait', 'genre', 'faille', 'nom'];

/** Dit si un effet est connu du moteur ; sinon c'est une variable de récit (à déclarer). */
export function natureEffet(ef, jeu) {
  const [tete, ...reste] = ef.chemin.split('.');
  if (ef.op === '!') return MOTS.includes(tete) ? 'mot' : 'inconnu';
  if (JAUGES.includes(tete) || ['vitalite', 'pr', 'temps', 'arme', 'armure'].includes(tete)) return 'jauge';
  if (LECTURE.includes(tete) && !reste.length) return 'jauge';
  if (tete in jeu.regles.attributs && !reste.length) return 'attribut';
  if (tete === 'competence') return reste[0] in jeu.regles.competences ? 'competence' : 'inconnu';
  if (tete === 'estime') return NATIONS.includes(reste[0]) ? 'estime' : 'inconnu';
  if (tete === 'page') return NATIONS.includes(reste[0]) && ['temoin', 'verite', 'ancree', 'alteree'].includes(reste[1]) ? 'page' : 'inconnu';
  if (tete === 'confiance' || tete === 'felures') return reste[0] in jeu.regles.compagnons ? 'compagnon' : 'inconnu';
  if (COLLECTIONS.includes(tete) && !reste.length) return tete;
  if (HEROS.includes(tete) && !reste.length) return 'heros';
  return 'variable';
}

function delta(op, v) { return op === '-' ? -v : v; }

function fixer(actuel, op, v, bornes) {
  const n = op === '=' ? v : actuel + delta(op, v);
  return bornes ? borner(n, bornes) : n;
}

function marquer(e, jeu) {
  const ordre = jeu.regles.magie.marques;
  const suivante = ordre.find((m) => !e.marques.includes(m));
  if (suivante) { e.marques.push(suivante); if (suivante === 'veines') e.estime.ferros = borner(e.estime.ferros - 1, jeu.regles.bornes.estime); }
  else briserCristal(e);
  const m = maxima(e, jeu); e.pr = Math.min(e.pr, m.pr);
}

function briserCristal(e) {
  if (!e.cristal) return;
  e.cristaux = e.cristaux.filter((c) => c !== e.cristal);
  e.vars.cristal_fendu = e.cristal;
  e.cristal = null;
}

/** L'adversaire réécrit toute Page fragile (témoin véritable, non ancrée). Rend les nations touchées. */
export function alterer(e, jeu) {
  if (jeu.regles.pages && jeu.regles.pages.interlude_altere === false) return [];
  const touchees = NATIONS.filter((n) => e.pages[n].temoin === 'veritable' && !e.pages[n].ancree && !e.pages[n].alteree);
  for (const n of touchees) e.pages[n].alteree = true;
  return touchees;
}

function appliquerUn(e, ef, jeu) {
  const r = jeu.regles; const b = r.bornes;
  const [tete, ...reste] = ef.chemin.split('.');
  const { op, valeur } = ef;
  const max = () => maxima(e, jeu);

  if (op === '!') {
    if (tete === 'repos') { const m = max(); e.vitalite = m.vitalite; e.pr = m.pr; }
    else if (tete === 'sommeil') { e.pr = max().pr; }
    else if (tete === 'restitution') { e.dette = borner(e.dette - 1 - mod(e, jeu, 'restitution'), b.dette); }
    else if (tete === 'alteration') alterer(e, jeu);
    else if (tete === 'lecture') {
      // La lecture finale (section 8.11) : Conviction du Conseil et Aplomb du héros.
      const l = r.lecture; const h = e.heros;
      e.vars.fin_conviction = l.conviction_depart;
      e.vars.fin_aplomb = (e.vars.fin_aplomb || 0) + l.aplomb_base + h.attributs.presence + (h.competences.diplomatie || 0);
      e.vars.fin_lues = 0;
    }
    return;
  }
  if (tete === 'conviction') {
    // La première et la dernière Page lues pèsent double.
    const l = r.lecture; const lues = e.vars.fin_lues || 0;
    const poids = op !== '=' && (lues === 1 || lues === l.manches) ? l.poids_extremes : 1;
    e.vars.fin_conviction = fixer(e.vars.fin_conviction ?? l.conviction_depart, op, valeur * poids, [0, l.conviction_max]);
    return;
  }
  if (tete === 'aplomb') { e.vars.fin_aplomb = fixer(e.vars.fin_aplomb || 0, op, valeur, [0, 99]); return; }
  if (tete === 'vitalite') {
    let v = valeur;
    if (op === '-') v = Math.max(1, v + mod(e, jeu, 'cout_vitalite'));
    e.vitalite = borner(fixer(e.vitalite, op, v), [0, max().vitalite]);
    return;
  }
  if (tete === 'pr') { e.pr = borner(fixer(e.pr, op, valeur), [0, max().pr]); return; }
  if (tete === 'temps') {
    // « temps+2 » : deux demi-journées passent.
    if (op === '+' && e.vars.brume_mot === 1) { e.vars.brume_mot = 0; return; } // Brume a porté le mot : le trajet est fait.
    e.temps = borner(op === '=' ? valeur : e.temps - delta(op, valeur), b.temps);
    return;
  }
  if (tete === 'dette') {
    const avant = e.dette;
    e.dette = fixer(e.dette, op, valeur, b.dette);
    if (avant < r.magie.dette_attention && e.dette >= r.magie.dette_attention) e.vars.entites_attentives = 1;
    if (e.dette >= r.magie.dette_rupture) briserCristal(e);
    return;
  }
  if (JAUGES.includes(tete) || tete === 'arme' || tete === 'armure') { e[tete] = fixer(e[tete], op, valeur, b[tete]); return; }
  if (tete in r.attributs && !reste.length) {
    e.heros.attributs[tete] = fixer(e.heros.attributs[tete], op, valeur, [r.attribut.min, r.attribut.max]);
    const m = max(); e.vitalite = Math.min(e.vitalite, m.vitalite); e.pr = Math.min(e.pr, m.pr);
    if (op !== '-') { // gagner un point d'attribut relève aussi la jauge courante
      if (tete === 'vigueur') e.vitalite = Math.min(m.vitalite, e.vitalite + r.jauges.vitalite.par.vigueur * (op === '+' ? valeur : 0));
      if (tete === 'resonance') e.pr = Math.min(m.pr, e.pr + (op === '+' ? valeur : 0));
    }
    return;
  }
  if (tete === 'competence') { e.heros.competences[reste[0]] = fixer(e.heros.competences[reste[0]], op, valeur, [0, r.competence.max]); return; }
  if (tete === 'estime') { e.estime[reste[0]] = fixer(e.estime[reste[0]], op, valeur, b.estime); return; }
  if (tete === 'page') {
    const p = e.pages[reste[0]]; const champ = reste[1];
    if (champ === 'verite') p.verite = fixer(p.verite, op, valeur, b.verite);
    else if (champ === 'temoin') {
      const avant = p.temoin; p.temoin = String(valeur);
      if (avant !== 'veritable' && p.temoin === 'veritable') p.verite = borner(p.verite + mod(e, jeu, 'verite'), b.verite);
    } else p[champ] = valeur === 'oui' || valeur === 'vrai' || valeur === 1;
    if (champ === 'ancree' && p.ancree) e.ombre = borner(e.ombre - 1, b.ombre);
    return;
  }
  if (tete === 'confiance') {
    const c = e.compagnons[reste[0]];
    let v = valeur; if (op === '-') v *= Math.max(1, mod(e, jeu, 'confiance_perte'));
    c.confiance = fixer(c.confiance, op, v, b.confiance);
    if (c.confiance <= 0 && c.present) { c.present = false; c.parti = true; }
    return;
  }
  if (tete === 'felures') { const c = e.compagnons[reste[0]]; c.felures = Math.max(0, fixer(c.felures, op, valeur)); return; }
  if (tete === 'objet') {
    const id = String(valeur); const quete = jeu.objets[id]?.quete;
    const liste = quete ? e.quete : e.besace;
    if (op === '-') { const i = liste.indexOf(id); if (i >= 0) liste.splice(i, 1); }
    else if (!liste.includes(id)) liste.push(id);
    return;
  }
  if (tete === 'cristal') {
    const id = String(valeur);
    if (op === '+') { if (!e.cristaux.includes(id)) e.cristaux.push(id); if (!e.cristal) e.cristal = id; }
    else if (op === '=') { if (id === 'aucun') e.cristal = null; else { if (!e.cristaux.includes(id)) e.cristaux.push(id); e.cristal = id; } }
    else { e.cristaux = e.cristaux.filter((c) => c !== id); if (e.cristal === id) e.cristal = null; }
    return;
  }
  if (tete === 'compagnon') {
    const c = e.compagnons[String(valeur)];
    if (op === '-') { c.present = false; }
    else {
      c.rencontre = true; c.parti = false;
      const presents = Object.values(e.compagnons).filter((x) => x.present).length;
      if (presents < r.compagnons_max) c.present = true;
    }
    const m = max(); e.vitalite = Math.min(e.vitalite, m.vitalite);
    return;
  }
  if (tete === 'codex') { if (!e.codex.includes(valeur)) e.codex.push(String(valeur)); return; }
  if (tete === 'cicatrice') { if (!e.cicatrices.includes(valeur)) e.cicatrices.push(String(valeur)); return; }
  if (tete === 'marque') { marquer(e, jeu); return; }
  if (HEROS.includes(tete) && !reste.length) {
    e.heros[tete] = String(valeur);
    const table = { origine: r.origines, archetype: r.archetypes, trait: r.traits }[tete];
    const fiche = table?.[valeur];
    if (fiche?.effets) appliquer(e, fiche.effets, jeu);
    if (table) { const m = max(); e.vitalite = m.vitalite; e.pr = m.pr; }
    return;
  }
  // Variable de récit.
  const actuel = e.vars[ef.chemin];
  if (op === '=') e.vars[ef.chemin] = valeur;
  else e.vars[ef.chemin] = (Number(actuel) || 0) + delta(op, Number(valeur) || 0);
}

/** Applique une liste d'effets à `e` (un état déjà cloné). */
export function appliquer(e, src, jeu) {
  for (const ef of analyserEffets(src)) appliquerUn(e, ef, jeu);
}

export { marquer };

/**
 * Dit si le héros peut payer les coûts d'une liste d'effets. Rend null si oui, sinon la raison.
 * La Vitalité se paie toujours (on peut tomber) ; le temps aussi.
 */
export function manque(e, src, jeu) {
  const noms = { fers: 'Fers', provisions: 'Provisions', elan: 'Élan', pr: 'Points de Résonance' };
  for (const ef of analyserEffets(src)) {
    if (ef.op === '-' && ef.chemin in noms && e[ef.chemin] < ef.valeur) return `Il vous manque des ${noms[ef.chemin]}`;
    if (ef.op === '-' && ef.chemin === 'objet' && !(e.besace.includes(ef.valeur) || e.quete.includes(ef.valeur))) {
      return `Il vous manque : ${jeu.objets[ef.valeur]?.nom || ef.valeur}`;
    }
    if (ef.op === '+' && ef.chemin === 'objet' && !jeu.objets[ef.valeur]?.quete
      && !e.besace.includes(ef.valeur) && e.besace.length >= jeu.regles.besace) return 'Votre besace est pleine';
  }
  return null;
}

/** Résumé lisible d'une liste d'effets, pour afficher un coût à côté d'un choix. */
export function resumer(src, jeu) {
  const noms = { vitalite: 'Vitalité', pr: 'Résonance', elan: 'Élan', dette: 'Dette', ombre: 'Ombre', provisions: 'Provision', fers: 'Fers' };
  const out = [];
  for (const ef of analyserEffets(src)) {
    const [tete, n] = ef.chemin.split('.');
    const signe = ef.op === '-' ? '−' : '+';
    if (tete in noms && ef.op !== '=') out.push(`${signe}${ef.valeur} ${noms[tete]}`);
    else if (tete === 'temps' && ef.op === '+') out.push(ef.valeur === 1 ? 'une demi-journée' : `${ef.valeur} demi-journées`);
    else if (tete === 'estime' && ef.op !== '=') out.push(`${signe}${ef.valeur} Estime (${jeu.regles.nations[n] || n})`);
    else if (tete === 'restitution') out.push('−1 Dette');
    else if (tete === 'aplomb' && ef.op !== '=') out.push(`${signe}${ef.valeur} Aplomb`);
    else if (tete === 'repos') out.push('tout revient');
  }
  return out.join(', ');
}
