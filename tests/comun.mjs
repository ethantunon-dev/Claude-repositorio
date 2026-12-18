// Base de las pruebas en navegador: sirve el repo y abre Chromium (o Edge en Windows).
// Necesita playwright o playwright-core instalado (npm install en tests/). NAVEGADOR=<ruta> usa otro ejecutable.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch { pw = req('playwright-core'); }
export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
export const SALIDA = process.env.OUT || path.join(os.tmpdir(), 'apps-pruebas'); fs.mkdirSync(SALIDA, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
export const servir = puerto => new Promise(ok => { const s = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(RAIZ, p); if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(puerto, '127.0.0.1', () => ok(s)); });
const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
// Cada contexto vigila la Content-Security-Policy: si la app intenta algo que la CSP bloquea, la prueba falla.
// CDN_LOCAL=carpeta (opcional, sin internet): sirve cdn.jsdelivr.net/npm/... desde esa carpeta, con la misma
// estructura (p. ej. carpeta/pdf-lib@1.17.1/dist/pdf-lib.min.js), sacada de los paquetes oficiales de npm.
export const violacionesCSP = [];
process.on('exit', () => {
  if (!violacionesCSP.length) return;
  console.log('FALLA la CSP bloqueó algo:\n  ' + [...new Set(violacionesCSP)].join('\n  '));
  process.exitCode = 1;
});
const TIPO_CDN = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };
async function vigilar(ctx) {
  ctx.on('page', p => p.on('console', m => { if (/Content Security Policy/i.test(m.text())) violacionesCSP.push(m.text()); }));
  const dir = process.env.CDN_LOCAL;
  if (dir) await ctx.route('https://cdn.jsdelivr.net/npm/**', route => {
    const f = path.join(dir, decodeURIComponent(new URL(route.request().url()).pathname.slice('/npm/'.length)));
    if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
    route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': TIPO_CDN[path.extname(f)] || 'application/octet-stream', 'access-control-allow-origin': '*' } });
  });
}
export async function abrir(args = []) {
  const b = await pw.chromium.launch({ args, executablePath: process.env.NAVEGADOR || (process.platform === 'win32' && fs.existsSync(edge) ? edge : undefined) });
  const nuevo = b.newContext.bind(b);
  b.newContext = async (opts) => { const ctx = await nuevo(opts); await vigilar(ctx); return ctx; };
  return b;
}
