// Pestaña Escanear: cámara/galería → hojas → (recortar, filtro, girar si el usuario lo pide) → PDF/JPG.
// La foto entra completa: nunca se recorta sola.
import { $, $$, esc, toast, busy, busyText, withBusy, openSheet, closeSheet, confirmSheet, downloadBlob, shareFiles, canShareFiles, fmtBytes, pickFiles } from './ui.js';
import { kv } from './db.js';
import { detectQuad, fullQuad } from './edges.js';
import { fileToCanvas, makeCanvas, canvasToBlob, renderPage, FILTERS, nextFrame, MAX_SRC, warp, applyFilter, rotateCanvas } from './imaging.js';
import { getPDFLib } from './libs.js';
import { saveDoc, nextName, markUsed, getMateria, nombreActual, getNombreManual, setNombreManual, renombrarDoc } from './history.js';

let pages = []; // {id, src:Blob, corners, filter, rotation, out:Blob, w, h, thumb}
let pending = new Map();
const uid = () => Math.random().toString(36).slice(2, 10);

export const getPages = () => pages;

export async function initScan() {
  try {
    const saved = await kv.get('scanPages');
    if (Array.isArray(saved)) pages = saved.filter(p => p && p.src && p.out);
  } catch { }
  renderPages();
  document.addEventListener('click', e => {
    const b = e.target.closest('#view-scan [data-act]'); if (!b) return;
    const a = b.dataset.act;
    if (a === 'camera') openCamera();
    else if (a === 'gallery') fromGallery();
    else if (a === 'sysCamera') fromSystemCamera();
    else if (a === 'exportPdf') exportPdf();
    else if (a === 'exportJpg') exportJpg();
    else if (a === 'name') nombreSheet();
    else if (a === 'more') masSheet();
  });
  $('#pageList').addEventListener('click', onPageListClick);
  window.addEventListener('docs-changed', updateCajetin);
  initCrop();
  initPageView();
  initCamera();
}

let saveT;
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => kv.set('scanPages', pages.map(p => ({ ...p }))).catch(e => console.warn('No se pudo guardar la sesión', e)), 300);
  window.dispatchEvent(new Event('pages-changed'));
}

function renderPages() {
  const has = pages.length > 0;
  $('#scanEmpty').hidden = has;
  $('#scanBar').hidden = !has;
  $('#scanHint').hidden = !has;
  $('#pageList').innerHTML = pages.map((p, i) => `
    <div class="pcard hoja" data-id="${p.id}">
      <button class="thumb" data-a="view" aria-label="Abrir hoja ${i + 1}">
        ${p.thumb ? `<img src="${p.thumb}" alt="">` : ''}
        ${pending.has(p.id) ? '<span class="busy-dot"><span class="spinner chico"></span></span>' : ''}
      </button>
      <div class="pie">
        <button class="pie-t" data-a="view" tabindex="-1"><b>Hoja ${i + 1}</b><span>${esc(detalleHoja(p))}</span></button>
        <button class="icon-btn" data-a="menu" aria-label="Opciones de la hoja ${i + 1}"><svg><use href="#i-more"/></svg></button>
      </div>
    </div>`).join('');
  $('#pdfBtn span').textContent = pages.length > 1 ? `PDF (${pages.length})` : 'PDF';
  updateCajetin();
}

const esCompleta = c => c.every((p, i) => Math.abs(p.x - [0, 1, 1, 0][i]) < 1e-3 && Math.abs(p.y - [0, 0, 1, 1][i]) < 1e-3);
const detalleHoja = p => [esCompleta(p.corners) ? 'Foto completa' : 'Recortada', p.filter !== 'original' ? FILTERS[p.filter] : ''].filter(Boolean).join(', ');

export async function updateCajetin() {
  $('#cjHojas').textContent = pages.length === 1 ? '1 hoja' : `${pages.length} hojas`;
  try { $('#cjFile').textContent = await nombreActual(); } catch { }
}

