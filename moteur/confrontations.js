// Les confrontations se jouent sans dés (section 5.7). Ce module ne contient que la résolution :
// des fonctions qui modifient une scène (objet simple) et rendent ce qui s'est passé.

import { auPoids, de } from './alea.js';

const plafonner = (v, min, max) => Math.max(min, Math.min(max, v));

// ───────────────────────────── Duel ─────────────────────────────

export function nouveauDuel(adv, idAdv, cibles, heros, rangChapitre, regles) {
  const i = Math.max(0, rangChapitre - 1);
  const v = adv.vitalite + (regles.rang.vitalite[i] || 0);
  return {
    type: 'duel', adv: idAdv, cibles, v, vmax: v, s: adv.souffle, smax: adv.souffle,
    hs: heros.souffle, hsmax: heros.souffle, tour: 0, intention: null, indice: '',
    prochain: null, malus: 0, annule: false, esquives: heros.esquivesGratuites || 0,
    interposition: heros.interposition || 0, tentees: [], histo: [], eng: regles.rang.engagement[i] || 0,
  };
}

/** Ouvre un tour : regain de Souffle, puis l'adversaire arrête son intention. Modifie `sc` et `e` (tirages). */
export function ouvrirTourDuel(e, sc, adv, regles) {
  const d = regles.duel;
  if (sc.tour > 0) { sc.hs = Math.min(sc.hsmax, sc.hs + d.regain); sc.s = Math.min(sc.smax, sc.s + d.regain); }
  sc.tour += 1;
  let it; let bonus = 0;
  if (sc.prochain) {
    it = adv.intentions.find((x) => x.id === sc.prochain.id); bonus = sc.prochain.bonus || 0; sc.prochain = null;
  }
  if (!it) {
    let cand = adv.intentions.filter((x) => x.engagement <= sc.s);
    if (!cand.length) cand = [adv.intentions.reduce((a, b) => (b.engagement < a.engagement ? b : a))];
    it = cand[auPoids(e, cand.map((x) => x.poids || 1))];
  }
  const maxEng = Math.max(...adv.intentions.map((x) => x.engagement));
  let eng = it.engagement + bonus + (it.engagement === maxEng && maxEng > 0 ? sc.eng : 0);
  eng = Math.max(0, eng - sc.malus); sc.malus = 0;
  let annule = false;
  if (sc.annule && eng >= d.coup_lourd) { eng = 0; sc.annule = false; annule = true; }
  eng = Math.min(eng, sc.s);
  let source = it;
  if ((adv.capacites || []).includes('feinte') && adv.intentions.length > 1 && de(e, 3) === 1) {
    const autres = adv.intentions.filter((x) => x.id !== it.id);
    source = autres[auPoids(e, autres.map(() => 1))];
  }
  const indices = source.indices || [''];
  const indice = indices.length > 1 ? indices[auPoids(e, indices.map(() => 1))] : indices[0];
  sc.intention = { id: it.id, engagement: eng, annule };
  sc.indice = annule ? 'Son élan se brise avant d\'avoir pris forme.' : indice;
}

/**
 * Résout une manœuvre du héros contre l'intention arrêtée. Modifie `sc`.
 * `h` : { arme, armure, degatAssaut }. Rend { dh, da, elan, lignes, pr }.
 */
