// Monitor SOX: SOXL y SOXS (bull y bear por tres del mismo índice de semiconductores)
// y los activos virtuales que los relacionan: la suma (SOXL + SOXS) y el cociente (SOXL / SOXS).
// Velas de 15 minutos del mercado de referencia (ventana móvil de 24 horas) y velas diarias
// (historia de 60 días), todo en UTC-4. Documentación del registro; no predice ni recomienda.
const ANFITRIONES = ['https://data-api.binance.vision', 'https://api.binance.com'];
const SIMBOLOS = { SOXL: 'SOXLBUSDT', SOXS: 'SOXSBUSDT' };

// Los tramos del día, entre punto de inflexión y punto de inflexión (horas del ciclo, UTC-4; 24+ = madrugada).
// Misma agenda que la página Mareas: los cortes son las horas críticas del reloj.
export const TRAMOS = [
  { nombre: 'Asia', desde: 20, hasta: 25.5 },
  { nombre: 'Cierre de Asia', desde: 25.5, hasta: 28 },
  { nombre: 'Europa', desde: 28, hasta: 29 },
  { nombre: 'Premercado', desde: 29, hasta: 33.5 },
  { nombre: 'Datos', desde: 33.5, hasta: 34.5 },
  { nombre: 'Nueva York, mañana', desde: 34.5, hasta: 36.5 },
  { nombre: 'Nueva York, tarde', desde: 36.5, hasta: 41 },
  { nombre: 'Extendido', desde: 41, hasta: 44 },
];

// El tramo de una hora UTC-4 (0-24); la noche de Asia cruza medianoche.
export function tramoEn(horaUTC4) {
  const h = horaUTC4 < 20 ? horaUTC4 + 24 : horaUTC4;
  for (let i = TRAMOS.length - 1; i >= 0; i--) if (h >= TRAMOS[i].desde) return TRAMOS[i];
  return TRAMOS[0];
}

const dos = (n) => String(n).padStart(2, '0');
const horaCorta = (t) => { const f = new Date(t - 4 * 3600000), h = f.getUTCHours(); return (h % 12 || 12) + ':' + dos(f.getUTCMinutes()) + (h < 12 ? ' am' : ' pm'); };
const numero = (x, d = 2) => x.toFixed(d).replace('.', ',');
const porcentaje = (x) => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(1).replace('.', ',') + ' %';
const horaUTC4 = (t) => ((t - 4 * 3600000) / 3600000) % 24;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaCorta = (t) => { const f = new Date(t); return DIAS[f.getUTCDay()] + ' ' + f.getUTCDate() + ' ' + MESES[f.getUTCMonth()]; };

/* ---------- series ---------- */

// Alinea dos juegos de velas por su instante de apertura; devuelve [{ t, l, s }] con el cierre de cada una.
export function alinearVelas(velasL, velasS) {
  const porT = new Map(velasL.map((v) => [v[0], +v[4]]));
  const salida = [];
  for (const v of velasS) if (porT.has(v[0])) salida.push({ t: v[0], l: porT.get(v[0]), s: +v[4] });
  return salida.sort((a, b) => a.t - b.t);
}

export const serieSuma = (puntos) => puntos.map((p) => ({ t: p.t, v: p.l + p.s }));
export const serieCociente = (puntos) => puntos.map((p) => ({ t: p.t, v: p.l / p.s }));

// Base 100 en el primer punto de la ventana: vuelve comparables dos series de precios distintos.
export function normaliza100(valores) {
  if (!valores.length) return [];
  const base = valores[0].v;
  return valores.map((p) => ({ t: p.t, v: (p.v / base) * 100 }));
}

// Alinea velas diarias por día y devuelve [{ t, aperturaL, cierreL, aperturaS, cierreS }].
export function alinearDiarias(velasL, velasS) {
  const porT = new Map(velasL.map((v) => [v[0], { a: +v[1], c: +v[4] }]));
  const salida = [];
  for (const v of velasS) {
    const l = porT.get(v[0]);
    if (l) salida.push({ t: v[0], aperturaL: l.a, cierreL: l.c, aperturaS: +v[1], cierreS: +v[4] });
  }
  return salida.sort((a, b) => a.t - b.t);
}