// Cambiar el nombre antes de guardar
async function nombreSheet() {
  const auto = (await nextName('pdf')).replace(/\.pdf$/, ''), m = getMateria();
  const ideas = ['Apuntes', 'Parcial', 'Taller', 'Laboratorio', 'Tarea'].map(t => m === 'General' ? t : `${m} - ${t}`);
  const b = openSheet(`<h3>Nombre del documento</h3>
    <form id="nameForm">
      <input type="text" id="nameIn" maxlength="80" autocomplete="off" enterkeyhint="done" value="${esc(getNombreManual() || auto)}" aria-label="Nombre del documento">
      <div class="chips">${ideas.map(t => `<button type="button" class="chip" data-idea="${esc(t)}">${esc(t)}</button>`).join('')}</div>
      <div class="stack"><button type="submit" class="btn primary">Usar este nombre</button>
        <button type="button" class="btn" data-auto>Usar el automático</button></div>
    </form>`);
  const inp = $('#nameIn', b);
  setTimeout(() => { inp.focus(); inp.select(); }, 60);
  b.addEventListener('click', e => {
    const idea = e.target.closest('[data-idea]');
    if (idea) { inp.value = idea.dataset.idea; inp.focus(); }
    else if (e.target.closest('[data-auto]')) { setNombreManual(''); closeSheet(); }
  });
  $('#nameForm', b).addEventListener('submit', e => {
    e.preventDefault();
    const v = inp.value.trim();
    setNombreManual(v === auto ? '' : v); closeSheet();
  });
}

function masSheet() {
  const sinRecortar = pages.filter(p => esCompleta(p.corners)).length;
  const b = openSheet(`<h3>Todas las hojas</h3><div class="stack">
    <button class="btn" data-m="crop" ${sinRecortar ? '' : 'disabled'}><svg><use href="#i-crop"/></svg>${sinRecortar ? 'Recortar los bordes de todas' : 'Ya están todas recortadas'}</button>
    <button class="btn" data-m="jpg"><svg><use href="#i-img"/></svg>Guardar como JPG</button>
    <button class="btn danger" data-m="clear"><svg><use href="#i-del"/></svg>Vaciar hojas</button></div>`);
  b.addEventListener('click', e => {
    const m = e.target.closest('[data-m]')?.dataset.m; if (!m) return;
    closeSheet();
    if (m === 'crop') recortarTodas(); else if (m === 'jpg') exportJpg(); else clearPages();
  });
}

function hojaMenu(p) {
  const i = pages.indexOf(p), rec = !esCompleta(p.corners);
  const b = openSheet(`<h3>Hoja ${i + 1}</h3>
    ${pages.length > 1 ? `<p class="small muted">Mover a la posición</p><div class="chips posiciones">${pages.map((_, k) => `<button class="chip ${k === i ? 'on' : ''}" data-pos="${k}" aria-label="Mover a la posición ${k + 1}">${k + 1}</button>`).join('')}</div>` : ''}
    <div class="stack">
      <button class="btn" data-m="crop"><svg><use href="#i-crop"/></svg>${rec ? 'Ajustar el recorte' : 'Recortar'}</button>
      ${rec ? '<button class="btn" data-m="full"><svg><use href="#i-full"/></svg>Volver a la foto completa</button>' : ''}
      <button class="btn" data-m="rot"><svg><use href="#i-rot"/></svg>Girar a la derecha</button>
      <button class="btn danger" data-m="del"><svg><use href="#i-del"/></svg>Eliminar</button>
    </div>`);
  b.addEventListener('click', e => {
    const pos = e.target.closest('[data-pos]'), m = e.target.closest('[data-m]')?.dataset.m;
    if (!pos && !m) return;
    closeSheet();
    if (pos) { pages.splice(pages.indexOf(p), 1); pages.splice(+pos.dataset.pos, 0, p); renderPages(); persist(); }
    else if (m === 'crop') recortar(p);
    else if (m === 'full') fotoCompleta(p);
    else if (m === 'rot') { p.rotation = ((p.rotation || 0) + 90) % 360; reprocess(p); }
    else quitarHoja(p);
  });
}

