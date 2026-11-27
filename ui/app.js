// Anamnesis — Le Livre-monde : l'interface. Une colonne de texte, des choix, le reste à un geste.
import { creerJeu, nouvellePartie, vue, agir, reprendre as reparer } from '../moteur/partie.js';
import { creerStockage } from '../moteur/sauvegarde.js';
import { nouvelleGraine } from '../moteur/alea.js';
import { jour, maxima, NATIONS } from '../moteur/etat.js';
import { dateDe } from '../moteur/temps.js';
import { accorder } from '../moteur/texte.js';
import { SCEAU_PETIT, SCEAU_COMPLET } from './marque.js';
import { h, vider, paragraphe, chancesEl, picto, duree } from './dom.js';
import { ouvrirPanneau, fermerPanneau, panneauOuvert } from './panneaux.js';
import { vignette } from './vignettes.js';
import { ambiance } from './ambiance.js';

const racine = document.getElementById('app');
let supportLocal = null; try { supportLocal = window.localStorage; } catch { supportLocal = null; }
const stock = creerStockage(supportLocal);
const passages = new Map(); const charges = new Map();
let systeme = null; let jeu = null; let etat = null;
let reglages = { theme: 'auto', taille: 2, interligne: 'normal', police: 'livre', calme: false, chant_simple: false, illustrations: true, son: 'non', ...stock.reglages() };
let chapitreIllustre = null;
let suites = ''; let horloge = Date.now(); let occupe = false;

// ───────────── Réglages et thème ─────────────
export function appliquerReglages(nouveaux) {
  if (nouveaux) { reglages = { ...reglages, ...nouveaux }; stock.ecrireReglages(reglages); }
  if (jeu) jeu.reglages = reglages;
  if (etat && systeme) etat.ton = ton();
  ambiance(reglages.son, etat && jeu ? jeu.chapitreDe(etat.passage)?.id : null);
  const d = document.documentElement.dataset;
  if (reglages.theme === 'auto') delete d.theme; else d.theme = reglages.theme;
  d.taille = String(reglages.taille); d.interligne = reglages.interligne; d.police = reglages.police; d.calme = reglages.calme ? 'oui' : 'non';
  const sombre = d.theme === 'sombre' || (!d.theme && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sombre ? '#1B1512' : '#F6EEDC');
  return sombre;
}
function basculerTheme() {
  const sombre = appliquerReglages();
  appliquerReglages({ theme: sombre ? 'clair' : 'sombre' });
  if (etat) rendre(); else ecranTitre();
}

// ───────────── Données ─────────────
async function chargerChapitre(c) {
  if (!charges.has(c.id)) {
    charges.set(c.id, fetch(c.fichier).then((r) => { if (!r.ok) throw new Error(`chapitre introuvable : ${c.fichier}`); return r.json(); })
      .then((d) => { for (const [id, p] of Object.entries(d.passages)) passages.set(id, p); }));
  }
  return charges.get(c.id);
}
function ciblesDe(p) {
  const out = [];
  for (const c of p?.choix || []) {
    if (c.vers) out.push(c.vers);
    for (const bloc of [c.test, c.duel, c.joute, c.peril, c.chant]) if (bloc) for (const v of Object.values(bloc)) if (typeof v === 'string' && /^[a-z0-9]+-/.test(v)) out.push(v);
  }
  if (p?.mortel) out.push(p.mortel);
  return out;
}
async function assurer(e) {
  const ids = [e.passage, e.sanctuaire, systeme.regles.temps.passage_trop_tard].filter(Boolean);
  const besoin = new Set();
  for (const id of ids) { const c = jeu.chapitreDe(id); if (c) besoin.add(c); }
  await Promise.all([...besoin].map(chargerChapitre));
  const suite = new Set();
  for (const id of ciblesDe(passages.get(e.passage))) { const c = jeu.chapitreDe(id); if (c) suite.add(c); }
  await Promise.all([...suite].map(chargerChapitre));
}

