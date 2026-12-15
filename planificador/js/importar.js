// Importar el horario (PDF "Horario de clases" de la UTP) y el calendario de semestrales (texto
// copiado de la página de la UTP). Lógica pura, sin DOM: recibe los textos del PDF con su posición
// ({ str, x, y, w, p }, y crece hacia abajo) o el texto pegado, y devuelve materias, clases y exámenes.

const DIAS_PDF = { LUNES: 1, MARTES: 2, MIERCOLES: 3, JUEVES: 4, VIERNES: 5, SABADO: 6, DOMINGO: 7 };
export const sinAcentos = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const may = s => sinAcentos(s).toUpperCase();
export const clave = s => may(s).replace(/[^A-Z0-9]/g, '');
const pad = n => String(n).padStart(2, '0');
const hm = min => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const mediana = a => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };

// "12:50-1:35P.M." → { ini: 770, fin: 815 } (la marca a. m./p. m. va al final y vale para la hora de fin)
const RE_RANGO = /(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\s*([AP])/i;
const a24 = (h, m, ap) => (+h % 12 + (ap === 'P' ? 12 : 0)) * 60 + +m;
export function rangoHora(str) {
  const r = RE_RANGO.exec(str || '');
  if (!r || +r[2] > 59 || +r[4] > 59 || +r[1] > 12 || +r[3] > 12) return null;
  const ap = r[5].toUpperCase();
  const fin = a24(r[3], r[4], ap);
  let ini = a24(r[1], r[2], ap);
  if (ini > fin) ini -= 720;
  return ini >= 0 && fin > ini ? { ini, fin } : null;
}

// ---------- nombres ----------
const STOP = new Set(['DE', 'DEL', 'LA', 'LAS', 'EL', 'LOS', 'Y', 'E', 'EN', 'A', 'PARA', 'CON', 'AL']);
const ACENTOS = {
  HIDRAULICA: 'Hidráulica', HORMIGON: 'Hormigón', GEOMATICA: 'Geomática', ELECTRICAS: 'Eléctricas', ELECTRICA: 'Eléctrica',
  ELECTR: 'Eléctr', ELECT: 'Eléct', MECANICA: 'Mecánica', MECANICAS: 'Mecánicas', MEC: 'Mec', TOPOGRAFIA: 'Topografía',
  CALCULO: 'Cálculo', FISICA: 'Física', QUIMICA: 'Química', ESTATICA: 'Estática', DINAMICA: 'Dinámica',
  MATEMATICA: 'Matemática', MATEMATICAS: 'Matemáticas', ALGEBRA: 'Álgebra', INGENIERIA: 'Ingeniería', ECONOMIA: 'Economía',
  PROGRAMACION: 'Programación', METODOLOGIA: 'Metodología', GEOLOGIA: 'Geología', TERMODINAMICA: 'Termodinámica',
  ANALISIS: 'Análisis', ETICA: 'Ética', TECNICAS: 'Técnicas', TECNICA: 'Técnica', HIDROLOGIA: 'Hidrología',
  CONSTRUCCION: 'Construcción', ADMINISTRACION: 'Administración', COMUNICACION: 'Comunicación', ESTADISTICA: 'Estadística',
  INGLES: 'Inglés', TECNOLOGIA: 'Tecnología', ELECTRONICA: 'Electrónica', DISENO: 'Diseño', INTERPRETACION: 'Interpretación',
  ESPECIFICACION: 'Especificación', GEOMETRIA: 'Geometría', DESCRIPTIVA: 'Descriptiva', ESTRUCTURAS: 'Estructuras',
  MECANICOS: 'Mecánicos', SANITARIA: 'Sanitaria', HIDRAULICAS: 'Hidráulicas', TRANSITO: 'Tránsito', ECOLOGIA: 'Ecología',
  LOGICA: 'Lógica', NUMERICOS: 'Numéricos', METODOS: 'Métodos', PRACTICA: 'Práctica', ESPANOL: 'Español',
};
const esRomano = t => /^[IVX]{1,4}$/.test(t);
// "ELEM.GEOM." → "Elem. Geom." · "HORMIGON I" → "Hormigón I" · "INST. ELÉCTR." → "Inst. Eléctr."
export function nombreBonito(s) {
  let primero = true;
  const out = String(s ?? '').trim().replace(/\s+/g, ' ')
    .replace(/\.(?=[A-Za-zÀ-ÿ])/g, '. ')
    .replace(/[A-Za-zÀ-ÿ]+/g, w => {
      const k = may(w);
      let r;
      if (esRomano(k)) r = k;
      else if (STOP.has(k) && !primero) r = k.toLowerCase();
      else r = ACENTOS[k] || (w[0].toUpperCase() + w.slice(1).toLowerCase());
      primero = false;
      return r;
    });
  return out;
}
// "MUÑOZ, LUIS" → "Luis Muñoz" · "GUIZADO, OBDULIA DE" → "Obdulia de Guizado"
export function docenteBonito(s) {
  const t = String(s ?? '').trim().replace(/\s+/g, ' ');
  if (!t) return '';
  const cap = w => STOP.has(may(w)) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase();
  const tit = x => x.split(' ').filter(Boolean).map(cap).join(' ');
  const i = t.indexOf(',');
  if (i < 0) return tit(t);
  const nombre = tit(t.slice(i + 1)), apellido = tit(t.slice(0, i));
  return `${nombre} ${apellido}`.trim().replace(/^./, c => c.toUpperCase());
}

// ---------- emparejar con las materias que ya existen ----------
const tokens = s => may(s).split(/[^A-Z0-9]+/).filter(t => t && !STOP.has(t));
// cada palabra de a es el comienzo de una palabra de b, en el mismo orden (números romanos y cifras: iguales)
function prefijos(a, b) {
  if (!a.length) return false;
  let j = 0;
  for (const t of a) {
    const exacto = esRomano(t) || /^\d+$/.test(t);
    while (j < b.length && !(exacto ? b[j] === t : b[j].startsWith(t))) j++;
    if (j === b.length) return false;
    j++;
  }
  return true;
}
export function parecido(x, y) {
  if (!clave(x) || !clave(y)) return 0;
  if (clave(x) === clave(y)) return 3;
  const a = tokens(x), b = tokens(y);
  const ab = prefijos(a, b), ba = prefijos(b, a);
  // un número romano de más o de menos no es la misma materia (Hormigón I ≠ Hormigón II)
  const rom = t => t.filter(esRomano).join(' ');
  if ((ab || ba) && rom(a) !== rom(b)) return 0;
  return ab && ba ? 2 : ab || ba ? 1 : 0;
}
// La materia que mejor corresponde a `nombre` (por nombre o nombre corto), o null si no hay o hay empate.
export function emparejar(nombre, materias, excluir = new Set()) {
  let mejor = null, puntos = 0, empate = false;
  for (const m of materias) {
    if (excluir.has(m.id)) continue;
    const p = Math.max(parecido(nombre, m.nombre), parecido(nombre, m.corto || ''));
    if (p > puntos) { mejor = m; puntos = p; empate = false; } else if (p && p === puntos) empate = true;
  }
  return puntos && !empate ? mejor : null;
}

export function semestreDe(texto) {
  const t = may(texto);
  const y = /A[NÑ]O:?\s*(\d{4})/.exec(t)?.[1] || /\b(20\d\d)\b/.exec(t)?.[1] || '';
  const p = /PERIODO:?\s*(PRIMER|SEGUNDO|TERCER|VERANO)/.exec(t)?.[1];
  if (!p) return '';
  const n = { PRIMER: 'I semestre', SEGUNDO: 'II semestre', TERCER: 'III semestre', VERANO: 'Verano' }[p];
  return `${n}${y ? ' ' + y : ''}`;
}

// ---------- textos leídos de una foto ----------
// Distancia de edición entre dos textos cortos
export function distancia(a, b) {
  let f = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const g = [i];
    for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    f = g;
  }
  return f[b.length];
}
const diaParecido = s => {
  const k = clave(s);
  if (k.length < 4 || k.length > 11) return null;
  const [d, n] = Object.keys(DIAS_PDF).map(x => [x, distancia(k, x)]).sort((a, b) => a[1] - b[1])[0];
  return n <= (d.length > 6 ? 2 : 1) ? d : null;
};
// "12.50 - 1.35 PM", "l2:50-1:35P" → "12:50-1:35P.M." · sin a. m./p. m. se deduce por la hora de fin
function horaLimpia(s) {
  const t = s.replace(/[OoQ]/g, '0').replace(/[lI|]/g, '1').replace(/[—–~_]/g, '-').replace(/\s+/g, '').replace(/[.;,](?=\d{2}(?!\d))/g, ':');
  const r = /(\d{1,2}):?(\d{2})[-.:]*(\d{1,2}):?(\d{2})[.:]*([AP4])?/i.exec(t);
  if (!r || +r[1] > 12 || +r[3] > 12 || +r[2] > 59 || +r[4] > 59 || !+r[1] || !+r[3]) return null;
  const ap = r[5] ? (r[5].toUpperCase() === 'P' ? 'P' : 'A') : (+r[3] >= 7 && +r[3] <= 11 ? 'A' : 'P');
  // "12:30-3:15" con bloques de 45 min es "2:30-3:15": sobra el primer dígito
  let h = +r[1];
  const dura = x => ((+r[3] % 12) * 60 + +r[4] - (x % 12) * 60 - +r[2] + 720) % 720;
  if (h > 9 && dura(h) > 100 && dura(h % 10) <= 100) h %= 10;
  return `${h}:${r[2]}-${+r[3]}:${r[4]}${ap}.M.`;
}
// Endereza la foto y la lleva a la escala del PDF de la UTP usando la fila de los días.
export function normalizarFotoHorario(items) {
  const it = (items || []).filter(i => i.str && i.str.trim()).map(i => ({ ...i, str: i.str.trim() }));
  const cab = [];
  for (const i of it) {
    const pal = i.str.split(/\s+/);
    pal.forEach((w, k) => { const d = diaParecido(w); if (d) cab.push({ d: DIAS_PDF[d], x: i.x + i.w * (k + .5) / pal.length, y: i.y, i }); });
  }
  // la fila con más días distintos a la misma altura
  let fila = [];
  for (const c of cab) {
    const f = cab.filter(o => Math.abs(o.y - c.y) < Math.max(c.i.h * 1.2, Math.abs(o.x - c.x) * .07));
    const u = [...new Map(f.map(o => [o.d, o])).values()];
    if (u.length > fila.length) fila = u;
  }
  if (fila.length < 3) return null;
  const recta = (px, py) => { const n = fila.length, mx = fila.reduce((a, o) => a + px(o), 0) / n, my = fila.reduce((a, o) => a + py(o), 0) / n; const m = fila.reduce((a, o) => a + (px(o) - mx) * (py(o) - my), 0) / fila.reduce((a, o) => a + (px(o) - mx) ** 2, 0); return { m, b: my - m * mx }; };
  const ang = Math.atan(recta(o => o.x, o => o.y).m), cos = Math.cos(ang), sen = Math.sin(ang);
  const giro = (x, y) => [x * cos + y * sen, -x * sen + y * cos];
  for (const o of fila) [o.x, o.y] = giro(o.x, o.y);
  const col = recta(o => o.d, o => o.x); // centro de cada día: b + m·día
  if (!(col.m > 0)) return null;
  const s = 70 / col.m, yCab = mediana(fila.map(o => o.y)) * s, usados = new Set(fila.map(o => o.i));
  const out = Object.entries(DIAS_PDF).map(([str, d]) => ({ str, x: (col.b + col.m * d) * s, y: yCab, w: 0 }));
  const borde = (col.b + col.m * .5) * s;
  for (const i of it) {
    if (usados.has(i)) continue;
    const [x, y] = giro(i.x, i.y), q = { str: i.str, x: x * s, y: y * s, w: i.w * s };
    if (q.y > yCab + 4 && q.x + q.w / 2 < borde) { const h = horaLimpia(q.str); if (!h) continue; q.str = h; q.w = Math.min(q.w, borde - q.x - 4); }
    out.push(q);
  }
  return out;
}
// Si no se leyó la hora de una fila, se deduce de las vecinas (bloques de 45 min cada 50).
function completarFilas(f, ys) {
  const ok = f.filter((x, i) => !i || x.ini > f[i - 1].ini);
  const out = [];
  const fila = (y, ini) => ({ y, ini, fin: ini + 45 });
  ok.forEach((x, i) => {
    const a = ok[i - 1], n = a ? Math.round((x.ini - a.ini) / 50) : 1;
    if (n > 1 && (x.y - a.y) / n > 20) for (let k = 1; k < n; k++) out.push(fila(a.y + (x.y - a.y) * k / n, a.ini + 50 * k));
    out.push(x);
  });
  const alto = mediana(out.slice(1).map((x, i) => x.y - out[i].y)) || 32;
  const arriba = Math.min(...ys), abajo = Math.max(...ys);
  for (let k = 0; k < 6 && arriba < out[0].y - alto * .6 && out[0].ini >= 470; k++) out.unshift(fila(out[0].y - alto, out[0].ini - 50));
  for (let k = 0; k < 6 && abajo > out[out.length - 1].y + alto * .85 && out[out.length - 1].ini < 1270; k++) { const u = out[out.length - 1]; out.push(fila(u.y + alto, u.ini + 50)); }
  return out;
}
// La misma materia leída con una letra distinta en otra celda es la misma: gana la más repetida.
function unificarNombres(crudas) {
  for (const c of crudas) c.nombre = c.nombre.replace(/[|\][{}!]/g, 'I').replace(/([A-ZÀ-Ý])\s+[l1I]{1,3}$/i, (m, a) => a + ' ' + 'I'.repeat(m.trim().split(/\s+/).pop().length));
  for (const c of crudas) c.key = clave(c.nombre);
  const n = {}; for (const c of crudas) n[c.key] = (n[c.key] || 0) + 1;
  const orden = Object.keys(n).sort((a, b) => n[b] - n[a]);
  const jefe = {};
  for (const k of orden) jefe[k] = orden.find(o => jefe[o] === o && distancia(o, k) <= Math.max(1, Math.floor(o.length * .2))) || k;
  const nom = {}; for (const c of crudas) if (jefe[c.key] === c.key) nom[c.key] ??= c.nombre;
  for (const c of crudas) if (jefe[c.key] !== c.key) { c.key = jefe[c.key]; c.nombre = nom[c.key]; }
  // dos bloques seguidos de la misma materia son la misma clase: lo que se leyó en uno completa al otro
  crudas.sort((a, b) => (a.dia - b.dia) || (a.ini - b.ini));
  crudas.forEach((c, i) => {
    const a = crudas[i - 1];
    if (!a || a.dia !== c.dia || a.key !== c.key || c.ini - a.fin > 10 || (a.aula && c.aula && a.aula !== c.aula)) return;
    if (a.tipo !== c.tipo) a.tipo = c.tipo = 'lab';
    a.aula = c.aula = a.aula || c.aula; a.grupo = c.grupo = a.grupo || c.grupo;
  });
}
function enLineas(l) {
  const o = l.slice().sort((a, b) => a.y - b.y);
  let n = 0; o.forEach((x, i) => { if (i && x.y - o[i - 1].y > x.h * .5) n++; x.l = n; });
  return o.sort((a, b) => (a.l - b.l) || (a.x - b.x));
}
// Calendario de semestrales desde una foto: cada fecha marca una fila; lo demás se reparte por altura y lado.
export function filasDeFotoSemestrales(items) {
  const it = (items || []).filter(i => i.str && i.str.trim());
  const fechas = [];
  for (const i of it) {
    const r = /(\d{1,2})\s*[\/|]\s*(\d{1,2})\s*[\/|]\s*(20\d{2})/.exec(i.str.replace(/[Oo](?=[\d\/])/g, '0').replace(/[lI](?=[\d\/])/g, '1'));
    if (!r) continue;
    const d = new Date(+r[3], r[2] - 1, +r[1]);
    if (d.getMonth() === r[2] - 1 && d.getDate() === +r[1]) fechas.push({ i, fecha: `${r[3]}-${pad(r[2])}-${pad(r[1])}`, x: i.x + i.w * Math.max(0, i.str.search(/\d{1,2}\s*[\/|]/)) / i.str.length, y: i.y });
  }
  if (!fechas.length) return [];
  // inclinación: las fechas están en una columna, así que se usa el giro de esa columna
  fechas.sort((a, b) => a.y - b.y);
  const u = fechas[fechas.length - 1], p = fechas[0], k = fechas.length > 1 ? (u.x - p.x) / (u.y - p.y) : 0;
  const alt = (x, y, f) => y + (x - f.x) * (Math.abs(k) < .2 ? k : 0);
  const paso = fechas.length > 1 ? mediana(fechas.slice(1).map((f, i) => f.y - fechas[i].y)) : Math.max(60, p.i.h * 3);
  const cajas = fechas.map(() => []);
  for (const i of it) for (const [n, w] of i.str.trim().split(/\s+/).entries()) {
    const pos = i.x + i.w * (i.str.indexOf(w) / i.str.length);
    const j = fechas.map((f, q) => [Math.abs(alt(pos, i.y, f) - f.y), q]).sort((a, b) => a[0] - b[0])[0];
    if (j[0] <= paso * .62) cajas[j[1]].push({ w, x: pos, y: alt(pos, i.y, fechas[j[1]]), n, h: i.h });
  }
  return fechas.map((f, q) => {
    const c = cajas[q];
    const fila = { codigo: '', nombre: '', aula: '', docente: '', fecha: f.fecha, ini: '', fin: '' };
    const aula = c.find(o => o.x < f.x && /^\d{1,2}[-–—]\d{2,4}$/.test(o.w)); if (aula) fila.aula = aula.w.replace(/[–—]/, '-');
    const hs = enLineas(c.filter(o => o.x >= f.x - 4 && /^(\d{1,2}[:.;]\d{2}.*|[AP]\.?\s?M?\.?)$/i.test(o.w))).map(o => o.w).join(' ').replace(/(\d)[.;](\d{2})(?!\d)/g, '$1:$2');
    const t = [...hs.matchAll(/(\d{1,2}):(\d{2})\s*([AP])?/gi)].filter(m => +m[1] <= 12 && +m[2] < 60).map(m => a24(m[1], m[2], (m[3] || (+m[1] >= 7 && +m[1] < 12 ? 'A' : 'P')).toUpperCase()));
    if (t.length >= 2 && t[1] > t[0]) { fila.ini = hm(t[0]); fila.fin = hm(t[1]); } else if (t.length) fila.ini = hm(t[0]);
    const cod = c.filter(o => o.x < f.x && /^\d{3,5}$/.test(o.w)).sort((a, b) => a.x - b.x)[0]; const primera = c.find(o => o.x < f.x && /[A-Za-zÀ-ÿ]{3}/.test(o.w)); if (cod && (!primera || cod.x < primera.x)) fila.codigo = cod.w;
    const tope = Math.min(f.x, ...c.filter(o => o.x < f.x && (o === aula || /^\d\w{2,3}\d{2,4}$/.test(o.w) || (/^\d{3,5}$/.test(o.w) && o !== cod))).map(o => o.x));
    const esPal = w => /[A-Za-zÀ-ÿ]{2}/.test(w) || /^[YEAIVX|l1]{1,3}$/i.test(w);
    const nom = enLineas(c.filter(o => o.x < tope - 2 && o !== cod && esPal(o.w) && !/^[a-zà-ÿ]{2,3}$/.test(o.w.replace(/l/g, 'L')))).map(o => o.w);
    fila.nombre = nom.map((w, i) => i && i === nom.length - 1 && /^[|lI1]{1,3}$/.test(w) ? 'I'.repeat(w.length) : w).join(' ').replace(/_/g, '').replace(/[|!]/g, 'I').trim();
    const doc = enLineas(c.filter(o => o.x > f.x && /^[A-Za-zÀ-ÿ'.]{2,},?$/.test(o.w) && !/^[ap]\.?m\.?$/i.test(o.w))).map(o => o.w).join(' ');
    fila.docente = doc.length <= 60 ? docenteBonito(doc) : '';
    return fila;
  }).filter(f => clave(f.nombre).length > 2);
}

// ---------- PDF del horario ----------
export function parseHorarioUTP(items, { foto = false } = {}) {
  const it = (items || []).filter(i => i && typeof i.str === 'string' && i.str.trim())
    .map(i => ({ ...i, s: i.str.trim(), p: i.p ?? 1, w: i.w || 0, cx: i.x + (i.w || 0) / 2 }));
  const crudas = [];
  for (const p of [...new Set(it.map(i => i.p))]) {
    const pi = it.filter(i => i.p === p);
    const cabeza = pi.filter(i => DIAS_PDF[may(i.s)]);
    if (cabeza.length < 3) continue;
    const yCab = mediana(cabeza.map(h => h.y));
    const cols = cabeza.filter(h => Math.abs(h.y - yCab) < 6).map(h => ({ dia: DIAS_PDF[may(h.s)], c: h.cx })).sort((a, b) => a.c - b.c);
    const cuerpo = pi.filter(i => i.y > yCab + 4);
    const etiquetas = cuerpo.filter(i => i.cx < cols[0].c && rangoHora(i.s));
    if (!etiquetas.length) continue;
    let filas = etiquetas.map(i => ({ y: i.y, ...rangoHora(i.s) })).sort((a, b) => a.y - b.y);
    if (foto) filas = completarFilas(filas, cuerpo.filter(i => i.cx > cols[0].c - 35 && clave(i.s).length > 2).map(i => i.y));
    const finHoras = Math.max(...etiquetas.map(i => i.x + i.w)) + 2;
    const celdas = cuerpo.filter(i => i.x >= finHoras);
    // borde izquierdo de cada columna: lo marcan los textos que están claramente bajo un día
    const izq = {};
    for (const i of celdas) {
      const d = cols.map(c => ({ c, d: Math.abs(i.cx - c.c) })).sort((a, b) => a.d - b.d);
      if (d.length === 1 || d[0].d < 0.5 * d[1].d) izq[d[0].c.dia] = Math.min(izq[d[0].c.dia] ?? Infinity, i.x);
    }
    const mitad = mediana(cols.filter(c => izq[c.dia] != null).map(c => c.c - izq[c.dia])) || 30;
    for (const c of cols) c.izq = izq[c.dia] ?? c.c - mitad;
    const columnaDe = i => cols.filter(c => c.izq <= i.x + 2).pop() || cols.slice().sort((a, b) => Math.abs(i.cx - a.c) - Math.abs(i.cx - b.c))[0];
    const filaDe = i => { let r = -1; filas.forEach((f, k) => { if (f.y - 4 <= i.y) r = k; }); return r; };
    const grupos = new Map();
    if (foto) {
      // En una foto las alturas no son exactas: cada celda termina en su línea de aula y va a la hora más cercana.
      const alto = mediana(filas.slice(1).map((f, k) => f.y - filas[k].y)) || 32;
      for (const c of cols) {
        const lista = celdas.filter(i => columnaDe(i) === c && clave(i.s)).sort((a, b) => a.y - b.y);
        let celda = null, ult = null, cerrada = false;
        for (const i of lista) {
          const mismaLinea = ult && Math.abs(i.y - ult.y) <= 4;
          if (!ult || (!mismaLinea && (cerrada || i.y - ult.y > alto * .74))) {
            const [d, r] = filas.map((f, k) => [Math.abs(f.y - i.y), k]).sort((a, b) => a[0] - b[0])[0];
            celda = null; cerrada = false;
            if (d <= alto * .6) { const k = `${c.dia}|${r}`; celda = grupos.get(k) || []; grupos.set(k, celda); }
          }
          celda?.push(i); ult = i;
          if (/\d{1,2}\s*-\s*\d{2,4}\s*$/.test(i.s) || /^au[lt1I]a/i.test(i.s)) cerrada = true;
        }
      }
    } else for (const i of celdas) {
      const r = filaDe(i);
      if (r < 0) continue;
      const k = `${columnaDe(i).dia}|${r}`;
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(i);
    }
    for (const [k, lista] of grupos) {
      const [dia, r] = k.split('|').map(Number);
      lista.sort((a, b) => (a.y - b.y) || (a.x - b.x));
      const lineas = [];
      for (const i of lista) {
        const ult = lineas[lineas.length - 1];
        if (ult && Math.abs(ult.y - i.y) <= (foto ? 4 : 2)) ult.s += ' ' + i.s; else lineas.push({ y: i.y, s: i.s });
      }
      let aula = '', nombre = '';
      for (const l of lineas) {
        const a = (foto ? /^au[lt1I]a\s*:?\s*(.+)$/i : /^aula\s*:?\s*(.+)$/i).exec(l.s);
        if (a) aula = a[1].trim();
        else if (!aula && /^\d{1,2}-\d{2,4}$/.test(l.s)) aula = l.s;
        else nombre += l.s; // las celdas son angostas: el texto se corta a mitad de palabra
      }
      nombre = nombre.replace(/\s+/g, ' ').trim();
      if (!clave(nombre)) continue;
      let tipo = 'teoria', grupo = '';
      const suf = /\(\s*([A-Za-z0-9]{1,3})\s*\)?\s*$/.exec(nombre);
      if (suf) {
        nombre = nombre.slice(0, suf.index).trim();
        let c = may(suf[1]);
        if (foto) c = { 8: 'B', 6: 'B', 4: 'A' }[c] || c; // confusiones comunes del lector
        if (c === 'L' || c === 'LAB' || (foto && /^[1I|]$/.test(c))) tipo = 'lab'; else grupo = c;
      }
      crudas.push({ nombre, key: clave(nombre), dia, ini: filas[r].ini, fin: filas[r].fin, aula, tipo, grupo });
    }
  }
  if (foto) unificarNombres(crudas);
  // unir bloques seguidos de la misma clase
  crudas.sort((a, b) => (a.dia - b.dia) || (a.ini - b.ini));
  const clases = [];
  for (const c of crudas) {
    const prev = clases[clases.length - 1];
    if (prev && prev.dia === c.dia && prev.key === c.key && prev.tipo === c.tipo && prev.aula === c.aula && prev.grupo === c.grupo && c.ini - prev.fin <= 10 && c.ini >= prev.fin) prev.fin = c.fin;
    else clases.push({ ...c });
  }
  // un nombre por materia: el que se leyó en una sola línea (tiene sus espacios)
  const porClave = new Map();
  for (const c of crudas) {
    const v = porClave.get(c.key) || [];
    v.push(c.nombre); porClave.set(c.key, v);
  }
  const materias = [...porClave].map(([key, v]) => {
    const mejor = v.slice().sort((a, b) => ((b.match(/ /g) || []).length - (a.match(/ /g) || []).length) || (a.length - b.length))[0];
    return { key, original: mejor, nombre: nombreBonito(mejor), clases: clases.filter(c => c.key === key).length };
  });
  return {
    semestre: semestreDe(it.map(i => i.s).join(' ')),
    materias,
    clases: clases.map(c => ({ ...c, ini: hm(c.ini), fin: hm(c.fin) })),
  };
}

// ---------- calendario de semestrales (texto pegado) ----------
// Sirve tanto si se copia como tabla (columnas separadas por tabuladores) como si llega una celda por línea.
export function parseSemestrales(texto) {
  const t = String(texto ?? '').replace(/ /g, ' ').replace(/\r/g, '');
  const fechas = [...t.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)];
  const RE_T = /^\s*(\d{1,2}):(\d{2})\s*([AP])\.?\s*M\.?\s*(?:-|–|a)\s*(\d{1,2}):(\d{2})\s*([AP])\.?\s*M\.?/i;
  const RE_FILA = /(?:^|\s)(\d{3,5})\s+([^\d\t\n]*?[A-Za-zÀ-ÿ][^\d\t\n]*?)\s+(\d{3,5})\s+(\S+)\s+(\S+)\s*$/;
  const filas = [];
  let cursor = 0;
  for (const f of fechas) {
    const d = +f[1], m = +f[2], y = +f[3];
    const dt = new Date(y, m - 1, d);
    if (dt.getMonth() !== m - 1 || dt.getDate() !== d) { cursor = f.index + f[0].length; continue; }
    const pre = t.slice(cursor, f.index);
    const finFecha = f.index + f[0].length;
    const mt = RE_T.exec(t.slice(finFecha));
    let ini = '', fin = '', despues = finFecha;
    if (mt) {
      const a = a24(mt[1], mt[2], mt[3].toUpperCase()), b = a24(mt[4], mt[5], mt[6].toUpperCase());
      if (b > a) { ini = hm(a); fin = hm(b); }
      despues = finFecha + mt[0].length;
    }
    const fila = { codigo: '', nombre: '', aula: '', docente: '', fecha: `${y}-${pad(m)}-${pad(d)}`, ini, fin };
    const mf = RE_FILA.exec(pre);
    let antes = '';
    if (mf) {
      fila.codigo = mf[1]; fila.nombre = mf[2].trim(); fila.aula = mf[5];
      antes = pre.slice(0, mf.index);
    } else {
      const aulas = [...pre.matchAll(/\b\d{1,2}-\d{2,4}\b/g)];
      fila.aula = aulas.length ? aulas[aulas.length - 1][0] : '';
      const trozos = [...pre.matchAll(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .,]{3,}/g)].map(x => x[0].trim())
        .filter(x => !/^(CODASIG|ASIGNATURA|CODHORA|GRUPO|AULA|FECHA|HORA|DOCENTE)\b/i.test(x));
      fila.nombre = trozos.length ? trozos[trozos.length - 1] : '';
      antes = '';
    }
    // lo que quedó antes de esta fila es el profesor de la fila anterior
    const prev = filas[filas.length - 1];
    if (prev && !prev.docente && antes.trim()) prev.docente = antes.trim().split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
    fila._despues = despues;
    filas.push(fila);
    cursor = despues;
  }
  const ult = filas[filas.length - 1];
  if (ult && !ult.docente) ult.docente = t.slice(ult._despues).split('\n').map(x => x.trim()).filter(Boolean)[0] || '';
  return filas.filter(f => clave(f.nombre)).map(({ _despues, ...f }) => ({
    ...f,
    docente: /[A-Za-zÀ-ÿ]/.test(f.docente) && f.docente.length <= 60 && !/\d{2}\/\d{2}\/\d{4}/.test(f.docente) ? docenteBonito(f.docente) : '',
  }));
}
