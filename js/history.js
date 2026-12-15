// Historial (IndexedDB), materias y nombre del documento.
// Nombre: el que escribe el usuario o, si no escribió ninguno, Materia_AAAA-MM-DD_n.pdf.
import { docs, kv } from './db.js';
import { $, $$, esc, fmtBytes, toast, openSheet, closeSheet, confirmSheet, promptSheet, downloadBlob, shareFiles } from './ui.js';

// Lista de fábrica anterior (otro semestre): se quita una sola vez al actualizar.
const MATERIAS_VIEJAS = ['Estática', 'Cálculo', 'Física', 'Resistencia de Materiales', 'Topografía', 'Dibujo'];
// Respaldo si Cronograma no se ha abierto nunca en este teléfono.
const MATERIAS_ACTUALES = ['Hidráulica', 'Interp. Planos', 'Estructuras II', 'Hormigón I', 'Inst. Eléctricas', 'Geomática'];
const EDITAR = '__editar';
let materias = [], materia = 'General', nombreManual = '';

const limpiarMateria = s => String(s || '').replace(/[\\/:*?"<>|_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
const igual = (a, b) => a.toLowerCase() === b.toLowerCase();

// Cronograma vive en el mismo sitio, así que sus materias se pueden leer directo.
function materiasDeCronograma() {
  try {
    const d = JSON.parse(localStorage.getItem('cronograma.v1'));
    const l = [...new Set((d?.materias || []).map(m => limpiarMateria(m.corto || m.nombre)).filter(Boolean))];
    return l.length ? l : null;
  } catch { return null; }
}

// Agrega las materias nuevas de Cronograma y quita las que ya no están allí. Las que el usuario
// agregó a mano se quedan, y una que borró aquí no vuelve a aparecer.
async function sincronizarMaterias() {
  let lista = (await kv.get('materias')) || ['General'];
  const previas = await kv.get('materiasCrono');
  if (!previas) lista = lista.filter(m => !MATERIAS_VIEJAS.includes(m));
  const actuales = materiasDeCronograma() || (previas ? null : MATERIAS_ACTUALES);
  if (actuales) {
    const antes = previas || [];
    lista = lista.filter(m => !antes.includes(m) || actuales.includes(m));
    for (const m of actuales) if (!antes.includes(m) && !lista.some(x => igual(x, m))) lista.push(m);
    await kv.set('materiasCrono', actuales);
  }
  if (!lista.length) lista = ['General'];
  materias = lista;
  await kv.set('materias', materias);
}

export async function initHistory() {
  await sincronizarMaterias();
  materia = await kv.get('materia');
  if (!materias.includes(materia)) { materia = materias[0]; await kv.set('materia', materia); }
  nombreManual = (await kv.get('nombreManual')) || '';
  renderMaterias();
  $('#materiaSel').addEventListener('change', e => {
    if (e.target.value === EDITAR) { renderMaterias(); materiasSheet(); } else setMateria(e.target.value);
  });
  $('#materiasBtn').addEventListener('click', materiasSheet);
  $('#histSearch').addEventListener('input', filtrarHistorial);
  $('#histList').addEventListener('click', onListClick);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return;
    const antes = materias.join('|');
    await sincronizarMaterias();
    if (materias.join('|') === antes) return;
    if (!materias.includes(materia)) await setMateria(materias[0]); else renderMaterias();
  });
  await renderHistory();
}

async function setMateria(m) {
  materia = m; await kv.set('materia', m); renderMaterias();
  window.dispatchEvent(new Event('docs-changed'));
}
export const getMateria = () => materia;

function renderMaterias() {
  $('#materiaSel').innerHTML = materias.map(m => `<option value="${esc(m)}" ${m === materia ? 'selected' : ''}>${esc(m)}</option>`).join('')
    + `<option value="${EDITAR}">Editar materias…</option>`;
}

