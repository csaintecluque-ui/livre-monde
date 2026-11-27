// Les panneaux : fiche d'aventure, Livre-monde (codex), carte, journal, réglages, chargement.
import { maxima, etatPage, jour, NATIONS } from '../moteur/etat.js';
import { accorder } from '../moteur/texte.js';
import { dateCanon } from '../moteur/temps.js';
import { EMPLACEMENTS } from '../moteur/sauvegarde.js';
import { h, picto, duree } from './dom.js';

let voile = null; let retourFocus = null;
export const panneauOuvert = () => !!voile;
export function fermerPanneau() { if (voile) { voile.remove(); voile = null; retourFocus?.focus?.(); retourFocus = null; } }

const ETATS_PAGE = { vraie: 'Vraie', officielle: 'Officielle', fragile: 'Fragile', alteree: 'Altérée', manquante: 'Manquante' };
const SIGNES_PAGE = { vraie: '◆', officielle: '◇', fragile: '◈', alteree: '✕', manquante: '○' };
const dl = (paires) => h('dl', null, paires.filter(Boolean).map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
const nomGenre = (fiche, e) => (e.heros.genre === 'f' && fiche.nom_f) || fiche.nom;

function fiche({ jeu, etat: e }) {
  const r = jeu.regles; const m = maxima(e, jeu); const a = e.heros;
  const comp = Object.entries(a.competences).filter(([, v]) => v > 0);
  const compagnons = Object.entries(e.compagnons).filter(([, c]) => c.rencontre);
  return [
    h('p', null, h('strong', null, a.nom || 'Porte-Page'), a.archetype ? ` · ${nomGenre(r.archetypes[a.archetype], e)}` : '', a.origine ? ` · ${r.nations[a.origine]}` : ''),
    a.origine ? h('p', { class: 'note' }, `${r.origines[a.origine].atout} : ${r.origines[a.origine].texte}`) : null,
    a.trait ? h('p', { class: 'note' }, `${nomGenre(r.traits[a.trait], e)} : ${r.traits[a.trait].texte}`) : null,
    h('h3', null, 'Attributs'), dl(Object.entries(r.attributs).map(([k, nom]) => [nom, a.attributs[k]])),
    h('h3', null, 'Compétences'), comp.length ? dl(comp.map(([k, v]) => [r.competences[k], `rang ${v}`])) : h('p', { class: 'note' }, 'Aucune encore.'),
    h('h3', null, 'Jauges'),
    dl([['Vitalité', `${e.vitalite} / ${m.vitalite}`], ['Souffle (duels)', m.souffle], ['Aplomb (joutes)', m.aplomb], ['Points de Résonance', `${e.pr} / ${m.pr}`],
      ['Élan', `${e.elan} / ${r.bornes.elan[1]}`], ['Dette tellurique', `${e.dette} / ${r.bornes.dette[1]}`], ['Ombre', `${e.ombre} / ${r.bornes.ombre[1]}`],
      ['Provisions', `${e.provisions} / ${r.bornes.provisions[1]}`], ['Fers', e.fers], ['Demi-journées restantes', e.temps]]),
    h('h3', null, 'Cristal porté'),
    e.cristal ? h('div', null, h('p', null, picto(jeu.cristaux[e.cristal].picto), jeu.cristaux[e.cristal].nom),
      h('ul', null, jeu.cristaux[e.cristal].pouvoirs.map((p) => h('li', null, `${p.nom} (${p.cout}) — ${p.texte}`)))) : h('p', { class: 'note' }, 'Aucun cristal au cou.'),
    e.marques.length ? [h('h3', null, 'Marques'), h('ul', null, e.marques.map((x) => h('li', null, r.magie.noms_marques[x])))] : null,
    h('h3', null, 'Équipement'), dl([['Arme', e.arme], ['Armure', e.armure]]),
    h('h3', null, `Besace (${e.besace.length} / ${r.besace})`),
    e.besace.length + e.quete.length ? h('ul', null, [...e.besace, ...e.quete].map((id) => h('li', null, h('strong', null, jeu.objets[id]?.nom || id), jeu.objets[id]?.texte ? ` — ${jeu.objets[id].texte}` : ''))) : h('p', { class: 'note' }, 'Vide.'),
    h('h3', null, 'Estime'), dl(NATIONS.map((n) => [r.nations[n], e.estime[n] > 0 ? `+${e.estime[n]}` : String(e.estime[n]).replace('-', '−')])),
    compagnons.length ? [h('h3', null, 'Compagnons'), h('ul', null, compagnons.map(([id, c]) => h('li', null, `${r.compagnons[id].nom} — ${c.parti ? 'vous a quitté' : c.present ? 'voyage avec vous' : 'attend'} · Confiance ${c.confiance} / ${r.bornes.confiance[1]}`)))] : null,
  ];
}

function codex(ctx) {
  const { jeu, etat: e, stock } = ctx;
  const meta = stock.meta();
  const funestes = meta.funestes.filter((x) => /-fun-\d+$/.test(x)); const fins = meta.fins.filter((x) => x.startsWith('fin-'));
  const out = [];
  if (e) {
    out.push(h('h3', null, 'Les sept Pages'), h('ul', null, NATIONS.map((n) => {
      const s = etatPage(e, n); const p = e.pages[n];
      return h('li', null, h('strong', null, jeu.regles.nations[n]), ` — ${SIGNES_PAGE[s]} ${ETATS_PAGE[s]}`,
        p.temoin !== 'aucun' ? h('span', { class: 'note' }, ` · témoin ${p.temoin === 'veritable' ? 'véritable' : 'officiel'} · Vérité ${p.verite} · ${p.ancree ? 'ancrée' : 'non ancrée'}`) : null);
    })));
    const parCat = {};
    for (const id of e.codex) { const f = jeu.codex[id]; if (f) (parCat[f.categorie] ||= []).push(f); }
    const titres = { personnes: 'Personnes', lieux: 'Lieux', bestiaire: 'Bestiaire', cristaux: 'Cristaux', regles: 'Règles', monde: 'Le monde' };
    for (const [cat, titre] of Object.entries(titres)) if (parCat[cat]) out.push(h('h3', null, titre), h('ul', null, parCat[cat].map((f) => h('li', null, h('strong', null, f.titre), ` — ${accorder(e, f.texte)}`))));
    if (e.cristaux.length) out.push(h('h3', null, 'Cristaux tenus'), h('ul', null, e.cristaux.map((c) => h('li', null, picto(jeu.cristaux[c].picto), jeu.cristaux[c].nom))));
    if (e.cicatrices.length) out.push(h('h3', null, 'Cicatrices'), h('p', null, `${e.cicatrices.length} chute${e.cicatrices.length > 1 ? 's' : ''} dont vous gardez la trace.`));
  } else out.push(h('p', { class: 'note' }, 'Le Livre-monde se remplit en jouant. Voici ce que cet appareil a déjà vu.'));
  out.push(h('h3', null, 'Fins'), dl([['Fins vues', `${fins.length} sur 7`], [ctx.reglages?.ton === 'famille' ? 'Retours à la page' : 'Fins funestes', `${funestes.length} sur 24`]]));
  return out;
}

function carte({ jeu, etat: e }) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 320 320'); svg.setAttribute('class', 'carte-svg'); svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Les Sept Portes autour du Nexus');
  const el = (nom, attrs, txt) => { const x = document.createElementNS(NS, nom); for (const [k, v] of Object.entries(attrs)) x.setAttribute(k, v); if (txt) x.textContent = txt; svg.append(x); return x; };
  el('circle', { cx: 160, cy: 160, r: 104, fill: 'none', stroke: 'var(--trait)', 'stroke-width': 1, 'stroke-dasharray': '3 5' });
  el('polygon', { points: '160,138 176,176 144,176', fill: 'var(--accent)' });
  el('text', { x: 160, y: 192, 'text-anchor': 'middle' }, 'Nexus');
  const autres = NATIONS.filter((n) => n !== 'terminus');
  autres.forEach((n, i) => {
    const ang = (-90 + i * 60) * Math.PI / 180; const x = 160 + 104 * Math.cos(ang); const y = 160 + 104 * Math.sin(ang);
    const visitee = e.ordre.some((id) => jeu.chapitres.find((c) => c.id === id)?.nation === n);
    const s = etatPage(e, n);
    el('circle', { cx: x, cy: y, r: 13, fill: visitee ? 'var(--accent)' : 'var(--fond)', stroke: 'var(--accent)', 'stroke-width': 2 });
    el('text', { x, y: y + 4, 'text-anchor': 'middle', style: `fill:${visitee ? 'var(--sur-accent)' : 'var(--texte)'}` }, SIGNES_PAGE[s]);
    const nom = n === 'communion' ? 'Communion' : jeu.regles.nations[n];
    el('text', { x, y: y + (Math.sin(ang) < -0.2 ? -20 : 30), 'text-anchor': 'middle' }, nom);
  });
  return [svg,
    h('ul', null, NATIONS.map((n) => { const s = etatPage(e, n); return h('li', null, `${jeu.regles.nations[n]} : Page ${ETATS_PAGE[s].toLowerCase()} ${SIGNES_PAGE[s]}`); })),
    h('p', { class: 'note' }, 'Une Porte pleine : nation visitée. ◆ vraie · ◇ officielle · ◈ fragile · ✕ altérée · ○ manquante.')];
}

