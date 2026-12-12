// Monitor SOX: SOXL y SOXS (bull y bear por tres del mismo índice de semiconductores)
// y los activos virtuales que los relacionan: la suma (SOXL + SOXS) y el cociente (SOXL / SOXS).
// Espejo y cauce con velas cerradas de 1 minuto (ventanas de 15 horas y 1 día); rango, erosión y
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
// Cauce (12-dic-2026; antes «Doble franja»): banda fija desde el 10-dic-2026, pedido del dueño: ventana de 15 h, o sea 900 velas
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
      { datos: netaV, color: '#7fb2e5', ancho: 3.4 },
      { datos: serieR, color: '#e8e3d3', ancho: 3 },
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
    const c = document.createElement('p'); c.className = 'stat-cambio ' + (it.cambio >= 0 ? 'sube' : 'baja');
    c.textContent = it.texto || (porcentaje(it.cambio) + ' ' + (it.sufijo || 'en 24 h'));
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
// Última vela diaria cerrada con la que se dibujó el desgaste, y cuándo se puede volver a preguntar por las velas:
// mientras no cambie el cierre, la gráfica no se vuelve a tocar.
// Los ciclos, para la gráfica de velas: un tramo por cada par de puntos de la acumulada.
// El mínimo y el máximo de la acumulada dentro de cada ciclo, horneados con velas de 1 minuto de todo el tramo
// (191.000 minutos, 1-ago 00:00 al último cruce). La mecha nunca deja el cuerpo afuera: donde el camino al minuto
// quedaba unas centésimas corto, se estira hasta el valor de entrada o salida que ya dibuja la figura (29 ciclos,
// 0,001 a 0,089 puntos), y en el ciclo 1, que arranca en cero exacto con el ancla del primer minuto corrida 2,67,
// la mecha llega hasta su cierre de 5,6.
const RECORRIDO_CICLOS = RECORRIDO.slice(0, -1).map((p, i) => ({ n: i + 1, abre: p[1], cierra: RECORRIDO[i + 1][1] }));
const RECORRIDO_CICLOS_MECHAS = [[-1.24,5.6],[5.6,12.99],[5.12,23.12],[7.22,35.28],[23.48,29.64],[18.05,25.27],[14.23,26.36],[17.94,25.44],[16.38,20.1],[14.35,21.72],[9.4,17.36],[6.71,12.72],[5.67,15.54],[6.78,11.13],[2,6.8],[1.19,10.06],[2.08,6.34],[0.25,7.04],[-4.6,3.35],[-6.61,-1.05],[-6.5,11.92],[2.8,10.68],[0.6,8.21],[-2.9,2.48],[-6.53,0.48],[-10.99,-3.77],[-9.08,4.68],[-2.44,3.77],[-3.81,0.13],[-8.1,4.98],[-2.18,11.51],[3.9,8.37],[3.36,11.94],[3.43,9.26],[1.28,8.48],[1.55,24.27],[15.01,21.73],[12.2,17.3],[8.57,14.11],[4.96,10.93],[4.6,11.32],[5.42,11.84],[5.33,20.41],[12,19.68],[11.48,17.39],[9.74,47.88],[36.08,41.98],[35.51,41.77],[34.62,44.89],[37.77,47.62],[41.4,48.01],[36.49,41.4],[34.82,40.43],[34.72,40.99],[33.26,37.82],[29.19,40.41],[28.19,36.21],[24.57,36.21],[27.21,34.35],[28.08,32.18],[26.66,34.49],[25.2,29.4],[24.32,35.67],[24.64,30.13],[24.3,45.86],[39.09,45.84],[38.69,65.74],[54.1,62.18],[55.29,73.92],[62.69,66.89],[58.6,62.97],[57.78,71.37],[63.67,74.04],[66.38,75.81],[66.36,71.9],[61.48,66.4],[60.62,83.49],[69.47,76.81],[67.6,72.16],[65.14,69.31],[61.39,66.65],[59.24,70.52],[59.15,64.8],[58.93,76.05],[67.59,74.3],[65.1,72.5],[65.1,90.4],[82.34,90.13],[81.94,99.71],[90.83,100.91],[90.4,102.05],[85.1,96.35],[80.1,88.84],[75,81.1],[71.33,127.24],[100.04,112.54],[97.42,106.39],[95.24,100.08],[94.19,102],[89.45,97.34],[85.7,94.26],[83.15,112.02],[100.19,104.7],[95.7,100.2],[93.06,100.78],[89.95,99.57],[85.6,92.59],[83.85,108.61],[96.68,106.5],[92.61,104.44],[91.43,113.91],[104.5,114.25],[103.99,120.74],[108.17,115.79],[103.5,111.42],[99.1,105.55],[95.26,108.65],[97.78,111.61],[100.66,112.31],[99.05,112.18],[101.2,153.29],[136.92,145.68],[136.8,143.11],[136.43,166.79],[155.37,209.38],[192.6,214.43],[203.8,208.8],[203.72,214.09],[199.5,211.26],[196.05,210.07],[196.4,207.67],[191.29,205],[191.6,198.52],[190.43,202.13],[190.26,196.63],[185.2,191.36],[181.7,187.6],[177.08,182.75],[172.49,179.83],[168.27,175.84],[164.3,172.49],[163.6,178.83],[161.37,180.3],[168.58,179.47],[167.3,184.26],[172.7,179.34],[170.76,182.48],[173.63,184.81],[169.86,174.6],[168.9,183.58],[161.17,169.32],[156.6,163.01],[155.68,175.35]];

