// Monitor SOX: SOXL y SOXS (bull y bear por tres del mismo índice de semiconductores)
// y los activos virtuales que los relacionan: la suma (SOXL + SOXS) y el cociente (SOXL / SOXS).
// Espejo y doble franja con velas cerradas de 1 minuto (ventanas de 15 horas y 1 día); rango, erosión y
// franjas con velas de 15 minutos (ventana móvil de 24 horas); y velas diarias (historia de 60 días), todo
// en UTC-4. Documentación del registro; no predice ni recomienda.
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
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
// Doble franja (6-dic-2026; banda fija desde el 10-dic-2026, pedido del dueño): ventana de 15 h, o sea 900 velas
// de 1 minuto cerradas, y eje = raíz de máx × mín de la razón SOXL/SOXS en esa ventana. Apagado si el ancho del
// rango es menor que 3 %. El disparo es uno solo: la banda fija de ±4 % del eje (FIJO = 0,04), verde
// arriba y roja abajo; cruzar el verde hacia arriba cambia a SOXL y la roja hacia abajo, a SOXS. Las constantes
// salen de la tabla de docs/metodo-sox.md. Dos gráficas (15 horas y 1 día), cada una con el eje en dorado
// brillante y todas las líneas de referencia prolongadas en horizontal, con su último valor vigente, hasta el
// extremo derecho; el rango 15 h en dorado apagado (los dos extremos del rango). Siete líneas: razón, eje,
// rango 15 h (2), banda fija (2) y la curva neta de precio (11-dic-2026, pedido del dueño): el precio de la
// ficha que se tiene desde la vela del cruce, pasado al cuadro de la banda y ya con la fricción de la entrada
// pagada, en violeta; nace 0,4 % bajo el eje en el cruce y toca el borde verde con +4 % de precio neto. Fuera
// el adorno y la doble línea (la banda variable y la referencia de
// ±2,5 %). La escala mínima es la de la banda fija y se abre solo si algo queda fuera. Solo lectura: no cambia
// otras gráficas. La línea de la razón y todo lo que sale de la ventana se calcula con las mismas velas de 1
// minuto cerradas.
function metodoDoble(fina) {
  // Constantes del método, en un solo sitio:
  //   PISO = 0,03: rango 15 h mínimo; por debajo el método se apaga y mantiene la posición.
  //   FIJO = 0,04: la banda fija y el único disparo, a ±4 % del eje (8 % de borde a borde),
  //   fijada directa por el dueño el 11-dic-2026.
  const N = 900, PISO = 0.03, FIJO = 0.04;
  const pts = fina && fina.length && fina[fina.length - 1].t + 60000 > Date.now() ? fina.slice(0, -1) : (fina || []);
  if (pts.length < N + 8) return;
  const lr = pts.map((p) => Math.log(p.l / p.s)), d = [];
  let pos = 1, desde = null, modo = '', ran = 0, cruce = null, k0 = 0, p0 = 0;
  for (let i = N - 1; i < pts.length; i++) {
    let mn = Infinity, mx = -Infinity;
    for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
    const c = (mx + mn) / 2, h = (mx - mn) / 2, eje = Math.exp(c), r = Math.exp(lr[i]), antes = pos;
    const distancia = 2 * h;
    ran = (Math.exp(mx) - Math.exp(mn)) / eje;
    // Disparo único (10-dic-2026; ancho al 4 % el 11-dic-2026): la banda fija de ±4 % del eje, con el método despierto (rango 15 h de 3 % o más).
    modo = distancia < PISO ? 'apagado' : 'fija';
    if (modo === 'fija') { if (r >= eje * (1 + FIJO)) pos = 1; else if (r <= eje * (1 - FIJO)) pos = -1; }
    if (pos !== antes) { desde = pts[i].t; cruce = r; k0 = i; p0 = pos === 1 ? pts[i].l : pts[i].s; }
    d.push({ t: pts[i].t, r, c: eje, vu: Math.exp(c + h), vl: Math.exp(c - h), fv: eje * (1 + FIJO), fr: eje * (1 - FIJO) });
  }
  // Curva neta de precio (11-dic-2026, pedido del dueño): el precio de la ficha que se tiene desde la vela
  // del cruce, pasado al cuadro de la banda: eje × (1 + (desviación − 0,4) / 100), con la fricción de la
  // entrada ya pagada (cada cambio paga 0,4 una vez y sirve de salida y de entrada). Sin voltear signo: la
  // ficha que se tiene sube cuando va bien, sea verde o roja. Nace 0,4 % bajo el eje en el cruce y toca el
  // borde verde con +4 % de precio neto. Empieza en la vela del cruce y llega hasta la última vela.
  const neta = cruce === null ? [] : d.slice(k0 - (N - 1)).map((p, j) => {
    const q = pts[k0 + j], precio = pos === 1 ? q.l : q.s;
    return { t: p.t, v: p.c * (1 + (((precio / p0) - 1) * 100 - 0.4) / 100) };
  });
  const dia = (t) => { const f = new Date(t - 4 * 3600000); return DIAS[f.getUTCDay()] + ' ' + horaCorta(t); };
  const pinta = (id, v, paso) => {
    const c = document.getElementById(id); if (!c || v.length < 2) return;
    const ds = (k) => v.map((p) => ({ t: p.t, v: p[k] }));
    const serieR = ds('r'), t1 = v[v.length - 1].t + 60000;
    const ext = (arr) => arr.length ? arr.concat([{ t: t1, v: arr[arr.length - 1].v }]) : arr;
    const todos = v.flatMap((p) => [p.vu, p.vl, p.fv, p.fr, p.r]).concat(serieR.map((p) => p.v));
    const netaV = neta.filter((p) => p.t >= v[0].t); // la curva neta recortada a la ventana de esta gráfica
    if (netaV.length) todos.push(...netaV.map((p) => p.v));
    const lo = Math.min(...todos, ...v.map((p) => p.c * (1 - FIJO))), hi = Math.max(...todos, ...v.map((p) => p.c * (1 + FIJO)));
    const pad = (hi - lo) * 0.08, mn0 = lo - pad, mx0 = hi + pad;
    // Siete líneas: la banda fija (verde y roja), el rango 15 h (dos doradas apagadas), el eje, la curva neta
    // de precio (violeta) y la razón. La razón va al final, para que quede encima de todas.
    const series = [
      { datos: ext(ds('fv')), color: '#00ff00', ancho: 1.6 }, { datos: ext(ds('fr')), color: '#ff0000', ancho: 1.6 },
      { datos: ext(ds('vu')), color: '#c8a23d' }, { datos: ext(ds('vl')), color: '#c8a23d' },
      { datos: ext(ds('c')), color: '#ffe066' },
      { datos: netaV, color: '#B388FF', ancho: 1.3 },
      { datos: serieR, color: '#e8e3d3' },
    ].filter(Boolean);
    dibujaGrafica(c, { t0: v[0].t, t1, formatoY: (x) => x.toFixed(3).replace('.', ','), etiquetaX: dia, pasoX: paso, fijo: { min: mn0, max: mx0, paso: (mx0 - mn0) / 4 }, series });
  };
  pinta('g-dbl-v15h', d.slice(-900), 7200000);
  pinta('g-dbl-v1d', d.slice(-1440), 7200000);
  // Estado vivo del método para la gráfica de la comprobación: la ficha que se tiene y su precio de cruce.
  return { pos, p0, desde };
}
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

// Velas de 1 minuto, de la más nueva hacia atrás, en tandas de 1000 (el tope de una petición de klines).
async function velas1m(simbolo, n) {
  const salida = [];
  let fin = null;
  while (salida.length < n) {
    const falta = Math.min(1000, n - salida.length);
    const j = await trae('/api/v3/klines?symbol=' + simbolo + '&interval=1m&limit=' + falta + (fin ? '&endTime=' + fin : ''));
    if (!j || !j.length) break;
    salida.unshift(...j);
    if (j.length < falta) break;
    fin = j[0][0] - 1;
  }
  return salida;
}

