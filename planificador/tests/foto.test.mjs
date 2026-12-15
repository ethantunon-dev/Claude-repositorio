// Pruebas de lectura desde foto. Las muestras son lo que devolvió Tesseract al leer imágenes fabricadas
// a partir del PDF real de la UTP: una captura limpia y una "foto" con giro, sombra, desenfoque y ruido.
// Ejecutar:  node --test planificador/tests/foto.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizarFotoHorario, parseHorarioUTP, filasDeFotoSemestrales, emparejar } from '../js/importar.js';
import { datosIniciales } from '../js/seed.js';

const D = datosIniciales();
const ocr = n => JSON.parse(fs.readFileSync(new URL(`./muestras/${n}-ocr.json`, import.meta.url)));
const pinta = (c, id, tipo = true) => `${id} ${c.dia} ${c.ini}-${c.fin} ${c.aula} ${c.grupo}${tipo ? ' ' + c.tipo : ''}`;
const leer = (n, tipo) => {
  const r = parseHorarioUTP(normalizarFotoHorario(ocr(n)), { foto: true });
  return r.clases.map(c => pinta(c, emparejar(r.materias.find(m => m.key === c.key).nombre, D.materias)?.id, tipo)).sort();
};
test('horario desde una captura: las 13 clases', () => assert.deepEqual(leer('horario-captura'), D.clases.map(c => pinta(c, c.materiaId)).sort()));
// el (L) de laboratorio se puede perder en una foto mala: se corrige en la revisión
test('horario desde una foto inclinada: día, hora y aula de las 13 clases', () => assert.deepEqual(leer('horario-foto', false), D.clases.map(c => pinta(c, c.materiaId, false)).sort()));
for (const n of ['semestrales-captura', 'semestrales-foto']) test(n + ': los 6 exámenes', () => {
  const r = filasDeFotoSemestrales(ocr(n));
  assert.deepEqual(r.map(f => `${emparejar(f.nombre, D.materias)?.id} ${f.fecha} ${f.ini}-${f.fin} ${f.aula}`), D.evals.filter(e => e.tipo === 'semestral').map(e => `${e.materiaId} ${e.fecha} ${e.ini}-${e.fin} ${e.aula}`));
  assert.deepEqual(r.map(f => f.docente), ['Luis Muñoz', 'Alfredo Herrera', 'Obdulia de Guizado', 'Juan Salado', 'Pacifico Atencio', 'Mehidys Manzane']);
});
test('una foto que no es un horario no inventa nada', () => {
  assert.equal(normalizarFotoHorario([{ str: 'Factura', x: 10, y: 10, w: 40, h: 10 }]), null);
  assert.deepEqual(filasDeFotoSemestrales([{ str: 'hola', x: 1, y: 1, w: 5, h: 5 }]), []);
});
