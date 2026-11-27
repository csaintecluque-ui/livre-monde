// Hasard déterministe : une graine par partie et un compteur de tirages, tous deux sauvegardés.
// Recharger une sauvegarde redonne le même tirage.

export function hasard(graine, n) {
  let x = ((graine >>> 0) ^ Math.imul((n + 1) >>> 0, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x / 4294967296;
}

/** Tire un entier de 1 à `faces`. Modifie `e` (un état déjà cloné par l'appelant). */
export function de(e, faces) {
  const v = Math.floor(hasard(e.graine, e.tirages) * faces) + 1;
  e.tirages += 1;
  return v;
}

/** Tire un indice selon des poids. */
export function auPoids(e, poids) {
  const total = poids.reduce((a, b) => a + b, 0);
  if (total <= 0) { e.tirages += 1; return 0; }
  let r = hasard(e.graine, e.tirages) * total;
  e.tirages += 1;
  for (let i = 0; i < poids.length; i++) { r -= poids[i]; if (r < 0) return i; }
  return poids.length - 1;
}

export function nouvelleGraine() {
  return (Math.floor(Math.random() * 4294967296) ^ (Date.now() & 0xffffffff)) >>> 0;
}