// Los días en que los dos cerraron por debajo de su apertura (días UTC).
// Cada entrada: { t, cambioL, cambioS, cambioSuma } en porcentaje; cambioSuma contra la suma del cierre anterior.
export function cayeronJuntos(diarias) {
  const salida = [];
  for (let i = 0; i < diarias.length; i++) {
    const d = diarias[i];
    const cambioL = (d.cierreL / d.aperturaL - 1) * 100, cambioS = (d.cierreS / d.aperturaS - 1) * 100;
    if (cambioL < 0 && cambioS < 0) {
      let cambioSuma = null;
      if (i > 0) cambioSuma = ((d.cierreL + d.cierreS) / (diarias[i - 1].cierreL + diarias[i - 1].cierreS) - 1) * 100;
      salida.push({ t: d.t, cambioL, cambioS, cambioSuma });
    }
  }
  return salida;
}

async function trae(ruta) {
  for (const h of ANFITRIONES) {
    try { const r = await fetch(h + ruta, { cache: 'no-cache' }); if (r.ok) return await r.json(); } catch { /* sigue el siguiente */ }
  }
  return null;
}

/* ---------- dibujo ---------- */
const NS = 'http://www.w3.org/2000/svg';
function el(nombre, atributos, texto) {
  const e = document.createElementNS(NS, nombre);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto != null) e.textContent = texto;
  return e;
}

