// Escanear: las fotos entran completas, recorte a pedido, nombre, materias y cámara. Uso: node tests/escanear.mjs
import { servir, abrir, RAIZ as R, SALIDA as OUT } from './comun.mjs';
const srv = await servir(8123), URL0 = 'http://127.0.0.1:8123/';
const b = await abrir(['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']);
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, hasTouch: true, permissions: ['camera'], acceptDownloads: true, colorScheme: 'light' });
let fallos = 0; const ok = (n, c, d = '') => { if (!c) fallos++; console.log(`${c ? 'OK   ' : 'FALLA'} ${n}${d !== '' ? ' | ' + d : ''}`); };
const p = await ctx.newPage();
p.on('console', m => { if (m.type() === 'error') console.log('  [error]', m.text().slice(0, 250)); });
p.on('pageerror', e => { fallos++; console.log('  [pageerror]', e.message); });
const M = R + 'tests/muestras/', F = ['pizarra_blanca.jpg', 'pizarra_verde.jpg', 'hoja_impresa.jpg'].map(f => M + f);
const idle = () => p.waitForFunction(() => document.querySelector('#busy').hidden && !document.querySelector('.busy-dot'), null, { timeout: 60000 });
const choose = async (sel, f) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click(sel)]); await c.setFiles(f); await p.waitForTimeout(400); await idle(); };
const pags = () => p.evaluate(async () => (await import('./js/scan.js')).getPages().map(x => ({ id: x.id, c: x.corners.map(k => [+k.x.toFixed(3), +k.y.toFixed(3)]).join(' '), f: x.filter, w: x.w, h: x.h })));
const FULL = '0,0 1,0 1,1 0,1'; const shot = n => p.screenshot({ path: `${OUT}/${n}.png` });
const nombre = () => p.textContent('#cjFile');
// datos como los del usuario: materias viejas de fábrica guardadas + una propia
await p.goto(URL0); await p.waitForTimeout(800);
await p.evaluate(async () => { const { kv } = await import('./js/db.js'); await kv.set('materias', ['General', 'Estática', 'Cálculo', 'Física', 'Resistencia de Materiales', 'Topografía', 'Dibujo', 'Tesis']); await kv.set('materia', 'General'); await kv.del('materiasCrono'); });
await p.reload(); await p.waitForTimeout(800);
const opts = () => p.$$eval('#materiaSel option', o => o.map(x => x.textContent));
ok('Materias del 2.º semestre, sin las del primero, conserva la propia', JSON.stringify(await opts()) === JSON.stringify(['General', 'Tesis', 'Hidráulica', 'Interp. Planos', 'Estructuras II', 'Hormigón I', 'Inst. Eléctricas', 'Geomática', 'Editar materias…']), (await opts()).join(', '));
await shot('e1-inicio');
await choose('#scanEmpty [data-act=gallery]', [F[2]]);
ok('Una foto: no se abre el editor de recorte', await p.isHidden('#cropView')); ok('Una foto: entra completa', (await pags())[0].c === FULL);
await choose('#view-scan .action-bar [data-act=gallery]', F.slice(0, 2));
let g = await pags(); ok('Varias fotos: todas completas', g.length === 3 && g.every(x => x.c === FULL && x.f === 'original'), g.map(x => x.c).join(' / '));
await p.waitForTimeout(400); await shot('e2-hojas');
// recortar a pedido
await p.click('#pageList .pcard:nth-child(1) [data-a=menu]'); await p.waitForTimeout(350); await shot('e3-menu');
await p.click('#sheet [data-m=crop]'); await p.waitForSelector('#cropView:not([hidden])'); await p.waitForTimeout(300); await shot('e4-recorte');
await p.click('#cropCancel'); await idle(); ok('Cancelar el recorte no cambia la hoja', (await pags())[0].c === FULL);
await p.click('#pageList .pcard:nth-child(1) [data-a=menu]'); await p.click('#sheet [data-m=crop]'); await p.waitForSelector('#cropView:not([hidden])'); await p.click('#cropOk'); await idle(); await p.waitForTimeout(300);
g = await pags(); ok('Recortar solo cambia esa hoja', g[0].c !== FULL && g[1].c === FULL, `${g[0].w}x${g[0].h}`);
await p.click('#pageList .pcard:nth-child(1) [data-a=menu]'); await p.click('#sheet [data-m=full]'); await p.waitForTimeout(300); await idle(); ok('Volver a la foto completa', (await pags())[0].c === FULL);
await p.click('#toast button'); await p.waitForTimeout(300); await idle(); ok('Deshacer devuelve el recorte', (await pags())[0].c !== FULL);
// recorte con la hoja girada
await p.click('#pageList .pcard:nth-child(2) [data-a=menu]'); await p.click('#sheet [data-m=rot]'); await p.waitForTimeout(300); await idle();
const antes = (await pags())[1]; await p.click('#pageList .pcard:nth-child(2) [data-a=menu]'); await p.click('#sheet [data-m=crop]'); await p.waitForSelector('#cropView:not([hidden])'); await p.click('#cropOk'); await idle(); await p.waitForTimeout(300);
const desp = (await pags())[1]; ok('Recortar una hoja girada conserva el giro', (antes.w > antes.h) === (desp.w > desp.h) && desp.c !== FULL, `${antes.w}x${antes.h} -> ${desp.w}x${desp.h}`);
// vista de hoja
await p.click('#pageList .pcard:nth-child(3) .thumb'); await p.waitForTimeout(2500); await shot('e5-vista'); await p.click('#pvCrop'); await p.waitForSelector('#cropView:not([hidden])'); await p.click('#cropOk'); await idle(); await p.waitForTimeout(400);
ok('Recortar desde la vista de la hoja', (await pags())[2].c !== FULL && await p.isVisible('#pageView')); await p.click('#pvDone');
// mover, borrar y deshacer
const ids = (await pags()).map(x => x.id); await p.click('#pageList .pcard:nth-child(3) [data-a=menu]'); await p.click('#sheet [data-pos="0"]'); ok('Mover a la posición 1', (await pags())[0].id === ids[2]);
await p.click('#pageList .pcard:nth-child(1) [data-a=menu]'); await p.click('#sheet [data-m=del]'); ok('Eliminar hoja', (await pags()).length === 2); await p.waitForTimeout(200); await shot('e6-toast'); await p.click('#toast button'); ok('Deshacer eliminar', (await pags())[0].id === ids[2]);
// recortar todas
await choose('#view-scan .action-bar [data-act=gallery]', F); await p.click('.action-bar [data-act=more]'); await p.waitForTimeout(350); await shot('e7-mas'); await p.click('#sheet [data-m=crop]'); await p.waitForTimeout(500); await idle();
ok('Recortar todas a pedido', (await pags()).every(x => x.c !== FULL), await p.textContent('#toast'));
// nombre
const auto = await nombre(); await p.click('[data-act=name]'); await p.waitForTimeout(350); await shot('e8-nombre'); await p.fill('#nameIn', 'Parcial 3: Hormigón / repaso.pdf'); await p.click('#nameForm [type=submit]'); await p.waitForTimeout(300);
ok('Nombre editable', await nombre() === 'Parcial 3- Hormigón - repaso.pdf', `${auto} -> ${await nombre()}`);
await p.reload(); await p.waitForTimeout(1200); ok('El nombre y las hojas siguen al volver a abrir', await nombre() === 'Parcial 3- Hormigón - repaso.pdf' && (await pags()).length === 6);
await p.click('#pdfBtn'); await p.waitForSelector('#sheet:not([hidden]) [data-r=share]', { timeout: 60000 }); await p.waitForTimeout(350); await shot('e9-resultado');
const docs = () => p.evaluate(async () => (await import('./js/db.js')).docs.all().then(a => a.map(d => [d.name, d.pages, d.blob.size])));
ok('El PDF se guarda con ese nombre', (await docs())[0][0] === 'Parcial 3- Hormigón - repaso.pdf' && (await docs())[0][1] === 6, JSON.stringify(await docs()));
await p.click('#sheet [data-r=name]'); await p.waitForTimeout(200); await p.fill('#promptIn', 'Otro nombre'); await p.click('#sheet [data-r="1"]'); await p.waitForTimeout(400); ok('Renombrar al terminar', (await docs())[0][0] === 'Otro nombre.pdf' && /Otro nombre/.test(await p.textContent('#sheet h3')));
await p.click('#sheet [data-r=close]');
for (let i = 0; i < 3; i++) { await p.click('#pdfBtn'); await p.waitForSelector('#sheet:not([hidden]) [data-r=share]', { timeout: 60000 }); if (i < 2) await p.click('#sheet [data-r=close]'); }
ok('Nombre repetido: agrega número', (await docs()).map(d => d[0]).includes('Parcial 3- Hormigón - repaso (2).pdf'), (await docs()).map(d => d[0]).join(', '));
await p.click('#sheet [data-r=new]'); await p.waitForTimeout(300); ok('Documento nuevo: vuelve el nombre automático', /^General_\d{4}-\d\d-\d\d_1\.pdf$/.test(await nombre()), await nombre());
// materias
await p.selectOption('#materiaSel', '__editar'); await p.waitForTimeout(350); await p.fill('#materiaInput', 'Inglés técnico'); await p.click('#materiaForm button'); await p.waitForTimeout(150);
await p.locator('#materiaRows input').nth(2).fill('Hidráulica I'); await p.locator('#materiaRows input').nth(2).press('Tab'); await p.waitForTimeout(150); await p.click('#materiaRows [data-quitar="1"]'); await p.waitForTimeout(150); await shot('e10-materias'); await p.click('#sheet [data-listo]');
ok('Agregar, renombrar y quitar materias', (await opts()).includes('Hidráulica I') && (await opts()).includes('Inglés técnico') && !(await opts()).includes('Tesis') && !(await opts()).includes('Hidráulica'), (await opts()).join(', '));
await p.reload(); await p.waitForTimeout(900); ok('Los cambios de materias se quedan', !(await opts()).includes('Hidráulica') && (await opts()).includes('Hidráulica I'));
ok('El nombre usa la materia', /^Inglés-técnico_/.test(await nombre()), await nombre());
await p.evaluate(() => localStorage.setItem('cronograma.v1', JSON.stringify({ version: 1, materias: [{ id: 'a', nombre: 'Hormigón II', corto: 'Hormigón II' }, { id: 'b', nombre: 'Hidrología', corto: '' }] }))); await p.reload(); await p.waitForTimeout(900);
ok('Semestre nuevo en Cronograma: se actualiza la lista', JSON.stringify(await opts()) === JSON.stringify(['General', 'Hidráulica I', 'Inglés técnico', 'Hormigón II', 'Hidrología', 'Editar materias…']), (await opts()).join(', '));
// cámara
await p.click('#scanEmpty [data-act=camera]'); await p.waitForFunction(() => document.querySelector('#camVideo').videoWidth > 0); await p.click('#camShot'); await p.waitForFunction(() => !document.querySelector('#camShot').disabled); await p.waitForTimeout(300); await p.click('#camShot'); await p.waitForTimeout(300); await p.waitForFunction(() => !document.querySelector('#camShot').disabled); await shot('e11-camara');
ok('Cámara: varias fotos seguidas sin recortar', (await pags()).length === 2 && (await pags()).every(x => x.c === FULL) && await p.isVisible('#cameraView')); await p.click('#camDone'); ok('Listo cierra la cámara', await p.isHidden('#cameraView'));
// otras pestañas, oscuro, letra grande, ancho chico
for (const v of ['pdf', 'ocr', 'hist']) { await p.click(`.tab[data-view=${v}]`); await p.waitForTimeout(400); await shot('e12-' + v); }
await p.emulateMedia({ colorScheme: 'dark' }); await p.waitForTimeout(200); await shot('e13-hist-oscuro'); await p.click('.tab[data-view=scan]'); await p.waitForTimeout(300); await shot('e14-hojas-oscuro');
const desborda = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
await p.emulateMedia({ colorScheme: 'light' }); await p.setViewportSize({ width: 360, height: 740 }); await p.addStyleTag({ content: 'html{zoom:1.3}' }); await p.waitForTimeout(300); await shot('e15-letra130'); console.log('desborde a 130%:', await desborda());
const chicos = await p.evaluate(() => [...document.querySelectorAll('button,select,input')].filter(e => e.offsetParent && (e.offsetHeight < 44 || e.offsetWidth < 40)).map(e => (e.id || e.className || e.textContent).slice(0, 30) + ' ' + e.offsetWidth + 'x' + e.offsetHeight)); console.log('botones chicos:', chicos.join('; ') || 'ninguno');
console.log(fallos ? `FALLOS: ${fallos}` : 'TODO BIEN'); await b.close(); srv.close(); process.exit(fallos ? 1 : 0);