// ───────────── Partie ─────────────
const NOMS_JAUGES = { vitalite: 'Vitalité', pr: 'Résonance', elan: 'Élan', dette: 'Dette', ombre: 'Ombre', provisions: 'Provisions', fers: 'Fers' };
function ecarts(avant, apres) {
  const out = [];
  for (const [k, nom] of Object.entries(NOMS_JAUGES)) { const d = apres[k] - avant[k]; if (d) out.push(`${d > 0 ? '+' : '−'}${Math.abs(d)} ${nom}`); }
  const t = avant.temps - apres.temps; if (t > 0) out.push(t === 1 ? 'une demi-journée passe' : `${t} demi-journées passent`);
  for (const n of NATIONS) { const d = apres.estime[n] - avant.estime[n]; if (d) out.push(`${d > 0 ? '+' : '−'}${Math.abs(d)} Estime (${systeme.regles.nations[n]})`); }
  if (apres.marques.length > avant.marques.length) out.push(`Marque : ${systeme.regles.magie.noms_marques[apres.marques[apres.marques.length - 1]]}`);
  if (avant.cristal && !apres.cristal) out.push('Votre cristal s\'est fendu');
  return out.join(' · ');
}

async function jouer(action) {
  if (occupe) return;
  occupe = true;
  try {
    const avant = etat;
    const maintenant = Date.now();
    let e = agir(jeu, etat, action);
    e = { ...e, duree: (e.duree || 0) + Math.min(maintenant - horloge, 5 * 60000) };
    horloge = maintenant;
    suites = ecarts(avant, e);
    etat = e;
    await assurer(etat);
    const p = passages.get(etat.passage); const tags = p.tags || [];
    if (etat.scene.type === 'fin') { stock.noterFin(etat.scene.genre, etat.scene.genre === 'funeste' ? etat.passage : (etat.vars.fin_atteinte || etat.passage)); if (etat.scene.genre !== 'funeste') stock.sauverAuto(etat, jeu, jour(etat, jeu)); }
    else { if (tags.includes('fin')) stock.noterFin('fin', etat.passage); stock.sauverAuto(etat, jeu, jour(etat, jeu)); }
    if (etat.passage !== avant.passage && etat.scene.type === 'passage' && (tags.includes('sanctuaire') || tags.includes('mortel'))) {
      stock.poserMarque(etat, jeu, jour(etat, jeu), tags.includes('mortel') ? `Avant le danger — ${jeu.lieux[p.lieu]?.nom || ''}` : `${jeu.lieux[p.lieu]?.nom || 'Sanctuaire'}`);
    }
    rendre(etat.passage !== avant.passage || etat.scene.type !== avant.scene.type);
  } catch (err) { console.error(err); suites = `Le livre a buté sur une page : ${err.message}`; rendre(); }
  finally { occupe = false; }
}

export async function reprendre(e, { rappel = false } = {}) {
  horloge = Date.now(); suites = '';
  // Une sauvegarde d'une version antérieure peut pointer un passage retiré : on charge ce qu'il faut, puis le moteur répare.
  for (const id of [e.passage, e.sanctuaire, 'pro-place-01']) { const c = jeu.chapitreDe(id); if (c) await chargerChapitre(c); }
  etat = reparer(jeu, e); etat.ton = ton();
  await assurer(etat);
  if (rappel) ecranPrecedemment(); else rendre(true);
}

async function nouvellePartieUI() {
  // « ?essai » ouvre le chapitre d'essai (hors canon), pour vérifier le moteur.
  const essai = new URLSearchParams(location.search).has('essai');
  const depart = systeme.chapitres.find((c) => c.id === (essai ? 'essai' : 'prologue') && c.publie && c.depart) || systeme.chapitres.find((c) => c.publie && c.depart);
  await chargerChapitre(depart);
  etat = nouvellePartie(jeu, nouvelleGraine(), depart.depart); etat.ton = ton();
  horloge = Date.now(); suites = '';
  await assurer(etat);
  stock.sauverAuto(etat, jeu, jour(etat, jeu));
  stock.poserMarque(etat, jeu, 1, 'Début de partie');
  rendre(true);
}

