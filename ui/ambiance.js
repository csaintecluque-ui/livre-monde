// Phase 11 : ambiances sonores. Aucun fichier : le son est fabriqué par le navigateur (Web Audio).
// Coupé par défaut. Une nappe par chapitre : deux notes tenues, un souffle filtré, une lente respiration.

/** Par chapitre : note de base (Hz), intervalle (rapport), souffle (type de filtre, fréquence), respiration (Hz), timbre. */
export const NAPPES = {
  prologue: { note: 110, intervalle: 1.5, filtre: 'lowpass', coupe: 500, souffle: 0.12, respire: 0.07, timbre: 'sine' },
  verdantis: { note: 98, intervalle: 1.5, filtre: 'bandpass', coupe: 1800, souffle: 0.3, respire: 0.11, timbre: 'sine' },
  ferros: { note: 55, intervalle: 1.335, filtre: 'lowpass', coupe: 220, souffle: 0.4, respire: 0.5, timbre: 'triangle' },
  zephyria: { note: 147, intervalle: 1.5, filtre: 'bandpass', coupe: 900, souffle: 0.55, respire: 0.16, timbre: 'sine' },
  marisol: { note: 82, intervalle: 1.26, filtre: 'lowpass', coupe: 420, souffle: 0.6, respire: 0.09, timbre: 'sine' },
  glacialis: { note: 196, intervalle: 1.498, filtre: 'highpass', coupe: 3000, souffle: 0.15, respire: 0.05, timbre: 'sine' },
  communion: { note: 73, intervalle: 1.782, filtre: 'bandpass', coupe: 2600, souffle: 0.35, respire: 0.06, timbre: 'triangle' },
  interludes: { note: 104, intervalle: 1.414, filtre: 'lowpass', coupe: 380, souffle: 0.1, respire: 0.08, timbre: 'sine' },
  interlude2: { note: 92, intervalle: 1.189, filtre: 'lowpass', coupe: 340, souffle: 0.1, respire: 0.06, timbre: 'sine' },
  final: { note: 65, intervalle: 1.5, filtre: 'lowpass', coupe: 700, souffle: 0.25, respire: 0.1, timbre: 'triangle' },
  epilogue: { note: 131, intervalle: 1.25, filtre: 'lowpass', coupe: 600, souffle: 0.08, respire: 0.05, timbre: 'sine' },
};

export const VOLUMES = { douce: 0.035, pleine: 0.08 };
const FONDU = 2.5;

let ctx = null; let sortie = null; let voix = null; let courant = null; let niveau = 'non';

function bruit(ctx) {
  // Deux secondes de bruit, tirées une fois : c'est une texture, pas un hasard du jeu.
  const t = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = t.getChannelData(0);
  let v = 0; for (let i = 0; i < d.length; i++) { v = 0.97 * v + 0.03 * (Math.random() * 2 - 1); d[i] = v * 6; }
  const s = ctx.createBufferSource(); s.buffer = t; s.loop = true; return s;
}

/** Monte une nappe dans un contexte audio (celui de la page, ou un contexte hors ligne pour la mesurer). */
export function construire(ctx, sortie, n) {
  const t = ctx.currentTime; const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + FONDU); g.connect(sortie);
  const sources = [];
  for (const [f, vol] of [[n.note, 0.5], [n.note * n.intervalle, 0.28], [n.note * 2.005, 0.1]]) {
    const o = ctx.createOscillator(); o.type = n.timbre; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = vol; o.connect(og).connect(g); o.start(); sources.push(o);
  }
  const b = bruit(ctx); const filtre = ctx.createBiquadFilter(); filtre.type = n.filtre; filtre.frequency.value = n.coupe; filtre.Q.value = 0.8;
  const bg = ctx.createGain(); bg.gain.value = n.souffle; b.connect(filtre).connect(bg).connect(g); b.start(); sources.push(b);
  // La respiration : le souffle monte et retombe lentement.
  const lfo = ctx.createOscillator(); lfo.frequency.value = n.respire; const lg = ctx.createGain(); lg.gain.value = n.souffle * 0.6; lfo.connect(lg).connect(bg.gain); lfo.start(); sources.push(lfo);
  return { g, sources };
}

function taire(v) {
  if (!v) return; const t = ctx.currentTime;
  v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + FONDU);
  for (const s of v.sources) { try { s.stop(t + FONDU + 0.1); } catch { /* déjà arrêtée */ } }
}

/** Règle l'ambiance : `niveauVoulu` vaut « non », « douce » ou « pleine » ; `chapitre` est l'identifiant du chapitre lu, ou null. */
export function ambiance(niveauVoulu, chapitre) {
  const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
  niveau = VOLUMES[niveauVoulu] ? niveauVoulu : 'non';
  if (niveau === 'non' || !Audio) { if (ctx && voix) { taire(voix); voix = null; courant = null; } return; }
  if (!ctx) {
    ctx = new Audio(); sortie = ctx.createGain(); sortie.connect(ctx.destination);
    // Un navigateur ne laisse sonner qu'après un geste : on reprend au premier, et on se tait quand la page est cachée.
    const reprise = () => { if (ctx.state === 'suspended' && niveau !== 'non' && !document.hidden) ctx.resume().catch(() => {}); };
    document.addEventListener('pointerdown', reprise); document.addEventListener('keydown', reprise);
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend().catch(() => {}); else reprise(); });
  }
  sortie.gain.setTargetAtTime(VOLUMES[niveau], ctx.currentTime, 0.4);
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const n = NAPPES[chapitre] ? chapitre : null;
  if (n === courant) return;
  taire(voix); voix = n ? construire(ctx, sortie, NAPPES[n]) : null; courant = n;
}

/** Pour les essais : ce qui sonne en ce moment. */
export const etatAmbiance = () => ({ niveau, chapitre: courant, contexte: ctx ? ctx.state : 'aucun' });