function quitarHoja(p) {
  const i = pages.indexOf(p); if (i < 0) return;
  pages.splice(i, 1); renderPages(); persist();
  toast('Hoja eliminada', 5000, { texto: 'Deshacer', fn: () => { pages.splice(Math.min(i, pages.length), 0, p); renderPages(); persist(); } });
}

async function onPageListClick(e) {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const id = b.closest('.pcard').dataset.id, i = pages.findIndex(p => p.id === id), p = pages[i];
  if (!p) return;
  if (b.dataset.a === 'menu') hojaMenu(p); else openPageView(p);
}

async function reprocess(p) {
  const job = (async () => {
    const src = await fileToCanvas(p.src, MAX_SRC);
    const r = await renderPage(src, p);
    Object.assign(p, { out: r.blob, w: r.w, h: r.h, thumb: r.thumb });
  })();
  pending.set(p.id, job); renderPages();
  try { await job; } catch (e) { toast('No se pudo procesar la página'); console.error(e); }
  pending.delete(p.id); renderPages(); persist();
  return p;
}

// --------- entrada de imágenes ---------
function smallCanvas(c, max = 480) {
  const s = Math.min(1, max / Math.max(c.width, c.height));
  const t = makeCanvas(Math.round(c.width * s), Math.round(c.height * s));
  const ctx = t.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c, 0, 0, t.width, t.height);
  return t;
}

function autoDetect(src) {
  try {
    const mid = smallCanvas(src, 1100);
    const d = mid.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, mid.width, mid.height);
    return { corners: detectQuad(d.data, mid.width, mid.height), small: smallCanvas(mid, 480) };
  } catch (e) { console.warn(e); return { corners: null, small: null }; }
}

async function srcToBlob(canvas) { return canvasToBlob(canvas, 'image/jpeg', 0.92); }

// Añade la foto completa, sin recortar ni filtrar.
async function addImage(fileOrCanvas) {
  const src = fileOrCanvas instanceof HTMLCanvasElement ? fileOrCanvas : await fileToCanvas(fileOrCanvas, MAX_SRC);
  const page = { id: uid(), corners: fullQuad(), filter: 'original', rotation: 0 };
  page.src = await srcToBlob(src);
  const r = await renderPage(src, page);
  Object.assign(page, { out: r.blob, w: r.w, h: r.h, thumb: r.thumb });
  pages.push(page); renderPages(); persist();
  return page;
}

// ---------- recortar (solo cuando el usuario lo pide) ----------
const girarEsquinas = (c, veces) => { for (let k = 0; k < veces; k++) { const f = p => ({ x: 1 - p.y, y: p.x }); c = [f(c[3]), f(c[0]), f(c[1]), f(c[2])]; } return c; };

// Abre el editor. Si la hoja está completa propone los bordes que detecte; no cambia nada hasta «Recortar».
async function recortar(p) {
  const listo = await withBusy('Buscando los bordes…', async () => {
    await nextFrame();
    const giro = ((p.rotation || 0) % 360 + 360) % 360;
    const src = rotateCanvas(await fileToCanvas(p.src, MAX_SRC), giro);
    let corners = girarEsquinas(p.corners, giro / 90), detected;
    if (esCompleta(p.corners)) { const d = autoDetect(src); detected = !!d.corners; corners = d.corners || fullQuad(); }
    return { src, corners, detected, giro };
  });
  if (!listo) return false;
  const r = await openCrop(listo.src, listo);
  if (!r) return false;
  await withBusy('Recortando…', async () => {
    if (listo.giro || r.rotated) { p.src = await srcToBlob(r.src); p.rotation = 0; }
    p.corners = r.corners;
    await reprocess(p);
  });
  return true;
}

async function fotoCompleta(p) {
  const antes = p.corners;
  p.corners = fullQuad(); await reprocess(p);
  toast('Foto completa', 5000, { texto: 'Deshacer', fn: async () => { p.corners = antes; await reprocess(p); } });
}

