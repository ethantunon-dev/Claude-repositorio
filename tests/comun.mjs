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
export const abrir = (args = []) => pw.chromium.launch({ args, executablePath: process.env.NAVEGADOR || (process.platform === 'win32' && fs.existsSync(edge) ? edge : undefined) });
