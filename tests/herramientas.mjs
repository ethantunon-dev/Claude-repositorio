// OCR, PDF buscable, unir, dividir, comprimir, firmar y modo avión. Uso: node tests/herramientas.mjs
// Usa internet la primera vez (descarga pdf-lib, pdf.js y Tesseract de la CDN, como el teléfono).
import fs from 'node:fs';
import { servir, abrir, RAIZ, SALIDA } from './comun.mjs';
const srv = await servir(8126), b = await abrir(), M = RAIZ + 'tests/muestras/';
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const p = await ctx.newPage(); let fallos = 0;
const ok = (n, c, d = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLA'} ${n}${d !== '' ? ' | ' + d : ''}`); };
p.on('pageerror', e => { fallos++; console.log('  [pageerror]', e.message); });
const idle = () => p.waitForFunction(() => document.querySelector('#busy').hidden && !document.querySelector('.busy-dot'), null, { timeout: 120000 });
const elegir = async (sel, f) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click(sel)]); await c.setFiles(f); await p.waitForTimeout(400); await idle(); };
const cerrar = () => p.click('#sheet [data-r=close]');
const hecho = () => p.waitForSelector('#sheet:not([hidden]) [data-r=close]', { timeout: 120000 });
// último documento: páginas, giro y texto leídos de vuelta con pdf.js
const ultimo = f => p.evaluate(async () => {
  const d = (await (await import('./js/db.js')).docs.all()).sort((a, b) => b.created - a.created)[0];
  const L = await import('./js/libs.js'); const lib = await (L.pdfjs || L.loadPdfjs || L.getPdfjs)();
  const data = new Uint8Array(await d.blob.arrayBuffer()), copia = data.slice();
  const doc = await lib.getDocument({ data }).promise, giros = []; let texto = '';
  for (let i = 1; i <= doc.numPages; i++) { const g = await doc.getPage(i); giros.push(g.rotate); texto += (await g.getTextContent()).items.map(x => x.str).join(' ') + ' '; }
  return { name: d.name, size: d.size, pages: doc.numPages, giros, texto, bytes: [...copia] };
}).then(r => { if (f) fs.writeFileSync(f, Buffer.from(r.bytes)); delete r.bytes; return r; });
const palabras = s => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ');
const acierto = t => { const g = palabras(t), v = palabras(fs.readFileSync(M + 'hoja_impresa.txt', 'utf8')); return v.filter(w => g.includes(w)).length / v.length; };
const ocr = async () => { await p.click('.tab[data-view=ocr]'); await p.click('#ocrSources button:first-child'); await p.click('#ocrRun'); await p.waitForFunction(() => /Listo|Error/.test(document.querySelector('#ocrProgress .ptext')?.textContent || ''), null, { timeout: 180000 }); return p.inputValue('#ocrText'); };

await p.goto('http://127.0.0.1:8126/'); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(1500);
await elegir('#scanEmpty [data-act=gallery]', [M + 'hoja_impresa.jpg']);
await p.click('#pageList [data-a=menu]'); await p.click('#sheet [data-m=crop]'); await p.waitForSelector('#cropView:not([hidden])'); await p.click('#cropOk'); await idle();
const a1 = acierto(await ocr()); ok('OCR en español', a1 > .85, Math.round(a1 * 100) + ' % de las palabras');
await p.click('#ocrPdf'); await hecho(); let d = await ultimo(); ok('PDF con texto buscable', /Atterberg/i.test(d.texto) && /plasticidad/i.test(d.texto), d.name); await cerrar();
await p.click('.tab[data-view=scan]'); await elegir('#view-scan .action-bar [data-act=gallery]', ['pizarra_blanca.jpg', 'pizarra_verde.jpg'].map(f => M + f));
await p.click('#pdfBtn'); await hecho(); const tres = SALIDA + '/tres.pdf'; d = await ultimo(tres); ok('PDF de 3 hojas', d.pages === 3, `${(d.size / 1048576).toFixed(2)} MB`); await cerrar();
// comprimir
await p.click('.tab[data-view=pdf]'); await p.click('#pdfTabs [data-sub=comp]'); await elegir('#compPick', [tres]); await p.click('#compLevels [data-level=whatsapp]'); await p.click('#compRun');
await p.waitForSelector('#compResult:not([hidden])', { timeout: 120000 }); const c = await ultimo(); ok('Comprimir', c.pages === 3 && c.size < d.size, (await p.textContent('#compResult .big')).trim());
// unir, girar, quitar, dividir
await p.click('#pdfTabs [data-sub=org]'); await elegir('#orgAdd', [tres, tres]); await p.waitForSelector('#orgPages .pcard'); const n = await p.locator('#orgPages .pcard').count();
await p.click('#orgPages .pcard:nth-child(1) [data-a=rot]'); await p.click('#orgPages .pcard:nth-child(2) [data-a=del]'); await p.click('#orgSave'); await hecho(); d = await ultimo();
ok('Unir dos PDF, girar una hoja y quitar otra', n === 6 && d.pages === 5 && d.giros[0] === 90, `${d.pages} hojas, giro ${d.giros[0]}`); await cerrar();
await p.click('#orgSplit'); await p.fill('#rangesIn', '1, 2-3'); await p.click('#sheet [data-s=ranges]'); await p.waitForSelector('#sheet:not([hidden]) [data-close]'); ok('Dividir por rangos', await p.locator('#sheet [data-i]').count() === 2); await p.click('#sheet [data-close]');
// firmar
await p.click('#pdfTabs [data-sub=sign]'); await p.click('#sigDraw'); const q = await p.locator('#padCanvas').boundingBox();
await p.mouse.move(q.x + 40, q.y + q.height * .6); await p.mouse.down(); for (let i = 0; i <= 40; i++) await p.mouse.move(q.x + 40 + i * 6, q.y + q.height * .6 - Math.sin(i / 4) * 40); await p.mouse.up(); await p.click('#padSave');
await p.waitForSelector('#sigPreview img'); await elegir('#signPick', [tres]); await p.waitForSelector('#signer:not([hidden])'); const w = await p.locator('#signCanvas').boundingBox();
await p.locator('#signCanvas').click({ position: { x: w.width * .6, y: w.height * .85 } }); await p.waitForSelector('.sig-box'); await p.click('#signSave'); await hecho(); d = await ultimo(); ok('Firmar', d.pages === 3 && /firmado/.test(d.name), d.name); await cerrar();
// modo avión
await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(1200); ok('Sin conexión: abre y conserva las hojas', await p.locator('#pageList .pcard').count() === 3);
await p.click('.tab[data-view=scan]'); await p.click('#pdfBtn'); await hecho(); ok('Sin conexión: crear PDF', (await ultimo()).pages === 3); await cerrar();
await p.click('.tab[data-view=hist]'); await p.waitForTimeout(300); ok('Historial con los documentos', await p.locator('.hitem').count() >= 6);
const a2 = acierto(await ocr()); ok('Sin conexión: OCR', a2 > .85, Math.round(a2 * 100) + ' %');
console.log(fallos ? `FALLOS: ${fallos}` : 'TODO BIEN'); await b.close(); srv.close(); process.exit(fallos ? 1 : 0);