async function recortarTodas() {
  const todo = pages.filter(p => esCompleta(p.corners)), hechas = [];
  busy(true, 'Recortando…');
  try {
    for (let i = 0; i < todo.length; i++) {
      busyText(`Recortando ${i + 1} de ${todo.length}…`); await nextFrame();
      try {
        const d = autoDetect(await fileToCanvas(todo[i].src, MAX_SRC));
        if (d.corners) { todo[i].corners = d.corners; await reprocess(todo[i]); hechas.push(todo[i]); }
      } catch (e) { console.error(e); }
    }
  } finally { busy(false); }
  const no = todo.length - hechas.length;
  if (!hechas.length) return toast('No encontré bordes claros. Recorta a mano desde cada hoja.', 4500);
  toast(`${hechas.length} ${hechas.length === 1 ? 'hoja recortada' : 'hojas recortadas'}${no ? `, ${no} sin bordes claros` : ''}`, 7000,
    { texto: 'Deshacer', fn: async () => { for (const p of hechas) { p.corners = fullQuad(); await reprocess(p); } } });
}

async function addFiles(files) {
  files = files.filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i.test(f.name));
  if (!files.length) return;
  let ok = 0;
  busy(true, 'Abriendo foto…');
  try {
    for (let i = 0; i < files.length; i++) {
      if (files.length > 1) busyText(`Abriendo ${i + 1} de ${files.length}…`);
      await nextFrame();
      try { await addImage(files[i]); ok++; } catch (e) { console.error(e); }
    }
  } finally { busy(false); }
  const mal = files.length - ok;
  if (mal) toast(mal === 1 ? 'No se pudo abrir una imagen: el formato no es compatible.' : `No se pudieron abrir ${mal} imágenes: el formato no es compatible.`, 4500);
}

async function fromGallery() { addFiles(await pickFiles($('#fileGallery'))); }
async function fromSystemCamera() { addFiles(await pickFiles($('#fileCamera'))); }

// --------- cámara integrada ---------
let stream = null, track = null, torchOn = false;
function initCamera() {
  $('#camClose').onclick = closeCamera;
  $('#camShot').onclick = shoot;
  $('#camDone').onclick = closeCamera;
  $('#camGallery').onclick = () => { closeCamera(); fromGallery(); };
  $('#camTorch').onclick = async () => {
    try { torchOn = !torchOn; await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch { }
  };
}

// De la más exigente a la más simple: algunos teléfonos rechazan resoluciones altas.
const CAM_CONSTRAINTS = [
  { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
  { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  { facingMode: 'environment' },
  true,
];

function contarCamara() {
  const n = pages.length;
  $('#camCount').textContent = n ? `${n} ${n === 1 ? 'hoja' : 'hojas'}` : '';
}

async function openCamera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) return cameraError({ name: 'NoSoportado' });
  $('#cameraView').hidden = false;
  $('#camDone').hidden = true;
  contarCamara();
  let lastErr = null;
  for (const video of CAM_CONSTRAINTS) {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video }); break; }
    catch (e) {
      lastErr = e; console.warn('getUserMedia', e.name, e.message);
      // permiso denegado o sin cámara: no tiene sentido seguir probando
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'NotFoundError') break;
    }
  }
  if (!stream) { closeCamera(); return cameraError(lastErr || {}); }
  track = stream.getVideoTracks()[0];
  const v = $('#camVideo'); v.srcObject = stream;
  await v.play().catch(() => { });
  try { $('#camTorch').hidden = !track.getCapabilities?.().torch; } catch { $('#camTorch').hidden = true; }
  // si en 5 s no llega imagen, la cámara está ocupada o bloqueada
  const ok = await new Promise(res => {
    if (v.videoWidth) return res(true);
    const t = setTimeout(() => res(false), 5000);
    v.addEventListener('loadeddata', () => { clearTimeout(t); res(true); }, { once: true });
  });
  if (!ok && stream) { closeCamera(); cameraError({ name: 'SinImagen' }); }
}

