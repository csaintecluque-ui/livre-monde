// Le déroulé d'une partie. Le moteur ne connaît aucun passage : il exécute des données.
//   vue(jeu, etat)          → ce qu'il faut afficher, et les actions possibles
//   agir(jeu, etat, action) → un nouvel état (l'état reçu n'est jamais modifié)
// L'interface et le simulateur passent tous deux par ces deux fonctions.

import { cloner, etatInitial, etatPage, lire, maxima, mod, rang, borner, jour, NATIONS } from './etat.js';
import { evaluer, simple } from './conditions.js';
import { appliquer, manque, marquer, resumer } from './effets.js';
import { bonusTest, chances, lancer, issueDe, meilleure, lireFormule } from './tests.js';
import { rendre, accorder } from './texte.js';
import { de } from './alea.js';
import {
  nouveauDuel, ouvrirTourDuel, resoudreDuel, duelGagne,
  nouvelleJoute, ouvrirMancheJoute, resoudreJoute, issueJoute,
  nouveauPeril, avancerPeril,
} from './confrontations.js';

export function creerJeu(systeme, passages) {
  const table = passages instanceof Map ? passages : new Map(Object.entries(passages || {}));
  const parPrefixe = {};
  for (const c of systeme.chapitres || []) for (const p of c.prefixes) parPrefixe[p] = c;
  return { ...systeme, passages: table, passage: (id) => table.get(id), parPrefixe, chapitreDe: (id) => parPrefixe[String(id).split('-')[0]] };
}

export function nouvellePartie(jeu, graine, depart) {
  const e = etatInitial(jeu, graine);
  e.sanctuaire = depart;
  entrer(e, jeu, depart);
  return e;
}

/**
 * Remet d'aplomb un état chargé (sauvegarde d'une version antérieure du contenu) : complète ce que le jeu a gagné depuis
 * (nations, compagnons, compétences), et, si le passage n'existe plus, ramène au dernier sanctuaire ou au carrefour.
 */
export function reprendre(jeu, etat) {
  const e = cloner(etat); const neuf = etatInitial(jeu, e.graine);
  for (const k of Object.keys(neuf)) if (e[k] === undefined) e[k] = neuf[k];
  for (const k of ['estime', 'pages', 'compagnons']) for (const [n, v] of Object.entries(neuf[k])) {
    if (e[k][n] === undefined) e[k][n] = v; else if (v && typeof v === 'object') e[k][n] = { ...v, ...e[k][n] };
  }
  e.heros = { ...neuf.heros, ...e.heros, attributs: { ...neuf.heros.attributs, ...e.heros.attributs }, competences: { ...neuf.heros.competences, ...e.heros.competences } };
  if (!jeu.passage(e.passage)) {
    const repli = [e.sanctuaire, jeu.regles.carrefour, 'pro-place-01'].find((id) => id && jeu.passage(id));
    e.passage = repli; e.sanctuaire = repli; e.scene = { type: 'passage' }; e.chapitre = jeu.chapitreDe(repli)?.id || e.chapitre;
  } else if (!jeu.passage(e.sanctuaire)) e.sanctuaire = e.passage;
  return e;
}

const L = (e, jeu) => (n) => lire(e, n, jeu);

// ───────────────────────────── Passages ─────────────────────────────

/** Au carrefour, un interlude prend la main quand assez de nations sont finies (regles.interludes). */
function rediriger(e, jeu, id) {
  // Aiguillage : une cible virtuelle (regles.aiguillages) mène au premier cas dont la condition est vraie.
  if (id === jeu.regles.magie?.retour_rencontre && e.vars.ent_retour) return rediriger(e, jeu, e.vars.ent_retour);
  const ag = jeu.regles.aiguillages?.[id];
  if (ag) { const cas = ag.find((c) => !c.si || evaluer(c.si, (n) => lire(e, n, jeu))); if (cas) return rediriger(e, jeu, cas.vers); }
  for (const it of jeu.regles.interludes || []) {
    if (id !== it.carrefour || e.vars[`${it.id}_fait`] || !jeu.passage(it.depart)) continue;
    const finies = NATIONS.filter((n) => e.vars[`fini_${n}`]).length;
    if (finies >= it.apres) { e.vars[`${it.id}_fait`] = 1; return it.depart; }
  }
  return id;
}