// ───────────── Écrans ─────────────
/** Le ton choisi sur cet appareil ; à défaut, celui du jeu. */
const ton = () => (reglages.ton === 'famille' || reglages.ton === 'adulte' ? reglages.ton : systeme?.regles?.ton || 'adulte');
const contexte = () => ({ jeu, etat, stock, reglages, appliquerReglages: (r) => { appliquerReglages(r); }, reprendre, retourTitre: ecranTitre, systeme });
const ouvrir = (nom) => ouvrirPanneau(nom, contexte());

function entete(v) {
  const j = jour(etat, jeu);
  return h('header', { class: 'entete' },
    h('button', { class: 'logo', 'aria-label': 'Anamnesis · CSC — retour à l\'écran-titre', onclick: () => { ecranTitre(); }, html: SCEAU_PETIT }),
    h('div', { class: 'ou' },
      h('div', { class: 'lieu' }, v.lieu || 'Le Livre-monde'),
      h('div', { class: 'jour' }, `Jour ${j} sur ${systeme.regles.temps.jours} · ${dateDe(etat, jeu)}`)),
    h('nav', { class: 'outils', 'aria-label': 'Le reste du livre' },
      h('button', { class: 'outil', onclick: () => ouvrir('fiche'), title: 'Fiche d\'aventure (F)' }, h('kbd', null, 'F'), h('span', { class: 'mot' }, 'iche')),
      h('button', { class: 'outil', onclick: () => ouvrir('codex'), title: 'Le Livre-monde (L)' }, h('kbd', null, 'L'), h('span', { class: 'mot' }, 'ivre')),
      h('button', { class: 'outil', onclick: () => ouvrir('carte'), title: 'Carte (C)' }, h('kbd', null, 'C'), h('span', { class: 'mot' }, 'arte')),
      h('button', { class: 'outil', onclick: () => ouvrir('journal'), title: 'Journal (J)' }, h('kbd', null, 'J'), h('span', { class: 'mot' }, 'ournal')),
      h('button', { class: 'outil', onclick: () => ouvrir('reglages'), 'aria-label': 'Réglages', title: 'Réglages (R)' }, '⚙'),
      h('button', { class: 'outil', onclick: basculerTheme, 'aria-label': 'Changer de thème, clair ou sombre', title: 'Thème clair ou sombre' }, '◐')));
}

function boutonChoix(a, i, action) {
  const b = h('button', { type: 'button', 'data-touche': i < 9 ? String(i + 1) : null, 'aria-disabled': a.dispo ? null : 'true',
    onclick: () => { if (a.dispo) action(); } },
    h('span', { class: 'num' }, i < 9 ? `${i + 1}.` : '·'),
    a.couleur && jeu.cristaux[a.couleur] ? picto(jeu.cristaux[a.couleur].picto) : null,
    a.libelle);
  const lignes = [];
  if (a.couleur && jeu.cristaux[a.couleur]) lignes.push(jeu.cristaux[a.couleur].nom);
  if (a.resonance) lignes.push(a.forcer ? `Forcer le cristal : −${a.forcer.vitalite} Vitalité, +${a.forcer.dette} Dette, et un test de Vigueur` : `${a.resonance} point${a.resonance > 1 ? 's' : ''} de Résonance`);
  if (a.cout) lignes.push(a.cout);
  if (a.genre === 'duel') lignes.push(`Duel : ${a.adversaire}`);
  if (a.genre === 'joute') lignes.push(`Joute : ${a.adversaire}`);
  if (a.genre === 'peril') lignes.push(`Péril : ${a.peril}`);
  if (a.genre === 'chant') lignes.push(reglages.chant_simple ? 'Chant : remplacé par un test d\'Esprit' : 'Chant : un jeu de mémoire');
  if (a.aide) lignes.push(a.aide);
  if (lignes.length) b.append(h('span', { class: 'detail' }, lignes.join(' · ')));
  if (a.chances) {
    const noms = [systeme.regles.attributs[a.attribut], a.competence ? systeme.regles.competences[a.competence] : null].filter(Boolean).join(' + ');
    b.append(h('span', { class: 'detail' }, `${noms} (bonus ${a.bonus >= 0 ? '+' : '−'}${Math.abs(a.bonus)}) — `, chancesEl(a.chances)));
  }
  if (!a.dispo && a.raison) b.append(h('span', { class: 'detail' }, a.raison));
  return h('li', null, b);
}