// Hoja para agregar, renombrar y quitar materias
function materiasSheet() {
  const filas = () => materias.map((m, i) => `<li class="mrow"><input type="text" data-i="${i}" value="${esc(m)}" maxlength="40" aria-label="Nombre de la materia ${esc(m)}">
    <button type="button" class="icon-btn" data-quitar="${i}" aria-label="Quitar ${esc(m)}"><svg><use href="#i-x"/></svg></button></li>`).join('');
  const b = openSheet(`<h3>Materias</h3>
    <p class="small muted">Las de tu semestre vienen de Cronograma. Toca un nombre para cambiarlo.</p>
    <ul class="mlist" id="materiaRows">${filas()}</ul>
    <form id="materiaForm" class="mrow"><input id="materiaInput" type="text" placeholder="Nueva materia" maxlength="40" autocomplete="off" aria-label="Nueva materia">
      <button class="btn" type="submit">Agregar</button></form>
    <div class="stack"><button type="button" class="btn primary" data-listo>Listo</button></div>`);
  const pintar = () => { $('#materiaRows', b).innerHTML = filas(); };
  const guardar = async activa => { await kv.set('materias', materias); await setMateria(activa); pintar(); };
  $('#materiaForm', b).addEventListener('submit', async e => {
    e.preventDefault();
    const v = limpiarMateria($('#materiaInput', b).value);
    if (!v) return;
    const ya = materias.find(m => igual(m, v));
    if (!ya) materias.push(v);
    $('#materiaInput', b).value = '';
    await guardar(ya || v);
  });
  b.addEventListener('change', async e => {
    const i = e.target.dataset.i; if (i === undefined) return;
    const antes = materias[+i], v = limpiarMateria(e.target.value);
    if (!v || v === antes) return pintar();
    if (materias.some((m, k) => k !== +i && igual(m, v))) { toast('Ya hay una materia con ese nombre'); return pintar(); }
    materias[+i] = v;
    await guardar(materia === antes ? v : materia);
  });
  b.addEventListener('click', async e => {
    if (e.target.closest('[data-listo]')) return closeSheet();
    const q = e.target.closest('[data-quitar]'); if (!q) return;
    if (materias.length <= 1) return toast('Debe quedar al menos una materia');
    const [fuera] = materias.splice(+q.dataset.quitar, 1);
    await guardar(materia === fuera ? materias[0] : materia);
  });
}

function today() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const fileSafe = s => s.trim().replace(/\./g, '').replace(/\s+/g, '-').replace(/[\\/:*?"<>|]+/g, '');

// Siguiente nombre libre: Materia_AAAA-MM-DD_n.ext
export async function nextName(ext = 'pdf', m = materia) {
  const base = `${fileSafe(m)}_${today()}_`;
  const all = await docs.all();
  let n = 0;
  const re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)');
  for (const d of all) { const r = re.exec(d.name); if (r) n = Math.max(n, +r[1]); }
  // también cuenta los ya usados en esta sesión (JPG no se guardan en historial)
  n = Math.max(n, usedJpg[base] || 0);
  return `${base}${n + 1}.${ext}`;
}

// ---------- nombre escrito por el usuario ----------
export const limpiarNombre = v => String(v || '').replace(/\.(pdf|jpe?g)$/i, '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-')
  .replace(/\s+/g, ' ').trim().replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80);
export const getNombreManual = () => nombreManual;
export async function setNombreManual(v) {
  nombreManual = limpiarNombre(v);
  await kv.set('nombreManual', nombreManual);
  window.dispatchEvent(new Event('docs-changed'));
}
// Si ya existe un documento con ese nombre agrega (2), (3)…
async function nombreLibre(base, salvoId = null) {
  const usados = new Set((await docs.all()).filter(d => d.id !== salvoId).map(d => d.name.toLowerCase()));
  let n = base, k = 2;
  while (usados.has(`${n}.pdf`.toLowerCase())) n = `${base} (${k++})`;
  return `${n}.pdf`;
}
// Nombre con el que se guardará el próximo documento
export const nombreActual = () => nombreManual ? nombreLibre(nombreManual) : nextName('pdf');

// Cambia el nombre de un documento ya guardado. Devuelve true si cambió.
export async function renombrarDoc(d) {
  const n = limpiarNombre(await promptSheet('Nombre del documento', d.name.replace(/\.pdf$/i, '')));
  if (!n) return false;
  d.name = await nombreLibre(n, d.id);
  await docs.put(d); await renderHistory();
  return true;
}

const usedJpg = {};
export function markUsed(name) {
  const r = /^(.*_)(\d+)\.\w+$/.exec(name); if (r) usedJpg[r[1]] = Math.max(usedJpg[r[1]] || 0, +r[2]);
}

