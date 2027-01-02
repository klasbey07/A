/* offline play: keep a copy of every game file. Change VERSION with each update. */
const VERSION = 'sv-40', FILES = ['./', 'airport.bin', 'audio.js', 'b747.bin', 'car.bin', 'cessna.bin', 'city.bin', 'config.js', 'f104.bin', 'flight.js', 'gfx.js', 'gt2000.bin', 'gto.bin', 'icon-192.png', 'icon-512.png', 'index.html', 'jet.bin', 'main.js', 'manifest.json', 'mustang.bin', 'net.js', 'sim.js', 'supra.bin', 'towns.bin', 'world.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), font = url.hostname.startsWith('fonts.');
  if (e.request.method !== 'GET' || (url.origin !== location.origin && !font)) return;
  const keep = res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); } return res; };
  const saved = () => caches.match(e.request, { ignoreSearch: !font });
  /* big models and fonts: saved copy first. Code: network first, so updates arrive at once */
  e.respondWith(font || url.pathname.endsWith('.bin') ? saved().then(r => r || fetch(e.request).then(keep)) : fetch(e.request).then(keep).catch(saved));
});
