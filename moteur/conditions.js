// Mini-langage des conditions : comparaisons, `et`, `ou`, `non`, parenthèses. Jamais de eval.
// Exemples : `cristal == vert`, `page.verdantis.verite >= 2 et non objet.corde_boussole`.

const cache = new Map();

function jetons(src) {
  const out = [];
  const re = /\s*(?:(==|!=|>=|<=|>|<|\(|\))|(-?\d+)|"([^"]*)"|([A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ0-9_.\-]*))/y;
  let i = 0;
  while (i < src.length) {
    if (/^\s*$/.test(src.slice(i))) break;
    re.lastIndex = i;
    const m = re.exec(src);
    if (!m) throw new Error(`condition illisible près de « ${src.slice(i, i + 12)} » dans « ${src} »`);
    if (m[1]) out.push({ t: 'op', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'nb', v: Number(m[2]) });
    else if (m[3] !== undefined) out.push({ t: 'txt', v: m[3] });
    else out.push({ t: 'mot', v: m[4] });
    i = re.lastIndex;
  }
  return out;
}

export function analyser(src) {
  if (cache.has(src)) return cache.get(src);
  const js = jetons(src);
  let p = 0;
  const vu = () => js[p];
  const est = (t, v) => vu() && vu().t === t && (v === undefined || vu().v === v);
  function ou() {
    let a = et();
    while (est('mot', 'ou')) { p++; a = { op: 'ou', a, b: et() }; }
    return a;
  }
  function et() {
    let a = non();
    while (est('mot', 'et')) { p++; a = { op: 'et', a, b: non() }; }
    return a;
  }
  function non() {
    if (est('mot', 'non')) { p++; return { op: 'non', a: non() }; }
    return cmp();
  }
  function cmp() {
    if (est('op', '(')) {
      p++; const a = ou();
      if (!est('op', ')')) throw new Error(`parenthèse non fermée dans « ${src} »`);
      p++; return a;
    }
    const g = vu();
    if (!g || g.t !== 'mot') throw new Error(`variable attendue dans « ${src} »`);
    p++;
    const o = vu();
    if (o && o.t === 'op' && o.v !== '(' && o.v !== ')') {
      p++;
      const d = vu();
      if (!d || d.t === 'op') throw new Error(`valeur attendue après ${o.v} dans « ${src} »`);
      p++;
      let val = d.v;
      if (d.t === 'mot' && d.v === 'vrai') val = true;
      if (d.t === 'mot' && d.v === 'faux') val = false;
      return { op: 'cmp', cmp: o.v, g: g.v, d: val };
    }
    return { op: 'var', nom: g.v };
  }
  const arbre = ou();
  if (p < js.length) throw new Error(`fin inattendue (« ${js[p].v} ») dans « ${src} »`);
  cache.set(src, arbre);
  return arbre;
}

function vrai(v) { return !(v === undefined || v === null || v === false || v === 0 || v === '' || v === 'aucun'); }

function comparer(op, g, d) {
  if (typeof d === 'number') {
    const n = typeof g === 'number' ? g : (g === true ? 1 : Number(g) || 0);
    switch (op) {
      case '==': return n === d; case '!=': return n !== d;
      case '>=': return n >= d; case '<=': return n <= d;
      case '>': return n > d; case '<': return n < d;
    }
  }
  if (typeof d === 'boolean') {
    const b = vrai(g);
    return op === '==' ? b === d : op === '!=' ? b !== d : false;
  }
  const s = g === undefined || g === null ? '' : String(g);
  if (op === '==') return s === d;
  if (op === '!=') return s !== d;
  return false;
}

/** Évalue une condition. `lire(nom)` rend la valeur d'une variable. */
export function evaluer(src, lire) {
  if (!src) return true;
  const ev = (n) => {
    switch (n.op) {
      case 'ou': return ev(n.a) || ev(n.b);
      case 'et': return ev(n.a) && ev(n.b);
      case 'non': return !ev(n.a);
      case 'var': return vrai(lire(n.nom));
      case 'cmp': return comparer(n.cmp, lire(n.g), n.d);
    }
    return false;
  };
  return ev(analyser(src));
}

/** Liste les variables lues par une condition (pour le validateur). */
export function variablesDe(src) {
  const out = [];
  const voir = (n) => {
    if (n.op === 'var') out.push({ nom: n.nom });
    else if (n.op === 'cmp') out.push({ nom: n.g, cmp: n.cmp, valeur: n.d });
    else { voir(n.a); if (n.b) voir(n.b); }
  };
  voir(analyser(src));
  return out;
}

/** Si la condition est une comparaison simple, la rend ; sinon null. */
export function simple(src) {
  const a = analyser(src);
  if (a.op === 'cmp') return { nom: a.g, cmp: a.cmp, valeur: a.d };
  if (a.op === 'var') return { nom: a.nom, cmp: 'vrai', valeur: true };
  if (a.op === 'non' && a.a.op === 'var') return { nom: a.a.nom, cmp: 'faux', valeur: false };
  return null;
}