// Gráfica de líneas sobre [t0, t1]. etiquetaX(t) pone las marcas del eje; pasoX su distancia.
// marcas: instantes que se señalan con un punto oro (los días en que cayeron juntos).
// tramos: sombrea los tramos del día al fondo (gráficas de 24 horas).
function dibujaGrafica(cont, { t0, t1, series, formatoY, etiquetaX, pasoX, marcas = [], tramos = false, alto = 300, fijo = null }) {
  cont.textContent = '';
  const ANCHO = 1200, ALTO = alto, ML = 70, MR = 26, MT = tramos ? 34 : 18, MB = 34;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  const X = (t) => ML + ((t - t0) / (t1 - t0)) * (ANCHO - ML - MR);
  let min = Infinity, max = -Infinity;
  for (const s of series) for (const p of s.datos) { if (p.v < min) min = p.v; if (p.v > max) max = p.v; }
  if (!isFinite(min)) return;
  // Escala medible: con `fijo` ({ min, max, paso }) el rango es fijo y solo se amplía si los datos se salen;
  // sin él, el rango se redondea a un paso limpio. Hay una línea de referencia por paso.
  let paso;
  if (fijo) {
    paso = fijo.paso;
    let lo = fijo.min, hi = fijo.max;
    while (min < lo) lo -= paso;
    while (max > hi) hi += paso;
    min = lo; max = hi;
  } else {
    const crudo = ((max - min) || 1) / 5, mag = Math.pow(10, Math.floor(Math.log10(crudo)));
    paso = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= crudo);
    min = Math.floor(min / paso) * paso; max = Math.ceil(max / paso) * paso;
  }
  const Y = (v) => MT + (1 - (v - min) / (max - min)) * (ALTO - MT - MB);

  const ahora = Date.now();
  if (tramos) {
    const tonos = ['#151a27', '#10141f'];
    let tramoPrevio = null, inicioBanda = t0, indice = 0;
    const bandas = [];
    for (let t = t0; t <= t1; t += 900000) {
      const tr = tramoEn(horaUTC4(t));
      if (tramoPrevio && tr !== tramoPrevio) { bandas.push({ desde: inicioBanda, hasta: t, tramo: tramoPrevio, i: indice++ }); inicioBanda = t; }
      tramoPrevio = tr;
    }
    if (tramoPrevio) bandas.push({ desde: inicioBanda, hasta: t1, tramo: tramoPrevio, i: indice });
    const tramoActual = tramoEn(horaUTC4(ahora));
    for (const b of bandas) {
      svg.append(el('rect', { x: X(b.desde), y: MT, width: Math.max(0, X(b.hasta) - X(b.desde)), height: ALTO - MT - MB, fill: tonos[b.i % 2] }));
      if (b.tramo === tramoActual && ahora >= b.desde && ahora <= b.hasta) svg.append(el('rect', { x: X(b.desde), y: MT, width: Math.max(0, X(Math.min(b.hasta, ahora)) - X(b.desde)), height: 3, fill: '#c2a15a' }));
      if (X(b.hasta) - X(b.desde) > 70) {
        const nombre = b.tramo.nombre.replace('Nueva York, ', 'NY ');
        svg.append(el('text', { x: (X(b.desde) + X(b.hasta)) / 2, y: MT + 14, 'text-anchor': 'middle', 'font-size': 11, fill: '#7d8494' }, nombre));
      }
    }
  }

  const nLineas = Math.round((max - min) / paso);
  for (let i = 0; i <= nLineas; i++) {
    const v = min + i * paso;
    const mayor = fijo ? Math.abs(v / 5 - Math.round(v / 5)) < 1e-9 : true;
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: mayor ? '#323b52' : '#232a3a', 'stroke-width': 1 }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': mayor ? 12 : 10, fill: mayor ? '#b4bac6' : '#7d8494' }, formatoY(v)));
  }

  const primera = Math.ceil(t0 / pasoX) * pasoX;
  for (let t = primera; t <= t1; t += pasoX) {
    svg.append(el('line', { x1: X(t), y1: ALTO - MB, x2: X(t), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(t), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, etiquetaX(t)));
  }

  for (const s of series) {
    let d = '';
    s.datos.forEach((p, i) => { d += (i === 0 ? 'M ' : ' L ') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); });
    svg.append(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    const u = s.datos[s.datos.length - 1];
    if (u) svg.append(el('circle', { cx: X(u.t), cy: Y(u.v), r: 3.5, fill: s.color }));
  }

  // Puntos oro: los días en que los dos cayeron juntos.
  for (const s of series.slice(0, 1)) {
    for (const m of marcas) {
      const p = s.datos.find((q) => q.t === m);
      if (p) {
        svg.append(el('circle', { cx: X(p.t), cy: Y(p.v), r: 5, fill: '#c2a15a' }));
        svg.append(el('circle', { cx: X(p.t), cy: Y(p.v), r: 8.5, fill: 'none', stroke: '#c2a15a', 'stroke-width': 1, opacity: 0.7 }));
      }
    }
  }

  if (ahora >= t0 && ahora <= t1) svg.append(el('line', { x1: X(ahora), y1: MT, x2: X(ahora), y2: ALTO - MB, stroke: '#c2a15a', 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.8 }));
  cont.append(svg);
}

/* ---------- página ---------- */
function pintaStats(cajaStats, items) {
  cajaStats.innerHTML = '';
  for (const it of items) {
    const caja = document.createElement('div');
    caja.className = 'stat';
    const n = document.createElement('p'); n.className = 'stat-nombre'; n.textContent = it.nombre;
    const v = document.createElement('p'); v.className = 'stat-valor'; v.textContent = it.valor;
    const c = document.createElement('p'); c.className = 'stat-cambio ' + (it.cambio >= 0 ? 'sube' : 'baja'); c.textContent = porcentaje(it.cambio) + ' en 24 h';
    caja.append(n, v, c);
    cajaStats.append(caja);
  }
}