// Las velas de 1 minuto de la razón: la ventana entera se pide una sola vez y después cada vuelta completa
// solo la última hora y media. Así la línea y las bandas avanzan cada minuto sin volver a pedir miles de velas.
// Son 4000: la gráfica de 1 día dibuja 1440 puntos y cada uno necesita 900 velas de ventana detrás, y la
// caminata del método (que arranca con la primera ventana llena) alcanza así unas 52 h hacia atrás, para que
// el nivel del cruce siga a la vista cuando la zona dura más de un día (11-dic-2026).
let buf1m = [];
async function velas1mDeLaRazon() {
  const ultima = buf1m.length ? buf1m[buf1m.length - 1].t : 0;
  const n = !buf1m.length || Date.now() - ultima > 1800000 ? 4000 : 90;
  const [l, s] = await Promise.all([velas1m(SIMBOLOS.SOXL, n), velas1m(SIMBOLOS.SOXS, n)]);
  if (!l || !s || !l.length || !s.length) return buf1m;
  const porT = new Map(buf1m.map((p) => [p.t, p]));
  for (const p of alinearVelas(l, s)) porT.set(p.t, p);
  buf1m = [...porT.values()].sort((a, b) => a.t - b.t).slice(-4000);
  return buf1m;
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
function dibujaGrafica(cont, { t0, t1, series, formatoY, etiquetaX, pasoX, marcas = [], tramos = false, alto = 300, fijo = null, centro = null, bandas = [] }) {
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
    paso = Math.max(0.1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= crudo));
    min = Math.floor(min / paso) * paso; max = Math.ceil(max / paso) * paso;
  }
  const Y = (v) => MT + (1 - (v - min) / (max - min)) * (ALTO - MT - MB);

  const ahora = Date.now();
  if (tramos) {
    const tonos = ['#151a27', '#10141f'];
    let tramoPrevio = null, inicioBanda = t0, indice = 0;
    const bandas = [];
    for (let t = t0; t <= t1; t += 60000) {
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

  if (centro !== null && centro >= min && centro <= max) svg.append(el('line', { x1: ML, y1: Y(centro), x2: ANCHO - MR, y2: Y(centro), stroke: '#9aa0ac', 'stroke-width': 1.3 }));
  for (const b of bandas) { if (!b.datos.length) continue; const fin = b.datos[b.datos.length - 1]; let s = 'M ' + X(b.datos[0].t).toFixed(1) + ' ' + Y(0).toFixed(1); for (const p of b.datos) s += ' L ' + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); s += ' L ' + X(fin.t).toFixed(1) + ' ' + Y(0).toFixed(1) + ' Z'; svg.append(el('path', { d: s, fill: b.color, opacity: 0.2 })); }
  const primera = Math.ceil(t0 / pasoX) * pasoX;
  for (let t = primera; t <= t1; t += pasoX) {
    svg.append(el('line', { x1: X(t), y1: ALTO - MB, x2: X(t), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(t), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, etiquetaX(t)));
  }

  for (const s of series) {
    let d = '';
    s.datos.forEach((p, i) => { d += (i === 0 ? 'M ' : ' L ') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); });
    svg.append(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.ancho || 2, 'stroke-linejoin': 'round', opacity: s.opacidad === undefined ? 1 : s.opacidad }));
    const u = s.datos[s.datos.length - 1];
    if (u) svg.append(el('circle', { cx: X(u.t), cy: Y(u.v), r: 3.5, fill: s.color, opacity: s.opacidad === undefined ? 1 : s.opacidad }));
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

const COMISION = 0.20; // 0,10 % de entrada + 0,10 % de salida
const hora12 = (h, m) => (h % 12 || 12) + ':' + dos(m) + (h < 12 ? ' am' : ' pm');
// Instante UTC (ms) de una hora local (UTC-4) del día local de `t`, con desfase de días.
const localA = (t, dias, h, m) => { const f = new Date(t - 4 * 3600000); return Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate() + dias, h + 4, m); };

// Referencia aparte: de lo que cae en las últimas 24 horas, cuánto ocurre con la bolsa abierta (lunes a viernes,
// 10:30 am a 5:00 pm, hora local UTC-4) y cuánto con la bolsa cerrada (mercado delgado: ruido).
const enSesion = (t) => {
  const f = new Date(t - 4 * 3600000), w = f.getUTCDay(), m = f.getUTCHours() * 60 + f.getUTCMinutes();
  return w !== 0 && w !== 6 && m >= 630 && m + 15 <= 1020;
};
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
// Espejo logarítmico con ventana móvil: cada punto se escala contra el mínimo y el máximo de sus 24 h anteriores.
function espejoMovil(sufijo, pts, etiquetaX, pasoX, N = 96, dt = 900000) {

const curva = (k) => pts.map((p, i) => {
if (i < N - 1) return null;
let mn = Infinity, mx = -Infinity;
for (let j = i - N + 1; j <= i; j++) { const v = pts[j][k]; if (v < mn) mn = v; if (v > mx) mx = v; }
const h = Math.log(Math.sqrt(mx / mn));
const d = h > 0 ? Math.log(p[k] / Math.sqrt(mn * mx)) / h : 0;
return { t: p.t, v: Math.max(-100, Math.min(100, d * 100)) };
}).filter(Boolean);
const lL = curva('l'), lS = curva('s');
const pc = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(Math.round(v)) + ' %';
dibujaGrafica(document.getElementById('g-le-' + sufijo), { t0: lL[0].t, t1: lL[lL.length - 1].t + dt, tramos: dt < 3600000, centro: 0, formatoY: pc, etiquetaX, pasoX, fijo: { min: -100, max: 100, paso: 25 }, series: [{ datos: lL, color: '#7fb069' }, { datos: lS, color: '#c46a5a' }] });
}
function graficasEspejo(sufijo, t0, t1, serieL, serieS, etiquetaX, pasoX) {
  const pc = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(Math.round(v)) + ' %';
  const base = { t0, t1, tramos: true, centro: 0, formatoY: pc, etiquetaX, pasoX, fijo: { min: -100, max: 100, paso: 25 } };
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
d.push({ t: b.t, rl: rg('l'), rs: rg('s'), r: (rg('l') + rg('s')) / 2, eL: Math.abs(Math.exp(m) - 1) * 100, eS: Math.abs(Math.exp(2 * m) - 1) * 100 });
}
const datos = d.slice(-nVent);
if (!datos.length) return;
cont.textContent = '';
const ANCHO = 1200, ALTO = 170, ML = 70, MR = 26, MT = 18, MB = 34;
const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
svg.style.width = '100%';
const t0 = datos[0].t, t1 = datos[datos.length - 1].t + 900000;
const X = (t) => ML + ((t - t0) / (t1 - t0)) * (ANCHO - ML - MR);
const mx = Math.max(...datos.map((p) => p.r));
const ticks = [10, 20, 30, 40, 50];
const tope = Math.max(mx, 10) * 1.1;
const f = (v) => v;
  const Y = (h) => MT + (1 - (h + tope) / (2 * tope)) * (ALTO - MT - MB);