function entrer(e, jeu, id) {
  id = rediriger(e, jeu, id);
  const p = jeu.passage(id);
  if (!p) throw new Error(`passage inconnu : ${id}`);
  const chap = jeu.chapitreDe(id);
  if (chap && chap.id !== e.chapitre) {
    e.chapitre = chap.id;
    if (chap.gabarit === 'nation' && !e.ordre.includes(chap.id)) {
      e.ordre.push(chap.id); e.usages = {};
      if (e.besace.includes('lettre_creance') && !e.vars.lettre_utilisee && chap.nation) {
        e.vars.lettre_utilisee = 1;
        e.estime[chap.nation] = borner(e.estime[chap.nation] + 1, jeu.regles.bornes.estime);
      }
    }
  }
  const premiere = !e.vus.includes(id);
  e.passage = id;
  if (premiere) e.vus.push(id);
  const tags = p.tags || [];

  let t = p.temps || 0;
  if (tags.includes('ancrage')) t += mod(e, jeu, 'ancrage_temps');
  const mot = e.vars.brume_mot === 1 && (t > 0 || p.voyage);
  if (p.voyage) {
    const v = jeu.regles.voyage;
    let demi = p.voyage * v.demi_journees_par_jour;
    if (mod(e, jeu, 'voyage_offert') && !e.usages.voyage_offert) { e.usages.voyage_offert = 1; demi -= 1; }
    t += demi;
    for (let i = 0; i < p.voyage; i++) {
      if (e.provisions >= v.provision_par_jour) e.provisions -= v.provision_par_jour;
      else e.vitalite = Math.max(0, e.vitalite - v.vitalite_sans_provision);
    }
  }
  if (mot) e.vars.brume_mot = 0;
  else if (t) e.temps = Math.max(0, e.temps - t);
  if (p.effet) appliquer(e, p.effet, jeu);
  if (premiere && p.premiere) appliquer(e, p.premiere, jeu);
  for (const c of p.codex || []) if (!e.codex.includes(c)) e.codex.push(c);
  if (premiere && p.journal) { e.journal.push({ jour: jour(e, jeu), texte: p.journal }); }
  if (p.objectif) e.objectif = p.objectif;
  if (tags.includes('sanctuaire')) e.sanctuaire = id;

  if (tags.includes('fin')) e.vars.fin_atteinte = id;
  if (tags.includes('funeste') || tags.includes('fin') || tags.includes('epilogue')) {
    e.scene = { type: 'fin', genre: tags.includes('funeste') ? 'funeste' : tags.includes('fin') ? 'fin' : 'epilogue', id };
    if (!(p.choix || []).length || tags.includes('funeste')) return;
    e.scene = { type: 'passage' }; // une fin suivie de cartes d'épilogue garde ses choix
    return;
  }
  e.scene = { type: 'passage' };
  if (e.vitalite <= 0) chuter(e, jeu);
}

function allerVers(e, jeu, cible) {
  const t = jeu.regles.temps;
  const bloc = String(e.passage).split('-')[0];
  if (e.temps <= 0 && t.passage_trop_tard && !e.vars.trop_tard && !t.blocs_sans_redirection.includes(bloc)) {
    e.vars.trop_tard = 1; cible = t.passage_trop_tard;
  }
  // Dette à 5 : l'attention des Entités arrête le héros une fois dans la nation où il se trouve, puis le laisse aller.
  const rencontre = e.vars.entites_attentives === 1 ? jeu.regles.magie?.rencontres?.[jeu.chapitreDe(cible)?.nation] : null;
  if (rencontre && jeu.passage(rencontre) && jeu.chapitreDe(cible)?.gabarit === 'nation' && !e.vus.includes(rencontre) && jeu.passage(cible)
    && !(jeu.passage(cible).tags || []).some((x) => ['fin', 'funeste', 'epilogue'].includes(x))) {
    e.vars.entites_attentives = 2; e.vars.ent_retour = cible; cible = rencontre;
  }
  entrer(e, jeu, cible);
}

/** La chute (section 5.8). Dans un passage mortel, elle mène à la fin funeste du passage. */
function chuter(e, jeu) {
  const p = jeu.passage(e.passage);
  if (p?.mortel) { e.vitalite = 0; entrer(e, jeu, p.mortel); return; }
  const c = jeu.regles.chute;
  e.chutes += 1;
  e.vitalite = Math.max(1, Math.floor(maxima(e, jeu).vitalite * c.vitalite_fraction));
  e.temps = Math.max(0, e.temps - c.temps);
  e.elan = c.elan;
  e.fers = Math.floor(e.fers * (1 - c.fers_fraction));
  const lieu = jeu.lieux?.[p?.lieu]?.nom;
  e.cicatrices.push(`chute:${e.passage}`);
  e.journal.push({ jour: jour(e, jeu), texte: lieu ? `Vous êtes {tombé|tombée} : ${lieu}.` : 'Vous êtes {tombé|tombée}.' });
  e.scene = { type: 'chute', depuis: e.passage };
}

// ───────────────────────────── Choix ─────────────────────────────

function expliquer(cond, jeu) {
  const s = (() => { try { return simple(cond); } catch { return null; } })();
  if (!s) return 'Ce chemin ne vous est pas ouvert';
  const [tete, suite] = s.nom.split('.');
  if (s.nom === 'cristal' && s.cmp === '==') return `Il faut porter le ${jeu.cristaux[s.valeur]?.nom || 'cristal'}`;
  if (tete === 'objet') return s.cmp === 'faux' ? 'Ce chemin ne vous est plus ouvert' : `Il vous faut : ${jeu.objets[suite]?.nom || suite}`;
  if (tete === 'compagnon' && s.cmp !== 'faux') return `Il faudrait que ${jeu.regles.compagnons[suite]?.nom || suite} soit là`;
  if (s.nom in jeu.regles.competences && (s.cmp === '>=' || s.cmp === 'vrai')) return `Demande : ${jeu.regles.competences[s.nom]}`;
  if (tete === 'competence') return `Demande : ${jeu.regles.competences[suite] || suite}`;
  if (s.nom in jeu.regles.attributs && s.cmp === '>=') return `Demande : ${jeu.regles.attributs[s.nom]} ${s.valeur}`;
  if (tete === 'estime' && (s.cmp === '>=' || s.cmp === '>')) return `Votre Estime y est trop basse`;
  if (s.nom === 'fers' && s.cmp === '>=') return 'Il vous manque des Fers';
  if (s.nom === 'origine') return 'Réservé à une autre origine';
  return 'Ce chemin ne vous est pas ouvert';
}