function jaugeEl(nom, v, max, adverse) {
  return h('div', { class: 'jauge' }, h('div', { class: 'nom' }, h('span', null, nom), h('span', null, `${v} / ${max}`)),
    h('div', { class: `barre${adverse ? ' adverse' : ''}`, role: 'img', 'aria-label': `${nom} : ${v} sur ${max}` }, h('i', { style: `width:${Math.max(0, Math.min(100, (100 * v) / Math.max(1, max)))}%` })));
}
function pisteEl(nom, v, max, menace) {
  return h('div', null, h('div', { class: 'jauge' }, h('div', { class: 'nom' }, h('span', null, nom), h('span', null, `${v} / ${max}`))),
    h('div', { class: `piste${menace ? ' menace' : ''}`, role: 'img', 'aria-label': `${nom} : ${v} sur ${max}` }, Array.from({ length: max }, (_, i) => h('i', { class: i < v ? 'plein' : '' }))));
}

function manoeuvres(v) {
  // Liste des manœuvres ; Assaut et Affirmer ouvrent le choix de l'engagement.
  const liste = h('ol', { class: 'choix' });
  v.actions.forEach((a, i) => {
    if (a.engagements) {
      const zone = h('div', { class: 'engager', hidden: true }, h('span', null, 'Engager :'),
        a.engagements.map((n) => h('button', { type: 'button', 'aria-label': `Engager ${n}`, onclick: () => jouer({ ...a, engagement: n }) }, String(n))));
      const li = boutonChoix(a, i, () => { zone.hidden = !zone.hidden; if (!zone.hidden) zone.querySelector('button')?.focus(); });
      li.append(zone); liste.append(li);
    } else liste.append(boutonChoix(a, i, () => jouer(a)));
  });
  return liste;
}

const NOMS_ISSUES = { franche: 'Réussite franche', cout: 'Réussite avec un coût', revers: 'Revers' };

function sceneTest(v) {
  const t = v.test; const d = t.des; const elan = t.brule ? t.elanBrule : 0;
  const etatDe = (x) => (d.score > x ? 'battu' : x < elan ? 'battu annule' : '');
  const detail = t.detail.map((x) => `${x.nom} ${x.v >= 0 ? '+' : '−'}${Math.abs(x.v)}`).join(', ');
  const cadre = h('section', { class: 'cadre', 'aria-label': 'Test' },
    h('h2', null, t.titre),
    h('p', { class: 'note' }, `Dé d'action + ${t.bonus} (${detail}), plafonné à 10, contre deux dés de défi.`),
    h('div', { class: 'des' },
      h('div', { class: 'de action' }, h('b', null, String(d.score)), h('span', null, `dé ${d.a} ${t.bonus >= 0 ? '+' : '−'} ${Math.abs(t.bonus)}`)),
      h('div', { class: `de ${etatDe(d.d1)}` }, h('b', null, String(d.d1)), h('span', null, d.score > d.d1 ? 'défi battu' : d.d1 < elan ? 'annulé par l\'Élan' : 'défi tenu')),
      h('div', { class: `de ${etatDe(d.d2)}` }, h('b', null, String(d.d2)), h('span', null, d.score > d.d2 ? 'défi battu' : d.d2 < elan ? 'annulé par l\'Élan' : 'défi tenu'))),
    h('p', { class: `issue ${t.issue}` }, NOMS_ISSUES[t.issue], t.rebond && t.issue !== 'cout' ? (t.issue === 'franche' ? ' — et une aubaine' : ' — et une complication') : ''),
    t.issue === 'cout' && t.prix.length > 1 ? h('p', null, 'Vous avancez, mais il faut payer. Choisissez ce qu\'il vous en coûte.') : null);
  const liste = h('ol', { class: 'choix' });
  v.actions.forEach((a, i) => {
    const b = { ...a };
    if (a.type === 'bruler') { b.libelle = `Brûler l'Élan (${etat.elan}) : ${NOMS_ISSUES[a.donne].toLowerCase()}`; b.aide = `L'Élan retombe ensuite à ${systeme.regles.elan.retombe}.`; }
    if (a.type === 'continuer' && a.cout) b.aide = `Il vous en coûte : ${a.cout}`;
    const li = boutonChoix(b, i, () => jouer(a));
    if (a.type === 'continuer' || (a.type === 'payer' && v.actions.filter((x) => x.type === 'payer').length === 1)) li.querySelector('button').dataset.entree = '1';
    liste.append(li);
  });
  cadre.append(liste);
  return cadre;
}