// Explica qué pasó y ofrece la cámara del sistema (con un toque, que el teléfono sí permite).
function cameraError(e) {
  const why = {
    NotAllowedError: 'El permiso de cámara está bloqueado para esta página.',
    SecurityError: 'El permiso de cámara está bloqueado para esta página.',
    NotFoundError: 'No se encontró ninguna cámara en este dispositivo.',
    NotReadableError: 'Otra app está usando la cámara. Ciérrala e inténtalo de nuevo.',
    AbortError: 'Otra app está usando la cámara. Ciérrala e inténtalo de nuevo.',
    SinImagen: 'La cámara no envió imagen. Puede estar ocupada por otra app.',
    NoSoportado: 'Este navegador no permite usar la cámara dentro de la página.',
  }[e.name] || 'No se pudo abrir la cámara dentro de la app.';
  const blocked = e.name === 'NotAllowedError' || e.name === 'SecurityError';
  const b = openSheet(`<h3>No se pudo abrir la cámara</h3>
    <p>${esc(why)}</p>
    ${blocked ? `<p class="small muted">Para permitirla: toca el ícono junto a la dirección (candado o ajustes) → Permisos → Cámara → Permitir.
      Si la app está instalada: mantén presionado su ícono → Información → Permisos → Cámara.</p>` : ''}
    <div class="stack">
      <button class="btn primary" data-r="sys"><svg><use href="#i-cam"/></svg>Usar la cámara del sistema</button>
      <button class="btn" data-r="retry">Intentar otra vez</button>
      <button class="btn ghost" data-r="close">Cerrar</button>
    </div>
    <p class="small muted">Código: ${esc(e.name || 'desconocido')}</p>`);
  b.addEventListener('click', ev => {
    const r = ev.target.closest('[data-r]')?.dataset.r; if (!r) return;
    closeSheet();
    if (r === 'sys') fromSystemCamera();
    else if (r === 'retry') openCamera();
  });
}

function closeCamera() {
  $('#cameraView').hidden = true;
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null; track = null; torchOn = false;
}

// Toma la foto y deja la cámara abierta para la siguiente hoja; se sale con «Listo».
let disparando = false;
async function shoot() {
  const v = $('#camVideo');
  if (disparando) return;
  if (!stream || !v.videoWidth) return toast('La cámara aún se está iniciando…');
  disparando = true; $('#camShot').disabled = true;
  const cam = $('#cameraView'); cam.classList.remove('flash'); void cam.offsetWidth; cam.classList.add('flash');
  try {
    let canvas;
    try {
      if ('ImageCapture' in window) canvas = await fileToCanvas(await new ImageCapture(track).takePhoto(), MAX_SRC);
    } catch (e) { console.warn('takePhoto falló, uso el fotograma de video', e); }
    if (!canvas) {
      const s = Math.min(1, MAX_SRC / Math.max(v.videoWidth, v.videoHeight));
      canvas = makeCanvas(Math.round(v.videoWidth * s), Math.round(v.videoHeight * s));
      canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
    }
    await addImage(canvas);
    contarCamara(); $('#camDone').hidden = false;
  } catch (e) { console.error(e); toast('No se pudo guardar la foto. Inténtalo otra vez.'); }
  finally { disparando = false; $('#camShot').disabled = false; }
}

// --------- editor de bordes ---------
const crop = { src: null, corners: null, resolve: null, view: null, drag: -1, rotated: false };

function initCrop() {
  $('#cropCancel').onclick = () => finishCrop(null);
  $('#cropOk').onclick = () => finishCrop({ corners: crop.corners.map(p => ({ ...p })), src: crop.src, rotated: crop.rotated });
  $('#cropAuto').onclick = () => {
    const det = autoDetect(crop.src);
    if (det.corners) { crop.corners = det.corners; drawQuad(); toast('Bordes detectados'); }
    else toast('No se detectaron bordes; ajusta las esquinas a mano');
  };
  $('#cropFull').onclick = () => { crop.corners = fullQuad(); drawQuad(); };
  // gira la foto en pantalla (90° a la derecha) junto con las esquinas
  $('#cropRot').onclick = () => {
    crop.src = rotateCanvas(crop.src, 90); crop.rotated = true;
    const f = p => ({ x: 1 - p.y, y: p.x }), c = crop.corners;
    crop.corners = [f(c[3]), f(c[0]), f(c[1]), f(c[2])];
    layoutCrop();
  };
  const st = $('#cropStage');
  st.addEventListener('pointerdown', cropDown);
  st.addEventListener('pointermove', cropMove);
  st.addEventListener('pointerup', cropUp);
  st.addEventListener('pointercancel', cropUp);
  window.addEventListener('resize', () => { if (!$('#cropView').hidden) layoutCrop(); });
}