// Erosión: cuánto cae la raíz de SOXL x SOXS (el nivel "neutro" del par). Con ambos fondos, el vaivén
// resta eso; un fondo solo pierde por vaivén aproximadamente 2/3 de eso (SOXL) o 4/3 de eso (SOXS).
const COMISION = 0.20; // 0,10 % de entrada + 0,10 % de salida
export const raizPar = (l, s) => Math.sqrt(l * s);
export const erosionPct = (ahora, ref) => (raizPar(ahora.l, ahora.s) / raizPar(ref.l, ref.s) - 1) * 100;
export const porPata = (e) => ({ SOXL: e * 2 / 3, SOXS: e * 4 / 3 });
const hora12 = (h, m) => (h % 12 || 12) + ':' + dos(m) + (h < 12 ? ' am' : ' pm');
// Instante UTC (ms) de una hora local (UTC-4) del día local de `t`, con desfase de días.
const localA = (t, dias, h, m) => { const f = new Date(t - 4 * 3600000); return Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate() + dias, h + 4, m); };

// Referencia aparte: de lo que cae en las últimas 24 horas, cuánto ocurre con la bolsa abierta (lunes a viernes,
// 10:30 am a 5:00 pm, hora local UTC-4) y cuánto con la bolsa cerrada (mercado delgado: ruido).
const enSesion = (t) => {
  const f = new Date(t - 4 * 3600000), w = f.getUTCDay(), m = f.getUTCHours() * 60 + f.getUTCMinutes();
  return w !== 0 && w !== 6 && m >= 630 && m + 15 <= 1020;
};
const pcEros = (x) => (x >= 0 ? '+' : '\u2212') + Math.abs(x).toFixed(2).replace('.', ',') + ' %';
function tablaEros(titulo, filas) {
  const caja = document.createElement('div');
  const t = document.createElement('p'); t.className = 'erosion-titulo'; t.textContent = titulo;
  const tabla = document.createElement('table');
  const cab = tabla.createTHead().insertRow();
  for (const x of ['', 'SOXL', 'SOXS']) { const th = document.createElement('th'); th.textContent = x; cab.append(th); }
  const cuerpo = tabla.createTBody();
  for (const [nombre, e] of filas) {
    const fila = cuerpo.insertRow(), p = porPata(e);
    [nombre, pcEros(p.SOXL), pcEros(p.SOXS)].forEach((x, i) => { const c = fila.insertCell(); c.textContent = x; if (i > 0) c.className = 'num'; });
  }
  caja.append(t, tabla);
  return caja;
}

function pintaErosion(caja, puntos, diarias, ahora) {
  const filas = [];
  const v = puntos.slice(-96);
  if (v.length === 96) filas.push(['24 horas', erosionPct(v[95], v[0])]);
  caja.hidden = !filas.length;
  caja.innerHTML = '';
  if (!filas.length) return;
  caja.append(tablaEros('Erosi\u00f3n', filas));
}

// Tres lecturas del mismo par, cada curva con su propio mínimo y máximo de la ventana, de -100 % a +100 %.
// normal: centro = (mín + máx) / 2. log: centro = raíz(mín x máx), distancia en logaritmos.
function curvaPct(datos, modo) {
  let min = Infinity, max = -Infinity;
  for (const p of datos) { if (p.v < min) min = p.v; if (p.v > max) max = p.v; }
  const normal = modo === 'normal';
  const m = normal ? (min + max) / 2 : Math.sqrt(min * max);
  const h = normal ? (max - min) / 2 : Math.log(Math.sqrt(max / min));
  return datos.map((p) => {
    const d = h > 0 ? (normal ? (p.v - m) / h : Math.log(p.v / m) / h) : 0;
    return { t: p.t, v: Math.max(-100, Math.min(100, d * 100)) };
  });
}
function graficasEspejo(sufijo, t0, t1, serieL, serieS, etiquetaX, pasoX) {
  const pc = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(Math.round(v)) + ' %';
  const base = { t0, t1, tramos: true, formatoY: pc, etiquetaX, pasoX, fijo: { min: -100, max: 100, paso: 25 } };
  const verde = '#7fb069', rojo = '#c46a5a';
  const lL = curvaPct(serieL, 'log'), lS = curvaPct(serieS, 'log');
  dibujaGrafica(document.getElementById('g-le-' + sufijo), { ...base, series: [{ datos: lL, color: verde }, { datos: lS, color: rojo }] });

}