function sceneDuel(v) {
  const sc = v.duel; const m = maxima(etat, jeu);
  return h('section', { class: 'cadre', 'aria-label': 'Duel' },
    h('h2', null, `Duel — ${v.adversaire.nom}`),
    h('div', { class: 'jauges' },
      jaugeEl('Votre Vitalité', etat.vitalite, m.vitalite), jaugeEl('Votre Souffle', sc.hs, sc.hsmax),
      jaugeEl('Vitalité adverse', sc.v, sc.vmax, true), jaugeEl('Souffle adverse', sc.s, sc.smax, true)),
    etat.cristal ? h('p', { class: 'note' }, picto(jeu.cristaux[etat.cristal].picto), `${jeu.cristaux[etat.cristal].nom} · Résonance ${etat.pr} / ${m.pr}`) : null,
    h('p', { class: 'indice' }, `Tour ${sc.tour}. ${accorder(etat, sc.indice)}`),
    manoeuvres(v),
    sc.histo.length ? h('ul', { class: 'histo', 'aria-label': 'Les trois derniers tours' }, sc.histo.slice(-3).reverse().map((x) => h('li', null, `Tour ${x.tour} — ${x.intention} (${x.adverse}). ${x.texte}`))) : null);
}

function sceneJoute(v) {
  const sc = v.joute; const adv = v.adversaire;
  return h('section', { class: 'cadre', 'aria-label': 'Joute' },
    h('h2', null, `Joute — ${adv.nom}`),
    pisteEl('Conviction de l\'auditoire', sc.conviction, sc.max),
    h('p', { class: 'note' }, `Il vous faut ${adv.seuil_gagnee} de Conviction à l'issue de la manche ${sc.manches}.`),
    h('div', { class: 'jauges' }, jaugeEl('Votre Aplomb', sc.ap, sc.apmax), jaugeEl('Aplomb adverse', sc.s, sc.smax, true)),
    h('p', { class: 'indice' }, `Manche ${sc.manche} sur ${sc.manches}. ${accorder(etat, sc.indice)}`,
      v.allegation.texte ? h('span', null, ` ${v.allegation.texte} (engagement ${v.allegation.engagement})`) : null),
    manoeuvres(v),
    sc.histo.length ? h('ul', { class: 'histo', 'aria-label': 'Les trois dernières manches' }, sc.histo.slice(-3).reverse().map((x) => h('li', null, `Manche ${x.manche} — engagement adverse ${x.adverse}. ${x.texte}`))) : null);
}

function scenePeril(v) {
  const sc = v.peril; const f = v.fiche;
  const liste = h('ol', { class: 'choix' });
  v.actions.forEach((a, i) => liste.append(boutonChoix({ ...a, cout: a.cout ? `Avec un coût : ${a.cout}` : null }, i, () => jouer(a))));
  return h('section', { class: 'cadre', 'aria-label': 'Péril' },
    h('h2', null, `Péril — ${f.nom}`),
    sc.tour === 0 && f.intro ? h('p', null, accorder(etat, f.intro)) : null,
    pisteEl('Progrès', sc.p, f.progres), pisteEl('Menace', sc.m, f.menace, true),
    liste,
    sc.histo.length ? h('ul', { class: 'histo' }, sc.histo.slice(-3).reverse().map((x) => h('li', null, `Tour ${x.tour} — ${x.approche} : ${NOMS_ISSUES[x.resultat].toLowerCase()}.`))) : null);
}

