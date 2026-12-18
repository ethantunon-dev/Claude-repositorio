// Service worker de Escáner Libre: todo desde caché para funcionar sin conexión.
const VERSION = 'v1.3.1';
const SHELL = 'escaner-shell-' + VERSION;
const CDN = 'escaner-cdn-v1'; // URLs con versión fija: inmutables, se conservan entre versiones

const SHELL_FILES = [
  './', './index.html', './manifest.webmanifest', './css/styles.css', './fonts/archivo.woff2',
  './js/app.js', './js/ui.js', './js/db.js', './js/libs.js', './js/edges.js', './js/imaging.js',
  './js/scan.js', './js/ocr.js', './js/pdftools.js', './js/signature.js', './js/history.js',
  './js/pdfjs-worker.mjs', './js/ocr-worker.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
];
// Librerías del núcleo (PDF). Tesseract (OCR) se descarga y guarda la primera vez que se usa.
const CDN_PRECACHE = [
  'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs',
];

// ---------- librerías de la CDN: solo las versiones fijas y con su huella ----------
// Huella SHA-384 de cada archivo de código, sacada del paquete oficial de npm (firma del registro verificada).
// Si la CDN entregara otro contenido, se rechaza y no se guarda. Al cambiar una versión, actualizar esta tabla.
const CDN_BASE = 'https://cdn.jsdelivr.net/npm/';
const PAQUETES = ['pdf-lib@1.17.1/', 'pdfjs-dist@4.10.38/', 'tesseract.js@6.0.1/', 'tesseract.js-core@6.0.0/', '@tesseract.js-data/spa@1.0.0/', '@tesseract.js-data/eng@1.0.0/'];
const HUELLAS = {
  'pdf-lib@1.17.1/dist/pdf-lib.min.js': 'weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI',
  'pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs': 'z/XbAtvhBXJoK+yvYimnFuTCF6/2wTCDSIFD09/HtIfwFtvDKOMdAe5Z3wOChkmW',
  'pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs': 'vbNBYP03jHFPlgtK4qSXtazEmGfmpTWlSsfq9OiU20MroW/Q9TbaEXiM7PpeWg+6',
  'tesseract.js@6.0.1/dist/tesseract.min.js': 'r1ru3tcf6FhnCFR4B7pIFG+BhFF9LlFtz/P1y4pblWn3AGs9y3lBx5SKLNf4+rED',
  'tesseract.js@6.0.1/dist/worker.min.js': 'Xz8ctHtZgH/eWwOqd6igOU/kepnilz4dowW84REE2KL9DtDbxEnd/xxYhzBhNCzd',
  'tesseract.js-core@6.0.0/tesseract-core.js': '2e+c/KVPt2GelTUBuSpK6F8JP6bWub0hSWBAv+bcEzUJQw6d45gESXToYCqKtk7c',
  'tesseract.js-core@6.0.0/tesseract-core.wasm': '2MPq1HzcQkUEMjGi7TtyIFkXkQ1OC28EE9kScknVaEiQfvpjzwy5G5PiqPFYyOPk',
  'tesseract.js-core@6.0.0/tesseract-core.wasm.js': 'xV9pXVwnVsE+5FozJDmF+YUmPNFqU32NVu9THieaWmH/5mECbvL7P2dKDTDv0hRY',
  'tesseract.js-core@6.0.0/tesseract-core-simd.js': 'UoJ6b7NNE4LPM1aJ4UhOzUY5scQ683F2euuQKQl0NmWB6MVZ/0UxPr12R0F2dbGZ',
  'tesseract.js-core@6.0.0/tesseract-core-simd.wasm': '3KUztdriXAMWnnOO86COcQ5Zc5fInO+vnpQux5nZqGa6xgZGOv6povhaewDn1/8G',
  'tesseract.js-core@6.0.0/tesseract-core-simd.wasm.js': 'gZAb4UDTypwF5EiJkLDa2s3Mp8JVif4/nbvQloFOL6UFo8sM4hjCxmc9H6LDxvdC',
  'tesseract.js-core@6.0.0/tesseract-core-lstm.js': 'wv5RwBqYjZS4N6Ndwn73LxkfNmbvnW5kN4rNDc7nIvHlnUDaH8M2koS43ounwWw0',
  'tesseract.js-core@6.0.0/tesseract-core-lstm.wasm': 'y3GePBHO8GeqTHyXL3xW8MMDBpT5rEHAA9aG/K5eweXl4toutCw33Q9JM3psL1V+',
  'tesseract.js-core@6.0.0/tesseract-core-lstm.wasm.js': 'lWCMZAMtmOXuoKarpaWpLArXiQPvYZg+0fqxA+vFgnwbHhJaHuJpK/DrhhbEPgVA',
  'tesseract.js-core@6.0.0/tesseract-core-simd-lstm.js': '7lTIifmblojOJ54vnk1Vn2ldyoiOg1k/wuVKCmhG0y4qjfOCw9VJYftbYTZbSwME',
  'tesseract.js-core@6.0.0/tesseract-core-simd-lstm.wasm': '3l5VXimVefxS6sxXt0odoXBS7bNJI3WdTZAOOo5UqjHSwMvZuy0s2+ZAQ8LPSdbF',
  'tesseract.js-core@6.0.0/tesseract-core-simd-lstm.wasm.js': 'IXa0WOg/XVLE+nXJvEIMHDDzgqsdVFjNLBKIewFWZ5Xn6//0VfHM6vWV9ziK+psu',
};
const rutaCDN = url => url.href.startsWith(CDN_BASE) ? url.pathname.slice('/npm/'.length) : '';
const permitida = ruta => PAQUETES.some(p => ruta.startsWith(p)) && !ruta.includes('..');
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
// true si se puede usar: código con huella correcta, o datos (idiomas, cmaps, fuentes) de un paquete permitido.
async function confiable(res, ruta) {
  if (!res || !res.ok || !permitida(ruta)) return false;
  const esperada = HUELLAS[ruta];
  if (!esperada) return !/\.(m?js|wasm)$/i.test(ruta);
  return b64(await crypto.subtle.digest('SHA-384', await res.clone().arrayBuffer())) === esperada;
}
// Sirve desde la caché (si sigue siendo confiable) o la baja y la guarda; si no es confiable, error de red.
async function desdeCDN(url, cacheName, otraCache) {
  const ruta = rutaCDN(url);
  if (!permitida(ruta)) return Response.error();
  const key = CDN_BASE + ruta;
  const cache = await caches.open(cacheName);
  for (const c of [cache, otraCache && await caches.open(otraCache)]) {
    const hit = c && await c.match(key);
    if (hit && await confiable(hit, ruta)) return hit;
    if (hit) await c.delete(key);
  }
  const res = await fetch(key, { mode: 'cors', credentials: 'omit' });
  if (!await confiable(res, ruta)) return res.ok ? Response.error() : res;
  await cache.put(key, res.clone());
  return res;
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    await shell.addAll(SHELL_FILES.map(u => new Request(u, { cache: 'reload' })));
    const cdn = await caches.open(CDN);
    await Promise.all(CDN_PRECACHE.map(async u => {
      if (await cdn.match(u)) return;
      try { const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (await confiable(r, rutaCDN(new URL(u)))) await cdn.put(u, r); } catch { }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('escaner-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
    for (const c of await self.clients.matchAll()) c.postMessage({ type: 'ready-offline' });
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // Cronograma (./planificador/) es otra app con su propio service worker: no tocar sus páginas.
    if (url.pathname.startsWith(new URL('./planificador/', self.registration.scope).pathname)) return;
    if (req.mode === 'navigate') {
      e.respondWith(caches.match('./index.html', { cacheName: SHELL }).then(r => r || fetch(req)));
      return;
    }
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  // siempre en modo CORS para poder revisar la huella (sirve también a importScripts)
  if (url.hostname === 'cdn.jsdelivr.net') e.respondWith(desdeCDN(url, CDN));
});