const cleChoix = (e, i) => `${e.passage}#${i}`;
const aResolution = (c) => !!(c.test || c.duel || c.joute || c.peril || c.chant);

function decrireChoix(e, jeu, p, c, i) {
  const d = { type: 'choix', index: i, libelle: accorder(e, c.libelle), dispo: true, raison: null, genre: 'direct' };
  if (c.test) d.genre = 'test'; else if (c.duel) d.genre = 'duel'; else if (c.joute) d.genre = 'joute';
  else if (c.peril) d.genre = 'peril'; else if (c.chant) d.genre = 'chant'; else if (c.saisie) { d.genre = 'saisie'; d.saisie = c.saisie; d.defaut = c.defaut || ''; }
  if (c.si && !evaluer(c.si, L(e, jeu))) { d.dispo = false; d.raison = c.raison || expliquer(c.si, jeu); }
  if (d.dispo && (c.une_fois || (aResolution(c) && !c.repetable)) && e.faits.includes(cleChoix(e, i))) {
    d.dispo = false; d.raison = aResolution(c) ? 'Vous avez déjà tenté cela' : 'C\'est déjà fait'; d.fait = true;
  }
  if (d.dispo && c.effet) { const m = manque(e, c.effet, jeu); if (m) { d.dispo = false; d.raison = m; } }
  if (c.effet) d.cout = resumer(c.effet, jeu);
  if (c.resonance) {
    d.resonance = c.resonance; d.cristal = e.cristal;
    if (e.pr < c.resonance) {
      const n = c.resonance - e.pr; const m = jeu.regles.magie;
      d.forcer = { vitalite: n * m.forcer_vitalite, dette: n * m.forcer_dette };
    }
  }
  const mc = c.si && /cristal\s*==\s*([a-z]+)/.exec(c.si);
  if (mc) d.couleur = mc[1];
  if (c.test) {
    const b = bonusTest(e, jeu, c.test);
    d.bonus = b.total; d.detail = b.detail; d.chances = chances(b.total, jeu.regles);
    d.attribut = c.test.attribut; d.competence = c.test.competence || null;
  }
  if (c.duel) d.adversaire = jeu.adversaires[c.duel.adversaire]?.nom;
  if (c.joute) d.adversaire = jeu.adversaires[c.joute.adversaire]?.nom;
  if (c.peril) d.peril = jeu.perils[c.peril.peril]?.nom;
  d.cache = !d.dispo && (!!c.secret && e.vars.brume_vu !== p.id || d.fait && !!c.une_fois && !aResolution(c));
  d.secret = !!c.secret && !d.dispo && !d.fait;
  return d;
}

function heroDuel(e, jeu) {
  const m = maxima(e, jeu);
  return {
    souffle: m.souffle, esquivesGratuites: mod(e, jeu, 'esquive_gratuite'),
    interposition: mod(e, jeu, 'interposition'),
  };
}

function demarrerTest(e, jeu, spec, titre, prix, suite, parent) {
  const b = bonusTest(e, jeu, spec);
  const des = lancer(e, jeu, b.total);
  e.scene = {
    type: 'test', titre, spec, bonus: b.total, detail: b.detail, des, issue: des.issue, rebond: des.rebond,
    brule: false, relance: false, prix: prix || [], suite, parent: parent || null,
  };
}

function resoudre(e, jeu, p, c, valeur) {
  if (c.saisie) {
    const v = String(valeur ?? '').trim().slice(0, 40);
    if (c.saisie === 'nom') e.heros.nom = v || c.defaut || 'Porte-Page';
    else e.vars[c.saisie] = v;
    return allerVers(e, jeu, c.vers);
  }
  if (c.test) {
    return demarrerTest(e, jeu, c.test, accorder(e, c.libelle), c.test.prix,
      { t: 'passage', franche: c.test.franche, cout: c.test.cout, revers: c.test.revers });
  }
  if (c.duel) {
    const adv = jeu.adversaires[c.duel.adversaire];
    const sc = nouveauDuel(adv, c.duel.adversaire, { ...c.duel }, heroDuel(e, jeu), rang(e, jeu), jeu.regles);
    ouvrirTourDuel(e, sc, adv, jeu.regles);
    e.scene = sc; return;
  }
  if (c.joute) {
    const adv = jeu.adversaires[c.joute.adversaire];
    const m = maxima(e, jeu);
    let aplomb = m.aplomb;
    if (mod(e, jeu, 'aplomb_premiere_joute') && !e.usages.premiere_joute) aplomb += mod(e, jeu, 'aplomb_premiere_joute');
    e.usages.premiere_joute = 1;
    const sc = nouvelleJoute(adv, c.joute.adversaire, { ...c.joute }, { aplomb, aplombMax: m.aplomb });
    ouvrirMancheJoute(e, sc, adv, jeu.regles);
    e.scene = sc; return;
  }
  if (c.peril) { e.scene = nouveauPeril(c.peril.peril, { ...c.peril }); return; }
  if (c.chant) {
    // Réglage d'accessibilité : le chant se remplace par un test.
    if (jeu.reglages?.chant_simple) {
      return demarrerTest(e, jeu, { ...lireFormule(jeu.regles.chant.test), difficulte: 0 }, accorder(e, c.libelle), [],
        { t: 'passage', franche: c.chant.reussite, cout: c.chant.reussite, revers: c.chant.consequence });
    }
    const sc = { type: 'chant', cibles: { ...c.chant }, manche: 0, phase: 'ecoute', seq: [], pos: 0, fautes: 0, rate: false };
    tirerChant(e, jeu, sc);
    e.scene = sc; return;
  }
  return allerVers(e, jeu, c.vers);
}