function sceneChant(v) {
  const c = v.chant;
  const liste = h('ol', { class: 'choix' });
  v.actions.forEach((a, i) => liste.append(boutonChoix(a, i, () => jouer(a))));
  if (liste.children.length === 1) liste.querySelector('button').dataset.entree = '1';
  return h('section', { class: 'cadre', 'aria-label': 'Chant' },
    h('h2', null, `Chant — phrase ${c.manche} sur ${c.manches}`),
    pisteEl('Fausses notes', c.fautes, c.fautesMax + 1, true),
    c.rate ? h('p', { role: 'status' }, 'La note était fausse. On reprend la phrase, sur un autre air.') : null,
    c.phase === 'ecoute'
      ? h('p', null, 'On chante pour vous, une fois : ', h('strong', null, c.phrase.join(', ')), '. La phrase s\'effacera dès que vous commencerez à la rendre.')
      : h('p', null, `À vous. Note ${c.rendues + 1} sur ${c.longueur}.`),
    liste);
}

function reprendreAuMarquePage() {
  const m = stock.marques().find((x) => x.etat.graine === etat.graine) || null;
  if (m) reprendre(m.etat); else ecranTitre();
}

function rendre(nouveau = false) {
  const v = vue(jeu, etat);
  const page = h('article', { class: 'passage', 'aria-live': 'polite' });
  // Tête de chapitre : au premier passage d'un chapitre, ou à la première carte de l'épilogue.
  const chap = jeu.chapitreDe(etat.passage);
  ambiance(reglages.son, chap?.id || null);
  if (v.type === 'passage' && chap && (chap.depart ? etat.passage === chap.depart : chapitreIllustre !== chap.id)) {
    const dessin = reglages.illustrations === false ? '' : vignette(chap.id);
    if (dessin) page.append(h('div', { class: 'tete-chapitre' }, h('div', { class: 'vignette', html: dessin }), h('p', { class: 'nom-chapitre' }, chap.titre)));
  }
  chapitreIllustre = chap?.id || null;
  if (v.type === 'fin' && v.retour) page.append(h('h1', { class: 'titre-passage' }, v.titre));
  else if (v.type === 'fin' && v.genre === 'funeste') page.append(h('h1', { class: 'titre-passage' }, v.numero ? `Fin funeste n° ${v.numero} — ${v.titre}` : `Fin funeste — ${v.titre}`));
  else if (v.titre) page.append(h('h1', { class: 'titre-passage' }, v.titre));
  if (suites) page.append(h('p', { class: 'suites', role: 'status' }, suites));
  if (v.type === 'chute') {
    page.append(paragraphe(accorder(etat, 'Le noir, puis un plafond que vous connaissez. Quelqu\'un vous a {ramené|ramenée}. Vous ne saurez pas qui. Il manque du temps à votre mémoire et des Fers à votre bourse.')));
  } else if (v.type === 'passage' || v.type === 'fin') v.paragraphes.forEach((t) => page.append(paragraphe(t)));
  // Pendant un test ou une confrontation, le passage s'efface : seule la scène occupe la page.

  if (v.type === 'passage') {
    const liste = h('ol', { class: 'choix' });
    v.actions.forEach((a, i) => {
      if (a.genre === 'saisie') {
        const champ = h('input', { type: 'text', maxlength: '40', 'aria-label': a.libelle, placeholder: a.defaut || '', autocomplete: 'off' });
        const valider = () => jouer({ ...a, valeur: champ.value });
        champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); valider(); } });
        page.append(h('div', { class: 'saisie' }, champ, h('button', { class: 'bouton principal', type: 'button', style: 'flex:0 1 auto;width:auto', onclick: valider }, a.libelle)));
      } else liste.append(boutonChoix(a, i, () => jouer(a)));
    });
    if (liste.children.length) page.append(liste);
    if (liste.children.length === 1) liste.querySelector('button').dataset.entree = '1';
  } else if (v.type === 'test') page.append(sceneTest(v));
  else if (v.type === 'duel') page.append(sceneDuel(v));
  else if (v.type === 'joute') page.append(sceneJoute(v));
  else if (v.type === 'peril') page.append(scenePeril(v));
  else if (v.type === 'chant') page.append(sceneChant(v));
  else if (v.type === 'chute') page.append(h('ol', { class: 'choix' }, boutonChoix(v.actions[0], 0, () => jouer(v.actions[0]))));
  else if (v.type === 'fin') {
    const meta = stock.meta();
    const funestes = meta.funestes.filter((x) => /-fun-\d+$/.test(x)).length; const fins = meta.fins.filter((x) => x.startsWith('fin-')).length;
    page.append(h('p', { class: 'note', style: 'color:var(--texte-doux)' }, v.retour ? `Retours à la page : ${funestes} sur 24.` : v.genre === 'funeste' ? `Fins funestes : ${funestes} sur 24.` : `Fins vues : ${fins} sur 7.`));
    const liste = h('div', { class: 'rangee', style: 'margin-top:1.4em' });
    if (v.genre === 'funeste') liste.append(h('button', { class: 'bouton principal', 'data-entree': '1', onclick: reprendreAuMarquePage }, 'Reprendre au marque-page'));
    liste.append(h('button', { class: `bouton ${v.genre === 'funeste' ? 'discret' : 'principal'}`, 'data-entree': v.genre === 'funeste' ? null : '1', onclick: () => ecranTitre() }, 'Revenir à l\'écran-titre'));
    page.append(liste);
  }
  const livre = h('main', { class: 'livre', id: 'livre', tabindex: '-1' }, page);
  vider(racine).append(entete(v), livre);
  if (nouveau) { window.scrollTo(0, 0); livre.focus({ preventScroll: true }); }
  const champ = page.querySelector('.saisie input'); if (champ) champ.focus();
}