// Guarda un PDF en el historial y devuelve el registro
export async function saveDoc(blob, { name, pages = 0, thumb = '' } = {}) {
  name = name || await nextName('pdf');
  const rec = { name, materia, created: Date.now(), size: blob.size, pages, thumb, blob };
  rec.id = await docs.add(rec);
  // mantener historial razonable: conservar los 60 más recientes
  const all = await docs.all();
  if (all.length > 60) {
    all.sort((a, b) => a.created - b.created);
    for (const d of all.slice(0, all.length - 60)) await docs.del(d.id);
  }
  renderHistory();
  return rec;
}

export async function renderHistory() {
  window.dispatchEvent(new Event('docs-changed'));
  const all = (await docs.all()).sort((a, b) => b.created - a.created);
  $('#histList').innerHTML = all.map(d => `
    <div class="hitem" data-id="${d.id}" data-q="${esc(d.name + ' ' + (d.materia || ''))}">
      ${d.thumb ? `<img src="${d.thumb}" alt="">` : `<div class="ph"><svg><use href="#i-pdf"/></svg></div>`}
      <button class="hmain" data-a="more"><div class="name">${esc(d.name)}</div>
        <div class="meta">${new Date(d.created).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}<br>${d.pages ? d.pages + (d.pages === 1 ? ' hoja, ' : ' hojas, ') : ''}${fmtBytes(d.size)}</div></button>
      <button class="icon-btn" data-a="share" aria-label="Compartir ${esc(d.name)}"><svg><use href="#i-share"/></svg></button>
      <button class="icon-btn" data-a="more" aria-label="Opciones de ${esc(d.name)}"><svg><use href="#i-more"/></svg></button>
    </div>`).join('');
  $('#histSearchBox').hidden = all.length < 4;
  filtrarHistorial();
  try {
    const est = await navigator.storage?.estimate?.();
    if (est) $('#storageInfo').textContent = `${all.length} ${all.length === 1 ? 'documento' : 'documentos'}, ${fmtBytes(est.usage || 0)} usados en este teléfono`;
  } catch { }
}

const plano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function filtrarHistorial() {
  const q = $('#histSearchBox').hidden ? '' : plano($('#histSearch').value.trim());
  let n = 0;
  const items = $$('#histList .hitem');
  for (const it of items) { const ok = !q || plano(it.dataset.q).includes(q); it.hidden = !ok; if (ok) n++; }
  $('#histNone').hidden = !items.length || n > 0;
}

export function fileOf(d) { return new File([d.blob], d.name, { type: d.blob.type || 'application/pdf' }); }

async function onListClick(e) {
  const btn = e.target.closest('[data-a]'); if (!btn) return;
  const id = +btn.closest('.hitem').dataset.id;
  const d = await docs.get(id); if (!d) return;
  const a = btn.dataset.a;
  if (a === 'share') shareFiles([fileOf(d)], d.name);
  else if (a === 'dl') downloadBlob(d.blob, d.name);
  else if (a === 'more') moreMenu(d);
}

function moreMenu(d) {
  const b = openSheet(`<h3>${esc(d.name)}</h3><div class="stack">
    <button class="btn" data-m="dl"><svg><use href="#i-dl"/></svg>Descargar</button>
    <button class="btn" data-m="open"><svg><use href="#i-pdf"/></svg>Abrir / ver</button>
    <button class="btn" data-m="rename"><svg><use href="#i-pen"/></svg>Renombrar</button>
    <button class="btn" data-m="org"><svg><use href="#i-crop"/></svg>Organizar (unir, dividir, rotar)</button>
    <button class="btn" data-m="comp"><svg><use href="#i-dl"/></svg>Comprimir</button>
    <button class="btn" data-m="sign"><svg><use href="#i-pen"/></svg>Firmar</button>
    <button class="btn danger" data-m="del"><svg><use href="#i-del"/></svg>Eliminar</button>
  </div>`);
  b.addEventListener('click', async e => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
    closeSheet();
    if (m === 'dl') downloadBlob(d.blob, d.name);
    else if (m === 'open') {
      const url = URL.createObjectURL(d.blob);
      const w = window.open(url, '_blank');
      if (!w) downloadBlob(d.blob, d.name);
      setTimeout(() => URL.revokeObjectURL(url), 120000);
    } else if (m === 'rename') {
      await renombrarDoc(d);
    } else if (m === 'del') {
      if (await confirmSheet(`¿Eliminar ${d.name}?`, 'Eliminar', true)) { await docs.del(d.id); renderHistory(); toast('Eliminado'); }
    } else {
      window.dispatchEvent(new CustomEvent('open-pdf', { detail: { tool: m, file: fileOf(d) } }));
    }
  });
}