function choisir(e, jeu, action) {
  const p = jeu.passage(e.passage);
  const c = p.choix[action.index];
  if (!c) throw new Error(`choix inconnu : ${e.passage}#${action.index}`);
  const d = decrireChoix(e, jeu, p, c, action.index);
  if (!d.dispo) throw new Error(`choix indisponible : ${e.passage}#${action.index} (${d.raison})`);
  if ((c.une_fois || aResolution(c)) && !e.faits.includes(cleChoix(e, action.index))) e.faits.push(cleChoix(e, action.index));
  if (c.effet) appliquer(e, c.effet, jeu);
  if (c.resonance) {
    if (e.pr >= c.resonance) e.pr -= c.resonance;
    else {
      const n = c.resonance - e.pr; const m = jeu.regles.magie;
      e.pr = 0;
      e.vitalite = Math.max(0, e.vitalite - n * m.forcer_vitalite);
      appliquer(e, `dette+${n * m.forcer_dette}`, jeu);
      if (e.vitalite <= 0) return chuter(e, jeu);
      return demarrerTest(e, jeu, { attribut: 'vigueur', difficulte: 0 }, 'Forcer le cristal', [], { t: 'forcer', index: action.index, valeur: action.valeur });
    }
  }
  if (e.vitalite <= 0) return chuter(e, jeu);
  resoudre(e, jeu, p, c, action.valeur);
}

// ───────────────────────────── Tests ─────────────────────────────

function issueSiBrule(e, sc) { return issueDe(sc.des.score, sc.des.d1, sc.des.d2, e.elan); }

function peutRelancer(e, jeu, sc) {
  if (sc.relance || sc.brule || sc.issue === 'franche') return false;
  if (e.usages.relance) return false;
  return [...e.besace, ...e.quete].some((id) => jeu.objets[id]?.mods?.relance === sc.spec.attribut);
}

/** Cristal Blanc : la Préservation annule un coût de Vitalité, une fois par chapitre. */
function peutPreserver(e, jeu, sc) {
  if (sc.issue !== 'cout' || e.cristal !== 'blanc' || e.usages.preservation) return false;
  const p = (jeu.cristaux.blanc?.pouvoirs || []).find((x) => x.id === 'preservation');
  return !!p && e.pr >= p.cout && sc.prix.some((px) => /vitalite-/.test(px));
}

function finirTest(e, jeu, sc, iPrix) {
  const r = jeu.regles.test;
  if (sc.issue === 'franche') { appliquer(e, r.franche, jeu); if (sc.rebond) appliquer(e, r.aubaine, jeu); }
  if (sc.issue === 'cout' && sc.prix.length && !sc.preserve) appliquer(e, sc.prix[Math.min(iPrix || 0, sc.prix.length - 1)], jeu);
  if (sc.issue === 'revers' && sc.rebond) appliquer(e, r.complication, jeu);
  const s = sc.suite;
  if (s.t === 'passage') {
    if (e.vitalite <= 0) { const p = jeu.passage(e.passage); if (p.mortel) return chuter(e, jeu); }
    return allerVers(e, jeu, s[sc.issue]);
  }
  if (s.t === 'forcer') {
    if (sc.issue === 'revers') { marquer(e, jeu); e.journal.push({ jour: jour(e, jeu), texte: 'Le cristal vous a {marqué|marquée}.' }); }
    if (e.vitalite <= 0) return chuter(e, jeu);
    const p = jeu.passage(e.passage);
    return resoudre(e, jeu, p, p.choix[s.index], s.valeur);
  }
  if (s.t === 'peril') return suitePeril(e, jeu, sc.parent, s.approche, sc.issue);
  if (s.t === 'duel') return suiteIssueDuel(e, jeu, sc.parent, s.issue, sc.issue);
  if (s.t === 'joute') return suiteJoute(e, jeu, sc.parent, { id: 'emouvoir', resultat: sc.issue });
}

function vueTest(e, jeu, sc) {
  const actions = [];
  if (!sc.brule && e.elan > 0) {
    const autre = issueSiBrule(e, sc);
    if (meilleure(autre, sc.issue)) actions.push({ type: 'bruler', libelle: `Brûler l'Élan`, donne: autre, dispo: true });
  }
  if (peutRelancer(e, jeu, sc)) actions.push({ type: 'relancer', libelle: 'Relancer (loupe de copiste)', dispo: true });
  if (peutPreserver(e, jeu, sc)) actions.push({ type: 'preserver', libelle: 'Préservation (2 Résonance) : le coût est annulé', dispo: true });
  if (sc.issue === 'cout' && sc.prix.length > 1) {
    sc.prix.forEach((px, i) => {
      const m = manque(e, px, jeu);
      actions.push({ type: 'payer', index: i, libelle: resumer(px, jeu) || px, dispo: !m, raison: m });
    });
    if (!actions.some((a) => a.type === 'payer' && a.dispo)) actions.push({ type: 'payer', index: 0, libelle: resumer(sc.prix[0], jeu), dispo: true, force: true });
  } else actions.push({ type: 'continuer', libelle: 'Continuer', dispo: true, cout: sc.issue === 'cout' && sc.prix.length ? resumer(sc.prix[0], jeu) : null });
  return { type: 'test', test: sc, actions };
}

