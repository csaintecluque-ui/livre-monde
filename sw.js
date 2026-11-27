// Service worker : cache d'abord, versionné. Une nouvelle version attend que le joueur
// choisisse « Mettre à jour » ; elle ne recharge jamais la page en cours de lecture.
const VERSION = "1.0.0-rc.1-9b59817b";
const COQUILLE = ["./","index.html","manifest.webmanifest","data/systeme.json","icones/apple-touch-180.png","icones/carre.svg","icones/icone-192.png","icones/icone-512.png","icones/icone-masque-512.png","icones/masque.svg","moteur/alea.js","moteur/conditions.js","moteur/confrontations.js","moteur/effets.js","moteur/etat.js","moteur/partie.js","moteur/sauvegarde.js","moteur/temps.js","moteur/tests.js","moteur/texte.js","polices/atkinson-400.woff2","polices/atkinson-400i.woff2","polices/atkinson-700.woff2","polices/cormorant-600.woff2","polices/cormorant-600i.woff2","polices/literata-400.woff2","polices/literata-400i.woff2","polices/literata-700.woff2","styles/livre.css","ui/ambiance.js","ui/app.js","ui/dom.js","ui/marque.js","ui/panneaux.js","ui/vignettes.js"];
const CHAPITRES = ["data/communion.json","data/epilogue.json","data/essai.json","data/ferros.json","data/final.json","data/glacialis.json","data/interlude2.json","data/interludes.json","data/marisol.json","data/prologue.json","data/verdantis.json","data/zephyria.json"];
const CACHE = `alm-${VERSION}`;

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(COQUILLE)));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    for (const nom of await caches.keys()) if (nom.startsWith('alm-') && nom !== CACHE) await caches.delete(nom);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (ev) => {
  if (ev.data === 'mettre-a-jour') self.skipWaiting();
  // Une fois le livre ouvert, on met tous les chapitres en cache pour la lecture hors ligne.
  if (ev.data === 'tout-garder') ev.waitUntil(caches.open(CACHE).then((c) => Promise.all(CHAPITRES.map((u) => c.match(u).then((r) => r || c.add(u).catch(() => null))))));
});

self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== 'GET' || url.origin !== self.location.origin) return;
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const garde = await cache.match(ev.request, { ignoreSearch: true });
    if (garde) return garde;
    try {
      const rep = await fetch(ev.request);
      if (rep.ok) cache.put(ev.request, rep.clone());
      return rep;
    } catch (err) {
      if (ev.request.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
