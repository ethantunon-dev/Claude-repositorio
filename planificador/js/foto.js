// Lee el texto de una foto o captura con su posición, dentro del teléfono (Tesseract.js por CDN con
// versión fija; el service worker lo guarda la primera vez y después funciona sin conexión).
// Devuelve textos { str, x, y, w, h } en píxeles, con `y` en la línea base, para importar.js.
const CDN = {
  lib: 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js',
  core: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
  spa: 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/spa@1.0.0/4.0.0_best_int',
};
const ANCHO = 2400;
const propio = msg => Object.assign(new Error(msg), { propio: true });

let libP = null;
function tesseract() {
  libP ??= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = CDN.lib; s.crossOrigin = 'anonymous';
    s.integrity = 'sha384-r1ru3tcf6FhnCFR4B7pIFG+BhFF9LlFtz/P1y4pblWn3AGs9y3lBx5SKLNf4+rED'; // huella del paquete oficial: si el archivo cambia, no se ejecuta
    s.onload = () => res(window.Tesseract);
    s.onerror = () => { libP = null; s.remove(); rej(propio('Para leer fotos hace falta internet la primera vez. Conéctate y vuelve a intentarlo.')); };
    document.head.append(s);
  });
  return libP;
}

async function abrir(file) {
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); return img; }
  catch { throw propio('No se pudo abrir esa imagen. Prueba con una captura de pantalla o una foto JPG.'); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

// Grises con fondo parejo y sin las líneas de la tabla, que confunden al lector.
function preparar(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.min(ANCHO / iw, 5000 / ih);
  const c = document.createElement('canvas');
  c.width = Math.round(iw * s); c.height = Math.round(ih * s);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  const w = c.width, h = c.height, im = g.getImageData(0, 0, w, h), d = im.data;
  const gris = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < gris.length; i++, j += 4) gris[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  // fondo por cuadros: percentil 80 de cada zona, interpolado
  const B = 48, bw = Math.ceil(w / B), bh = Math.ceil(h / B), fondo = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
    const v = [];
    for (let y = by * B; y < Math.min(h, by * B + B); y += 3) for (let x = bx * B; x < Math.min(w, bx * B + B); x += 3) v.push(gris[y * w + x]);
    v.sort((a, b) => a - b); fondo[by * bw + bx] = Math.max(40, v[Math.floor(v.length * .8)]);
  }
  const fon = (x, y) => {
    const fx = Math.min(bw - 1, Math.max(0, x / B - .5)), fy = Math.min(bh - 1, Math.max(0, y / B - .5));
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(bw - 1, x0 + 1), y1 = Math.min(bh - 1, y0 + 1), a = fx - x0, b = fy - y0;
    return (fondo[y0 * bw + x0] * (1 - a) + fondo[y0 * bw + x1] * a) * (1 - b) + (fondo[y1 * bw + x0] * (1 - a) + fondo[y1 * bw + x1] * a) * b;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) gris[y * w + x] = Math.min(255, gris[y * w + x] / fon(x, y) * 250);
  const largo = Math.round(w / 45), borrar = new Uint8Array(w * h), oscuro = i => gris[i] < 205;
  for (let y = 0; y < h; y++) for (let x = 0, r = 0; x <= w; x++) {
    if (x < w && oscuro(y * w + x)) r++;
    else { if (r > largo) for (let k = x - r; k < x; k++) borrar[y * w + k] = 1; r = 0; }
  }
  for (let x = 0; x < w; x++) for (let y = 0, r = 0; y <= h; y++) {
    if (y < h && oscuro(y * w + x)) r++;
    else { if (r > largo) for (let k = y - r; k < y; k++) borrar[k * w + x] = 1; r = 0; }
  }
  for (let i = 0, j = 0; i < gris.length; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = borrar[i] ? 255 : gris[i]; d[j + 3] = 255; }
  g.putImageData(im, 0, 0);
  return c;
}

// archivo: File de imagen o un canvas. onProgreso(fracción, texto)
export async function itemsDeFoto(archivo, onProgreso = () => { }) {
  onProgreso(0.02, 'Preparando la foto');
  const img = archivo instanceof HTMLCanvasElement ? archivo : await abrir(archivo);
  const lienzo = preparar(img);
  const T = await tesseract();
  let w;
  try {
    w = await T.createWorker('spa', 1, {
      workerPath: new URL('./ocr-worker.js', import.meta.url).href, workerBlobURL: false,
      corePath: CDN.core, langPath: CDN.spa,
      logger: m => onProgreso(m.status === 'recognizing text' ? .3 + .7 * m.progress : .1, m.status === 'recognizing text' ? 'Leyendo el texto' : 'Abriendo el lector'),
    });
  } catch { throw propio('No se pudo abrir el lector de fotos. Conéctate a internet y vuelve a intentarlo.'); }
  try {
    await w.setParameters({ tessedit_pageseg_mode: '11' }); // texto suelto: cada celda por su lado
    const { data } = await w.recognize(lienzo, {}, { text: false, blocks: true });
    const out = [];
    for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
      const base = l.baseline, pend = base && base.x1 > base.x0 ? (base.y1 - base.y0) / (base.x1 - base.x0) : 0;
      let cur = null;
      for (const wd of l.words || []) {
        const t = (wd.text || '').trim(), { x0, y0, x1, y1 } = wd.bbox;
        if (!t || wd.confidence < 10) continue;
        const alto = l.bbox.y1 - l.bbox.y0;
        if (cur && x0 - (cur.x + cur.w) < alto * .75) { cur.str += ' ' + t; cur.w = x1 - cur.x; }
        else out.push(cur = { str: t, x: x0, y: base ? base.y0 + (x0 - base.x0) * pend : y1, w: x1 - x0, h: alto });
      }
    }
    return out;
  } finally { w.terminate().catch(() => { }); }
}