function ecranPrecedemment() {
  const derniers = etat.journal.slice(-5);
  vider(racine).append(h('main', { class: 'titre' }, h('div', { class: 'bloc', style: 'text-align:left' },
    h('h1', { style: 'font-size:2.1rem;margin-bottom:12px' }, 'Précédemment'),
    h('p', { class: 'note', style: 'color:var(--texte-doux)' }, `Jour ${jour(etat, jeu)} sur ${systeme.regles.temps.jours} · ${dateDe(etat, jeu)}`),
    derniers.length ? h('ul', null, derniers.map((x) => h('li', null, `Jour ${x.jour}. ${accorder(etat, x.texte)}`))) : h('p', null, 'Le journal est encore vierge.'),
    etat.objectif ? h('p', null, h('strong', null, 'À présent : '), etat.objectif) : null,
    h('button', { class: 'bouton principal', 'data-entree': '1', style: 'margin-top:16px', onclick: () => rendre(true) }, 'Reprendre la lecture'))));
  racine.querySelector('button').focus();
}

function ecranTitre() {
  etat = null; chapitreIllustre = null; fermerPanneau(); ambiance(reglages.son, null);
  const auto = stock.chargerAuto();
  const finie = auto && auto.etat.scene?.type === 'fin';
  const menu = h('div', { class: 'menu' });
  if (auto && !finie) {
    const r = auto.resume;
    menu.append(h('button', { class: 'bouton principal carte-continuer', 'data-entree': '1',
      onclick: () => reprendre(auto.etat, { rappel: Date.now() - new Date(auto.date).getTime() > 3600000 }) },
      'Continuer', h('span', { class: 'resume' }, `${r.nom || 'Porte-Page'} · ${r.chapitre} · jour ${r.jour} sur ${systeme.regles.temps.jours} · ${r.pages} Page${r.pages > 1 ? 's' : ''} sur 7 · ${duree(r.duree)}`)));
  }
  menu.append(
    h('button', { class: `bouton${auto && !finie ? '' : ' principal'}`, 'data-entree': auto && !finie ? null : '1', onclick: () => {
      if (auto && !finie && !window.confirm('Commencer une nouvelle partie ? La sauvegarde automatique sera remplacée ; vos emplacements manuels restent.')) return;
      nouvellePartieUI();
    } }, 'Nouvelle partie'),
    h('button', { class: 'bouton', onclick: () => ouvrirPanneau('charger', contexte()) }, 'Charger'),
    h('button', { class: 'bouton', onclick: () => ouvrirPanneau('codex', contexte()) }, 'Codex'),
    h('button', { class: 'bouton', onclick: () => ouvrirPanneau('reglages', contexte()) }, 'Réglages'));
  vider(racine).append(h('main', { class: 'titre' }, h('div', { class: 'bloc' },
    h('div', { class: 'sceau', html: SCEAU_COMPLET }),
    h('h1', null, 'Anamnesis'), h('p', { class: 'sous' }, 'Le Livre-monde'),
    menu,
    stock.disponible ? null : h('p', { class: 'mention', role: 'alert' }, 'Ce navigateur refuse le stockage : la partie ne sera pas gardée. Pensez à l\'export, dans les Réglages.'),
    h('p', { class: 'mention' }, ton() === 'adulte' ? 'Jeu pour adultes. ' : '', `Version ${systeme.version}.`))));
  (racine.querySelector('[data-entree]') || racine.querySelector('button')).focus();
}