export function resoudreDuel(sc, adv, h, m, regles) {
  const d = regles.duel;
  const it = adv.intentions.find((x) => x.id === sc.intention.id);
  const a = sc.intention.engagement;
  const lourd = a >= d.coup_lourd;
  const res = { dh: 0, da: 0, elan: 0, lignes: [], intention: it.nom || it.id, engagement: a };
  const subir = (n) => { res.dh += Math.max(0, n); };
  const nom = adv.nom;

  if (m.id === 'assaut') {
    const eng = plafonner(m.engagement || 1, 1, Math.max(1, sc.hs));
    sc.hs -= eng;
    if (eng > a) {
      if (it.intouchable) res.lignes.push(`Vous engagez ${eng}. Votre coup ne trouve que le vide.`);
      else {
        res.da = Math.max(1, eng - a + h.arme + (h.degatAssaut || 0) - (adv.armure || 0));
        res.lignes.push(`Vous engagez ${eng} contre ${a}. Votre assaut porte : ${nom} perd ${res.da} de Vitalité.`);
      }
    } else if (eng < a) {
      subir(Math.max(1, a - eng + (adv.arme || 0) - h.armure));
      res.lignes.push(`Vous engagez ${eng} contre ${a}. Le coup passe : vous perdez ${res.dh} de Vitalité.`);
    } else {
      sc.hs = Math.max(0, sc.hs - 1); sc.s = Math.max(0, sc.s - 1);
      res.lignes.push(`Vous engagez ${eng} contre ${a}. Les forces s'annulent ; chacun y laisse du Souffle.`);
    }
  } else if (m.id === 'garde') {
    sc.hs = Math.min(sc.hsmax, sc.hs + d.garde_regain);
    if (a > 0) {
      subir(Math.ceil(a / 2) - h.armure);
      res.lignes.push(res.dh > 0 ? `Vous tenez la garde. Le coup s'amortit : vous perdez ${res.dh} de Vitalité.` : 'Vous tenez la garde. Le coup glisse sans vous entamer.');
    } else res.lignes.push('Vous tenez la garde et reprenez votre souffle. Rien ne vient.');
  } else if (m.id === 'esquive') {
    if (sc.esquives > 0) sc.esquives -= 1; else sc.hs = Math.max(0, sc.hs - (d.esquive_cout + ((adv.capacites || []).includes('meute') ? 1 : 0)));
    if (lourd) {
      sc.s = Math.max(0, sc.s - 1); res.elan = d.esquive_elan;
      res.lignes.push(`Vous esquivez le coup lourd. ${nom} s'essouffle dans le vide.`);
    } else if (a > 0) {
      subir(a);
      res.lignes.push(`Vous esquivez trop large : le coup léger vous cueille. Vous perdez ${res.dh} de Vitalité.`);
    } else res.lignes.push('Vous esquivez un coup qui ne vient pas.');
  } else if (m.id === 'cristal') {
    const p = m.pouvoir.duel;
    if (p.degats) { res.da = p.perce ? p.degats : Math.max(1, p.degats - (adv.armure || 0)); }
    if (p.souffle) sc.s = Math.max(0, sc.s - p.souffle);
    if (p.annule_lourd) sc.annule = true;
    if (p.malus) sc.malus = p.malus;
    res.lignes.push(`${m.pouvoir.nom}. ${res.da ? `${nom} perd ${res.da} de Vitalité.` : `${nom} perd du Souffle.`}`);
    if (a > 0) { subir(Math.max(1, a - h.armure)); res.lignes.push(`Vous n'avez rien paré : vous perdez ${res.dh} de Vitalité.`); }
  } else if (m.id === 'issue') {
    // m.issue : 'franche' | 'cout' | 'revers'
    if (m.resultat === 'cout' && a > 0) subir(Math.ceil(a / 2));
    if (m.resultat === 'revers' && a > 0) subir(Math.max(1, a - h.armure));
    if (res.dh) res.lignes.push(`Vous perdez ${res.dh} de Vitalité.`);
  }

  if (sc.interposition > 0 && res.dh >= d.coup_lourd) {
    sc.interposition -= 1; res.lignes.push(`Halvard prend le coup à votre place.`); res.dh = 0; res.interpose = true;
  }
  // Le Souffle engagé par l'adversaire est dépensé ; une intention sans engagement le laisse souffler.
  if (a > 0) sc.s = Math.max(0, sc.s - a); else sc.s = Math.min(sc.smax, sc.s + d.repli_regain);
  sc.v = Math.max(0, sc.v - res.da);
  if (it.effet?.prochain) sc.prochain = { id: it.effet.prochain, bonus: it.effet.bonus_engagement || 0 };
  sc.histo.push({ tour: sc.tour, manoeuvre: m.id, engagement: m.engagement || 0, intention: res.intention, adverse: a, dh: res.dh, da: res.da, texte: res.lignes.join(' ') });
  if (sc.histo.length > 12) sc.histo.shift();
  return res;
}

export function seuilDuel(adv) { return adv.fuite_sous ?? adv.reddition_sous ?? 0; }
export function duelGagne(sc, adv) { return sc.v <= seuilDuel(adv); }

// ───────────────────────────── Joute ─────────────────────────────

export function nouvelleJoute(adv, idAdv, cibles, heros) {
  return {
    type: 'joute', adv: idAdv, cibles, conviction: adv.conviction_depart, max: adv.conviction_max,
    ap: heros.aplomb, apmax: Math.max(heros.aplomb, heros.aplombMax), s: adv.aplomb, smax: adv.aplomb,
    manche: 0, manches: adv.manches, allegation: null, indice: '', claire: false, ecoute: false,
    tombees: [], emouvoir: true, dernier: null, histo: [],
  };
}