function journal({ jeu, etat: e }) {
  return [e.objectif ? h('p', null, h('strong', null, 'À présent : '), e.objectif) : null,
    e.journal.length ? h('ul', null, [...e.journal].reverse().map((x) => h('li', null, h('span', { class: 'note' }, `${dateCanon(x.jour, jeu.regles)} — `), accorder(e, x.texte))))
      : h('p', { class: 'note' }, 'Rien encore. Le journal retient les événements clés.')];
}

function ligneSauvegarde(f) {
  const r = f.resume;
  return `${f.nom || 'Sans nom'} — ${r.nom || 'Porte-Page'}, ${r.chapitre}, jour ${r.jour}, ${r.pages} Page${r.pages > 1 ? 's' : ''}, ${duree(r.duree)} · ${new Date(f.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}`;
}

function sauvegardes(ctx, rafraichir) {
  const { stock, etat: e, jeu, reprendre } = ctx;
  const out = [h('h3', null, 'Emplacements')];
  for (const n of EMPLACEMENTS) {
    const f = stock.chargerEmplacement(n);
    const nom = h('input', { type: 'text', maxlength: '30', value: f?.nom || `Emplacement ${n}`, 'aria-label': `Nom de l'emplacement ${n}` });
    out.push(h('div', { class: 'emplacement' },
      h('p', { class: 'note' }, f ? ligneSauvegarde(f) : `Emplacement ${n} — vide`),
      e ? h('div', { class: 'champ' }, nom) : null,
      h('div', { class: 'rangee' },
        e && e.scene.type !== 'fin' ? h('button', { class: 'bouton', onclick: () => { stock.sauverEmplacement(n, e, jeu, jour(e, jeu), nom.value.trim() || `Emplacement ${n}`); rafraichir(); } }, 'Sauvegarder ici') : null,
        f ? h('button', { class: 'bouton', onclick: () => { fermerPanneau(); reprendre(f.etat); } }, 'Charger') : null,
        f ? h('button', { class: 'bouton discret', onclick: () => { if (window.confirm('Effacer cet emplacement ?')) { stock.effacerEmplacement(n); rafraichir(); } } }, 'Effacer') : null)));
  }
  const marques = stock.marques();
  out.push(h('h3', null, 'Marque-pages'), marques.length
    ? h('div', null, marques.map((f) => h('div', { class: 'emplacement' }, h('p', { class: 'note' }, ligneSauvegarde(f)), h('button', { class: 'bouton', onclick: () => { fermerPanneau(); reprendre(f.etat); } }, 'Reprendre ici'))))
    : h('p', { class: 'note' }, 'Posés d\'eux-mêmes à chaque sanctuaire et avant chaque choix mortel. Les cinq derniers sont gardés.'));
  const fichier = h('input', { type: 'file', accept: '.json,application/json', class: 'vh', 'aria-label': 'Fichier de sauvegarde à importer' });
  const message = h('p', { class: 'note', role: 'status' });
  fichier.addEventListener('change', async () => {
    try { const txt = await fichier.files[0].text(); stock.importer(JSON.parse(txt)); message.textContent = 'Sauvegardes importées.'; rafraichir(); }
    catch (err) { message.textContent = `Import impossible : ${err.message}`; }
  });
  out.push(h('h3', null, 'D\'un appareil à l\'autre'),
    h('div', { class: 'rangee' },
      h('button', { class: 'bouton', onclick: () => {
        if (e && e.scene.type !== 'fin') stock.sauverAuto(e, jeu, jour(e, jeu));
        const blob = new Blob([JSON.stringify(stock.exporter())], { type: 'application/json' });
        const a = h('a', { href: URL.createObjectURL(blob), download: `partie-${new Date().toISOString().slice(0, 10)}.livre-monde.json` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        message.textContent = 'Fichier exporté : parties, codex et compteurs de fins.';
      } }, 'Exporter (.livre-monde.json)'),
      h('button', { class: 'bouton', onclick: () => fichier.click() }, 'Importer')), fichier, message,
    stock.disponible ? null : h('p', { class: 'note', role: 'alert' }, 'Le stockage de ce navigateur est indisponible : seul l\'export garde votre partie.'));
  return out;
}

function reglagesEl(ctx, rafraichir) {
  const { reglages: r, appliquerReglages } = ctx;
  const choix = (titre, cle, options) => h('label', { class: 'champ' }, titre,
    h('select', { onchange: (ev) => { const v = ev.target.value; appliquerReglages({ [cle]: /^\d+$/.test(v) ? Number(v) : v }); } },
      options.map(([v, nom]) => h('option', { value: v, selected: String(r[cle]) === String(v) }, nom))));
  const coche = (titre, cle) => h('label', { class: 'case' }, h('input', { type: 'checkbox', checked: !!r[cle], onchange: (ev) => appliquerReglages({ [cle]: ev.target.checked }) }), titre);
  return [
    h('h3', null, 'Lecture'),
    choix('Thème', 'theme', [['auto', 'Comme le système'], ['clair', 'Clair'], ['sombre', 'Sombre']]),
    choix('Taille du texte', 'taille', [[1, 'Petite'], [2, 'Normale'], [3, 'Grande'], [4, 'Très grande']]),
    choix('Interligne', 'interligne', [['serre', 'Serré'], ['normal', 'Normal'], ['large', 'Large']]),
    choix('Police', 'police', [['livre', 'Livre (Literata)'], ['lisible', 'Forte lisibilité (Atkinson Hyperlegible)']]),
    h('h3', null, 'Ton'),
    choix('Ton du récit', 'ton', [['adulte', 'Adulte : les fins funestes sont racontées'], ['famille', 'Famille : une fin funeste devient un retour à la page']]),
    h('h3', null, 'Images et son'),
    coche('Illustrations de tête de chapitre', 'illustrations'),
    choix('Ambiance sonore', 'son', [['non', 'Coupée'], ['douce', 'Douce'], ['pleine', 'Pleine']]),
    h('p', { class: 'note' }, 'Le son est fabriqué par l\'appareil : une nappe par chapitre, sans musique ni voix. Rien n\'est téléchargé.'),
    h('h3', null, 'Accessibilité'),
    coche('Réduire les animations', 'calme'),
    coche('Remplacer le mini-jeu de chant par un test d\'Esprit', 'chant_simple'),
    h('p', { class: 'note' }, 'Clavier : 1 à 9 pour choisir, Entrée pour continuer, F fiche, L Livre-monde, C carte, J journal, R réglages, Échap pour fermer.'),
    ...sauvegardes(ctx, rafraichir),
  ];
}

const PANNEAUX = {
  fiche: ['Fiche d\'aventure', fiche], codex: ['Le Livre-monde', codex], carte: ['Carte', carte], journal: ['Journal', journal],
  reglages: ['Réglages', reglagesEl], charger: ['Charger', sauvegardes],
};

export function ouvrirPanneau(nom, ctx) {
  const precedent = voile ? retourFocus : document.activeElement;
  if (voile) { voile.remove(); voile = null; }
  if (!ctx.etat && ['fiche', 'carte', 'journal'].includes(nom)) return;
  retourFocus = precedent;
  const [titre, contenu] = PANNEAUX[nom];
  const rafraichir = () => { const y = voile?.firstChild?.scrollTop || 0; ouvrirPanneau(nom, ctx); if (voile) voile.firstChild.scrollTop = y; };
  const fermer = h('button', { class: 'outil', onclick: fermerPanneau, 'aria-label': 'Fermer' }, '✕');
  const panneau = h('aside', { class: 'panneau', role: 'dialog', 'aria-modal': 'true', 'aria-label': titre },
    h('header', null, h('h2', null, titre), fermer), contenu(ctx, rafraichir));
  voile = h('div', { class: 'voile', onclick: (ev) => { if (ev.target === voile) fermerPanneau(); } }, panneau);
  // Le focus reste dans le panneau tant qu'il est ouvert.
  panneau.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Tab') return;
    const f = [...panneau.querySelectorAll('button, input:not(.vh), select, a[href]')];
    if (!f.length) return;
    if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
  });
  document.body.append(voile);
  fermer.focus();
}