function markChips(sel, val) { $$(sel + ' [data-f]').forEach(c => c.classList.toggle('on', c.dataset.f === val)); }

function openCrop(src, page) {
  return new Promise(res => {
    Object.assign(crop, { src, corners: page.corners.map(p => ({ ...p })), resolve: res, rotated: false });
    $('#cropTitle').textContent = page.detected === false ? 'Márcalas' : 'Esquinas';
    $('#cropView').hidden = false;
    requestAnimationFrame(layoutCrop);
    if (page.detected === false) toast('No encontré los bordes. Arrastra las esquinas hasta la hoja.', 3500);
  });
}

function finishCrop(r) {
  $('#cropView').hidden = true;
  const f = crop.resolve; crop.resolve = null; crop.src = null;
  f && f(r);
}

function layoutCrop() {
  const st = $('#cropStage'), W = st.clientWidth, H = st.clientHeight, pad = 24;
  const s = Math.min((W - pad * 2) / crop.src.width, (H - pad * 2) / crop.src.height);
  const dw = crop.src.width * s, dh = crop.src.height * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
  crop.view = { s, ox, oy, dw, dh };
  const c = $('#cropCanvas'), dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(dw * dpr); c.height = Math.round(dh * dpr);
  Object.assign(c.style, { left: ox + 'px', top: oy + 'px', width: dw + 'px', height: dh + 'px' });
  const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(crop.src, 0, 0, c.width, c.height);
  drawQuad();
}

function toScreen(p) { const v = crop.view; return { x: v.ox + p.x * v.dw, y: v.oy + p.y * v.dh }; }

function drawQuad() {
  const pts = crop.corners.map(toScreen);
  const poly = pts.map(p => `${p.x},${p.y}`).join(' ');
  $('#cropSvg').innerHTML = `<polygon class="quad" points="${poly}"/>` +
    pts.map((p, i) => `<circle class="hd" cx="${p.x}" cy="${p.y}" r="${crop.drag === i ? 22 : 16}"/>`).join('');
}

function cropDown(e) {
  if (!crop.view) return;
  const r = $('#cropStage').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  let best = -1, bd = 56;
  crop.corners.forEach((p, i) => { const s = toScreen(p), d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; } });
  if (best < 0) return;
  crop.drag = best;
  const s = toScreen(crop.corners[best]);
  crop.off = { x: s.x - x, y: s.y - y };
  $('#cropStage').setPointerCapture(e.pointerId);
  cropMove(e);
}

function cropMove(e) {
  if (crop.drag < 0) return;
  e.preventDefault();
  const r = $('#cropStage').getBoundingClientRect(), v = crop.view;
  const x = e.clientX - r.left + crop.off.x, y = e.clientY - r.top + crop.off.y;
  const p = crop.corners[crop.drag];
  p.x = Math.min(1, Math.max(0, (x - v.ox) / v.dw));
  p.y = Math.min(1, Math.max(0, (y - v.oy) / v.dh));
  drawQuad();
  // lupa
  const L = $('#loupe'), lc = L.getContext('2d'), z = 3, src = crop.src;
  const sx = p.x * src.width, sy = p.y * src.height, span = L.width / (z * v.s);
  lc.fillStyle = '#000'; lc.fillRect(0, 0, L.width, L.height);
  lc.drawImage(src, sx - span / 2, sy - span / 2, span, span, 0, 0, L.width, L.height);
  lc.strokeStyle = '#F2C14E'; lc.lineWidth = 2;
  lc.beginPath(); lc.moveTo(L.width / 2, 0); lc.lineTo(L.width / 2, L.height); lc.moveTo(0, L.height / 2); lc.lineTo(L.width, L.height / 2); lc.stroke();
  const sp = toScreen(p);
  L.style.left = Math.min(r.width - 130, Math.max(10, sp.x - 60 + (sp.x < r.width / 2 ? 80 : -80))) + 'px';
  L.style.top = Math.max(10, sp.y - 170) + 'px';
  L.hidden = false;
}

