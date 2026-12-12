const C = 'bancada-v37';
const FILES = ['./', './index.html', './style.css', './core.js', './excel.js', './app.js', './tour.js', './dados/tac/2026-2027.json', './dados/modelo/modelo_atleta.zip', './manifest.json', './icon.svg', './lib/jszip.min.js', './lib/pdf.min.js', './lib/pdf.worker.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => Promise.all(FILES.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
// rede primeiro (apanha sempre a versão nova), cache como reserva offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
