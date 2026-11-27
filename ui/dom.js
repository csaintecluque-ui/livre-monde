// Petits outils de DOM. Aucun innerHTML avec du texte de jeu.
export function h(balise, attrs, ...enfants) {
  const el = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v; // réservé aux SVG de brand/
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const e of enfants.flat(Infinity)) if (e !== null && e !== undefined && e !== false) el.append(e.nodeType ? e : document.createTextNode(String(e)));
  return el;
}
export function vider(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

/** Un paragraphe de récit : *italique* devient <em>. */
export function paragraphe(texte) {
  const p = h('p');
  texte.split('*').forEach((bout, i) => { if (bout) p.append(i % 2 ? h('em', null, bout) : bout); });
  return p;
}

export const pct = (x) => `${(Math.round(x * 10) / 10).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;

/** Les trois pourcentages d'un test : jamais la couleur seule, toujours le mot. */
export function chancesEl(c) {
  return h('span', { class: 'chances' },
    h('span', { class: 'f' }, `Réussite franche ${pct(c.franche)}`),
    h('span', { class: 'c' }, `Avec un coût ${pct(c.cout)}`),
    h('span', { class: 'r' }, `Revers ${pct(c.revers)}`));
}

// Pictogrammes des cristaux : la couleur ne porte jamais seule l'information.
const TRACES = {
  feuille: 'M12 21C6 17 4 11 12 3c8 8 6 14 0 18Zm0-2V8',
  flamme: 'M12 22c-5 0-7-4-5-8 1-2 3-3 3-7 4 2 8 6 7 11-.5 2.5-2.5 4-5 4Z',
  volute: 'M4 9h9a3 3 0 1 0-3-3M4 14h13a3 3 0 1 1-3 3M4 19h5',
  vague: 'M2 9c3-4 5-4 8 0s5 4 8 0 3-2 4-1M2 16c3-4 5-4 8 0s5 4 8 0 3-2 4-1',
  flocon: 'M12 2v20M3.5 7l17 10M20.5 7l-17 10',
  dune: 'M2 18c4-9 8-9 11-3 2-4 5-5 9-1M2 21h20',
  etoile: 'M12 2l2.6 6.9L22 10l-5.5 4.6L18.2 22 12 17.8 5.8 22l1.7-7.4L2 10l7.4-1.1Z',
};
export function picto(nom) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'picto'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', TRACES[nom] || TRACES.etoile); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.8'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  svg.append(p); return svg;
}

export function duree(ms) {
  const m = Math.round(ms / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