function cropUp() { crop.drag = -1; $('#loupe').hidden = true; if (crop.view) drawQuad(); }

// --------- editor de hoja: filtros con vista previa, rotar, bordes ---------
let pvPage = null, pvToken = 0;
function initPageView() {
  $('#pvFilters').onclick = async e => {
    const f = e.target.closest('[data-f]'); if (!f || !pvPage || f.dataset.f === pvPage.filter) return;
    pvPage.filter = f.dataset.f; markChips('#pvFilters', pvPage.filter);
    await withBusy('Aplicando filtro…', () => reprocess(pvPage)); showPv();
  };
  $('#pvAll').onclick = applyFilterToAll;
  $('#pvRotL').onclick = async () => { pvPage.rotation = ((pvPage.rotation || 0) + 270) % 360; await withBusy('Rotando…', () => reprocess(pvPage)); showPv(); buildPreviews(); };
  $('#pvRotR').onclick = async () => { pvPage.rotation = ((pvPage.rotation || 0) + 90) % 360; await withBusy('Rotando…', () => reprocess(pvPage)); showPv(); buildPreviews(); };
  $('#pvCrop').onclick = async () => {
    const p = pvPage;
    $('#pageView').hidden = true;
    const ok = await recortar(p);
    $('#pageView').hidden = false;
    if (ok) { showPv(); buildPreviews(); }
  };
  $('#pvFull').onclick = async () => { await withBusy('Abriendo la foto completa…', () => fotoCompleta(pvPage)); showPv(); buildPreviews(); };
  $('#pvDone').onclick = () => { $('#pageView').hidden = true; pvPage = null; };
  $('#pvDelete').onclick = () => { const p = pvPage; $('#pageView').hidden = true; pvPage = null; quitarHoja(p); };
}

