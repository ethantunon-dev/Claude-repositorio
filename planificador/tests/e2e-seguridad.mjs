// Copia de seguridad (.json) armada por otra persona: no debe ejecutar código ni colar líneas en el .ics.
// Uso: node planificador/tests/e2e-seguridad.mjs   (sirve el repo en http://127.0.0.1:8767)
import { servir, abrir, SALIDA } from '../../tests/comun.mjs';
import { datosIniciales } from '../js/seed.js';
import fs from 'node:fs';
import path from 'node:path';
const srv = await servir(8767);
const BASE = 'http://127.0.0.1:8767/planificador/';
let fallos = 0;
const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FALLA') + ' ' + msg); if (!c) fallos++; };
const img = n => `<img src=x onerror="window.__xss=(window.__xss||[]).concat(${n})">`;

const d = datosIniciales();
const hor = d.materias.find(m => m.id === 'hor');
hor.rubros = [{ id: 'r1', nombre: img(1), peso: img(2), cantidad: 1, items: [] }];
const ev = d.evals.find(e => e.materiaId === 'hor');
Object.assign(ev, {
  avisos: [img(3), 1440, 'x'],
  seq: '1\r\nATTACH:https://malo.example/a',
  notas: 'hola\rATTACH:https://malo.example/b',
});
d.evals.find(e => e.materiaId !== 'hor').id = 'z\r\nURL:https://malo.example/c';
d.evals.push({ ...ev, id: 'sin-fecha', fecha: 'mañana' });
d.clases[0].ini = img(4);
d.ajustes = { ...d.ajustes, notaMin: img(5), avisoClase: img(6), avisosPorTipo: { parcial: [img(7)] }, tema: img(8) };
d.historial = [{ id: 'h1', nombre: img(9), guardado: 1, materias: [{ id: 'q', nombre: img(10), rubros: [{ id: 'r', nombre: img(11), peso: img(12) }] }], clases: [], evals: [] }];
const archivo = path.join(SALIDA, 'copia-maliciosa.json');
fs.writeFileSync(archivo, JSON.stringify(d));

const browser = await abrir();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/Panama', locale: 'es-PA', acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', e => errores.push(e.message));
  page.on('dialog', dlg => { errores.push('diálogo: ' + dlg.message()); dlg.dismiss(); });
  await page.goto(BASE + '?ahora=2026-11-17T22:00');
  await page.waitForSelector('.hero');

  await page.click('#btnAjustes');
  await page.setInputFiles('#fileImport', archivo);
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Copia cargada'));
  ok(true, 'la copia se carga');

  for (const v of ['hoy', 'agenda', 'horario', 'materias']) {
    await page.click(`.tabbar [data-vista=${v}]`); await page.waitForTimeout(60);
  }
  ok((await page.textContent('#v-materias')).includes('<img src=x'), 'el nombre del rubro se muestra como texto');
  await page.click('.tabbar [data-vista=agenda]');
  await page.click(`#v-agenda [data-ev="${ev.id}"]`); await page.waitForTimeout(100);
  ok((await page.textContent('#sheetBody')).includes('1 día'), 'hoja de la evaluación con avisos válidos');
  await page.keyboard.press('Escape');
  await page.click('.tabbar [data-vista=horario]');
  await page.click('[data-accion=semestre]'); await page.waitForTimeout(100);
  await page.keyboard.press('Escape');

  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('cronograma.v1')));
  const e = s.evals.find(x => x.id === ev.id);
  ok(JSON.stringify(e.avisos) === '[1440]', `avisos limpios: ${JSON.stringify(e.avisos)}`);
  ok(e.seq === 1, 'seq numérico');
  ok(!s.evals.some(x => x.id === 'sin-fecha'), 'se descarta la evaluación sin fecha válida');
  ok(s.evals.some(x => x.id === 'zURLhttpsmalo.examplec'), 'id con caracteres raros se limpia');
  ok(s.clases.length === d.clases.length - 1, 'se descarta la clase con hora no válida');
  ok(s.ajustes.notaMin === 71 && s.ajustes.avisoClase === datosIniciales().ajustes.avisoClase && JSON.stringify(s.ajustes.avisosPorTipo) === '{"parcial":[]}' && s.ajustes.tema === 'auto', `ajustes no válidos vuelven a los de siempre: ${JSON.stringify(s.ajustes)}`);
  ok(s.materias.find(m => m.id === 'hor').rubros[0].peso === '', 'peso del rubro no numérico se vacía');

  await page.click('.tabbar [data-vista=hoy]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-accion=ics-todo]')]);
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  const lineas = ics.split('\r\n');
  ok(!lineas.some(l => /^(ATTACH|URL)[:;]/.test(l)), '.ics sin propiedades coladas');
  ok(!/\r(?!\n)|(?<!\r)\n(?!$)/.test(ics.replace(/\r\n/g, '')), '.ics sin saltos de línea sueltos');
  ok(ics.includes('UID:zURLhttpsmalo.examplec@cronograma'), 'UID limpio');

  const xss = await page.evaluate(() => window.__xss || []);
  ok(!xss.length, `no se ejecutó código de la copia ${xss.length ? JSON.stringify(xss) : ''}`);
  ok(!errores.length, 'sin errores ni diálogos' + (errores.length ? ': ' + errores.join(' | ') : ''));
} catch (e) { console.error(e); fallos++; }
await browser.close(); srv.close();
console.log(fallos ? `\n${fallos} prueba(s) fallaron` : '\nTodo bien');
process.exit(fallos ? 1 : 0);
