// Offline: prova prima la rete (così vedi subito gli aggiornamenti);
// se non c'è segnale o è troppo lento, usa la copia salvata.
const CACHE = 'palestra-v49';
const TIMEOUT = 2500;

// legge la scheda per salvare in anticipo anche le foto degli esercizi
self.window = self;
try { importScripts('program.js'); } catch { /* scheda non leggibile: solo i file base */ }
const IMGS = [];
(self.PROGRAM?.days || []).forEach(d => d.exercises.forEach(e => {
  if (e.img) IMGS.push(`img/${e.img}-0.jpg`, `img/${e.img}-1.jpg`);
}));
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'program.js', 'diet.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'fonts/InstrumentSans.woff2', 'fonts/JetBrainsMono.woff2', ...new Set(IMGS)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    const slow = new Promise(res => setTimeout(res, TIMEOUT));
    try {
      const r = await Promise.race([net, slow]);
      if (r) return r;
    } catch { /* offline */ }
    const hit = await c.match(e.request, { ignoreSearch: true });
    return hit || net;
  })());
});

// tocco su una notifica dell'acqua: aggiunge l'acqua e apre la sezione Acqua
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const add = e.action === 'w250' ? 250 : e.action === 'w500' ? 500 : 0;
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = cs.find(x => new URL(x.url).origin === location.origin);
    if (c) { c.postMessage({ water: add }); return c.focus(); }
    return self.clients.openWindow(`./?view=water${add ? '&water=' + add : ''}`);
  })());
});