let desgasteDia = '', desgasteProx = 0;

// Desgaste semestral (12-dic-2026, pedido del dueño): la raíz del producto SOXL × SOXS, la media geométrica del
// par, en los últimos seis meses, que es toda la vida del par hasta hoy. Es el desgaste por erosión: cada movimiento
// del índice, suba o baje, la baja. En marrón, con las dos escalas y la grilla para poder medir un punto, el punto
// inicial marcado con su valor, el de ahora y el rótulo de la línea dentro del cuadro, como en la figura del método
// (12-dic-2026).
function dibujaDesgaste(cont, serie) {
  if (!cont) return;
  cont.textContent = '';
  if (!serie || serie.length < 2) return;
  const ANCHO = 1200, ALTO = 320, ML = 64, MR = 40, MT = 28, MB = 38;
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const diaMes = (t) => { const f = new Date(t - 4 * 3600000); return f.getUTCDate() + ' ' + MES[f.getUTCMonth()]; };
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  const t0 = serie[0].t, t1 = serie[serie.length - 1].t;
  const X = (t) => ML + ((t - t0) / ((t1 - t0) || 1)) * (ANCHO - ML - MR);
  let mn = Infinity, mx = -Infinity;
  for (const q of serie) { if (q.v < mn) mn = q.v; if (q.v > mx) mx = q.v; }
  const pad = (mx - mn) * 0.14 || 1, lo = mn - pad, hi = mx + pad;
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  // Escala vertical con su número a la izquierda, y la grilla: así se puede medir cualquier punto.
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4;
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: '#323b52', 'stroke-width': 1 }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#b4bac6' }, numero(v, 1)));
  }
  // Escala horizontal: una raya por fecha, cada 14 días, con su día al pie.
  for (let t = t0; t <= t1; t += 14 * 86400000) {
    svg.append(el('line', { x1: X(t), y1: MT, x2: X(t), y2: ALTO - MB, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(t), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, diaMes(t)));
  }
  let d = '';
  serie.forEach((q, i) => { d += (i ? ' L ' : 'M ') + X(q.t).toFixed(1) + ' ' + Y(q.v).toFixed(1); });
  svg.append(el('path', { d, fill: 'none', stroke: '#a1744e', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
  // El valor con el que arranca y el de ahora, cada uno junto a su punto.
  const ini = serie[0], fin = serie[serie.length - 1];
  svg.append(el('circle', { cx: X(ini.t), cy: Y(ini.v), r: 5, fill: '#a1744e' }));
  svg.append(el('text', { x: X(ini.t) + 8, y: Y(ini.v) - 12, 'font-size': 15, fill: '#e8e3d3' }, numero(ini.v, 1)));
  svg.append(el('circle', { cx: X(fin.t), cy: Y(fin.v), r: 5, fill: '#a1744e' }));
  svg.append(el('text', { x: X(fin.t) - 12, y: Y(fin.v) - 13, 'text-anchor': 'end', 'font-size': 15, fill: '#e8e3d3' }, numero(fin.v, 1)));
  // El rótulo de la línea, dentro del cuadro y pegado a su punto final, como el «acumulada» de la figura del método.
  svg.append(el('text', { x: X(fin.t) - 12, y: Y(fin.v) - 31, 'text-anchor': 'end', 'font-size': 11, fill: '#e8e3d3' }, '√(SOXL × SOXS)'));
  cont.append(svg);
}

// Corridas (12-dic-2026, pedido del dueño): una vela por corrida, entendiendo corrida como el tramo entre un cruce y
// el siguiente. El cuerpo va del valor de la acumulada al empezar al valor al terminar, verde si terminó más arriba y
// roja si terminó más abajo, como las barras de los cruces, y la mecha va del mínimo al máximo de la acumulada dentro
// de la corrida, horneados con velas de 1 minuto. La acumulada no se dibuja encima: cae justo sobre las velas, porque
// el cuerpo de cada una ya es ese mismo tramo (12-dic-2026). El eje de abajo es el número de corrida, no la fecha, y
// la escala es redonda, de 0 a 250 en pasos de 50, con el cero y su línea.
function velasCiclos(cont, ciclos, mechas) {
  if (!cont) return;
  cont.textContent = '';
  if (!ciclos || ciclos.length < 2) return;
  const ANCHO = 1200, ALTO = 320, ML = 30, MR = 74, MT = 26, MB = 34;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  const lo = -20, hi = 250, PASO = 50;
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  const ranura = (ANCHO - ML - MR) / ciclos.length;
  const X = (i) => ML + (i + 0.5) * ranura;
  for (let v = 0; v <= hi; v += PASO) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#6b7285', 'stroke-width': 1 }));
    svg.append(el('text', { x: ANCHO - MR + 12, y: Y(v) + 4, 'font-size': 12, fill: '#b4bac6' }, numero(v, 0)));
  }
  const ancho = Math.max(1.2, ranura * 0.62);
  ciclos.forEach((c, i) => {
    const m = mechas && mechas[i];
    if (m) svg.append(el('line', { x1: X(i).toFixed(1), y1: Y(m[1]).toFixed(1), x2: X(i).toFixed(1), y2: Y(m[0]).toFixed(1), stroke: c.cierra >= c.abre ? '#7fb069' : '#c46a5a', 'stroke-width': 1.4 }));
    const y0 = Y(c.abre), y1 = Y(c.cierra);
    svg.append(el('rect', { x: (X(i) - ancho / 2).toFixed(1), y: Math.min(y0, y1).toFixed(1), width: ancho.toFixed(1), height: Math.max(1, Math.abs(y1 - y0)).toFixed(1), fill: c.cierra >= c.abre ? '#7fb069' : '#c46a5a' }));
  });
  const paso = ciclos.length > 80 ? 20 : ciclos.length > 40 ? 10 : 5;
  for (let i = 0; i < ciclos.length; i += paso) {
    svg.append(el('line', { x1: X(i), y1: ALTO - MB, x2: X(i), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(i), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, String(i + 1)));
  }
  cont.append(svg);
}

// Corridas desde cero (12-dic-2026, pedido del dueño): el mismo dato al revés. Una vela por corrida, todas
// arrancando del cero, sueltas y no encadenadas: el cuerpo va del cero al resultado de la corrida (el final menos el
// arranque) y la mecha del mínimo al máximo que alcanzó dentro de sí misma, los dos medidos desde su arranque. Escala
// redonda y simétrica, dimensionada por la vela más larga, con la línea del cero bien marcada. El eje de abajo es el
// número de corrida.
function velasSueltas(cont, velas) {
  if (!cont) return;
  cont.textContent = '';
  if (!velas || velas.length < 2) return;
  const ANCHO = 1200, ALTO = 320, ML = 30, MR = 74, MT = 26, MB = 34;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  let tope = 1;
  for (const v of velas) tope = Math.max(tope, Math.abs(v.cuerpo), Math.abs(v.min), Math.abs(v.max));
  const paso = tope > 80 ? 50 : tope > 40 ? 20 : tope > 20 ? 10 : 5;
  const hi = Math.ceil(tope / paso) * paso, lo = -hi;
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  const ranura = (ANCHO - ML - MR) / velas.length;
  const X = (i) => ML + (i + 0.5) * ranura;
  for (let v = lo; v <= hi; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#6b7285', 'stroke-width': v ? 1 : 1.6 }));
    svg.append(el('text', { x: ANCHO - MR + 12, y: Y(v) + 4, 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  const ancho = Math.max(1.2, ranura * 0.62);
  velas.forEach((v, i) => {
    const col = v.cuerpo >= 0 ? '#7fb069' : '#c46a5a';
    svg.append(el('line', { x1: X(i).toFixed(1), y1: Y(v.max).toFixed(1), x2: X(i).toFixed(1), y2: Y(v.min).toFixed(1), stroke: col, 'stroke-width': 1.4 }));
    const y0 = Y(0), y1 = Y(v.cuerpo);
    svg.append(el('rect', { x: (X(i) - ancho / 2).toFixed(1), y: Math.min(y0, y1).toFixed(1), width: ancho.toFixed(1), height: Math.max(1, Math.abs(y1 - y0)).toFixed(1), fill: col }));
  });
  const p = velas.length > 80 ? 20 : velas.length > 40 ? 10 : 5;
  for (let i = 0; i < velas.length; i += p) {
    svg.append(el('line', { x1: X(i), y1: ALTO - MB, x2: X(i), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(i), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, String(i + 1)));
  }
  cont.append(svg);
}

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
  // La línea: el acumulado, en su propia escala, sin números. En el violeta de la curva neta de precio de las gráficas
  // de abajo (azul de la casa #7fb2e5, 12-dic-2026, pedido del dueño: lo mismo se ve igual en toda la página) y más gruesa,
  // porque la línea es lo principal del cuadro.
  let d = '';
  datos.forEach((p, i) => { d += (i ? ' L ' : 'M ') + X(p.t).toFixed(1) + ' ' + YD(p.v).toFixed(1); });
  svg.append(el('path', { d, fill: 'none', stroke: '#7fb2e5', 'stroke-width': 3.4, 'stroke-linejoin': 'round' }));
  const anota = (p, texto, dx, dy, ancla) => {
    svg.append(el('circle', { cx: X(p.t), cy: YD(p.v), r: 6, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 2 }));
    svg.append(el('circle', { cx: X(p.t), cy: YD(p.v), r: 10, fill: 'none', stroke: '#7fb2e5', 'stroke-width': 1, opacity: 0.7 }));
    svg.append(el('text', { x: X(p.t) + dx, y: YD(p.v) + dy, 'text-anchor': ancla, 'font-size': 15, fill: '#e8e3d3' }, texto));
  };
  anota(max, pto(max.v), -14, -18, 'end');
  if (ahora) anota(ahora, pto(ahora.v), -12, -14, 'end');
    if (ahora) svg.append(el('text', { x: X(ahora.t) - 12, y: YD(ahora.v) - 32, 'text-anchor': 'end', 'font-size': 11, fill: '#e8e3d3' }, 'acumulada'));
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
}



async function pintar() {
  const estado = document.getElementById('estado');
  const cajaStats = document.getElementById('stats');
  // La figura se dibuja ya, con la serie horneada, sin esperar a las lecturas: es la primera sección de la
  // página y sus barras y su línea no necesitan la red. El punto de ahora entra al final de esta misma vuelta,
  // cuando llegan las velas (11-dic-2026).
  pintaRecorrido(null, null);
  velasCiclos(document.getElementById('g-ciclos'), RECORRIDO_CICLOS, RECORRIDO_CICLOS_MECHAS);
  // La misma corrida, desde cero: el cuerpo es el resultado y la mecha el recorrido dentro de la corrida, los dos
  // medidos desde su arranque.
  velasSueltas(document.getElementById('g-corridas-cero'), RECORRIDO_CICLOS.map((c, i) => {
    const m = RECORRIDO_CICLOS_MECHAS[i] || [Math.min(c.abre, c.cierra), Math.max(c.abre, c.cierra)];
    return { cuerpo: c.cierra - c.abre, min: m[0] - c.abre, max: m[1] - c.abre };
  }));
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
  // Actividad: arriba, recorrido de la razón en la última hora (12-dic-2026, pedido del dueño): máximo menos mínimo de la razón en las
  // 60 velas de 1 minuto cerradas, no el cambio neto (una razón que sube y vuelve se movió, aunque acabe donde estaba);
  // abajo, la diferencia en puntos con la hora anterior, corta para que quepa en una línea.
  const hora = (finas || []).filter((q) => q.t + 60000 <= Date.now()).slice(-60).map((q) => q.l / q.s);
  const horaMax = hora.length > 1 ? Math.max(...hora) : null, horaMin = hora.length > 1 ? Math.min(...hora) : null;
  const recorrido = horaMax !== null ? horaMax - horaMin : null;
  const recorridoPct = recorrido !== null ? (recorrido / horaMin) * 100 : null;
  // La misma cuenta sobre la hora anterior, para ver si la curva se está durmiendo o viene bajando de actividad
  // (12-dic-2026, pedido del dueño). Si esa hora casi no se movió, el porcentaje se dispara: en ese caso se dice,
  // no se inventa un número.
  const corte1h = Date.now() - 3600000;
  const horaPrevia = (finas || []).filter((q) => q.t + 60000 <= corte1h).slice(-60).map((q) => q.l / q.s);
  const prevMax = horaPrevia.length > 1 ? Math.max(...horaPrevia) : null, prevMin = horaPrevia.length > 1 ? Math.min(...horaPrevia) : null;
  const recorridoPrevPct = prevMax !== null ? ((prevMax - prevMin) / prevMin) * 100 : null;
  // Diferencia absoluta, no porcentaje relativo: de 1,4 a 1,2 es −0,2. Se escribe con el signo de % como los otros
  // cuadritos, por pedido del dueño (12-dic-2026); la cuenta es la misma.
  const difAct = recorridoPct !== null && recorridoPrevPct !== null ? recorridoPct - recorridoPrevPct : null;
  const textoAct = difAct === null ? 'sin hora anterior' : (difAct >= 0 ? '+' : '\u2212') + numero(Math.abs(difAct), 1) + ' % en 1 h';
  // El cuadrito de la razón y el rótulo de la figura salen de este mismo punto, para que digan el mismo número
  // (11-dic-2026, pedido del dueño): antes el rótulo se calculaba con la vela de 1 minuto y podía diferir en una milésima.
  const razonUltima = cociente.length ? cociente[cociente.length - 1] : null;

  pintaStats(cajaStats, [
    { nombre: 'SOXL', valor: numero(ultimo.l), cambio: cambioL },
    { nombre: 'SOXS', valor: numero(ultimo.s), cambio: cambioS },
    { nombre: 'SOXL / SOXS', valor: numero(razonUltima.v, 3), cambio: cambioCoc },
    recorridoPct === null
      ? { nombre: 'Actividad', valor: '—', cambio: 0, texto: textoAct }
      : { nombre: 'Actividad', valor: numero(recorridoPct, 1) + ' %', cambio: difAct === null ? 0 : difAct, texto: textoAct },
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
  // Desgaste semestral: se dibuja con cierres diarios confirmados y se deja quieto hasta que cierre otra vela
  // (12-dic-2026, pedido del dueño: no hace falta que se rehaga en cada vuelta). Se pregunta como mucho una vez por
  // hora, para no pedir velas diarias cada minuto, y solo se redibuja si cambió el último cierre. La vela en curso
  // se descarta por su hora de cierre: si no, el último punto sería un precio a medias y cambiaría entre aperturas.
  if (Date.now() >= desgasteProx) {
    desgasteProx = Date.now() + 3600000;
    const [kLd, kSd] = await Promise.all([trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=1d&limit=200'), trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=1d&limit=200')]);
    if (kLd && kSd) {
      const ahoraMs = Date.now();
      const cerradas = (velas) => velas.filter((v) => +v[6] <= ahoraMs); // v[6]: hora de cierre de la vela
      const corte6m = ahoraMs - 183 * 86400000; // seis meses: toda la vida del par hasta hoy
      const serie = alinearVelas(cerradas(kLd), cerradas(kSd)).map((q) => ({ t: q.t, v: Math.sqrt(q.l * q.s) })).filter((q) => q.t >= corte6m);
      const ultima = serie.length ? serie[serie.length - 1].t : '';
      if (serie.length > 2 && ultima !== desgasteDia) {
        desgasteDia = ultima;
        dibujaDesgaste(document.getElementById('g-desgaste'), serie);
      }
    }
  }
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