// ───────────────────────────── Duel ─────────────────────────────

function finDuel(e, jeu, sc, issue, cleIssue) {
  const c = sc.cibles;
  if (issue === 'victoire') { e.vars.duels_gagnes = (e.vars.duels_gagnes || 0) + 1; return allerVers(e, jeu, c.victoire); }
  if (issue === 'sortie') return allerVers(e, jeu, c[cleIssue] || c.fuite || c.victoire);
  // chute
  if (c.chute) { if (!jeu.passage(c.chute)?.tags?.includes('funeste')) e.vitalite = Math.max(1, e.vitalite); return allerVers(e, jeu, c.chute); }
  return chuter(e, jeu);
}

function apresTourDuel(e, jeu, sc, res) {
  const adv = jeu.adversaires[sc.adv];
  if (res.dh) { e.vitalite = Math.max(0, e.vitalite - res.dh); felerIshel(e, jeu, res); }
  if (res.elan) appliquer(e, `elan+${res.elan}`, jeu);
  if (e.vitalite <= 0) return finDuel(e, jeu, sc, 'chute');
  if (duelGagne(sc, adv)) return finDuel(e, jeu, sc, 'victoire');
  ouvrirTourDuel(e, sc, adv, jeu.regles);
  e.scene = sc;
}

function suiteIssueDuel(e, jeu, sc, idIssue, resultat) {
  const adv = jeu.adversaires[sc.adv];
  const h = { arme: e.arme, armure: e.armure };
  const res = resoudreDuel(sc, adv, h, { id: 'issue', resultat }, jeu.regles);
  if (res.dh) { e.vitalite = Math.max(0, e.vitalite - res.dh); felerIshel(e, jeu, res); }
  if (e.vitalite <= 0) return finDuel(e, jeu, sc, 'chute');
  if (resultat !== 'revers') return finDuel(e, jeu, sc, 'sortie', idIssue);
  sc.tentees.push(idIssue);
  ouvrirTourDuel(e, sc, adv, jeu.regles);
  e.scene = sc;
}

/** Ishel : un coup lourd reçu en sa présence peut la fêler ; à la dernière fêlure, elle doit partir (adieu joué par le récit). */
function felerIshel(e, jeu, res) {
  const r = jeu.regles.compagnons.ishel?.felure; const c = e.compagnons.ishel;
  if (!r || !c?.present || c.felures >= r.max || res.dh < jeu.regles.duel.coup_lourd) return;
  if (de(e, r.chance) !== 1) return;
  c.felures += 1;
  if (c.felures >= r.max) {
    // Elle ne disparaît pas au milieu d'une scène : le récit lui fait dire adieu au retour à la Marche (com-p01).
    c.felures = r.max;
    e.journal.push({ jour: jour(e, jeu), texte: 'Ishel a reçu sa troisième fêlure. Elle devra quitter la route.' });
  } else e.journal.push({ jour: jour(e, jeu), texte: 'Un coup lourd, près d\'Ishel : une fêlure de plus court sous sa peau.' });
}

function pouvoirsDuel(e, jeu) {
  if (!e.cristal) return [];
  return (jeu.cristaux[e.cristal]?.pouvoirs || []).filter((p) => p.duel);
}

function manoeuvrerDuel(e, jeu, sc, a) {
  const adv = jeu.adversaires[sc.adv];
  const h = { arme: e.arme, armure: e.armure, degatAssaut: mod(e, jeu, 'degat_assaut') };
  if (a.id === 'issue') {
    const is = (adv.issues_sans_violence || []).find((x) => x.id === a.issue);
    if (!is || sc.tentees.includes(is.id)) throw new Error('issue indisponible');
    const spec = { ...lireFormule(is.test), difficulte: is.difficulte || 0 };
    return demarrerTest(e, jeu, spec, is.libelle, [], { t: 'duel', issue: is.id }, sc);
  }
  const m = { id: a.id, engagement: a.engagement };
  if (a.id === 'cristal') {
    const p = pouvoirsDuel(e, jeu).find((x) => x.id === a.pouvoir);
    if (!p || e.pr < p.cout) throw new Error('pouvoir indisponible');
    e.pr -= p.cout; m.pouvoir = p;
  }
  if (a.id === 'assaut' && sc.hs < 1) throw new Error('plus de Souffle');
  const res = resoudreDuel(sc, adv, h, m, jeu.regles);
  apresTourDuel(e, jeu, sc, res);
}

