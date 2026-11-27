// L'état complet d'une partie : un seul objet sérialisable. Les fonctions publiques du moteur
// ne modifient jamais l'état reçu : elles en rendent un nouveau.

export const VERSION_ETAT = 2;
export const NATIONS = ['verdantis', 'ferros', 'zephyria', 'marisol', 'glacialis', 'communion', 'terminus'];

export const cloner = (x) => (typeof structuredClone === 'function' ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

export function etatInitial(jeu, graine) {
  const r = jeu.regles;
  const attributs = {}; for (const a of Object.keys(r.attributs)) attributs[a] = r.attribut.min;
  const competences = {}; for (const c of Object.keys(r.competences)) competences[c] = 0;
  const estime = {}; const pages = {};
  for (const n of NATIONS) {
    estime[n] = 0;
    pages[n] = { temoin: 'aucun', verite: 0, ancree: false, alteree: false };
  }
  const compagnons = {};
  for (const c of Object.keys(r.compagnons)) compagnons[c] = { rencontre: false, present: false, parti: false, confiance: r.depart.confiance, felures: 0 };
  const e = {
    v: VERSION_ETAT, graine: graine >>> 0, tirages: 0, ton: r.ton,
    heros: { nom: '', genre: 'f', origine: null, archetype: null, trait: null, faille: null, attributs, competences },
    vitalite: 0, pr: 0,
    elan: r.depart.elan, dette: r.depart.dette, ombre: r.depart.ombre,
    provisions: r.depart.provisions, fers: r.depart.fers, temps: r.depart.temps,
    estime, pages, cristal: null, cristaux: [], marques: [], arme: 0, armure: 0,
    besace: [], quete: [], compagnons, vars: {},
    codex: [], journal: [], cicatrices: [], vus: [], faits: [],
    passage: null, sanctuaire: null, chapitre: null, ordre: [], usages: {},
    objectif: '', scene: { type: 'passage' }, duree: 0, chutes: 0,
  };
  const m = maxima(e, jeu);
  e.vitalite = m.vitalite; e.pr = m.pr;
  return e;
}

function modsActifs(e, jeu) {
  const r = jeu.regles; const out = [];
  if (e.heros.origine && r.origines[e.heros.origine]?.mods) out.push(r.origines[e.heros.origine].mods);
  if (e.heros.trait && r.traits[e.heros.trait]?.mods) out.push(r.traits[e.heros.trait].mods);
  for (const [id, c] of Object.entries(e.compagnons)) if (c.present && r.compagnons[id]?.mods) out.push(r.compagnons[id].mods);
  for (const id of [...e.besace, ...e.quete]) if (jeu.objets[id]?.mods) out.push(jeu.objets[id].mods);
  return out;
}

/** Somme d'un modificateur simple (ex. « vitalite_max ») sur l'origine, le trait, les compagnons et les objets. */
export function mod(e, jeu, cle) {
  let s = 0;
  for (const m of modsActifs(e, jeu)) if (typeof m[cle] === 'number') s += m[cle];
  return s;
}

export function modDomaine(e, jeu, domaine) {
  const out = [];
  if (!domaine) return out;
  const r = jeu.regles;
  const voir = (mods, nom) => { const v = mods?.domaine?.[domaine]; if (v) out.push({ nom, v }); };
  if (e.heros.origine) voir(r.origines[e.heros.origine]?.mods, r.origines[e.heros.origine]?.atout);
  for (const [id, c] of Object.entries(e.compagnons)) if (c.present) voir(r.compagnons[id]?.mods, r.compagnons[id]?.nom);
  for (const id of [...e.besace, ...e.quete]) voir(jeu.objets[id]?.mods, jeu.objets[id]?.nom);
  return out;
}

export function maxima(e, jeu) {
  const j = jeu.regles.jauges; const a = e.heros.attributs;
  const calc = (def) => def.base + Object.entries(def.par).reduce((s, [k, c]) => s + c * (a[k] || 0), 0);
  const peau = e.marques.includes('peau') ? 1 : 0;
  return {
    vitalite: Math.max(1, calc(j.vitalite) + mod(e, jeu, 'vitalite_max')),
    souffle: Math.max(1, calc(j.souffle)),
    aplomb: Math.max(1, calc(j.aplomb) + mod(e, jeu, 'aplomb_max')),
    pr: Math.max(0, calc(j.pr) + mod(e, jeu, 'pr_max') - peau),
  };
}

export function borner(v, [min, max]) { return Math.max(min, Math.min(max, v)); }

/** L'état d'une Page, selon la section 5.9. */
export function etatPage(e, nation) {
  const p = e.pages[nation];
  if (!p) return 'manquante';
  if (p.alteree) return 'alteree';
  if (p.temoin === 'officiel') return 'officielle';
  if (p.temoin === 'veritable') {
    if (!p.ancree) return 'fragile';
    return p.verite >= 2 ? 'vraie' : 'officielle';
  }
  return 'manquante';
}

export function jour(e, jeu) {
  const t = jeu.regles.temps; const total = jeu.regles.depart.temps;
  return Math.min(t.jours, Math.floor((total - e.temps) / 2) + 1);
}

export function rang(e, jeu) {
  const i = e.ordre.indexOf(e.chapitre);
  return i < 0 ? 0 : i + 1;
}

/**
 * La voix d'un délégué au vote final (section 8.11) : position de départ, Estime, état de la Page, résultat de la joute.
 * Rend 'pour', 'contre' ou 'abstention' sur la recommandation du héros (`fin_reco`).
 */
export function voteDe(e, jeu, nation) {
  const r = jeu.regles.vote; if (!r || !(nation in r.positions)) return undefined;
  const reco = e.vars.fin_reco || 'aucune'; const pos = r.positions[nation]; const etat = etatPage(e, nation);
  if (r.abstention?.[nation] && etat !== r.abstention[nation]) return 'abstention';
  let n = pos && pos === reco ? r.accord : reco === 'garde' || reco === 'aucune' || !pos ? 0 : r.desaccord;
  const est = e.estime[nation] ?? 0;
  if (est >= r.estime_haute) n += 1; else if (est <= r.estime_basse) n -= 1;
  if (etat === 'vraie') n += 1; else if (etat === 'alteree') n -= 1;
  if (e.vars.fin_joute === 'gagnee') n += 1; else if (e.vars.fin_joute === 'perdue') n -= 1;
  return n >= r.seuil ? 'pour' : 'contre';
}

/** Lit une variable du mini-langage. */
export function lire(e, nom, jeu) {
  const h = e.heros;
  if (nom in h.attributs) return h.attributs[nom];
  if (nom in h.competences) return h.competences[nom];
  switch (nom) {
    case 'vitalite': case 'pr': case 'elan': case 'dette': case 'ombre': case 'provisions': case 'fers':
    case 'temps': case 'arme': case 'armure': case 'cristal': case 'ton': case 'chutes': return e[nom];
    case 'origine': case 'archetype': case 'trait': case 'genre': case 'faille': case 'nom': return h[nom];
    case 'faille_du_heros': return h.faille;
    case 'jour': return jour(e, jeu);
    case 'rang': return rang(e, jeu);
    case 'marques': return e.marques.length;
    case 'pages': return NATIONS.filter((n) => e.pages[n].temoin !== 'aucun').length;
    case 'pages_vraies': return NATIONS.filter((n) => etatPage(e, n) === 'vraie').length;
    case 'pages_fragiles': return NATIONS.filter((n) => etatPage(e, n) === 'fragile').length;
    case 'pages_alterees': return NATIONS.filter((n) => etatPage(e, n) === 'alteree').length;
    case 'pages_ancrees': return NATIONS.filter((n) => e.pages[n].ancree).length;
    case 'nations_finies': return NATIONS.filter((n) => e.vars[`fini_${n}`]).length;
    case 'chapitres': return e.ordre.length;
    case 'estime_max': return Math.max(...Object.values(e.estime));
    case 'voix_pour': return NATIONS.filter((n) => voteDe(e, jeu, n) === 'pour').length;
    case 'voix_contre': return NATIONS.filter((n) => voteDe(e, jeu, n) === 'contre').length;
    case 'compagnons': return Object.values(e.compagnons).filter((c) => c.present).length;
    case 'blesse': return e.vitalite <= Math.floor(maxima(e, jeu).vitalite / 2);
  }
  const [tete, ...reste] = nom.split('.');
  const suite = reste.join('.');
  switch (tete) {
    case 'competence': return h.competences[suite];
    case 'estime': return e.estime[suite];
    case 'page': {
      const [n, champ] = reste;
      if (!e.pages[n]) return undefined;
      return champ === 'etat' ? etatPage(e, n) : e.pages[n][champ];
    }
    case 'objet': return e.besace.includes(suite) || e.quete.includes(suite);
    case 'possede': return e.cristaux.includes(suite);
    case 'compagnon': return !!e.compagnons[suite]?.present;
    case 'rencontre': return !!e.compagnons[suite]?.rencontre;
    case 'parti': return !!e.compagnons[suite]?.parti;
    case 'confiance': return e.compagnons[suite]?.confiance;
    case 'felures': return e.compagnons[suite]?.felures;
    case 'marque': return e.marques.includes(suite);
    case 'vu': return e.vus.includes(suite);
    case 'fini': return e.vars['fini_' + suite] ? 1 : 0;
    case 'codex': return e.codex.includes(suite);
    case 'vote': return voteDe(e, jeu, suite);
  }
  return e.vars[nom];
}

/** Noms que `lire` sait résoudre sans déclaration (pour le validateur). */
export const PREFIXES_CONNUS = ['competence', 'estime', 'page', 'objet', 'possede', 'compagnon', 'rencontre', 'parti', 'confiance', 'felures', 'marque', 'vu', 'fini', 'codex', 'vote'];
export const NOMS_CONNUS = ['vitalite', 'pr', 'elan', 'dette', 'ombre', 'provisions', 'fers', 'temps', 'arme', 'armure', 'cristal', 'ton', 'chutes',
  'origine', 'archetype', 'trait', 'genre', 'faille', 'nom', 'faille_du_heros', 'jour', 'rang', 'marques', 'pages', 'pages_vraies', 'pages_fragiles', 'pages_alterees', 'pages_ancrees', 'nations_finies', 'chapitres', 'compagnons', 'blesse', 'estime_max', 'voix_pour', 'voix_contre'];