// Franjas centradas en 0: rango 24 h (azul) y erosión del corto (roja) y del largo (verde), grosor lineal.
function franjas(cont, pts, nVent, etiquetaX, pasoX) {
const N = 96, d = [];
for (let i = N; i < pts.length; i++) {
const a = pts[i - N], b = pts[i], v = pts.slice(i - N + 1, i + 1);
const m = (Math.log(b.l / a.l) + Math.log(b.s / a.s)) / 3;
const rg = (x) => { const w = v.map((p) => p[x]); return (Math.max(...w) - Math.min(...w)) / (w.reduce((s, y) => s + y, 0) / w.length) * 100; };
d.push({ t: b.t, r: (rg('l') + rg('s')) / 2, eL: Math.abs(Math.exp(m) - 1) * 100, eS: Math.abs(Math.exp(2 * m) - 1) * 100 });
}
const datos = d.slice(-nVent);
if (!datos.length) return;
cont.textContent = '';
const ANCHO = 1200, ALTO = 320, ML = 70, MR = 26, MT = 18, MB = 34;
const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
svg.style.width = '100%';
const t0 = datos[0].t, t1 = datos[datos.length - 1].t + 900000;
const X = (t) => ML + ((t - t0) / (t1 - t0)) * (ANCHO - ML - MR);
const mx = Math.max(...datos.map((p) => p.r));
const paso = mx > 40 ? 20 : mx > 20 ? 10 : 5;
const tope = Math.ceil(mx / paso) * paso;
const Y = (h) => MT + (0.5 - h / tope) * (ALTO - MT - MB);
for (let g = 0; g <= tope; g += paso) {
for (const s of (g ? [1, -1] : [1])) {
svg.append(el('line', { x1: ML, y1: Y(s * g / 2), x2: ANCHO - MR, y2: Y(s * g / 2), stroke: g ? '#323b52' : '#6b7285', 'stroke-width': 1 }));
svg.append(el('text', { x: ML - 8, y: Y(s * g / 2) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#b4bac6' }, g + ' %'));
}
}
for (let t = Math.ceil(t0 / pasoX) * pasoX; t <= t1; t += pasoX) {
svg.append(el('line', { x1: X(t), y1: ALTO - MB, x2: X(t), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
svg.append(el('text', { x: X(t), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, etiquetaX(t)));
}
const poli = (k, col) => {
let s = '';
datos.forEach((p, i) => { s += (i ? ' L ' : 'M ') + X(p.t).toFixed(1) + ' ' + Y(p[k] / 2).toFixed(1); });
for (let i = datos.length - 1; i >= 0; i--) s += ' L ' + X(datos[i].t).toFixed(1) + ' ' + Y(-datos[i][k] / 2).toFixed(1);
svg.append(el('path', { d: s + ' Z', fill: col }));
};
poli('r', '#3d6fb6'); poli('eS', '#d9534f'); poli('eL', '#7fdc5a');
const ahora = Date.now();
if (ahora >= t0 && ahora <= t1) svg.append(el('line', { x1: X(ahora), y1: MT, x2: X(ahora), y2: ALTO - MB, stroke: '#c2a15a', 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.8 }));
cont.append(svg);
}
async function pintar() {
  const estado = document.getElementById('estado');
  const cajaStats = document.getElementById('stats');
  const cajaLectura = document.getElementById('lectura');
  const [kL, kS, dL, dS] = await Promise.all([
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=15m&limit=288'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=15m&limit=288'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=1d&limit=60'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=1d&limit=60'),
  ]);
  const puntos2 = kL && kS ? alinearVelas(kL, kS) : []; // 3 días, velas de 15 minutos
  const puntos = puntos2.slice(-96); // ventana de 24 horas
  const diarias = dL && dS ? alinearDiarias(dL, dS) : [];
  const ahora = Date.now();
  if (!puntos.length) {
    estado.textContent = 'No se pudo cargar el precio ahora.';
    return;
  }
  const tramo = tramoEn(horaUTC4(ahora));
  estado.textContent = 'Actualizado a las ' + horaCorta(ahora);
  document.getElementById('tramo-actual').textContent = 'Franja actual: ' + tramo.nombre;

  const ultimo = puntos[puntos.length - 1], primero = puntos[0];
  const suma = serieSuma(puntos), cociente = serieCociente(puntos);
  const cambioL = (ultimo.l / primero.l - 1) * 100, cambioS = (ultimo.s / primero.s - 1) * 100;
  const cambioSuma = (suma[suma.length - 1].v / suma[0].v - 1) * 100;
  const cambioCoc = (cociente[cociente.length - 1].v / cociente[0].v - 1) * 100;

  pintaStats(cajaStats, [
    { nombre: 'SOXL', valor: numero(ultimo.l), cambio: cambioL },
    { nombre: 'SOXS', valor: numero(ultimo.s), cambio: cambioS },
    { nombre: 'SOXL + SOXS', valor: numero(suma[suma.length - 1].v), cambio: cambioSuma },
    { nombre: 'SOXL / SOXS', valor: numero(cociente[cociente.length - 1].v, 3), cambio: cambioCoc },
  ]);

  pintaErosion(document.getElementById('erosion'), puntos2, diarias, ahora);
  const juntos = cayeronJuntos(diarias.slice(0, -1)); // solo días cerrados
  // La jornada en curso (día UTC, desde las 8:00 pm de ayer): ¿están cayendo los dos a la vez?
  const hoy = diarias[diarias.length - 1];
  const hoyL = hoy ? (hoy.cierreL / hoy.aperturaL - 1) * 100 : 0;
  const hoyS = hoy ? (hoy.cierreS / hoy.aperturaS - 1) * 100 : 0;
  const hoyDoble = hoy && hoyL < 0 && hoyS < 0;
  const cajaDoble = document.getElementById('hoy-doble');
  if (hoyDoble) {
    cajaDoble.hidden = false;
    cajaDoble.innerHTML = '';
    const t = document.createElement('p');
    t.className = 'doble-titulo';
    t.textContent = 'Caída doble en curso';
    const d = document.createElement('p');
    d.textContent = 'Desde las 8:00 pm de ayer, SOXL ' + porcentaje(hoyL) + ' y SOXS ' + porcentaje(hoyS) + ': los dos a la baja a la vez.';
    cajaDoble.append(t, d);
  } else {
    cajaDoble.hidden = true;
    cajaDoble.innerHTML = '';
  }
  const lineas = [];
  lineas.push('En la ventana de 24 horas, SOXL ' + porcentaje(cambioL) + ' y SOXS ' + porcentaje(cambioS) + '.');
  if (hoyDoble) {
    lineas.push('La jornada de hoy trae una caída doble: SOXL ' + porcentaje(hoyL) + ' y SOXS ' + porcentaje(hoyS) + ' desde las 8:00 pm de ayer.');
  }
  if (Math.abs(cambioCoc) < 0.3) lineas.push('El cociente apenas se mueve: bull y bear van parejos en la ventana.');
  else lineas.push('El cociente ' + (cambioCoc >= 0 ? 'sube' : 'baja') + ' ' + Math.abs(cambioCoc).toFixed(1).replace('.', ',') + ' % en 24 horas: ' + (cambioCoc >= 0 ? 'SOXL le gana terreno a SOXS.' : 'SOXS le gana terreno a SOXL.'));
  cajaLectura.innerHTML = '';
  for (const l of lineas) { const p = document.createElement('p'); p.textContent = l; cajaLectura.append(p); }

  // Historia diaria: la suma con los días de caída doble marcados en oro, y el cociente.
  if (diarias.length > 2) {
    const t0d = diarias[0].t, t1d = diarias[diarias.length - 1].t + 86400000;
    const pcd = diarias.map((d) => Math.sqrt(d.cierreL * d.cierreS)), propLd = diarias.map((d, i) => ({ t: d.t, v: d.cierreL / pcd[i] })), propSd = diarias.map((d, i) => ({ t: d.t, v: d.cierreS / pcd[i] }));
    const cocienteDiario = diarias.map((d) => ({ t: d.t, v: d.cierreL / d.cierreS }));
    dibujaGrafica(document.getElementById('g-prop-historia'), {
      t0: t0d, t1: t1d, series: [{ datos: propLd, color: '#7fb069' }, { datos: propSd, color: '#c46a5a' }],
      formatoY: (v) => numero(v, 2), etiquetaX: fechaCorta, pasoX: 7 * 86400000,
      alto: 300,
    });
    dibujaGrafica(document.getElementById('g-cociente-historia'), {
      t0: t0d, t1: t1d, series: [{ datos: cocienteDiario, color: '#7f9fc4' }],
      formatoY: (v) => numero(v, 2), etiquetaX: fechaCorta, pasoX: 7 * 86400000,
    });
    const difDiaria = diarias.map((d, i) => ({ t: d.t, v: (d.cierreL - d.cierreS) / pcd[i] }));
    const productoDiario = diarias.map((d) => ({ t: d.t, v: Math.sqrt(d.cierreL * d.cierreS) }));
    dibujaGrafica(document.getElementById('g-dif-historia'), {
      t0: t0d, t1: t1d, series: [{ datos: difDiaria, color: '#b58bb5' }],
      formatoY: (v) => numero(v, 2), etiquetaX: fechaCorta, pasoX: 7 * 86400000,
    });
    dibujaGrafica(document.getElementById('g-producto-historia'), {
      t0: t0d, t1: t1d, series: [{ datos: productoDiario, color: '#6fb5a8' }],
      formatoY: (v) => numero(v, 1), etiquetaX: fechaCorta, pasoX: 7 * 86400000,
    });
  }

  // Ventana de 24 horas, velas de 15 minutos, con los tramos sombreados.
  const t0 = puntos[0].t, t1 = puntos[puntos.length - 1].t + 900000;
  const serieL = puntos.map((p) => ({ t: p.t, v: p.l })), serieS = puntos.map((p) => ({ t: p.t, v: p.s }));
  const pcD = puntos.map((p) => Math.sqrt(p.l * p.s)), propLD = puntos.map((p, i) => ({ t: p.t, v: p.l / pcD[i] })), propSD = puntos.map((p, i) => ({ t: p.t, v: p.s / pcD[i] })), difD = puntos.map((p, i) => ({ t: p.t, v: (p.l - p.s) / pcD[i] }));
  dibujaGrafica(document.getElementById('g-prop-dia'), { t0, t1, series: [{ datos: propLD, color: '#7fb069' }, { datos: propSD, color: '#c46a5a' }], formatoY: (v) => numero(v, 2), etiquetaX: horaCorta, pasoX: 7200000, tramos: true });
  dibujaGrafica(document.getElementById('g-cociente-dia'), { t0, t1, series: [{ datos: cociente, color: '#7f9fc4' }], formatoY: (v) => numero(v, 3), etiquetaX: horaCorta, pasoX: 7200000, tramos: true });
  const producto = puntos.map((p) => ({ t: p.t, v: Math.sqrt(p.l * p.s) }));
  dibujaGrafica(document.getElementById('g-dif-dia'), { t0, t1, series: [{ datos: difD, color: '#b58bb5' }], formatoY: (v) => numero(v, 2), etiquetaX: horaCorta, pasoX: 7200000, tramos: true });
  dibujaGrafica(document.getElementById('g-producto-dia'), { t0, t1, series: [{ datos: producto, color: '#6fb5a8' }], formatoY: (v) => numero(v), etiquetaX: horaCorta, pasoX: 7200000, tramos: true });
  // Precios reales superpuestos en una sola escala, sin normalizar.
  dibujaGrafica(document.getElementById('g-precios'), {
    t0, t1, tramos: true,
    series: [{ datos: serieL, color: '#7fb069' }, { datos: serieS, color: '#c46a5a' }],
    formatoY: (v) => numero(v, 0), etiquetaX: horaCorta, pasoX: 7200000, fijo: { min: 35, max: 50, paso: 1 },
  });

  graficasEspejo('dia', t0, t1, serieL, serieS, horaCorta, 7200000);
  const dH = (t) => { const f = new Date(t - 4 * 3600000); return DIAS[f.getUTCDay()] + ' ' + horaCorta(t); };
  const [kL3, kS3] = await Promise.all([trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=15m&limit=384'), trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=15m&limit=384')]);
  const p3 = kL3 && kS3 ? alinearVelas(kL3, kS3) : [];
  if (p3.length > 192) { franjas(document.getElementById('g-fr-dia'), p3, 96, horaCorta, 7200000); franjas(document.getElementById('g-fr-2d'), p3, Math.min(288, p3.length - 96), dH, 43200000); }

  // Las mismas tres con ventana de 3 días.
  if (puntos2.length > puntos.length) {
    const t02 = puntos2[0].t, t12 = puntos2[puntos2.length - 1].t + 900000;
    const diaHora = (t) => { const f = new Date(t - 4 * 3600000); return DIAS[f.getUTCDay()] + ' ' + horaCorta(t); };
    const suma2 = serieSuma(puntos2), cociente2 = serieCociente(puntos2);
    const serieL2 = puntos2.map((p) => ({ t: p.t, v: p.l })), serieS2 = puntos2.map((p) => ({ t: p.t, v: p.s }));
    const pc2 = puntos2.map((p) => Math.sqrt(p.l * p.s)), propL2 = puntos2.map((p, i) => ({ t: p.t, v: p.l / pc2[i] })), propS2 = puntos2.map((p, i) => ({ t: p.t, v: p.s / pc2[i] })), dif2 = puntos2.map((p, i) => ({ t: p.t, v: (p.l - p.s) / pc2[i] }));
    dibujaGrafica(document.getElementById('g-prop-2d'), { t0: t02, t1: t12, series: [{ datos: propL2, color: '#7fb069' }, { datos: propS2, color: '#c46a5a' }], formatoY: (v) => numero(v, 2), etiquetaX: diaHora, pasoX: 43200000, tramos: true });
    dibujaGrafica(document.getElementById('g-cociente-2d'), { t0: t02, t1: t12, series: [{ datos: cociente2, color: '#7f9fc4' }], formatoY: (v) => numero(v, 3), etiquetaX: diaHora, pasoX: 43200000, tramos: true });
    const producto2 = puntos2.map((p) => ({ t: p.t, v: Math.sqrt(p.l * p.s) }));
    dibujaGrafica(document.getElementById('g-dif-2d'), { t0: t02, t1: t12, series: [{ datos: dif2, color: '#b58bb5' }], formatoY: (v) => numero(v, 2), etiquetaX: diaHora, pasoX: 43200000, tramos: true });
    dibujaGrafica(document.getElementById('g-producto-2d'), { t0: t02, t1: t12, series: [{ datos: producto2, color: '#6fb5a8' }], formatoY: (v) => numero(v), etiquetaX: diaHora, pasoX: 43200000, tramos: true });
    dibujaGrafica(document.getElementById('g-precios-2d'), {
      t0: t02, t1: t12, tramos: true,
      series: [{ datos: serieL2, color: '#7fb069' }, { datos: serieS2, color: '#c46a5a' }],
      formatoY: (v) => numero(v, 0), etiquetaX: diaHora, pasoX: 43200000, fijo: { min: 35, max: 50, paso: 1 },
    });
    graficasEspejo('2d', t02, t12, serieL2, serieS2, diaHora, 43200000);
  }
}

if (typeof document !== 'undefined') {
  pintar();
  setInterval(pintar, 60000); // repinta cada minuto: la vela en curso se actualiza en vivo (3-dic-2026)
}