function vueDuel(e, jeu, sc) {
  const adv = jeu.adversaires[sc.adv]; const d = jeu.regles.duel;
  const actions = [];
  actions.push({ type: 'manoeuvre', id: 'assaut', libelle: 'Assaut', dispo: sc.hs >= 1, raison: sc.hs >= 1 ? null : 'Plus de Souffle',
    engagements: Array.from({ length: sc.hs }, (_, i) => i + 1), aide: 'Engagez du Souffle. Le plus fort engagement porte.' });
  actions.push({ type: 'manoeuvre', id: 'garde', libelle: 'Garde', dispo: true, aide: `Regagnez ${d.garde_regain} Souffle ; vous ne subissez que la moitié du coup.` });
  const coutEsq = sc.esquives > 0 ? 0 : d.esquive_cout + ((adv.capacites || []).includes('meute') ? 1 : 0);
  actions.push({ type: 'manoeuvre', id: 'esquive', libelle: coutEsq ? 'Esquive' : 'Esquive (gratuite)', dispo: sc.hs >= coutEsq,
    raison: sc.hs >= coutEsq ? null : 'Plus de Souffle', aide: 'Annule un coup lourd. Contre un coup léger, vous le prenez en entier.' });
  for (const p of pouvoirsDuel(e, jeu)) {
    actions.push({ type: 'manoeuvre', id: 'cristal', pouvoir: p.id, libelle: `${p.nom} (${p.cout} Résonance)`, dispo: e.pr >= p.cout,
      raison: e.pr >= p.cout ? null : 'Points de Résonance insuffisants', aide: p.texte, couleur: e.cristal });
  }
  for (const is of adv.issues_sans_violence || []) {
    const spec = { ...lireFormule(is.test), difficulte: is.difficulte || 0 };
    const b = bonusTest(e, jeu, spec);
    const fait = sc.tentees.includes(is.id);
    actions.push({ type: 'manoeuvre', id: 'issue', issue: is.id, libelle: is.libelle, dispo: !fait, raison: fait ? 'Vous avez déjà tenté cela' : null,
      chances: chances(b.total, jeu.regles), attribut: spec.attribut, competence: spec.competence, bonus: b.total });
  }
  return { type: 'duel', duel: sc, adversaire: adv, actions };
}

// ───────────────────────────── Joute ─────────────────────────────

function suiteJoute(e, jeu, sc, m) {
  const adv = jeu.adversaires[sc.adv];
  const res = resoudreJoute(sc, adv, m, jeu.regles);
  if (res.elan) appliquer(e, `elan+${res.elan}`, jeu);
  const issue = issueJoute(sc, adv);
  if (issue) {
    const c = sc.cibles;
    return allerVers(e, jeu, issue === 'disputee' ? (c.disputee || c.gagnee) : c[issue]);
  }
  ouvrirMancheJoute(e, sc, adv, jeu.regles);
  e.scene = sc;
}

function preuveDe(e, jeu, sc) {
  const adv = jeu.adversaires[sc.adv];
  const al = adv.allegations.find((x) => x.id === sc.allegation.id);
  return (al.preuves || []).find((cond) => evaluer(cond, L(e, jeu))) || null;
}

function manoeuvrerJoute(e, jeu, sc, a) {
  if (a.type === 'compagnon' && a.id === 'ishel') {
    if (!e.compagnons.ishel?.present || e.usages.ishel || sc.claire) throw new Error('Ishel ne peut rien démasquer');
    e.usages.ishel = 1; sc.claire = true; sc.demasque = true; return;
  }
  if (a.id === 'emouvoir') {
    if (!sc.emouvoir || sc.dernier === 'emouvoir') throw new Error('émouvoir indisponible');
    return demarrerTest(e, jeu, { attribut: 'presence', competence: 'diplomatie', difficulte: 0 }, 'Émouvoir', [], { t: 'joute' }, sc);
  }
  if (a.id === 'refuter' && !preuveDe(e, jeu, sc)) throw new Error('aucune preuve');
  if (a.id === 'affirmer' && sc.ap < 1) throw new Error('plus d\'Aplomb');
  suiteJoute(e, jeu, sc, { id: a.id, engagement: a.engagement });
}

function vueJoute(e, jeu, sc) {
  const adv = jeu.adversaires[sc.adv]; const d = jeu.regles.joute;
  const al = adv.allegations.find((x) => x.id === sc.allegation.id);
  const preuve = preuveDe(e, jeu, sc);
  const b = bonusTest(e, jeu, { attribut: 'presence', competence: 'diplomatie', difficulte: 0 });
  const emouvoir = sc.emouvoir && sc.dernier !== 'emouvoir';
  const actions = [
    { type: 'manoeuvre', id: 'affirmer', libelle: 'Affirmer', dispo: sc.ap >= 1, raison: sc.ap >= 1 ? null : 'Plus d\'Aplomb',
      engagements: Array.from({ length: sc.ap }, (_, i) => i + 1), aide: 'Engagez de l\'Aplomb. Le plus fort engagement emporte le point.' },
    { type: 'manoeuvre', id: 'ecouter', libelle: 'Écouter', dispo: true, aide: `Regagnez ${d.ecouter_regain} Aplomb et lisez clairement la prochaine allégation.` },
    { type: 'manoeuvre', id: 'refuter', libelle: 'Réfuter', dispo: !!preuve, raison: preuve ? null : 'Vous n\'avez aucune preuve contre cela', aide: 'Produire une preuve : l\'allégation tombe, quel que soit l\'engagement.' },
    { type: 'manoeuvre', id: 'emouvoir', libelle: 'Émouvoir', dispo: emouvoir, raison: emouvoir ? null : (sc.emouvoir ? 'Pas deux fois de suite' : 'Cette corde ne sert plus'),
      chances: chances(b.total, jeu.regles), attribut: 'presence', competence: 'diplomatie', bonus: b.total, aide: 'Un test de Présence.' },
    { type: 'manoeuvre', id: 'conceder', libelle: 'Concéder', dispo: true, aide: `Perdre le point de plein gré : +${d.conceder_elan} Élan.` },
  ];
  if (e.compagnons.ishel?.present && !e.usages.ishel && !sc.claire)
    actions.push({ type: 'compagnon', id: 'ishel', libelle: 'Regarder Ishel', dispo: true, aide: 'Une fois par chapitre : elle voit au travers, et vous lisez clairement cette allégation sans perdre la manche.' });
  return { type: 'joute', joute: sc, adversaire: adv, allegation: { texte: sc.claire ? accorder(e, al.texte) : null, engagement: sc.claire ? sc.allegation.engagement : null }, actions };
}