export function ouvrirMancheJoute(e, sc, adv, regles) {
  const d = regles.joute;
  if (sc.manche > 0) { sc.ap = Math.min(sc.apmax, sc.ap + d.regain); sc.s = Math.min(sc.smax, sc.s + d.regain); }
  sc.manche += 1;
  let cand = adv.allegations.filter((x) => !sc.tombees.includes(x.id) && x.engagement <= sc.s);
  if (!cand.length) cand = adv.allegations.filter((x) => !sc.tombees.includes(x.id));
  if (!cand.length) cand = adv.allegations;
  const al = cand[auPoids(e, cand.map((x) => x.poids || 1))];
  const indices = al.indices || [''];
  sc.allegation = { id: al.id, engagement: Math.min(al.engagement, Math.max(sc.s, 0)) };
  sc.indice = indices.length > 1 ? indices[auPoids(e, indices.map(() => 1))] : indices[0];
  sc.claire = sc.ecoute; sc.ecoute = false;
}

/** Résout une manœuvre de joute. Modifie `sc`. Rend { conviction (variation), elan, lignes }. */
export function resoudreJoute(sc, adv, m, regles) {
  const d = regles.joute;
  const a = sc.allegation.engagement;
  const res = { dc: 0, elan: 0, lignes: [] };
  if (m.id === 'affirmer') {
    const eng = plafonner(m.engagement || 1, 1, Math.max(1, sc.ap));
    sc.ap -= eng;
    if (eng > a) { res.dc = eng - a; res.lignes.push(`Vous engagez ${eng} contre ${a}. L'auditoire penche vers vous.`); }
    else if (eng < a) { res.dc = -(a - eng); res.lignes.push(`Vous engagez ${eng} contre ${a}. L'allégation porte.`); }
    else { sc.ap = Math.max(0, sc.ap - 1); sc.s = Math.max(0, sc.s - 1); res.lignes.push(`Vous engagez ${eng} contre ${a}. Personne ne cède.`); }
  } else if (m.id === 'ecouter') {
    sc.ap = Math.min(sc.apmax, sc.ap + d.ecouter_regain); sc.ecoute = true;
    res.dc = -Math.ceil(a / 2);
    res.lignes.push('Vous écoutez. Vous laissez passer le point, et vous entendez déjà ce qui vient ensuite.');
  } else if (m.id === 'refuter') {
    sc.tombees.push(sc.allegation.id);
    res.dc = Math.max(1, Math.ceil(a / 2));
    res.lignes.push('Vous produisez la preuve. L\'allégation tombe.');
  } else if (m.id === 'emouvoir') {
    if (m.resultat === 'franche') { res.dc = d.emouvoir_franche; res.lignes.push('Votre voix porte. On vous écoute.'); }
    else if (m.resultat === 'cout') { res.dc = d.emouvoir_cout; sc.ap = Math.max(0, sc.ap - 1); res.lignes.push('On vous écoute, mais il vous en coûte.'); }
    else { res.dc = -Math.max(1, Math.ceil(a / 2)); sc.emouvoir = false; res.lignes.push('Votre voix tremble au mauvais endroit. Cette corde ne servira plus.'); }
  } else if (m.id === 'conceder') {
    res.dc = -d.conceder_perte; res.elan = d.conceder_elan;
    res.lignes.push('Vous concédez le point, de plein gré.');
  }
  sc.s = Math.max(0, sc.s - a);
  sc.conviction = plafonner(sc.conviction + res.dc, 0, sc.max);
  sc.dernier = m.id;
  sc.histo.push({ manche: sc.manche, manoeuvre: m.id, engagement: m.engagement || 0, adverse: a, dc: res.dc, texte: res.lignes.join(' ') });
  return res;
}

/** null tant que la joute continue ; sinon 'gagnee', 'disputee' ou 'perdue'. */
export function issueJoute(sc, adv) {
  const fini = sc.manche >= sc.manches || sc.conviction >= sc.max || sc.conviction <= 0;
  if (!fini) return null;
  if (sc.conviction >= adv.seuil_gagnee) return 'gagnee';
  if (sc.conviction >= (adv.seuil_disputee ?? adv.seuil_gagnee)) return 'disputee';
  return 'perdue';
}

// ───────────────────────────── Péril ─────────────────────────────

export function nouveauPeril(idPeril, cibles) {
  return { type: 'peril', id: idPeril, cibles, p: 0, m: 0, derniere: null, tour: 0, histo: [] };
}

export function avancerPeril(sc, peril, iApproche, resultat, regles) {
  const d = regles.peril;
  sc.tour += 1; sc.derniere = iApproche;
  if (resultat === 'franche') sc.p = Math.min(peril.progres, sc.p + d.franche);
  else if (resultat === 'cout') sc.p = Math.min(peril.progres, sc.p + d.cout);
  else sc.m = Math.min(peril.menace, sc.m + d.revers);
  sc.histo.push({ tour: sc.tour, approche: peril.approches[iApproche].libelle, resultat });
  if (sc.p >= peril.progres) return 'reussite';
  if (sc.m >= peril.menace) return 'consequence';
  return null;
}
