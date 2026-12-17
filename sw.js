/* DatenSchutzSchild – Offline-Speicher (Service Worker).
   Alle Programmteile einer Version liegen gemeinsam in EINEM Speicher – nie alte und neue Teile gemischt.
   Neue Version = neuer Name unten. Speichert nur eigene Dateien, nie deine Dokumente. */
const VERSION = 'dss-2.3-01';
const DATEIEN = [
  './', 'index.html', 'app.css', 'app.js', 'kern.js', 'bild.js', 'regeln.js', 'lese-worker.js',
  'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'lib/pdf-lib.min.js', 'lib/ort/ort.wasm-core.min.js', 'lib/ort/ort-wasm-simd.wasm',
  'lib/pdfjs/pdf.min.mjs', 'lib/pdfjs/pdf.worker.min.mjs',
  'lib/pdfjs/wasm/jbig2.wasm', 'lib/pdfjs/wasm/openjpeg.wasm', 'lib/pdfjs/wasm/qcms_bg.wasm',
  'lib/pdfjs/wasm/jbig2_nowasm_fallback.js', 'lib/pdfjs/wasm/openjpeg_nowasm_fallback.js',
  'lib/pdfjs/standard_fonts/FoxitDingbats.pfb', 'lib/pdfjs/standard_fonts/FoxitFixed.pfb', 'lib/pdfjs/standard_fonts/FoxitFixedBold.pfb',
  'lib/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb', 'lib/pdfjs/standard_fonts/FoxitFixedItalic.pfb', 'lib/pdfjs/standard_fonts/FoxitSerif.pfb',
  'lib/pdfjs/standard_fonts/FoxitSerifBold.pfb', 'lib/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb', 'lib/pdfjs/standard_fonts/FoxitSerifItalic.pfb',
  'lib/pdfjs/standard_fonts/FoxitSymbol.pfb', 'lib/pdfjs/standard_fonts/LiberationSans-Bold.ttf', 'lib/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf',
  'lib/pdfjs/standard_fonts/LiberationSans-Italic.ttf', 'lib/pdfjs/standard_fonts/LiberationSans-Regular.ttf',
  'modelle/lesen/det.onnx', 'modelle/lesen/rec.onnx', 'modelle/lesen/dict.txt'
];
// Diese Ordner werden bei Bedarf nachgeladen und dann ebenfalls gespeichert
const NACHLADEN = /\/lib\/pdfjs\/(cmaps|standard_fonts|wasm)\//;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(DATEIEN.map(u => new Request(u, { cache: 'reload' })))).then(() => caches.keys())
    .then(k => { if (k.some(x => x.startsWith('dss-1.'))) return self.skipWaiting(); }));   // Version 1 kennt das Warten noch nicht
});
// Neue Version wartet, bis die App sagt: gerade ist nichts offen. So mischen sich nie alte und neue Teile.
self.addEventListener('message', e => { if (e.data === 'uebernehmen') self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  if (/\/(selbsttest\.html|selbsttest\.js|test\/)/.test(u.pathname)) return;   // Testdateien nie speichern
  if (r.mode === 'navigate') {
    e.respondWith(caches.open(VERSION).then(c => c.match('index.html')).then(hit => hit || fetch(r)));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(r); if (hit) return hit;
    const res = await fetch(r);
    if (res.ok && NACHLADEN.test(u.pathname)) c.put(r, res.clone());
    return res;
  }));
});