// ───────────────────────────── Péril ─────────────────────────────

function suitePeril(e, jeu, sc, iApproche, resultat) {
  const peril = jeu.perils[sc.id];
  const fin = avancerPeril(sc, peril, iApproche, resultat, jeu.regles);
  if (e.vitalite <= 0) return chuter(e, jeu);
  if (fin) return allerVers(e, jeu, sc.cibles[fin]);
  e.scene = sc;
}

function vuePeril(e, jeu, sc) {
  const peril = jeu.perils[sc.id];
  const actions = peril.approches.map((ap, i) => {
    const spec = { ...lireFormule(ap.test), difficulte: ap.difficulte || 0, domaine: peril.domaine, echelle: !!peril.echelle };
    const b = bonusTest(e, jeu, spec);
    const repete = sc.derniere === i;
    return { type: 'approche', index: i, libelle: ap.libelle, dispo: !repete, raison: repete ? 'Jamais la même approche deux tours de suite' : null,
      chances: chances(b.total, jeu.regles), attribut: spec.attribut, competence: spec.competence, bonus: b.total, detail: b.detail,
      cout: ap.prix ? resumer(ap.prix, jeu) : null };
  });
  return { type: 'peril', peril: sc, fiche: peril, actions };
}

// ───────────────────────────── Chant ─────────────────────────────
// Jeu de mémoire : une phrase chantée s'affiche, puis s'efface ; il faut la rendre note à note.
// Trois phrases de plus en plus longues. Une faute fait reprendre la phrase, sur un autre air.

function tirerChant(e, jeu, sc) {
  const r = jeu.regles.chant; const n = r.manches[sc.manche];
  sc.seq = []; for (let i = 0; i < n; i++) sc.seq.push(de(e, r.notes.length) - 1);
  sc.pos = 0; sc.phase = 'ecoute';
}

function vueChant(e, jeu, sc) {
  const r = jeu.regles.chant;
  const chant = { manche: sc.manche + 1, manches: r.manches.length, fautes: sc.fautes, fautesMax: r.fautes, phase: sc.phase,
    longueur: sc.seq.length, rendues: sc.pos, rate: sc.rate, phrase: sc.phase === 'ecoute' ? sc.seq.map((i) => r.notes[i]) : null };
  const actions = sc.phase === 'ecoute'
    ? [{ type: 'repeter', libelle: 'Rendre la phrase', dispo: true }]
    : r.notes.map((nom, i) => ({ type: 'note', index: i, libelle: `Une note ${nom}`, dispo: true }));
  return { type: 'chant', chant, actions };
}

function chanter(e, jeu, sc, action) {
  const r = jeu.regles.chant;
  if (sc.phase === 'ecoute') {
    if (action.type !== 'repeter') throw new Error(`action inattendue : ${action.type}`);
    sc.phase = 'reponse'; sc.rate = false; return;
  }
  if (action.type !== 'note' || !(action.index in r.notes)) throw new Error(`action inattendue : ${action.type}`);
  if (action.index === sc.seq[sc.pos]) {
    sc.pos += 1;
    if (sc.pos < sc.seq.length) return;
    sc.manche += 1;
    if (sc.manche >= r.manches.length) return allerVers(e, jeu, sc.cibles.reussite);
    return tirerChant(e, jeu, sc);
  }
  sc.fautes += 1; sc.rate = true;
  if (sc.fautes > r.fautes) return allerVers(e, jeu, sc.cibles.consequence);
  tirerChant(e, jeu, sc);
}

// ───────────────────────────── Vue et actions ─────────────────────────────

/** Vrai si ce choix fait passer du temps : par son effet, ou par le passage où il mène. */
function coutEnTemps(jeu, c) {
  if (/(^|[\s,])temps\+\d/.test(c.effet || '')) return true;
  const cible = jeu.passage(c.vers); return !!(cible && (cible.temps || cible.voyage));
}