// Miniaturas de cada filtro sobre la hoja recortada (en baja resolución, rápido)
async function buildPreviews() {
  const p = pvPage, token = ++pvToken;
  $('#pvFilters').innerHTML = Object.entries(FILTERS).map(([k, v]) =>
    `<button class="fprev ${k === p.filter ? 'on' : ''}" data-f="${k}"><span class="fimg"></span><span>${v}</span></button>`).join('');
  try {
    const src = await fileToCanvas(p.src, 800);
    let base = rotateCanvas(warp(src, p.corners), p.rotation || 0);
    base = smallCanvas(base, 300);
    for (const k of Object.keys(FILTERS)) {
      if (token !== pvToken) return;
      const c = makeCanvas(base.width, base.height);
      c.getContext('2d', { willReadFrequently: true }).drawImage(base, 0, 0);
      applyFilter(c, k);
      const slot = $(`#pvFilters [data-f="${k}"] .fimg`);
      if (slot) slot.style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.7)})`;
      await nextFrame();
    }
  } catch (e) { console.warn('vista previa de filtros', e); }
}

async function applyFilterToAll() {
  const f = pvPage.filter, todo = pages.filter(p => p.filter !== f);
  if (!todo.length) return toast(`Todas las hojas ya usan «${FILTERS[f]}»`);
  busy(true, `Aplicando «${FILTERS[f]}»…`);
  try {
    for (let i = 0; i < todo.length; i++) {
      busyText(`Aplicando «${FILTERS[f]}» a la hoja ${i + 1} de ${todo.length}…`);
      todo[i].filter = f;
      await reprocess(todo[i]);
    }
  } finally { busy(false); }
  toast(`«${FILTERS[f]}» aplicado a las ${pages.length} hojas`);
}

let pvUrl;
function showPv() {
  if (!pvPage) return;
  if (pvUrl) URL.revokeObjectURL(pvUrl);
  pvUrl = URL.createObjectURL(pvPage.out);
  $('#pvImg').src = pvUrl;
  $('#pvTitle').textContent = `Hoja ${pages.indexOf(pvPage) + 1} de ${pages.length}`;
  $('#pvAll').hidden = pages.length < 2;
  $('#pvFull').hidden = esCompleta(pvPage.corners);
}
function openPageView(p) {
  pvPage = p; $('#pageView').hidden = false; showPv(); buildPreviews();
}

// --------- exportar ---------
async function waitPending() { if (pending.size) { busy(true, 'Terminando páginas…'); try { await Promise.all(pending.values()); } finally { busy(false); } } }

const LETTER = [612, 792];
export async function pagesToPdf(list, { title = 'Escáner Libre', margin = 14 } = {}) {
  const { PDFDocument } = await getPDFLib();
  const doc = await PDFDocument.create();
  for (const p of list) {
    const img = await doc.embedJpg(new Uint8Array(await p.out.arrayBuffer()));
    const landscape = img.width > img.height;
    const [pw, ph] = landscape ? [LETTER[1], LETTER[0]] : LETTER;
    const page = doc.addPage([pw, ph]);
    const s = Math.min((pw - 2 * margin) / img.width, (ph - 2 * margin) / img.height);
    const w = img.width * s, h = img.height * s;
    page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
  }
  doc.setTitle(title); doc.setProducer('Escáner Libre'); doc.setCreator('Escáner Libre');
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

async function exportPdf() {
  if (!pages.length) return;
  await waitPending();
  const rec = await withBusy('Creando PDF…', async () => {
    const name = await nombreActual();
    const blob = await pagesToPdf(pages, { title: name.replace(/\.pdf$/, '') });
    return saveDoc(blob, { name, pages: pages.length, thumb: pages[0].thumb });
  });
  if (rec) resultSheet(rec, true);
}

export function resultSheet(rec, fromScan = false) {
  const b = openSheet(`<h3>${esc(rec.name)}</h3>
    <p class="small muted">${rec.pages ? rec.pages + (rec.pages === 1 ? ' hoja, ' : ' hojas, ') : ''}${fmtBytes(rec.size)}. Guardado en Historial.</p>
    <div class="stack">
      <button class="btn primary" data-r="share"><svg><use href="#i-share"/></svg>Compartir</button>
      <button class="btn" data-r="dl"><svg><use href="#i-dl"/></svg>Descargar</button>
      <button class="btn" data-r="name"><svg><use href="#i-pen"/></svg>Cambiar el nombre</button>
      ${fromScan ? '<button class="btn" data-r="new"><svg><use href="#i-plus"/></svg>Empezar otro documento</button>' : ''}
      <button class="btn" data-r="close">Cerrar</button>
    </div>`);
  b.addEventListener('click', async e => {
    const r = e.target.closest('[data-r]')?.dataset.r; if (!r) return;
    if (r === 'share') shareFiles([new File([rec.blob], rec.name, { type: 'application/pdf' })], rec.name);
    else if (r === 'dl') downloadBlob(rec.blob, rec.name);
    else if (r === 'name') { await renombrarDoc(rec); resultSheet(rec, fromScan); }
    else if (r === 'new') { vaciar(); closeSheet(); }
    else closeSheet();
  });
}

function vaciar() { pages = []; setNombreManual(''); renderPages(); persist(); }

async function exportJpg() {
  if (!pages.length) return;
  if (pending.size) { await waitPending(); }
  const base = (await nombreActual()).replace(/\.pdf$/, '');
  markUsed(base + '.jpg');
  const files = pages.map((p, i) => new File([p.out], pages.length > 1 ? `${base}_p${i + 1}.jpg` : `${base}.jpg`, { type: 'image/jpeg' }));
  if (canShareFiles(files)) return shareFiles(files, base);
  for (const f of files) { downloadBlob(f, f.name); await new Promise(r => setTimeout(r, 350)); }
  toast(files.length > 1 ? `${files.length} JPG descargados` : 'JPG descargado');
}

async function clearPages() {
  if (!(await confirmSheet('¿Vaciar todas las hojas? Los PDF del historial no se borran.', 'Vaciar', true))) return;
  vaciar();
}
