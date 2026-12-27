/* Fait marcher le site sans connexion. Page et scripts : le réseau d'abord, la copie gardée sinon.
   Moteurs lourds : la copie gardée d'abord. Le modèle d'écoute est gardé à part par reco/worker.js. */
const CACHE = 'souffleur-4';
const PAGE = ['./', 'style.css', 'texte.js', 'photo.js', 'app.js', 'manifest.webmanifest', 'icones/192.png', 'reco/worker.js', 'reco/sherpa-asr.js', 'reco/sherpa-wasm.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(PAGE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(n => n.startsWith('souffleur-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || /\.(bin|wasm)$/.test(u.pathname) || u.pathname.endsWith('tokens.txt')) return;
  const garder = r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, k))); } return r; };
  if (/\/(photo|son)\//.test(u.pathname)) e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(garder)));
  else e.respondWith(fetch(e.request).then(garder).catch(async () => await caches.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