export function vue(jeu, e) {
  const p = jeu.passage(e.passage);
  const base = { id: e.passage, passage: p, lieu: jeu.lieux?.[p?.lieu || ((p?.tags || []).includes('attention') ? jeu.passage(e.vars.ent_retour)?.lieu : null)]?.nom || '', paragraphes: rendre(e, jeu, p?.texte), titre: p?.titre || null };
  const sc = e.scene;
  switch (sc.type) {
    case 'passage': {
      const tous = (p.choix || []).map((c, i) => decrireChoix(e, jeu, p, c, i));
      const actions = tous.filter((d) => !d.cache);
      // Brume, une fois par chapitre : ou bien elle va voir, et un choix caché de ce passage se montre (sans s'ouvrir pour autant).
      if (e.compagnons.brume?.present && !e.usages.brume && !e.vars.brume_mot && tous.some((d) => d.cache && d.secret))
        actions.push({ type: 'compagnon', id: 'brume-voir', libelle: 'Envoyer Brume voir', cout: 'Une fois par chapitre : elle vous dit ce que vous n\'avez pas vu ici', dispo: true });
      // Brume, une fois par chapitre : elle porte un mot, et le prochain trajet ne coûte pas de temps.
      if (e.compagnons.brume?.present && !e.usages.brume && !e.vars.brume_mot && (p.choix || []).some((c, i) => coutEnTemps(jeu, c) && actions.some((a) => a.index === i && a.dispo)))
        actions.push({ type: 'compagnon', id: 'brume', libelle: 'Confier un mot à Brume', cout: 'Une fois par chapitre : ce que vous ferez ensuite ne coûtera pas de temps', dispo: true });
      return { ...base, type: 'passage', actions };
    }
    case 'test': return { ...base, ...vueTest(e, jeu, sc) };
    case 'duel': return { ...base, ...vueDuel(e, jeu, sc) };
    case 'joute': return { ...base, ...vueJoute(e, jeu, sc) };
    case 'peril': return { ...base, ...vuePeril(e, jeu, sc) };
    case 'chant': return { ...base, ...vueChant(e, jeu, sc) };
    case 'chute': return { ...base, type: 'chute', actions: [{ type: 'continuer', libelle: 'Rouvrir les yeux', dispo: true }] };
    case 'fin': {
      // Ton « famille » : la fin funeste n'est pas montrée. Elle devient un retour à la page.
      const retour = sc.genre === 'funeste' && e.ton === 'famille' && jeu.regles.famille;
      if (retour) return { ...base, titre: retour.titre, paragraphes: rendre(e, jeu, retour.retour.map((x) => [x])), type: 'fin', genre: sc.genre, retour: true, numero: null, actions: [] };
      return { ...base, type: 'fin', genre: sc.genre, numero: p.numero || null, actions: [] };
    }
  }
  throw new Error(`scène inconnue : ${sc.type}`);
}

export function agir(jeu, etat, action) {
  const e = cloner(etat);
  const sc = e.scene;
  if (sc.type === 'passage') {
    if (action.type === 'compagnon' && action.id === 'brume') {
      if (!e.compagnons.brume?.present || e.usages.brume || e.vars.brume_mot) throw new Error('Brume ne peut pas porter de mot');
      e.usages.brume = 1; e.vars.brume_mot = 1;
      e.journal.push({ jour: jour(e, jeu), texte: 'Brume est partie devant, votre mot contre elle.' });
      return e;
    }
    if (action.type === 'compagnon' && action.id === 'brume-voir') {
      const p = jeu.passage(e.passage);
      if (!e.compagnons.brume?.present || e.usages.brume || !(p.choix || []).some((c, i) => { const d = decrireChoix(e, jeu, p, c, i); return d.cache && d.secret; })) throw new Error('Brume n\'a rien à voir ici');
      e.usages.brume = 1; e.vars.brume_vu = e.passage;
      e.journal.push({ jour: jour(e, jeu), texte: 'Brume est allée voir, et elle est revenue avec quelque chose.' });
      return e;
    }
    if (action.type !== 'choix') throw new Error(`action inattendue : ${action.type}`);
    choisir(e, jeu, action);
  } else if (sc.type === 'test') {
    if (action.type === 'bruler') {
      const autre = issueSiBrule(e, sc);
      if (sc.brule || !meilleure(autre, sc.issue)) throw new Error('brûler l\'Élan n\'améliore rien');
      sc.issue = autre; sc.brule = true; sc.elanBrule = e.elan;
      e.elan = Math.min(e.elan, jeu.regles.elan.retombe);
    } else if (action.type === 'relancer') {
      if (!peutRelancer(e, jeu, sc)) throw new Error('relance indisponible');
      e.usages.relance = 1;
      const des = lancer(e, jeu, sc.bonus);
      sc.des = des; sc.issue = des.issue; sc.rebond = des.rebond; sc.relance = true;
    } else if (action.type === 'preserver') {
      if (!peutPreserver(e, jeu, sc)) throw new Error('Préservation indisponible');
      e.pr -= jeu.cristaux.blanc.pouvoirs.find((x) => x.id === 'preservation').cout; e.usages.preservation = 1; sc.preserve = true;
      finirTest(e, jeu, sc, 0);
    } else if (action.type === 'continuer' || action.type === 'payer') finirTest(e, jeu, sc, action.index);
    else throw new Error(`action inattendue : ${action.type}`);
  } else if (sc.type === 'duel') {
    manoeuvrerDuel(e, jeu, sc, action);
  } else if (sc.type === 'joute') {
    manoeuvrerJoute(e, jeu, sc, action);
  } else if (sc.type === 'peril') {
    const peril = jeu.perils[sc.id]; const ap = peril.approches[action.index];
    if (!ap || sc.derniere === action.index) throw new Error('approche indisponible');
    const spec = { ...lireFormule(ap.test), difficulte: ap.difficulte || 0, domaine: peril.domaine, echelle: !!peril.echelle };
    demarrerTest(e, jeu, spec, ap.libelle, ap.prix ? [ap.prix] : [], { t: 'peril', approche: action.index }, sc);
  } else if (sc.type === 'chant') {
    chanter(e, jeu, sc, action);
  } else if (sc.type === 'chute') {
    entrer(e, jeu, e.sanctuaire || e.passage);
  } else throw new Error('la partie est terminée');
  return e;
}

export { etatPage };