for (const g of [0, ...ticks.filter((v) => f(v) <= tope)]) {
for (const s of (g ? [1, -1] : [1])) {
svg.append(el('line', { x1: ML, y1: Y(s * f(g)), x2: ANCHO - MR, y2: Y(s * f(g)), stroke: g ? '#323b52' : '#6b7285', 'stroke-width': 1 }));
svg.append(el('text', { x: ML - 8, y: Y(s * f(g)) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#b4bac6' }, g + ' %'));
}
}
for (let t = Math.ceil(t0 / pasoX) * pasoX; t <= t1; t += pasoX) {
svg.append(el('line', { x1: X(t), y1: ALTO - MB, x2: X(t), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
svg.append(el('text', { x: X(t), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, etiquetaX(t)));
}
const poli = (k, col) => {
let s = '';
datos.forEach((p, i) => { s += (i ? ' L ' : 'M ') + X(p.t).toFixed(1) + ' ' + Y(f(p[k])).toFixed(1); });
for (let i = datos.length - 1; i >= 0; i--) s += ' L ' + X(datos[i].t).toFixed(1) + ' ' + Y(-f(datos[i][k])).toFixed(1);
svg.append(el('path', { d: s + ' Z', fill: col, 'fill-opacity': col === '#3d6fb6' ? 1 : 0.5 }));
};
poli('r', '#3d6fb6'); poli('eS', '#d9534f'); poli('eL', '#7fdc5a');
const ahora = Date.now();
if (ahora >= t0 && ahora <= t1) svg.append(el('line', { x1: X(ahora), y1: MT, x2: X(ahora), y2: ALTO - MB, stroke: '#c2a15a', 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.8 }));
cont.append(svg);
}
// Erosión acumulada según horas sosteniendo: curva real de hoy (sólida) sobre la mediana histórica (punteada, franja 25-75 %), precalculada desde el 1 ago.
const MEDIANA_ACUM = {"mL":[0.0,-0.0,-0.01,-0.01,-0.01,-0.02,-0.02,-0.02,-0.03,-0.03,-0.04,-0.04,-0.05,-0.05,-0.06,-0.06,-0.06,-0.07,-0.07,-0.08,-0.09,-0.09,-0.09,-0.1,-0.11,-0.11,-0.12,-0.13,-0.13,-0.14,-0.15,-0.15,-0.15,-0.16,-0.17,-0.17,-0.18,-0.19,-0.19,-0.2,-0.21,-0.21,-0.22,-0.23,-0.23,-0.24,-0.25,-0.26,-0.26,-0.27,-0.28,-0.29,-0.29,-0.3,-0.31,-0.32,-0.32,-0.33,-0.34,-0.35,-0.36,-0.36,-0.37,-0.38,-0.38,-0.39,-0.4,-0.41,-0.41,-0.42,-0.43,-0.43,-0.44],"mS":[0.0,-0.01,-0.02,-0.02,-0.03,-0.03,-0.04,-0.05,-0.06,-0.06,-0.07,-0.08,-0.09,-0.11,-0.11,-0.12,-0.13,-0.14,-0.15,-0.16,-0.17,-0.17,-0.19,-0.2,-0.21,-0.22,-0.24,-0.26,-0.26,-0.27,-0.3,-0.3,-0.31,-0.32,-0.33,-0.35,-0.35,-0.37,-0.39,-0.4,-0.41,-0.43,-0.45,-0.45,-0.46,-0.47,-0.5,-0.51,-0.53,-0.53,-0.56,-0.57,-0.59,-0.6,-0.61,-0.63,-0.64,-0.66,-0.69,-0.7,-0.71,-0.73,-0.74,-0.75,-0.76,-0.78,-0.8,-0.81,-0.82,-0.83,-0.86,-0.86,-0.88],"aL":[0.0,-0.05,-0.06,-0.07,-0.08,-0.1,-0.11,-0.12,-0.13,-0.14,-0.16,-0.17,-0.18,-0.19,-0.2,-0.22,-0.23,-0.24,-0.25,-0.27,-0.28,-0.29,-0.3,-0.31,-0.33,-0.34,-0.36,-0.36,-0.39,-0.4,-0.41,-0.43,-0.44,-0.45,-0.47,-0.49,-0.49,-0.51,-0.52,-0.54,-0.56,-0.58,-0.6,-0.61,-0.63,-0.64,-0.66,-0.66,-0.68,-0.69,-0.7,-0.71,-0.73,-0.75,-0.77,-0.78,-0.79,-0.81,-0.82,-0.83,-0.85,-0.86,-0.88,-0.9,-0.92,-0.94,-0.96,-0.98,-0.99,-1.01,-1.02,-1.03,-1.04],"bL":[0.0,0.03,0.04,0.04,0.04,0.04,0.04,0.04,0.04,0.04,0.04,0.03,0.04,0.03,0.03,0.03,0.03,0.03,0.02,0.02,0.02,0.01,0.01,0.01,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.01,-0.01,-0.01,-0.01,-0.02,-0.02,-0.03,-0.03,-0.04,-0.04,-0.04,-0.05,-0.05,-0.05,-0.06,-0.06,-0.06,-0.07,-0.07,-0.08,-0.08,-0.08,-0.08,-0.09,-0.09,-0.09,-0.1,-0.1,-0.11,-0.11,-0.11,-0.11,-0.12,-0.12,-0.13,-0.13,-0.14,-0.14,-0.15,-0.15,-0.16,-0.16,-0.17],"aS":[0.0,-0.09,-0.12,-0.14,-0.17,-0.19,-0.21,-0.24,-0.26,-0.29,-0.31,-0.34,-0.37,-0.38,-0.41,-0.43,-0.45,-0.48,-0.51,-0.53,-0.55,-0.57,-0.59,-0.62,-0.65,-0.68,-0.71,-0.72,-0.77,-0.79,-0.82,-0.86,-0.88,-0.91,-0.93,-0.97,-0.98,-1.02,-1.04,-1.09,-1.12,-1.15,-1.2,-1.23,-1.26,-1.28,-1.31,-1.31,-1.36,-1.37,-1.39,-1.41,-1.46,-1.5,-1.53,-1.56,-1.58,-1.62,-1.64,-1.66,-1.69,-1.72,-1.75,-1.79,-1.83,-1.87,-1.92,-1.95,-1.97,-2.0,-2.04,-2.05,-2.07],"bS":[0.0,0.07,0.07,0.07,0.07,0.08,0.08,0.08,0.08,0.07,0.07,0.07,0.07,0.07,0.06,0.06,0.06,0.05,0.05,0.04,0.04,0.03,0.03,0.02,0.01,0.01,0.0,-0.0,-0.0,-0.01,-0.01,-0.02,-0.03,-0.03,-0.04,-0.05,-0.05,-0.07,-0.07,-0.08,-0.09,-0.09,-0.1,-0.11,-0.11,-0.11,-0.12,-0.14,-0.14,-0.15,-0.15,-0.16,-0.17,-0.18,-0.18,-0.18,-0.2,-0.21,-0.22,-0.22,-0.23,-0.22,-0.24,-0.24,-0.26,-0.27,-0.27,-0.28,-0.29,-0.31,-0.31,-0.32,-0.34]};

// La comprobación (11-dic-2026, pedido del dueño): recorrido acumulado del método desde el 1-ago, en puntos.
// Un punto por cruce cerrado, en el minuto en que cierra: cada cruce suma lo que dejó la ficha que se tenía
// (precio de la ficha al cerrar contra el precio de la vela del cruce, menos la fricción de 0,4), sin componer.
// El 1-ago arranca en cero y el primer punto es el primer cruce que cierre después. El último punto es el tramo
// en curso, recalculado con el precio del minuto; si el método cambia de ficha, se cobra el tramo horneado en el
// cruce nuevo y se sigue con el que abre.
const RECORRIDO = [[1785556800000,0.0],[1785636600000,5.6],[1785715200000,8.2],[1785768600000,11.1],[1785918420000,27.8],[1785937380000,23.5],[1785940200000,18.1],[1786024020000,18.9],[1786078560000,20.1],[1786090440000,16.4],[1786111080000,14.6],[1786147320000,9.4],[1786365120000,7.8],[1786446180000,10.6],[1786468320000,6.8],[1786502220000,2.0],[1786608780000,5.7],[1786628160000,2.1],[1786668960000,0.3],[1786948440000,-4.6],[1787017800000,-5.9],[1787126220000,6.6],[1787146740000,2.8],[1787200500000,1.4],[1787215680000,-2.9],[1787238060000,-6.5],[1787320380000,-8.7],[1787628540000,-1.7],[1787704080000,-1.0],[1787743080000,-3.8],[1787837880000,-0.3],[1788153420000,6.5],[1788251040000,3.9],[1788355920000,7.5],[1788412980000,5.0],[1788449160000,2.7],[1788825600000,18.5],[1788872400000,16.0],[1788947280000,12.2],[1788960840000,8.6],[1789040820000,5.0],[1789110420000,6.7],[1789289760000,6.1],[1789470540000,15.6],[1789584780000,14.9],[1789602000000,11.5],[1790056980000,40.2],[1790085060000,36.1],[1790162520000,37.4],[1790266680000,39.3],[1790557020000,42.4],[1790602260000,41.4],[1790603460000,36.5],[1790666340000,35.4],[1790734200000,36.7],[1790775060000,33.3],[1790853600000,32.8],[1790876760000,28.2],[1791001200000,31.8],[1791238740000,30.0],[1791338520000,28.1],[1791414180000,29.1],[1791442260000,25.2],[1791524160000,28.2],[1791553320000,24.7],[1791907260000,40.0],[1791970140000,40.7],[1792077180000,57.4],[1792145280000,56.6],[1792287540000,66.8],[1792344600000,62.7],[1792360800000,58.6],[1792431240000,65.9],[1792505160000,67.5],[1792589880000,70.4],[1792603080000,66.4],[1792620960000,61.5],[1792732860000,74.0],[1792785060000,70.9],[1792872060000,67.6],[1792975920000,65.2],[1793014800000,61.4],[1793079720000,64.1],[1793097540000,59.2],[1793219280000,68.9],[1793279580000,69.4],[1793304060000,65.1],[1793425740000,83.5],[1793629800000,84.9],[1793697480000,92.6],[1793751960000,92.9],[1793770980000,90.4],[1793796540000,85.1],[1793803380000,80.1],[1793804160000,75.0],[1793943360000,103.7],[1793978880000,102.6],[1794041760000,98.7],[1794170100000,95.9],[1794189900000,94.2],[1794205920000,89.5],[1794214920000,85.7],[1794293160000,104.7],[1794298380000,100.2],[1794308460000,95.7],[1794321840000,93.1],[1794325860000,90.0],[1794343920000,85.6],[1794436140000,98.7],[1794494160000,97.8],[1794548820000,96.5],[1794715260000,108.8],[1794791460000,107.2],[1794883080000,112.5],[1794906120000,108.2],[1794915360000,103.5],[1794926040000,99.1],[1794949140000,98.1],[1795005360000,102.6],[1795044840000,102.9],[1795102200000,102.8],[1795269540000,140.3],[1795401180000,141.2],[1795403580000,136.8],[1795501380000,158.3],[1795628580000,194.6],[1795733760000,208.8],[1795742820000,203.8],[1795789800000,204.2],[1795798080000,199.5],[1795988220000,205.5],[1796000460000,196.4],[1796106420000,197.3],[1796119500000,191.6],[1796178720000,193.1],[1796222940000,190.3],[1796224560000,185.2],[1796232840000,181.7],[1796249460000,177.1],[1796262060000,172.5],[1796291760000,168.3],[1796308200000,164.3],[1796352720000,163.6],[1796469180000,173.1],[1796605200000,170.4],[1796695680000,175.9],[1796741160000,172.7],[1796821680000,175.9],[1796847660000,174.6],[1796849040000,169.9],[1796867220000,168.9],[1796913480000,161.2],[1796915220000,156.6],[1796983920000,166.3]];
const RECORRIDO_MAX = { t: 1795733760000, v: 208.8 };
const RECORRIDO_SUMA = 166.3;
const RECORRIDO_TRAMO = { pos: 1, p0: 30.81, t: 1796983920000 };
// De dónde sale (11-dic-2026, pedido del dueño): una barra por cruce cerrado, en el minuto en que cierra, con
// el recorrido que dejó ese cruce en puntos: verde lo que sumó, rojo lo que restó. Mismo eje de fechas.
const RECORRIDO_CRUCES = [[1785636600000,5.6],[1785715200000,2.6],[1785768600000,2.9],[1785918420000,16.7],[1785937380000,-4.3],[1785940200000,-5.5],[1786024020000,0.8],[1786078560000,1.2],[1786090440000,-3.7],[1786111080000,-1.8],[1786147320000,-5.2],[1786365120000,-1.6],[1786446180000,2.7],[1786468320000,-3.8],[1786502220000,-4.7],[1786608780000,3.7],[1786628160000,-3.6],[1786668960000,-1.9],[1786948440000,-4.8],[1787017800000,-1.4],[1787126220000,12.5],[1787146740000,-3.8],[1787200500000,-1.4],[1787215680000,-4.3],[1787238060000,-3.6],[1787320380000,-2.2],[1787628540000,7.0],[1787704080000,0.7],[1787743080000,-2.8],[1787837880000,3.5],[1788153420000,6.8],[1788251040000,-2.6],[1788355920000,3.5],[1788412980000,-2.5],[1788449160000,-2.3],[1788825600000,15.8],[1788872400000,-2.5],[1788947280000,-3.7],[1788960840000,-3.6],[1789040820000,-3.6],[1789110420000,1.8],[1789289760000,-0.6],[1789470540000,9.5],[1789584780000,-0.7],[1789602000000,-3.4],[1790056980000,28.7],[1790085060000,-4.1],[1790162520000,1.3],[1790266680000,1.9],[1790557020000,3.1],[1790602260000,-0.9],[1790603460000,-4.9],[1790666340000,-1.1],[1790734200000,1.3],[1790775060000,-3.4],[1790853600000,-0.4],[1790876760000,-4.6],[1791001200000,3.6],[1791238740000,-1.8],[1791338520000,-1.9],[1791414180000,1.0],[1791442260000,-3.9],[1791524160000,3.0],[1791553320000,-3.6],[1791907260000,15.3],[1791970140000,0.7],[1792077180000,16.7],[1792145280000,-0.8],[1792287540000,10.2],[1792344600000,-4.1],[1792360800000,-4.1],[1792431240000,7.3],[1792505160000,1.6],[1792589880000,2.9],[1792603080000,-4.0],[1792620960000,-4.9],[1792732860000,12.5],[1792785060000,-3.2],[1792872060000,-3.2],[1792975920000,-2.5],[1793014800000,-3.8],[1793079720000,2.7],[1793097540000,-5.0],[1793219280000,9.8],[1793279580000,0.5],[1793304060000,-4.3],[1793425740000,18.4],[1793629800000,1.4],[1793697480000,7.7],[1793751960000,0.3],[1793770980000,-2.5],[1793796540000,-5.3],[1793803380000,-5.0],[1793804160000,-5.1],[1793943360000,28.7],[1793978880000,-1.1],[1794041760000,-3.8],[1794170100000,-2.8],[1794189900000,-1.7],[1794205920000,-4.7],[1794214920000,-3.8],[1794293160000,19.0],[1794298380000,-4.5],[1794308460000,-4.4],[1794321840000,-2.6],[1794325860000,-3.1],[1794343920000,-4.3],[1794436140000,13.1],[1794494160000,-0.9],[1794548820000,-1.3],[1794715260000,12.3],[1794791460000,-1.6],[1794883080000,5.3],[1794906120000,-4.3],[1794915360000,-4.6],[1794926040000,-4.4],[1794949140000,-1.0],[1795005360000,4.5],[1795044840000,0.3],[1795102200000,-0.1],[1795269540000,37.5],[1795401180000,0.9],[1795403580000,-4.4],[1795501380000,21.5],[1795628580000,36.3],[1795733760000,14.2],[1795742820000,-5.0],[1795789800000,0.4],[1795798080000,-4.7],[1795988220000,6.0],[1796000460000,-9.0],[1796106420000,0.8],[1796119500000,-5.7],[1796178720000,1.5],[1796222940000,-2.8],[1796224560000,-5.0],[1796232840000,-3.5],[1796249460000,-4.6],[1796262060000,-4.6],[1796291760000,-4.2],[1796308200000,-4.0],[1796352720000,-0.7],[1796469180000,9.4],[1796605200000,-2.7],[1796695680000,5.5],[1796741160000,-3.2],[1796821680000,3.2],[1796847660000,-1.3],[1796849040000,-4.7],[1796867220000,-0.9],[1796913480000,-7.7],[1796915220000,-4.6],[1796983920000,9.7]];

// La franja del precio (11-dic-2026, pedido del dueño): el precio del SOXL que la pagina ya usa, cada 6 horas desde
// el 1-ago, para verlo encima del acumulado y con su mismo eje de fechas. El minimo del 20-nov va aparte, como
// dato fijo, y el punto de ahora sale del precio de la ultima vela cerrada.
const SOXL_SERIE = [[1785578340000,112.89],[1785599940000,112.51],[1785621540000,113.39],[1785643140000,119.83],[1785664740000,122.84],[1785686340000,122.55],[1785707940000,123.69],[1785729540000,121.16],[1785751140000,113.86],[1785772740000,113.82],[1785794340000,118.17],[1785815940000,116.88],[1785837540000,124.14],[1785859140000,138.07],[1785880740000,134.39],[1785902340000,139.39],[1785923940000,136.10],[1785945540000,133.23],[1785967140000,130.93],[1785988740000,130.39],[1786010340000,129.62],[1786031940000,135.70],[1786053540000,134.03],[1786075140000,133.44],[1786096740000,137.29],[1786118340000,139.49],[1786139940000,139.94],[1786161540000,139.44],[1786183140000,139.28],[1786204740000,141.84],[1786226340000,144.25],[1786247940000,142.59],[1786269540000,141.96],[1786291140000,141.80],[1786312740000,141.30],[1786334340000,142.56],[1786355940000,145.59],[1786377540000,136.02],[1786399140000,131.14],[1786420740000,134.80],[1786442340000,131.82],[1786463940000,132.67],[1786485540000,133.55],[1786507140000,136.07],[1786528740000,140.47],[1786550340000,144.37],[1786571940000,142.88],[1786593540000,145.17],[1786615140000,142.68],[1786636740000,149.63],[1786658340000,146.20],[1786679940000,143.51],[1786701540000,146.06],[1786723140000,140.58],[1786744740000,144.82],[1786766340000,144.47],[1786787940000,143.94],[1786809540000,144.18],[1786831140000,144.38],[1786852740000,144.97],[1786874340000,144.57],[1786895940000,145.14],[1786917540000,144.84],[1786939140000,148.41],[1786960740000,151.06],[1786982340000,156.05],[1787003940000,151.86],[1787025540000,145.51],[1787047140000,136.31],[1787068740000,127.19],[1787090340000,127.43],[1787111940000,127.10],[1787133540000,127.09],[1787155140000,121.99],[1787176740000,122.48],[1787198340000,125.03],[1787219940000,122.59],[1787241540000,121.30],[1787263140000,122.04],[1787284740000,124.02],[1787306340000,126.43],[1787327940000,119.65],[1787349540000,120.32],[1787371140000,119.17],[1787392740000,119.75],[1787414340000,117.89],[1787435940000,117.86],[1787457540000,118.84],[1787479140000,119.53],[1787500740000,119.45],[1787522340000,119.54],[1787543940000,116.21],[1787565540000,115.06],[1787587140000,110.82],[1787608740000,110.95],[1787630340000,113.22],[1787651940000,118.77],[1787673540000,115.55],[1787695140000,117.00],[1787716740000,117.06],[1787738340000,116.38],[1787759940000,115.33],[1787781540000,122.80],[1787803140000,123.59],[1787824740000,126.60],[1787846340000,121.40],[1787867940000,120.72],[1787889540000,121.76],[1787911140000,119.33],[1787932740000,112.17],[1787954340000,112.11],[1787975940000,112.13],[1787997540000,112.21],[1788019140000,111.85],[1788040740000,112.33],[1788062340000,112.58],[1788083940000,112.73],[1788105540000,112.66],[1788127140000,112.51],[1788148740000,109.75],[1788170340000,112.52],[1788191940000,110.90],[1788213540000,113.03],[1788235140000,112.93],[1788256740000,108.76],[1788278340000,107.68],[1788299940000,105.01],[1788321540000,103.39],[1788343140000,101.68],[1788364740000,107.68],[1788386340000,106.41],[1788407940000,106.98],[1788429540000,103.67],[1788451140000,105.42],[1788472740000,106.49],[1788494340000,108.67],[1788515940000,112.28],[1788537540000,116.03],[1788559140000,116.77],[1788580740000,115.92],[1788602340000,116.14],[1788623940000,116.12],[1788645540000,117.51],[1788667140000,117.33],[1788688740000,120.38],[1788710340000,121.38],[1788731940000,124.33],[1788753540000,125.75],[1788775140000,126.98],[1788796740000,125.63],[1788818340000,127.09],[1788839940000,126.21],[1788861540000,122.50],[1788883140000,126.67],[1788904740000,123.44],[1788926340000,124.45],[1788947940000,119.70],[1788969540000,125.64],[1788991140000,125.73],[1789012740000,123.32],[1789034340000,122.54],[1789055940000,118.59],[1789077540000,115.83],[1789099140000,113.24],[1789120740000,118.34],[1789142340000,123.42],[1789163940000,121.72],[1789185540000,123.02],[1789207140000,122.09],[1789228740000,122.56],[1789250340000,121.04],[1789271940000,121.01],[1789293540000,116.89],[1789315140000,116.82],[1789336740000,117.41],[1789358340000,111.94],[1789379940000,104.79],[1789401540000,103.24],[1789423140000,102.82],[1789444740000,102.27],[1789466340000,102.30],[1789487940000,101.63],[1789509540000,102.61],[1789531140000,104.44],[1789552740000,106.84],[1789574340000,108.22],[1789595940000,104.90],[1789617540000,107.36],[1789639140000,109.85],[1789660740000,114.30],[1789682340000,115.11],[1789703940000,114.90],[1789725540000,117.54],[1789747140000,117.78],[1789768740000,123.36],[1789790340000,121.06],[1789811940000,120.27],[1789833540000,119.96],[1789855140000,120.96],[1789876740000,120.25],[1789898340000,120.76],[1789919940000,120.44],[1789941540000,121.74],[1789963140000,127.55],[1789984740000,132.00],[1790006340000,138.74],[1790027940000,142.04],[1790049540000,144.21],[1790071140000,141.47],[1790092740000,147.65],[1790114340000,150.28],[1790135940000,149.00],[1790157540000,148.92],[1790179140000,143.34],[1790200740000,146.00],[1790222340000,144.49],[1790243940000,136.38],[1790265540000,139.77],[1790287140000,145.62],[1790308740000,148.99],[1790330340000,152.74],[1790351940000,151.06],[1790373540000,151.86],[1790395140000,150.95],[1790416740000,150.58],[1790438340000,150.38],[1790459940000,151.18],[1790481540000,151.33],[1790503140000,154.06],[1790524740000,152.77],[1790546340000,153.38],[1790567940000,143.04],[1790589540000,141.03],[1790611140000,139.20],[1790632740000,142.06],[1790654340000,139.00],[1790675940000,144.10],[1790697540000,149.41],[1790719140000,147.70],[1790740740000,145.94],[1790762340000,146.08],[1790783940000,146.61],[1790805540000,147.03],[1790827140000,154.06],[1790848740000,153.01],[1790870340000,149.13],[1790891940000,153.38],[1790913540000,155.66],[1790935140000,161.38],[1790956740000,167.67],[1790978340000,163.34],[1790999940000,163.20],[1791021540000,163.34],[1791043140000,163.02],[1791064740000,164.61],[1791086340000,164.31],[1791107940000,164.25],[1791129540000,164.19],[1791151140000,165.78],[1791172740000,166.00],[1791194340000,161.22],[1791215940000,162.59],[1791237540000,164.58],[1791259140000,163.75],[1791280740000,164.45],[1791302340000,167.53],[1791323940000,164.70],[1791345540000,163.15],[1791367140000,158.90],[1791388740000,155.89],[1791410340000,159.09],[1791431940000,156.97],[1791453540000,151.92],[1791475140000,149.77],[1791496740000,142.87],[1791518340000,146.37],[1791539940000,149.59],[1791561540000,138.53],[1791583140000,139.85],[1791604740000,140.84],[1791626340000,140.52],[1791647940000,140.74],[1791669540000,140.64],[1791691140000,139.32],[1791712740000,139.87],[1791734340000,141.47],[1791755940000,140.78],[1791777540000,141.52],[1791799140000,136.61],[1791820740000,130.50],[1791842340000,127.95],[1791863940000,122.77],[1791885540000,123.63],[1791907140000,121.92],[1791928740000,128.91],[1791950340000,129.36],[1791971940000,125.72],[1791993540000,114.71],[1792015140000,109.46],[1792036740000,104.62],[1792058340000,102.96],[1792079940000,103.98],[1792101540000,106.98],[1792123140000,108.00],[1792144740000,104.63],[1792166340000,100.07],[1792187940000,94.08],[1792209540000,94.18],[1792231140000,94.60],[1792252740000,93.65],[1792274340000,89.56],[1792295940000,92.16],[1792317540000,92.73],[1792339140000,90.13],[1792360740000,92.30],[1792382340000,100.74],[1792403940000,101.70],[1792425540000,103.88],[1792447140000,99.41],[1792468740000,97.24],[1792490340000,95.22],[1792511940000,101.02],[1792533540000,103.77],[1792555140000,104.49],[1792576740000,101.60],[1792598340000,103.97],[1792619940000,101.69],[1792641540000,95.04],[1792663140000,91.93],[1792684740000,86.07],[1792706340000,81.74],[1792727940000,85.03],[1792749540000,84.20],[1792771140000,86.41],[1792792740000,84.08],[1792814340000,84.19],[1792835940000,83.30],[1792857540000,82.87],[1792879140000,84.64],[1792900740000,85.30],[1792922340000,83.88],[1792943940000,85.06],[1792965540000,85.34],[1792987140000,83.13],[1793008740000,85.04],[1793030340000,90.95],[1793051940000,92.23],[1793073540000,91.17],[1793095140000,92.56],[1793116740000,99.84],[1793138340000,99.18],[1793159940000,103.85],[1793181540000,103.99],[1793203140000,104.29],[1793224740000,103.25],[1793246340000,97.95],[1793267940000,100.44],[1793289540000,105.23],[1793311140000,89.30],[1793332740000,86.24],[1793354340000,84.13],[1793375940000,77.68],[1793397540000,77.15],[1793419140000,77.53],[1793440740000,77.45],[1793462340000,77.34],[1793483940000,77.33],[1793505540000,77.85],[1793527140000,78.87],[1793548740000,78.60],[1793570340000,78.87],[1793591940000,82.59],[1793613540000,81.35],[1793635140000,77.75],[1793656740000,69.73],[1793678340000,70.26],[1793699940000,72.72],[1793721540000,75.81],[1793743140000,77.50],[1793764740000,66.88],[1793786340000,76.59],[1793807940000,64.64],[1793829540000,67.23],[1793851140000,62.09],[1793872740000,62.47],[1793894340000,44.01],[1793915940000,42.12],[1793937540000,45.10],[1793959140000,47.40],[1793980740000,45.75],[1794002340000,46.42],[1794023940000,45.68],[1794045540000,46.10],[1794067140000,45.49],[1794088740000,45.74],[1794110340000,45.85],[1794131940000,46.44],[1794153540000,45.70],[1794175140000,44.82],[1794196740000,45.72],[1794218340000,45.93],[1794239940000,55.95],[1794261540000,57.02],[1794283140000,53.80],[1794304740000,56.70],[1794326340000,54.56],[1794347940000,56.57],[1794369540000,62.24],[1794391140000,63.98],[1794412740000,67.45],[1794434340000,65.73],[1794455940000,62.13],[1794477540000,63.83],[1794499140000,67.19],[1794520740000,66.06],[1794542340000,64.08],[1794563940000,63.60],[1794585540000,54.47],[1794607140000,56.93],[1794628740000,55.77],[1794650340000,56.08],[1794671940000,55.39],[1794693540000,54.14],[1794715140000,55.49],[1794736740000,55.01],[1794758340000,54.21],[1794779940000,56.86],[1794801540000,54.53],[1794823140000,52.37],[1794844740000,51.04],[1794866340000,48.82],[1794887940000,51.06],[1794909540000,47.96],[1794931140000,46.39],[1794952740000,50.54],[1794974340000,51.01],[1794995940000,53.47],[1795017540000,49.20],[1795039140000,48.55],[1795060740000,51.70],[1795082340000,53.61],[1795103940000,50.91],[1795125540000,44.79],[1795147140000,44.06],[1795168740000,40.55],[1795190340000,36.50],[1795211940000,32.84],[1795233540000,32.61],[1795255140000,31.54],[1795276740000,32.54],[1795298340000,33.20],[1795319940000,32.54],[1795341540000,33.86],[1795363140000,33.76],[1795384740000,33.87],[1795406340000,34.99],[1795427940000,36.33],[1795449540000,43.26],[1795471140000,43.34],[1795492740000,42.85],[1795514340000,39.03],[1795535940000,31.32],[1795557540000,32.67],[1795579140000,31.14],[1795600740000,28.38],[1795622340000,25.66],[1795643940000,31.38],[1795665540000,33.25],[1795687140000,33.31],[1795708740000,33.42],[1795730340000,34.26],[1795751940000,36.44],[1795773540000,36.29],[1795795140000,34.66],[1795816740000,35.93],[1795838340000,36.31],[1795859940000,36.25],[1795881540000,35.90],[1795903140000,36.07],[1795924740000,36.90],[1795946340000,36.25],[1795967940000,38.11],[1795989540000,38.09],[1796011140000,38.76],[1796032740000,38.75],[1796054340000,39.55],[1796075940000,39.58],[1796097540000,41.66],[1796119140000,40.90],[1796140740000,43.96],[1796162340000,44.82],[1796183940000,42.36],[1796205540000,41.03],[1796227140000,42.35],[1796248740000,41.78],[1796270340000,44.40],[1796291940000,41.39],[1796313540000,47.01],[1796335140000,47.66],[1796356740000,42.21],[1796378340000,40.13],[1796399940000,37.58],[1796421540000,38.02],[1796443140000,38.18],[1796464740000,38.09],[1796486340000,37.01],[1796507940000,37.99],[1796529540000,37.83],[1796551140000,37.43],[1796572740000,38.61],[1796594340000,39.73],[1796615940000,36.83],[1796637540000,36.05],[1796659140000,33.15],[1796680740000,33.49],[1796702340000,35.08],[1796723940000,35.10],[1796745540000,32.17],[1796767140000,32.83],[1796788740000,31.11],[1796810340000,30.68],[1796831940000,35.20],[1796853540000,36.57],[1796875140000,34.70],[1796896740000,33.77],[1796918340000,32.50],[1796939940000,30.61],[1796961540000,29.53],[1796983140000,30.29],[1797004740000,32.81],[1797015960000,34.26]];
const SOXL_MIN20 = { t: 1795208160000, v: 30.11 };
function acumulada(cont, pts) {
const n = pts.length, u = pts[n - 1], H = 72;
const cur = [];
for (let k = 0; k <= H * 4 && n - 1 - k >= 0; k++) {
const a = pts[n - 1 - k], m = (Math.log(u.l / a.l) + Math.log(u.s / a.s)) / 3;
cur.push({ h: k / 4, L: (Math.exp(m) - 1) * 100, S: (Math.exp(2 * m) - 1) * 100 });
}
if (cur.length < 8) return;
cont.textContent = '';
const ANCHO = 1200, ALTO = 320, ML = 70, MR = 26, MT = 18, MB = 34;
const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
svg.style.width = '100%';
const M = MEDIANA_ACUM;
const todos = [].concat(cur.map((p) => p.L), cur.map((p) => p.S), M.aL, M.aS, M.bL, M.bS);
const ymin = Math.floor(Math.min(...todos) - 0.2), ymax = Math.max(1, Math.ceil(Math.max(...todos) + 0.1));
const X = (h) => ML + (h / H) * (ANCHO - ML - MR);
const Y = (v) => MT + (1 - (v - ymin) / (ymax - ymin)) * (ALTO - MT - MB);
const paso = (ymax - ymin) > 8 ? 2 : 1;
for (let v = ymin; v <= ymax; v += 1) {
if ((v - ymin) % paso) continue;
svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#6b7285', 'stroke-width': 1 }));
svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#b4bac6' }, v + ' %'));
}
for (const h of [0, 12, 24, 36, 48, 60, 72]) {
const marca = h === 12 || h === 24 || h === 48;
svg.append(el('line', { x1: X(h), y1: MT, x2: X(h), y2: ALTO - MB, stroke: marca ? '#6b7285' : '#2a3140', 'stroke-width': 1 }));
svg.append(el('text', { x: X(h), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 12, fill: marca ? '#e8e3d3' : '#9aa0ac' }, h + ' h'));
}
const banda = (a, b, col) => {
let s = '';
a.forEach((v, i) => { s += (i ? ' L ' : 'M ') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); });
for (let i = b.length - 1; i >= 0; i--) s += ' L ' + X(i).toFixed(1) + ' ' + Y(b[i]).toFixed(1);
svg.append(el('path', { d: s + ' Z', fill: col, opacity: 0.16 }));
};
banda(M.aL, M.bL, '#7fdc5a'); banda(M.aS, M.bS, '#d9534f');
const linea = (ys, xs, col, ancho, dash) => {
let s = '';
ys.forEach((v, i) => { s += (i ? ' L ' : 'M ') + X(xs ? xs[i] : i).toFixed(1) + ' ' + Y(v).toFixed(1); });
const a = { d: s, fill: 'none', stroke: col, 'stroke-width': ancho, 'stroke-linejoin': 'round' };
if (dash) a['stroke-dasharray'] = '6 4';
svg.append(el('path', a));
};
linea(M.mL, null, '#7fdc5a', 1.5, true); linea(M.mS, null, '#d9534f', 1.5, true);
linea(cur.map((p) => p.L), cur.map((p) => p.h), '#7fdc5a', 2.4); linea(cur.map((p) => p.S), cur.map((p) => p.h), '#d9534f', 2.4);
cont.append(svg);
}

// El método automático: una sola figura, un solo plano y una sola escala. Las barras son el recorrido de cada
// cruce cerrado en puntos, con la escala a la derecha; la línea es el recorrido acumulado, un punto por cruce
// desde cero el 1-ago, sin escala propia: solo el máximo y el valor de ahora, escritos junto a su punto.
function figuraComprobacion(cont, { serie, max, ahora, barras }) {
  cont.textContent = '';
  const ANCHO = 1200, ML = 30, MR = 88, MT = 28, MB = 44, ALTO = 480;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  const datos = serie.map(([t, v]) => ({ t, v }));
  if (ahora) datos.push(ahora);
  const t0 = datos[0].t, t1 = datos[datos.length - 1].t;
  const X = (t) => ML + ((t - t0) / (t1 - t0)) * (ANCHO - ML - MR);
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const diaMes = (t) => { const f = new Date(t - 4 * 3600000); return f.getUTCDate() + ' ' + MES[f.getUTCMonth()]; };
  const pto = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(Math.round(v));
  const alto = ALTO - MT - MB;
  // El cero de las barras cae a la misma altura que el del acumulado (20 % por encima del pie del cuadro),
  // así que la raya del cero es una sola; la escala del acumulado ya no se escribe.
  const loI = -10, hiI = 40;      // barras, en puntos
  const loD = -60, hiD = 240;     // acumulado, en puntos
  const YI = (v) => MT + (1 - (v - loI) / (hiI - loI)) * alto;
  const YD = (v) => MT + (1 - (v - loD) / (hiD - loD)) * alto;
  const raya = (Y, lo, hi, paso) => {
    for (let x = Math.ceil(lo / paso) * paso; x <= hi + 1e-9; x += paso) {
      const y = Y(x);
      svg.append(el('line', { x1: ML, y1: y, x2: ANCHO - MR, y2: y, stroke: x === 0 ? '#6b7285' : '#323b52', 'stroke-width': 1 }));
      svg.append(el('text', { x: ANCHO - MR + 16, y: y + 4, 'text-anchor': 'start', 'font-size': 12, fill: x === 0 ? '#e8e3d3' : (x > 0 ? '#7fb069' : '#c46a5a') }, pto(x)));
    }
  };
  raya(YI, loI, hiI, 10);
  // Las barras: el recorrido de cada cruce cerrado, en la escala de la derecha.
  const ancho = Math.max(1.5, ((ANCHO - ML - MR) / Math.max(1, barras.length)) * 0.66);
  for (const [t, v] of barras) {
    const y0 = YI(0), y1 = YI(v);
    svg.append(el('rect', { x: (X(t) - ancho / 2).toFixed(1), y: Math.min(y0, y1).toFixed(1), width: ancho.toFixed(1), height: Math.max(1, Math.abs(y1 - y0)).toFixed(1), fill: v >= 0 ? '#7fb069' : '#c46a5a' }));
  }
  svg.append(el('line', { x1: ML, y1: YI(0), x2: ANCHO - MR, y2: YI(0), stroke: '#9aa0ac', 'stroke-width': 1.3 }));
  // La línea: el acumulado, en su propia escala, sin números.
  let d = '';
  datos.forEach((p, i) => { d += (i ? ' L ' : 'M ') + X(p.t).toFixed(1) + ' ' + YD(p.v).toFixed(1); });
  svg.append(el('path', { d, fill: 'none', stroke: '#e8e3d3', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const anota = (p, texto, dx, dy, ancla) => {
    svg.append(el('circle', { cx: X(p.t), cy: YD(p.v), r: 5, fill: '#c2a15a' }));
    svg.append(el('circle', { cx: X(p.t), cy: YD(p.v), r: 9, fill: 'none', stroke: '#c2a15a', 'stroke-width': 1, opacity: 0.7 }));
    svg.append(el('text', { x: X(p.t) + dx, y: YD(p.v) + dy, 'text-anchor': ancla, 'font-size': 12, fill: '#e8e3d3' }, texto));
  };
  anota(max, pto(max.v), -14, -18, 'end');
  if (ahora) anota(ahora, pto(ahora.v), -12, -14, 'end');
    if (ahora) svg.append(el('text', { x: X(ahora.t) - 12, y: YD(ahora.v) - 26, 'text-anchor': 'end', 'font-size': 9, fill: '#e8e3d3' }, 'acumulada'));
  // Un solo eje de fechas, al pie.
  for (let t = t0; t <= t1; t += 14 * 86400000) {
    svg.append(el('line', { x1: X(t), y1: ALTO - MB, x2: X(t), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(t), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, diaMes(t)));
  }
  // Una rayita corta por día, además de las etiquetas de fecha.
  for (let t = Math.ceil(t0 / 86400000) * 86400000; t <= t1; t += 86400000) svg.append(el('line', { x1: X(t), y1: ALTO - MB, x2: X(t), y2: ALTO - MB + 3, stroke: '#2a3140', 'stroke-width': 1 }));
  cont.append(svg);
}


// Cierra la serie horneada con el tramo en curso: el punto de ahora sale del precio de la última vela cerrada
// y del precio de la vela del cruce; si el método ya cambió de ficha, cobra el tramo horneado en ese cruce.
function pintaRecorrido(estado, cerradas) {
  const cont = document.getElementById('g-recorrido');
  if (!cont || !RECORRIDO.length) return;
  const ultima = cerradas && cerradas.length ? cerradas[cerradas.length - 1] : null;
  let suma = RECORRIDO_SUMA, pos = RECORRIDO_TRAMO.pos, p0 = RECORRIDO_TRAMO.p0;
  if (estado && estado.desde && estado.p0) {
    if (Math.abs(estado.desde - RECORRIDO_TRAMO.t) > 5 * 60000) {
      const vela = cerradas ? cerradas.find((q) => q.t === estado.desde) : null;
      if (vela) suma += ((RECORRIDO_TRAMO.pos === 1 ? vela.l : vela.s) / RECORRIDO_TRAMO.p0 - 1) * 100 - 0.4;
      pos = estado.pos; p0 = estado.p0;
    } else { pos = estado.pos; p0 = estado.p0; }
  }
  let ahora = null;
  if (ultima) {
    const precio = pos === 1 ? ultima.l : ultima.s;
    ahora = { t: ultima.t, v: suma + ((precio / p0 - 1) * 100 - 0.4) };
  }
  figuraComprobacion(cont, { serie: RECORRIDO, max: RECORRIDO_MAX, ahora, barras: RECORRIDO_CRUCES });
  const franja = document.getElementById('g-soxl');
  if (franja) franjaPrecio(franja, SOXL_SERIE, SOXL_MIN20, ultima ? { t: ultima.t, v: ultima.l } : null, RECORRIDO[0][0]);
}


// La franja del precio: una tira fina con el precio del SOXL y dos numeros nada mas, el minimo del 20-nov y el de
// ahora. Sin ejes, sin rotulos y sin leyenda; el mismo ancho y el mismo eje de fechas que la figura de abajo.
function franjaPrecio(cont, serie, min20, ahora, t0) {
  cont.textContent = '';
  if (!serie.length) return;
  const ANCHO = 1200, ML = 30, MR = 88, MT = 10, MB = 10, ALTO = 118;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  const datos = serie.map(([t, v]) => ({ t, v }));
  if (ahora) datos.push({ t: ahora.t, v: ahora.v });
  const t1 = datos[datos.length - 1].t;
  const X = (t) => ML + ((t - t0) / (t1 - t0)) * (ANCHO - ML - MR);
  let mn = Infinity, mx = -Infinity;
  for (const p of datos) { if (p.v < mn) mn = p.v; if (p.v > mx) mx = p.v; }
  const pad = (mx - mn) * 0.18 || 0.5;
  const Y = (v) => MT + (1 - (v - (mn - pad)) / ((mx + pad) - (mn - pad))) * (ALTO - MT - MB);
  let d = '';
  datos.forEach((p, i) => { d += (i ? ' L ' : 'M ') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); });
  svg.append(el('path', { d, fill: 'none', stroke: '#e8e3d3', 'stroke-width': 1.6, 'stroke-linejoin': 'round', opacity: 0.85 }));
  const marca = min20 && min20.t >= t0 && min20.t <= t1 ? min20 : null;
  if (marca) {
    svg.append(el('circle', { cx: X(marca.t), cy: Y(marca.v), r: 3, fill: '#c2a15a' }));
    svg.append(el('text', { x: X(marca.t), y: Y(marca.v) + 16, 'text-anchor': 'middle', 'font-size': 12, fill: '#c2a15a' }, numero(marca.v)));
  }
  if (ahora) svg.append(el('text', { x: X(ahora.t), y: Y(ahora.v) - 10, 'text-anchor': 'end', 'font-size': 12, fill: '#e8e3d3' }, numero(ahora.v)));
  cont.append(svg);
}

async function pintar() {
  const estado = document.getElementById('estado');
  const cajaStats = document.getElementById('stats');
  // La figura se dibuja ya, con la serie horneada, sin esperar a las lecturas: es la primera sección de la
  // página y sus barras y su línea no necesitan la red. El punto de ahora entra al final de esta misma vuelta,
  // cuando llegan las velas (11-dic-2026).
  pintaRecorrido(null, null);
  const [kL, kS, dL, dS, finas] = await Promise.all([
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=15m&limit=288'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=15m&limit=288'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=1d&limit=60'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=1d&limit=60'),
    velas1mDeLaRazon(), // la línea de la razón, al minuto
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
    { nombre: 'SOXL / SOXS', valor: numero(cociente[cociente.length - 1].v, 3), cambio: cambioCoc },
    { nombre: '√(SOXL × SOXS)', valor: numero(Math.sqrt(ultimo.l * ultimo.s)), cambio: (Math.sqrt(ultimo.l * ultimo.s) / Math.sqrt(primero.l * primero.s) - 1) * 100 },
  ]);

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
  // Historia diaria: la suma con los días de caída doble marcados en oro, y el cociente.
  const pcD = puntos.map((p) => Math.sqrt(p.l * p.s)), propLD = puntos.map((p, i) => ({ t: p.t, v: p.l / pcD[i] })), propSD = puntos.map((p, i) => ({ t: p.t, v: p.s / pcD[i] })), difD = puntos.map((p, i) => ({ t: p.t, v: (p.l - p.s) / pcD[i] }));
  // Precios reales superpuestos en una sola escala, sin normalizar.
  // Espejo: 15 horas y 1 día con velas de 1 minuto cerradas (900 y 1440 puntos, uno por minuto), con los
  // tramos del día sombreados. Salen del mismo búfer que la razón, así que no piden datos de más.
  const cerradas1m = finas && finas.length && finas[finas.length - 1].t + 60000 > Date.now() ? finas.slice(0, -1) : (finas || []);
  if (cerradas1m.length > 60) {
    const espejoL = cerradas1m.map((p) => ({ t: p.t, v: p.l })), espejoS = cerradas1m.map((p) => ({ t: p.t, v: p.s }));
    const n15 = Math.min(900, cerradas1m.length), n24 = Math.min(1440, cerradas1m.length);
    const e15L = espejoL.slice(-n15), e15S = espejoS.slice(-n15), e24L = espejoL.slice(-n24), e24S = espejoS.slice(-n24);
    graficasEspejo('15h', e15L[0].t, e15L[n15 - 1].t + 60000, e15L, e15S, horaCorta, 3600000);
    graficasEspejo('dia', e24L[0].t, e24L[n24 - 1].t + 60000, e24L, e24S, horaCorta, 7200000);
  }
  const [kL3, kS3] = await Promise.all([trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=15m&limit=768'), trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=15m&limit=768')]);
const p7 = kL3 && kS3 ? alinearVelas(kL3, kS3) : [], p3 = p7.slice(-384);
if (p3.length > 192) { franjas(document.getElementById('g-fr-dia'), p3, 96, horaCorta, 7200000); acumulada(document.getElementById('g-acum'), p3); }
  pintaRecorrido(metodoDoble(finas), cerradas1m);
}

if (typeof document !== 'undefined') {
  // Repintado pegado al borde del minuto: 2,5 s después del cierre, para que la vela recién cerrada
  // salga enseguida y no hasta un minuto después (8-dic-2026, pedido del dueño). El reloj se recalcula
  // en cada vuelta, así que no se acumula ni se desfasa si una lectura tarda.
  const ciclo = async () => {
    try { await pintar(); } catch { /* el reloj sigue aunque falle una lectura */ }
    const falta = 60000 - (Date.now() % 60000) + 2500;
    setTimeout(ciclo, falta > 1000 ? falta : 1000);
  };
  ciclo();
}