// ───────────── Clavier ─────────────
document.addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.key === 'Escape' && panneauOuvert()) { fermerPanneau(); return; }
  const cible = ev.target;
  if (cible instanceof HTMLInputElement || cible instanceof HTMLSelectElement || cible instanceof HTMLTextAreaElement) return;
  if (panneauOuvert()) return;
  if (/^[1-9]$/.test(ev.key)) { const b = racine.querySelector(`[data-touche="${ev.key}"]`); if (b) { ev.preventDefault(); b.focus(); b.click(); } return; }
  if (ev.key === 'Enter' && !(cible instanceof HTMLButtonElement)) { const b = racine.querySelector('[data-entree]'); if (b) { ev.preventDefault(); b.click(); } return; }
  if (!etat) return;
  const k = ev.key.toLowerCase();
  const table = { f: 'fiche', l: 'codex', c: 'carte', j: 'journal', r: 'reglages' };
  if (table[k]) { ev.preventDefault(); ouvrir(table[k]); }
});

// ───────────── Service worker ─────────────
function bandeauMiseAJour(reg) {
  if (document.querySelector('.bandeau')) return;
  const b = h('div', { class: 'bandeau', role: 'status' }, h('span', null, 'Une nouvelle version du livre est prête.'),
    h('button', { onclick: () => { reg.waiting?.postMessage('mettre-a-jour'); } }, 'Mettre à jour'),
    h('button', { class: 'non', onclick: () => b.remove() }, 'Plus tard'));
  document.body.append(b);
}
function installerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  let demande = false;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) bandeauMiseAJour(reg);
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing; if (!sw) return;
      sw.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) bandeauMiseAJour(reg); });
    });
    navigator.serviceWorker.ready.then((r) => r.active?.postMessage('tout-garder'));
    document.addEventListener('click', (ev) => { if (ev.target.closest?.('.bandeau button:not(.non)')) demande = true; }, true);
  }).catch(() => {});
  // On ne recharge que si le joueur l'a demandé.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (demande) location.reload(); });
}

// ───────────── Démarrage ─────────────
(async function demarrer() {
  appliquerReglages();
  try {
    systeme = await fetch('data/systeme.json').then((r) => r.json());
    jeu = creerJeu(systeme, passages); jeu.reglages = reglages;
    ecranTitre();
    installerServiceWorker();
  } catch (err) {
    console.error(err);
    vider(racine).append(h('p', { class: 'chargement', role: 'alert' }, 'Le livre n\'a pas pu s\'ouvrir. Vérifiez la connexion, puis rechargez la page.'));
  }
})();
