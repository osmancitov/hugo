import { alternarCruces } from './cruces-logicos.mjs';

// Monitor SOX: SOXL y SOXS (bull y bear por tres del mismo índice de semiconductores)
// y los activos virtuales que los relacionan: la suma (SOXL + SOXS) y el cociente (SOXL / SOXS).
// Espejo y cauce con velas cerradas de 1 minuto (ventanas de 15 horas y 1 día); erosión con velas de
// 15 minutos (ventana móvil de 24 horas); y velas diarias (historia de 60 días), todo en UTC-4.
// Documentación del registro; no predice ni recomienda.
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
// de 1 minuto cerradas, y eje = raíz de máx × mín de la razón SOXL/SOXS en esa ventana.
// El ciclo queda abierto hasta que la razón cruza al otro lado.
// El disparo es uno solo: la banda fija de ±4 % del eje (FIJO = 0,04), verde
// arriba y roja abajo; las constantes salen de docs/metodo-sox.md. Dos gráficas (15 horas y 1 día), con el eje
// y las bandas prolongados al extremo derecho. Siete líneas: banda fija (2), rango (2), razón, eje y la PR.
// La PR es la del tramo en curso, la misma que llevan el Vigía y el Executor: el cambio del precio de la ficha
// desde el cierre de la vela del cruce, menos los 0,4 de fricción. Arranca en −0,4 en el cruce y se dibuja en
// violeta como eje × (1 + PR/100): corre paralela al eje, suma dentro del tramo y no abre la escala compartida.
// El cruce que la ancla viene guardado o del dato del tramo, nunca de rescanear la historia. La PR es visual
// solamente: no altera la posición ni las otras gráficas.
function metodoDoble(fina) {
  // Constantes del método, en un solo sitio:
  //   FIJO = 0,04: la banda fija y el único disparo, a ±4 % del eje (8 % de borde a borde),
  //   fijada directa por el dueño el 11-dic-2026.
  const N = 900, FIJO = 0.04;
  const pts = fina && fina.length && fina[fina.length - 1].t + 60000 > Date.now() ? fina.slice(0, -1) : (fina || []);
  if (pts.length < N + 8) return;
  const lr = pts.map((p) => Math.log(p.l / p.s)), d = [];
  // El máximo y el mínimo de la ventana de 900 velas salen de dos colas monótonas (18-dic-2026): el número es el
  // mismo y la vuelta del minuto deja de recorrer la ventana entera en cada uno de los 3.500 puntos.
  const maxV = new Array(pts.length), minV = new Array(pts.length), colaMax = [], colaMin = [];
  for (let i = 0; i < pts.length; i++) {
    while (colaMax.length && lr[colaMax[colaMax.length - 1]] <= lr[i]) colaMax.pop();
    colaMax.push(i);
    if (colaMax[0] <= i - N) colaMax.shift();
    while (colaMin.length && lr[colaMin[colaMin.length - 1]] >= lr[i]) colaMin.pop();
    colaMin.push(i);
    if (colaMin[0] <= i - N) colaMin.shift();
    maxV[i] = lr[colaMax[0]]; minV[i] = lr[colaMin[0]];
  }
  for (let i = N - 1; i < pts.length; i++) {
    const mn = minV[i], mx = maxV[i];
    const c = (mx + mn) / 2, h = (mx - mn) / 2, eje = Math.exp(c), r = Math.exp(lr[i]);
    d.push({ t: pts[i].t, r, c: eje, vu: Math.exp(c + h), vl: Math.exp(c - h), fv: eje * (1 + FIJO), fr: eje * (1 - FIJO), l: pts[i].l, s: pts[i].s });
  }
  // PR del tramo en curso, anclada al cruce real: el cruce se lee de lo guardado, no de rescanear la historia.
  // El ancla del cruce no depende de que siga dentro de la ventana visible.
  const anclaGuardada = leerAnclaPR();
  // Si el histórico ya perdió el ancla guardada, se arranca de ella tal cual; si aún la contiene, se rehace el
  // recorrido desde el ancla de referencia, que es la que deja ver el cruce más reciente dentro de la historia.
  const anclaBase = anclaGuardada.t < d[0].t ? anclaGuardada : RECORRIDO_TRAMO;
  const seriePR = calcularPR(d, anclaBase);
  if (seriePR.ancla && seriePR.ancla.t > anclaGuardada.t) guardarAnclaPR(seriePR.ancla);
  const porTiempoPR = new Map(seriePR.serie.map((p) => [p.t, p.v]));

  for (const p of d) p.pr = porTiempoPR.get(p.t) ?? null;
  const dia = (t) => { const f = new Date(t - 4 * 3600000); return DIAS[f.getUTCDay()] + ' ' + horaCorta(t); };
  const pinta = (id, v, paso) => {
    const c = document.getElementById(id); if (!c || v.length < 2) return;
    const ds = (k) => v.map((p) => ({ t: p.t, v: p[k] }));
    // el eje termina en el último dato real, no un minuto después: así el valor de ahora cae en el borde
    // derecho (14-dic-2026, pedido del dueño)
    const serieR = ds('r'), t1 = v[v.length - 1].t;
    const ext = (arr) => arr.length ? arr.concat([{ t: t1, v: arr[arr.length - 1].v }]) : arr;
    const todos = v.flatMap((p) => [p.vu, p.vl, p.fv, p.fr, p.r]).concat(serieR.map((p) => p.v));
    const netaV = v.filter((p) => Number.isFinite(p.pr)).map((p) => ({ t: p.t, v: p.pr })); // PR acumulada en paralelo al eje, recortada a la ventana
    if (netaV.length) todos.push(...netaV.map((p) => p.v));
    const lo = Math.min(...todos, ...v.map((p) => p.c * (1 - FIJO))), hi = Math.max(...todos, ...v.map((p) => p.c * (1 + FIJO)));
    const pad = (hi - lo) * 0.08, mn0 = lo - pad, mx0 = hi + pad;
    // Siete líneas: la banda fija (verde y roja), el rango 15 h (dos doradas apagadas), el eje, la curva neta
    // de precio (violeta) y la razón. La razón va al final, para que quede encima de todas.
    // todas las líneas al mismo grosor: el valor por defecto de dibujaGrafica, 2 (14-dic-2026,
    // pedido del dueño: antes la razón iba a 3, la curva neta a 2,4 y la banda a 1,6)
    const series = [
      // fondo (banda fija y eje) a grosor 1; la curva neta y la razón siguen a 2 (14-dic-2026, pedido del dueño)
      { datos: ext(ds('fv')), color: '#00ff00', ancho: 1 }, { datos: ext(ds('fr')), color: '#ff0000', ancho: 1 },
      { datos: ext(ds('vu')), color: '#c8a23d' }, { datos: ext(ds('vl')), color: '#c8a23d' },
      { datos: ext(ds('c')), color: '#ffe066', ancho: 1 },
      { datos: netaV, color: '#7fb2e5' },  // el mismo azul de la acumulada de las gráficas de cruces (14-dic-2026, pedido del dueño)
      { datos: serieR, color: '#e8e3d3' },
    ].filter(Boolean);
    dibujaGrafica(c, { t0: v[0].t, t1, formatoY: (x) => x.toFixed(3).replace('.', ','), etiquetaX: dia, pasoX: paso, fijo: { min: mn0, max: mx0, paso: (mx0 - mn0) / 4 }, series });
  };
  pinta('g-dbl-v15h', d.slice(-900), 7200000);
  pinta('g-dbl-v1d', d.slice(-1440), 7200000);
  // Cauce del ciclo en curso (14-dic-2026, pedido del dueño): la misma gráfica de siete líneas, con la ventana
  // arrancando en el cruce que abrió el tramo de ahora.
  const ciclo = d.filter((p) => p.t >= seriePR.ancla.t);
  if (ciclo.length > 1) {
    const spanC = ciclo[ciclo.length - 1].t - ciclo[0].t;
    // el paso baja con la ventana, para que un ciclo corto no se quede sin rótulos de hora
    const pasoC = spanC <= 1800000 ? 300000 : spanC <= 7200000 ? 900000 : spanC <= 21600000 ? 1800000
      : spanC <= 86400000 ? 7200000 : spanC <= 259200000 ? 21600000 : 86400000;
    pinta('g-dbl-ciclo', ciclo, pasoC);
  }
  // Estado vivo del método para la gráfica de la comprobación: la ficha que se tiene y su precio de cruce.
  return { pos: seriePR.ancla.pos, p0: seriePR.ancla.p0, desde: seriePR.ancla.t, serie: seriePR.serie, cruces: seriePR.cruces };
}
/* ---------- series ---------- */

// Alinea dos juegos de velas por su instante de apertura; devuelve [{ t, l, s }] con el cierre de cada una.
export function alinearVelas(velasL, velasS) {
  const porT = new Map(velasL.map((v) => [v[0], +v[4]]));
  const salida = [];
  for (const v of velasS) if (porT.has(v[0])) salida.push({ t: v[0], l: porT.get(v[0]), s: +v[4] });
  return salida.sort((a, b) => a.t - b.t);
}

// El monto negociado de cada minuto, en dólares: el volumen de la moneda de cotización (USDT) de las dos fichas
// sumado. Sale de las mismas velas de 1 minuto que ya se piden, así que no cuesta una lectura de más (18-dic-2026).
export function alinearVolumen(velasL, velasS) {
  const porT = new Map(velasL.map((v) => [v[0], +v[7] || 0]));
  const salida = [];
  for (const v of velasS) if (porT.has(v[0])) salida.push({ t: v[0], q: (porT.get(v[0]) || 0) + (+v[7] || 0) });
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

// Ninguna petición puede quedarse colgada y parar la página (14-dic-2026: una lectura que no volvía dejaba todas
// las gráficas en blanco). Cada una lleva su reloj: si no contesta en 10 s, se descarta y la página sigue.
const ESPERA_MAX = 10000; // 10 s por lectura y por espejo de la API: no es un número mágico, es el tope que impide que una lectura colgada deje la página en blanco; lo descartado entra en el repintado del minuto siguiente
const relojDe = (ms) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); return { signal: c.signal, fin: () => clearTimeout(t) }; };

async function trae(ruta) {
  for (const h of ANFITRIONES) {
    const reloj = relojDe(ESPERA_MAX);
    try {
      const r = await fetch(h + ruta, { cache: 'no-cache', signal: reloj.signal });
      if (r.ok) return await r.json();
    } catch { /* sigue el siguiente */ } finally { reloj.fin(); }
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
// solo la última hora y media. Se conservan 4400 minutos (3 días): alcanzan para las dos gráficas de cauce y
// para ver los cruces del tramo en curso sin bajar historia de más.
const HISTORIA_1M = 4400;
let buf1m = [];
async function velas1mDeLaRazon() {
  const ultima = buf1m.length ? buf1m[buf1m.length - 1].t : 0;
  const n = !buf1m.length || Date.now() - ultima > 1800000 ? HISTORIA_1M : 90;
  const [l, s] = await Promise.all([velas1m(SIMBOLOS.SOXL, n), velas1m(SIMBOLOS.SOXS, n)]);
  if (!l || !s || !l.length || !s.length) return buf1m;
  const porT = new Map(buf1m.map((p) => [p.t, p]));
  for (const p of alinearVelas(l, s)) porT.set(p.t, p);
  // el monto negociado viaja con las mismas velas: ninguna lectura de más (18-dic-2026)
  for (const v of alinearVolumen(l, s)) { const p = porT.get(v.t); if (p) p.q = v.q; }
  buf1m = [...porT.values()].sort((a, b) => a.t - b.t).slice(-HISTORIA_1M);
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

  // la marca de ahora: si la hora actual pasa del final del eje, se dibuja pegada al borde derecho
  // (14-dic-2026, pedido del dueño)
  if (ahora >= t0) {
    const xa = Math.min(X(ahora), ANCHO - MR);
    svg.append(el('line', { x1: xa, y1: MT, x2: xa, y2: ALTO - MB, stroke: '#c2a15a', 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.8 }));
  }
  cont.append(svg);
}

// Misma medida que «Mov. 1 h» del Vigía: amplitud logarítmica de la razón.
// Cada punto cierra un bloque de 60 velas de un minuto; un hueco corta la serie.
export function movimiento1h(puntos, ahora) {
  const minuto = 60000, fin = Math.floor(ahora / minuto) * minuto;
  const inicio = fin - 72 * 60 * minuto;
  const datos = puntos.filter((p) => p.t >= inicio - 60 * minuto && p.t + minuto <= fin);
  const log = datos.map((p) => p.l > 0 && p.s > 0 ? Math.log(p.l / p.s) : NaN);
  const salida = [];
  for (let i = 59; i < datos.length; i++) {
    const t = datos[i].t + minuto;
    if (t < inicio || datos[i].t - datos[i - 59].t !== 59 * minuto) continue;
    const tramo = log.slice(i - 59, i + 1);
    const v = (Math.max(...tramo) - Math.min(...tramo)) * 100;
    if (Number.isFinite(v)) salida.push({ t, v });
  }
  return salida;
}

// Volatilidad por minuto de la razón (19-dic-2026, pedido del dueño): el valor absoluto del cambio de la razón
// SOXL/SOXS de un minuto al siguiente, en centésimas de por ciento por minuto (0,05 % se muestra 5), sobre las
// últimas 900 velas de 1 minuto cerradas: la misma ventana de 15 h del cauce. Es el vaivén y no el movimiento: sube igual si la razón va y viene que si va en una
// sola dirección. La misma cuenta queda horneada en .github/tabla-cruces.mjs, que la publica en tabla-cruces.json.
export function volatilidad1m(puntos, ahora) {
  const minuto = 60000, fin = Math.floor(ahora / minuto) * minuto;
  const inicio = fin - 900 * minuto;
  const datos = (puntos || []).filter((p) => p.t >= inicio - minuto && p.t + minuto <= fin);
  const salida = [];
  for (let i = 1; i < datos.length; i++) {
    if (datos[i].t - datos[i - 1].t !== minuto) continue; // un hueco corta la serie
    const a = datos[i - 1], b = datos[i];
    if (!(a.l > 0 && a.s > 0 && b.l > 0 && b.s > 0)) continue;
    const v = Math.abs((b.l / b.s) / (a.l / a.s) - 1) * 10000; // centésimas de % por minuto
    if (Number.isFinite(v)) salida.push({ t: b.t + minuto, v }); // el punto va en el cierre de la vela, como el monto y el movimiento
  }
  return salida.slice(-900);
}

function dibujaMovimiento(cont, datos, ahora) {
  if (!cont || !datos.length) return;
  const W = 1200, H = 300, ML = 70, MR = 30, MT = 23, MB = 42, minuto = 60000;
  const t1 = Math.floor(ahora / minuto) * minuto, t0 = t1 - 72 * 60 * minuto;
  const Wp = W - ML - MR, base = H - MB;
  const tope = Math.max(5, Math.ceil(Math.max(...datos.map((p) => p.v)) * 1.08 / 5) * 5);
  const X = (t) => ML + (t - t0) / (t1 - t0) * Wp;
  const Y = (v) => base - v / tope * (base - MT);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Movimiento de la razón en 1 hora, últimos 3 días' });
  const oro = '#c2a15a', rojo = '#db8175';
  for (let v = 0; v <= tope; v += Math.max(1, tope / 5)) {
    svg.append(el('line', { x1: ML, x2: W - MR, y1: Y(v), y2: Y(v), stroke: '#323b52' }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 13, fill: '#b4bac6' }, `${v} %`));
  }
  const paso = 12 * 60 * minuto, desfase = 4 * 60 * minuto;
  for (let t = Math.ceil((t0 - desfase) / paso) * paso + desfase; t <= t1; t += paso) {
    const x = X(t), f = new Date(t - desfase);
    svg.append(el('line', { x1: x, x2: x, y1: MT, y2: base, stroke: '#232a3a' }));
    svg.append(el('text', { x, y: base + 22, 'text-anchor': 'middle', 'font-size': 13, fill: '#b4bac6' },
      `${dos(f.getUTCDate())}/${dos(f.getUTCMonth() + 1)} · ${horaCorta(t)}`));
  }
  let linea = '', area = '', anterior = null;
  for (const p of datos) {
    const x = X(p.t).toFixed(1), y = Y(p.v).toFixed(1);
    if (!anterior || p.t - anterior.t !== minuto) {
      if (anterior) area += ` L ${X(anterior.t).toFixed(1)} ${base} Z`;
      linea += ` M ${x} ${y}`; area += ` M ${x} ${base} L ${x} ${y}`;
    } else { linea += ` L ${x} ${y}`; area += ` L ${x} ${y}`; }
    anterior = p;
  }
  area += ` L ${X(anterior.t).toFixed(1)} ${base} Z`;
  svg.append(el('path', { d: area, fill: oro, opacity: 0.14 }));
  svg.append(el('path', { d: linea, fill: 'none', stroke: oro, 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'data-serie': 'movimiento-1h' }));
  svg.append(el('line', { x1: ML, x2: W - MR, y1: Y(2), y2: Y(2), stroke: rojo, 'stroke-width': 1.5, 'stroke-dasharray': '7 5' }));
  const rotulo = { 'paint-order': 'stroke', stroke: '#131722', 'stroke-width': 4, 'stroke-linejoin': 'round' };
  svg.append(el('text', { ...rotulo, x: ML + 8, y: Y(2) - 8, 'font-size': 14, fill: rojo }, 'Umbral 2 %'));
  svg.append(el('circle', { cx: X(anterior.t), cy: Y(anterior.v), r: 4, fill: oro, stroke: '#131722', 'stroke-width': 1.5 }));
  svg.append(el('text', { ...rotulo, x: W - MR - 12, y: Math.max(MT + 12, Math.min(Y(anterior.v) - 13, Y(2) - 15)),
    'text-anchor': 'end', 'font-size': 16, fill: '#e8e3d3', 'data-cierre': anterior.t },
    `${anterior.t === t1 ? 'Ahora' : 'Último dato'} ${numero(anterior.v, 2)} %`));
  cont.replaceChildren(svg);
}

// La franja de la volatilidad: la misma figura del movimiento y del monto, con el vaivén por minuto en el eje
// (centésimas de por ciento, sin decimales) y sin rayas de umbral. Va en la sección del cauce, debajo de la banda
// de 15 horas, con las mismas 900 velas en el eje de abajo.
function dibujaVolatilidad(cont, datos, ahora) {
  if (!cont || !datos || datos.length < 2) return;
  const W = 1200, H = 240, ML = 70, MR = 30, MT = 23, MB = 42, minuto = 60000;
  const t1 = Math.floor(ahora / minuto) * minuto, t0 = t1 - 900 * minuto;
  const Wp = W - ML - MR, base = H - MB;
  const alto = Math.max(...datos.map((p) => p.v));
  const pasoY = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((p) => alto / p <= 5) || 500;
  const tope = Math.max(pasoY, Math.ceil(alto / pasoY) * pasoY);
  const X = (t) => ML + (t - t0) / (t1 - t0) * Wp;
  const Y = (v) => base - Math.min(v, tope) / tope * (base - MT);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Volatilidad por minuto de la razón en centésimas de por ciento, últimas 15 horas' });
  const azul = '#7fb2e5';
  for (let v = 0; v <= tope + 1e-9; v += pasoY) {
    svg.append(el('line', { x1: ML, x2: W - MR, y1: Y(v), y2: Y(v), stroke: '#323b52' }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 13, fill: '#b4bac6' }, numero(v, 0)));
  }
  const paso = 3 * 60 * minuto, desfase = 4 * 60 * minuto;
  for (let t = Math.ceil((t0 - desfase) / paso) * paso + desfase; t <= t1; t += paso) {
    const x = X(t), f = new Date(t - desfase);
    svg.append(el('line', { x1: x, x2: x, y1: MT, y2: base, stroke: '#232a3a' }));
    svg.append(el('text', { x, y: base + 22, 'text-anchor': 'middle', 'font-size': 13, fill: '#b4bac6' }, horaCorta(t)));
  }
  let linea = '', area = '', anterior = null;
  for (const p of datos) {
    const x = X(p.t).toFixed(1), y = Y(p.v).toFixed(1);
    if (!anterior || p.t - anterior.t !== minuto) {
      if (anterior) area += ` L ${X(anterior.t).toFixed(1)} ${base} Z`;
      linea += ` M ${x} ${y}`; area += ` M ${x} ${base} L ${x} ${y}`;
    } else { linea += ` L ${x} ${y}`; area += ` L ${x} ${y}`; }
    anterior = p;
  }
  area += ` L ${X(anterior.t).toFixed(1)} ${base} Z`;
  svg.append(el('path', { d: area, fill: azul, opacity: 0.14 }));
  svg.append(el('path', { d: linea, fill: 'none', stroke: azul, 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'data-serie': 'volatilidad-15h' }));
  svg.append(el('circle', { cx: X(anterior.t), cy: Y(anterior.v), r: 4, fill: azul, stroke: '#131722', 'stroke-width': 1.5 }));
  const rotulo = { 'paint-order': 'stroke', stroke: '#131722', 'stroke-width': 4, 'stroke-linejoin': 'round' };
  svg.append(el('text', { ...rotulo, x: W - MR - 12, y: Math.max(MT + 12, Y(anterior.v) - 13),
    'text-anchor': 'end', 'font-size': 16, fill: '#e8e3d3', 'data-cierre': anterior.t },
    `${anterior.t === t1 ? 'Ahora' : 'Último dato'} ${numero(anterior.v, 0)}`));
  cont.replaceChildren(svg);
}

// El monto negociado (18-dic-2026, pedido del dueño): los dólares que se movieron en la hora que cierra en cada
// punto, minuto a minuto y en la misma ventana de tres días que el movimiento. Cada punto suma las 60 velas de 1
// minuto que terminan en él, con sumas acumuladas: un recorrido de la ventana, no uno por punto.
export function volumen1h(puntos, ahora) {
  const minuto = 60000, fin = Math.floor(ahora / minuto) * minuto;
  const inicio = fin - 72 * 60 * minuto;
  const datos = puntos.filter((p) => p.t >= inicio - 60 * minuto && p.t + minuto <= fin);
  if (datos.length < 61) return [];
  const acum = [0];
  for (const p of datos) acum.push(acum[acum.length - 1] + (Number.isFinite(p.q) ? p.q : 0));
  const salida = [];
  for (let i = 60; i < datos.length; i++) {
    const t = datos[i].t + minuto;
    if (t < inicio || datos[i].t - datos[i - 60].t !== 60 * minuto) continue;
    salida.push({ t, v: +(acum[i + 1] - acum[i - 59]).toFixed(2) });
  }
  return salida;
}

// Los dólares en corto: miles y millones, para que el eje quepa en la misma franja que el del movimiento.
const dinero = (v) => (v >= 1e6 ? numero(v / 1e6, 1) + ' M' : v >= 1e3 ? numero(v / 1e3, 0) + ' k' : numero(v, 0));

// La misma figura del movimiento, con el monto negociado en el eje: área, línea y el punto de ahora. Sin la raya
// del umbral del 2 %, que es del movimiento y no del monto.
function dibujaMonto(cont, datos, ahora) {
  if (!cont || !datos.length) return;
  const W = 1200, H = 300, ML = 70, MR = 30, MT = 23, MB = 42, minuto = 60000;
  const t1 = Math.floor(ahora / minuto) * minuto, t0 = t1 - 72 * 60 * minuto;
  const Wp = W - ML - MR, base = H - MB;
  const alto = Math.max(...datos.map((p) => p.v));
  const pasos = [1e3, 2e3, 5e3, 1e4, 2.5e4, 5e4, 1e5, 2.5e5, 5e5, 1e6, 2.5e6, 5e6, 1e7];
  const pasoY = pasos.find((p) => alto / p <= 5) || 2e7;
  const tope = Math.max(pasoY, Math.ceil(alto / pasoY) * pasoY);
  const X = (t) => ML + (t - t0) / (t1 - t0) * Wp;
  const Y = (v) => base - v / tope * (base - MT);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Monto negociado en 1 hora, últimos 3 días' });
  const oro = '#c2a15a';
  for (let v = 0; v <= tope + 1e-9; v += pasoY) {
    svg.append(el('line', { x1: ML, x2: W - MR, y1: Y(v), y2: Y(v), stroke: '#323b52' }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 13, fill: '#b4bac6' }, dinero(v)));
  }
  const paso = 12 * 60 * minuto, desfase = 4 * 60 * minuto;
  for (let t = Math.ceil((t0 - desfase) / paso) * paso + desfase; t <= t1; t += paso) {
    const x = X(t), f = new Date(t - desfase);
    svg.append(el('line', { x1: x, x2: x, y1: MT, y2: base, stroke: '#232a3a' }));
    svg.append(el('text', { x, y: base + 22, 'text-anchor': 'middle', 'font-size': 13, fill: '#b4bac6' },
      `${dos(f.getUTCDate())}/${dos(f.getUTCMonth() + 1)} · ${horaCorta(t)}`));
  }
  let linea = '', area = '', anterior = null;
  for (const p of datos) {
    const x = X(p.t).toFixed(1), y = Y(p.v).toFixed(1);
    if (!anterior || p.t - anterior.t !== minuto) {
      if (anterior) area += ` L ${X(anterior.t).toFixed(1)} ${base} Z`;
      linea += ` M ${x} ${y}`; area += ` M ${x} ${base} L ${x} ${y}`;
    } else { linea += ` L ${x} ${y}`; area += ` L ${x} ${y}`; }
    anterior = p;
  }
  area += ` L ${X(anterior.t).toFixed(1)} ${base} Z`;
  svg.append(el('path', { d: area, fill: oro, opacity: 0.14 }));
  svg.append(el('path', { d: linea, fill: 'none', stroke: oro, 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'data-serie': 'monto-1h' }));
  svg.append(el('circle', { cx: X(anterior.t), cy: Y(anterior.v), r: 4, fill: oro, stroke: '#131722', 'stroke-width': 1.5 }));
  const rotulo = { 'paint-order': 'stroke', stroke: '#131722', 'stroke-width': 4, 'stroke-linejoin': 'round' };
  svg.append(el('text', { ...rotulo, x: W - MR - 12, y: Math.max(MT + 12, Y(anterior.v) - 13),
    'text-anchor': 'end', 'font-size': 16, fill: '#e8e3d3', 'data-cierre': anterior.t },
    `${anterior.t === t1 ? 'Ahora' : 'Último dato'} ${dinero(anterior.v)} en 1 h`));
  cont.replaceChildren(svg);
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
function graficasEspejo(sufijo, t0, t1, serieL, serieS, etiquetaX, pasoX) {
  const pc = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(Math.round(v)) + ' %';
  const base = { t0, t1, tramos: true, centro: 0, formatoY: pc, etiquetaX, pasoX, fijo: { min: -100, max: 100, paso: 25 } };
  const verde = '#7fb069', rojo = '#c46a5a';
  const lL = curvaPct(serieL, 'log'), lS = curvaPct(serieS, 'log');
  dibujaGrafica(document.getElementById('g-le-' + sufijo), { ...base, series: [{ datos: lL, color: verde }, { datos: lS, color: rojo }] });

}

// Espejo del ciclo en curso (14-dic-2026, pedido del dueño): la misma construcción del Espejo, con la ventana
// arrancando en el cruce que abrió el tramo de ahora. Cada precio se normaliza contra su propio mínimo y máximo
// del ciclo en logaritmos, así que el espejo se reinicia en cada cruce y muestra el ciclo entero.
function graficaCiclo(serieL, serieS, pasoX) {
  const cont = document.getElementById('g-le-ciclo');
  if (!cont || !serieL || serieL.length < 2) return;
  const pc = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(Math.round(v)) + ' %';
  const lL = curvaPct(serieL, 'log'), lS = curvaPct(serieS, 'log');
  // el eje cierra en el último dato, como el cauce: así el punto de ahora cae en el borde derecho y no queda el
  // hueco de la vela en curso (15-dic-2026)
  const t0 = serieL[0].t, t1 = serieL[serieL.length - 1].t;
  const largo = t1 - t0 > 24 * 3600000;
  const etiquetaX = (t) => (largo ? DIAS[new Date(t - 4 * 3600000).getUTCDay()] + ' ' : '') + horaCorta(t);
  dibujaGrafica(cont, { t0, t1, centro: 0, formatoY: pc, etiquetaX, pasoX, series: [
    { datos: lL, color: '#7fb069' }, { datos: lS, color: '#c46a5a' }] });
}

// Erosión acumulada según horas sosteniendo: curva real de hoy (sólida) sobre la mediana histórica (punteada, franja 25-75 %), precalculada desde el 1 ago.
const MEDIANA_ACUM = {"mL":[0.0,-0.0,-0.01,-0.01,-0.01,-0.02,-0.02,-0.02,-0.03,-0.03,-0.04,-0.04,-0.05,-0.05,-0.06,-0.06,-0.06,-0.07,-0.07,-0.08,-0.09,-0.09,-0.09,-0.1,-0.11,-0.11,-0.12,-0.13,-0.13,-0.14,-0.15,-0.15,-0.15,-0.16,-0.17,-0.17,-0.18,-0.19,-0.19,-0.2,-0.21,-0.21,-0.22,-0.23,-0.23,-0.24,-0.25,-0.26,-0.26,-0.27,-0.28,-0.29,-0.29,-0.3,-0.31,-0.32,-0.32,-0.33,-0.34,-0.35,-0.36,-0.36,-0.37,-0.38,-0.38,-0.39,-0.4,-0.41,-0.41,-0.42,-0.43,-0.43,-0.44],"mS":[0.0,-0.01,-0.02,-0.02,-0.03,-0.03,-0.04,-0.05,-0.06,-0.06,-0.07,-0.08,-0.09,-0.11,-0.11,-0.12,-0.13,-0.14,-0.15,-0.16,-0.17,-0.17,-0.19,-0.2,-0.21,-0.22,-0.24,-0.26,-0.26,-0.27,-0.3,-0.3,-0.31,-0.32,-0.33,-0.35,-0.35,-0.37,-0.39,-0.4,-0.41,-0.43,-0.45,-0.45,-0.46,-0.47,-0.5,-0.51,-0.53,-0.53,-0.56,-0.57,-0.59,-0.6,-0.61,-0.63,-0.64,-0.66,-0.69,-0.7,-0.71,-0.73,-0.74,-0.75,-0.76,-0.78,-0.8,-0.81,-0.82,-0.83,-0.86,-0.86,-0.88],"aL":[0.0,-0.05,-0.06,-0.07,-0.08,-0.1,-0.11,-0.12,-0.13,-0.14,-0.16,-0.17,-0.18,-0.19,-0.2,-0.22,-0.23,-0.24,-0.25,-0.27,-0.28,-0.29,-0.3,-0.31,-0.33,-0.34,-0.36,-0.36,-0.39,-0.4,-0.41,-0.43,-0.44,-0.45,-0.47,-0.49,-0.49,-0.51,-0.52,-0.54,-0.56,-0.58,-0.6,-0.61,-0.63,-0.64,-0.66,-0.66,-0.68,-0.69,-0.7,-0.71,-0.73,-0.75,-0.77,-0.78,-0.79,-0.81,-0.82,-0.83,-0.85,-0.86,-0.88,-0.9,-0.92,-0.94,-0.96,-0.98,-0.99,-1.01,-1.02,-1.03,-1.04],"bL":[0.0,0.03,0.04,0.04,0.04,0.04,0.04,0.04,0.04,0.04,0.04,0.03,0.04,0.03,0.03,0.03,0.03,0.03,0.02,0.02,0.02,0.01,0.01,0.01,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.01,-0.01,-0.01,-0.01,-0.02,-0.02,-0.03,-0.03,-0.04,-0.04,-0.04,-0.05,-0.05,-0.05,-0.06,-0.06,-0.06,-0.07,-0.07,-0.08,-0.08,-0.08,-0.08,-0.09,-0.09,-0.09,-0.1,-0.1,-0.11,-0.11,-0.11,-0.11,-0.12,-0.12,-0.13,-0.13,-0.14,-0.14,-0.15,-0.15,-0.16,-0.16,-0.17],"aS":[0.0,-0.09,-0.12,-0.14,-0.17,-0.19,-0.21,-0.24,-0.26,-0.29,-0.31,-0.34,-0.37,-0.38,-0.41,-0.43,-0.45,-0.48,-0.51,-0.53,-0.55,-0.57,-0.59,-0.62,-0.65,-0.68,-0.71,-0.72,-0.77,-0.79,-0.82,-0.86,-0.88,-0.91,-0.93,-0.97,-0.98,-1.02,-1.04,-1.09,-1.12,-1.15,-1.2,-1.23,-1.26,-1.28,-1.31,-1.31,-1.36,-1.37,-1.39,-1.41,-1.46,-1.5,-1.53,-1.56,-1.58,-1.62,-1.64,-1.66,-1.69,-1.72,-1.75,-1.79,-1.83,-1.87,-1.92,-1.95,-1.97,-2.0,-2.04,-2.05,-2.07],"bS":[0.0,0.07,0.07,0.07,0.07,0.08,0.08,0.08,0.08,0.07,0.07,0.07,0.07,0.07,0.06,0.06,0.06,0.05,0.05,0.04,0.04,0.03,0.03,0.02,0.01,0.01,0.0,-0.0,-0.0,-0.01,-0.01,-0.02,-0.03,-0.03,-0.04,-0.05,-0.05,-0.07,-0.07,-0.08,-0.09,-0.09,-0.1,-0.11,-0.11,-0.11,-0.12,-0.14,-0.14,-0.15,-0.15,-0.16,-0.17,-0.18,-0.18,-0.18,-0.2,-0.21,-0.22,-0.22,-0.23,-0.22,-0.24,-0.24,-0.26,-0.27,-0.27,-0.28,-0.29,-0.31,-0.31,-0.32,-0.34]};

// La comprobación (11-dic-2026, pedido del dueño): recorrido acumulado del método desde el cero del 23-jun-2026, en por ciento.
// Un punto por cruce cerrado, en el minuto en que cierra: cada cruce suma lo que dejó la ficha que se tenía
// (precio de la ficha al cerrar contra el precio de la vela del cruce, menos la fricción de 0,4), sin componer.
// El 23-jun-2026 a las 0:00 UTC arranca en cero (origen fijo de la numeración, decidido el 15-dic-2026) y el primer
// punto es el primer cruce que cierre después: el ciclo 1. El último punto es el tramo
// en curso, recalculado con el precio del minuto; si el método cambia de ficha, se cobra el tramo horneado en el
// cruce nuevo y se sigue con el que abre.
const RECORRIDO = [[1782172800000,0.0],[1785406620000,-1.8],[1785505380000,27.5],[1785636600000,33.0],[1785715200000,35.7],[1785768600000,38.5],[1785918420000,55.3],[1785937380000,51.0],[1785940200000,45.5],[1786024020000,46.4],[1786078560000,47.5],[1786090440000,43.8],[1786111080000,42.0],[1786147320000,36.9],[1786365120000,35.3],[1786446180000,38.0],[1786468320000,34.2],[1786502220000,29.5],[1786608780000,33.2],[1786628160000,29.6],[1786668960000,27.7],[1786948440000,22.9],[1787017800000,21.5],[1787126220000,34.0],[1787146740000,30.2],[1787200500000,28.9],[1787215680000,24.6],[1787238060000,20.9],[1787320380000,18.8],[1787628540000,25.8],[1787704080000,26.5],[1787743080000,23.7],[1787837880000,27.2],[1788153420000,34.0],[1788251040000,31.4],[1788355920000,34.9],[1788412980000,32.5],[1788449160000,30.1],[1788825600000,46.0],[1788872400000,43.4],[1788947280000,39.7],[1788960840000,36.1],[1789040820000,32.4],[1789110420000,34.2],[1789289760000,33.6],[1789470540000,43.1],[1789584780000,42.4],[1789602000000,39.0],[1790056980000,67.7],[1790085060000,63.6],[1790162520000,64.9],[1790266680000,66.7],[1790557020000,69.8],[1790602260000,68.9],[1790603460000,64.0],[1790666340000,62.9],[1790734200000,64.2],[1790775060000,60.7],[1790853600000,60.3],[1790876760000,55.7],[1791001200000,59.3],[1791238740000,57.5],[1791338520000,55.5],[1791414180000,56.6],[1791442260000,52.7],[1791524160000,55.7],[1791553320000,52.1],[1791907260000,67.5],[1791970140000,68.1],[1792077180000,84.8],[1792145280000,84.0],[1792287540000,94.3],[1792344600000,90.2],[1792360800000,86.1],[1792431240000,93.4],[1792505160000,95.0],[1792589880000,97.9],[1792603080000,93.8],[1792620960000,88.9],[1792732860000,101.5],[1792785060000,98.3],[1792872060000,95.1],[1792975920000,92.6],[1793014800000,88.8],[1793079720000,91.6],[1793097540000,86.6],[1793219280000,96.4],[1793279580000,96.8],[1793304060000,92.6],[1793425740000,111.0],[1793629800000,112.4],[1793697480000,120.0],[1793751960000,120.4],[1793770980000,117.9],[1793796540000,112.6],[1793803380000,107.6],[1793804160000,102.5],[1793943360000,131.2],[1793978880000,130.0],[1794041760000,126.2],[1794170100000,123.4],[1794189900000,121.7],[1794205920000,117.0],[1794214920000,113.2],[1794293160000,132.2],[1794298380000,127.7],[1794308460000,123.2],[1794321840000,120.6],[1794325860000,117.4],[1794343920000,113.1],[1794436140000,126.2],[1794494160000,125.2],[1794548820000,123.9],[1794715260000,136.3],[1794791460000,134.6],[1794883080000,139.9],[1794906120000,135.6],[1794915360000,131.0],[1794926040000,126.6],[1794949140000,125.6],[1795005360000,130.1],[1795044840000,130.4],[1795102200000,130.3],[1795269540000,167.8],[1795401180000,168.7],[1795403580000,164.3],[1795501380000,185.8],[1795628580000,222.0],[1795733760000,236.2],[1795742820000,231.3],[1795789800000,231.7],[1795798080000,226.9],[1795988220000,232.9],[1796000460000,223.9],[1796106420000,224.8],[1796119500000,219.1],[1796178720000,220.6],[1796222940000,217.7],[1796224560000,212.7],[1796232840000,209.2],[1796249460000,204.6],[1796262060000,200.0],[1796291760000,195.8],[1796308200000,191.8],[1796352720000,191.1],[1796469180000,200.5],[1796605200000,197.9],[1796695680000,203.3],[1796741160000,200.2],[1796821680000,203.3],[1796847660000,202.1],[1796849040000,197.3],[1796867220000,196.4],[1796913480000,188.7],[1796915220000,184.1],[1796983920000,193.8],[1797212760000,204.6],[1797259080000,201.6],[1797266580000,197.5],[1797338400000,201.5],[1797347400000,198.2]];
// La base del recorrido también puede venir del proceso diario (.github/tabla-cruces.mjs deja la serie en
// tabla-cruces.json); si no viene, manda la horneada de arriba.
// Las dos ventanas del recorrido que se dibujan, en cruces.
const VENTANAS = [30, 100];
// El ancla del tramo en curso: la ficha que se tiene, el precio de la vela del cruce y el minuto del cruce.
// Es solo la semilla; los cruces que caen dentro de la historia se detectan en cada vuelta.
const RECORRIDO_TRAMO = { pos: 1, p0: 30.81, t: 1796983920000 };
const CLAVE_ANCLA_PR = 'monitor-sox:cauce:ancla-pr:v2';
let anclaPRMemoria = null;
function leerAnclaPR() {
  if (anclaPRMemoria) return { ...anclaPRMemoria };
  let ancla = RECORRIDO_TRAMO;
  try {
    const guardada = JSON.parse(localStorage.getItem(CLAVE_ANCLA_PR) || 'null');
    if (guardada && (guardada.pos === 1 || guardada.pos === -1) && Number.isFinite(guardada.p0) && guardada.p0 > 0
      && Number.isFinite(guardada.t) && guardada.t >= RECORRIDO_TRAMO.t && guardada.t <= Date.now()) ancla = guardada;
  } catch {}
  anclaPRMemoria = { pos: ancla.pos, p0: ancla.p0, t: ancla.t };
  return { ...anclaPRMemoria };
}
function guardarAnclaPR(ancla) {
  anclaPRMemoria = { pos: ancla.pos, p0: ancla.p0, t: ancla.t };
  try { localStorage.setItem(CLAVE_ANCLA_PR, JSON.stringify(anclaPRMemoria)); } catch {}
}
export function calcularPR(puntos, anclaInicial) {
  let pos = anclaInicial.pos, p0 = anclaInicial.p0, iniciado = false, ancla = { ...anclaInicial };
  const serie = [], cruces = [];
  const desvio = (p) => Math.log(p.r / p.c);
  const cruza = (previo, actual, umbral, direccion) => direccion > 0
    ? desvio(previo) < umbral && desvio(actual) >= umbral
    : desvio(previo) > umbral && desvio(actual) <= umbral;
  for (let i = 0; i < puntos.length; i++) {
    const p = puntos[i];
    if (p.t < anclaInicial.t) continue;
    if (iniciado && i > 0) {
      const prev = puntos[i - 1];
      const nuevo = cruza(prev, p, Math.log(1.04), 1) ? 1
        : cruza(prev, p, Math.log(0.96), -1) ? -1 : pos;
      if (nuevo !== pos) {
        // Lo que dejó el tramo que se cierra, valorado en la vela del cruce: es la convención del recorrido
        // horneado y la del Executor, para que la acumulada no se mueva al cambiar de ficha.
        const precioAnterior = pos === 1 ? p.l : p.s;
        const prCierre = (precioAnterior / p0 - 1) * 100 - 0.4;
        pos = nuevo;
        p0 = pos === 1 ? p.l : p.s;
        // el cruce viaja con el precio de entrada de la ficha nueva (18-dic-2026): sin él, el ciclo que abre
        // entre dos horneados se quedaba sin dibujar y la página seguía enseñando el ciclo anterior
        cruces.push({ t: p.t, pr: prCierre, pos, p0 });
        ancla = { pos, p0, t: p.t };
      }
    }
    iniciado = true;
    const precio = pos === 1 ? p.l : p.s;
    const pr = (precio / p0 - 1) * 100 - 0.4;
    serie.push({ t: p.t, v: p.c * (1 + pr / 100), pr });
  }
  return { serie, ancla, cruces };
}
// Recorrido acumulado del método para la gráfica semestral: la base (la horneada en el archivo o la que deja el
// proceso diario) más los tramos que se cerraron dentro de la historia que trae la página, más el punto vivo del
// tramo en curso. La base manda hasta su último punto: lo que ya está horneado no se vuelve a sumar.
export function extenderRecorrido(base, serie, cruces, ahora) {
  const salida = (base || []).map((p) => [p[0], p[1]]);
  if (!salida.length || !serie || !serie.length) return salida;
  let acum = salida[salida.length - 1][1];
  const tBase = salida[salida.length - 1][0];
  for (const c of cruces || []) {
    if (!(c.t > tBase) || !Number.isFinite(c.pr)) continue;
    acum += c.pr;
    salida.push([c.t, +acum.toFixed(2)]);
  }
  const vivo = acum + serie[serie.length - 1].pr;
  salida.push([ahora, +vivo.toFixed(2)]);
  return salida;
}


// El recorrido de las barras sale de los mismos ciclos que dibuja la gráfica de PR (15-dic-2026,
// pedido del dueño: las dos leen lo mismo). Un punto por cruce con lo acumulado hasta ese cierre y
// el punto de ahora con lo que lleva el ciclo en curso, que es exactamente lo que pinta la curva
// de PR: si la de PR tiene el ciclo que corre al día, las barras también.
let CICLOS_DIBUJADOS = null; // las mismas curvas que se dibujan, para sacar de ellas la mecha de cada barra
function recDeCiclos(ciclos, ahora) {
  // Un ciclo, un punto, entre por donde entre: lo acumulado hasta su cierre, en el minuto en que cierra.
  // El que corre no tiene cierre todavía y su `t1` ya es el minuto de ahora, así que no necesita una rama
  // aparte (16-dic-2026: era el último sitio donde el ciclo en curso tomaba otro camino en el cálculo).
  const pts = [];
  let acum = 0;
  for (const c of ciclos || []) {
    if (!c || !c.pts || !c.pts.length) continue;
    const fin = c.pts[c.pts.length - 1][1];
    if (!Number.isFinite(fin)) continue;
    acum = +(acum + fin).toFixed(2);
    pts.push([Number.isFinite(c.t1) ? c.t1 : ahora, acum]);
  }
  return pts;
}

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
const ymin = Math.floor(Math.min(...todos) - 0.2), ymax = 0;
const X = (h) => ML + (h / H) * (ANCHO - ML - MR);
const Y = (v) => MT + (1 - (v - ymin) / (ymax - ymin)) * (ALTO - MT - MB);
const paso = (ymax - ymin) > 8 ? 2 : 1;
for (let v = ymin; v <= ymax; v += 1) {
if (v % paso) continue;
svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#6b7285', 'stroke-width': 1 }));
svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#b4bac6' }, v + ' %'));
}
for (const h of [0, 12, 24, 36, 48, 60, 72]) {
const marca = h === 12 || h === 24 || h === 48;
svg.append(el('line', { x1: X(h), y1: MT, x2: X(h), y2: ALTO - MB, stroke: marca ? '#6b7285' : '#2a3140', 'stroke-width': 1 }));
svg.append(el('text', { x: X(h), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 12, fill: marca ? '#e8e3d3' : '#9aa0ac' }, h + ' h'));
}
const recorte = el('clipPath', { id: 'recorte-erosion-acumulada' });
recorte.append(el('rect', { x: 0, y: Y(0), width: ANCHO, height: ALTO - MB - Y(0) }));
svg.append(recorte);
const trazos = el('g', { 'clip-path': 'url(#recorte-erosion-acumulada)' });
svg.append(trazos);
const banda = (a, b, col) => {
let s = '';
a.forEach((v, i) => { s += (i ? ' L ' : 'M ') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); });
for (let i = b.length - 1; i >= 0; i--) s += ' L ' + X(i).toFixed(1) + ' ' + Y(b[i]).toFixed(1);
trazos.append(el('path', { d: s + ' Z', fill: col, opacity: 0.16 }));
};
banda(M.aL, M.bL, '#7fdc5a'); banda(M.aS, M.bS, '#d9534f');
const linea = (ys, xs, col, ancho, dash) => {
let s = '';
ys.forEach((v, i) => { s += (i ? ' L ' : 'M ') + X(xs ? xs[i] : i).toFixed(1) + ' ' + Y(v).toFixed(1); });
const a = { d: s, fill: 'none', stroke: col, 'stroke-width': ancho, 'stroke-linejoin': 'round' };
if (dash) a['stroke-dasharray'] = '6 4';
trazos.append(el('path', a));
};
linea(M.mL, null, '#7fdc5a', 1.5, true); linea(M.mS, null, '#d9534f', 1.5, true);
linea(cur.map((p) => p.L), cur.map((p) => p.h), '#7fdc5a', 2.4); linea(cur.map((p) => p.S), cur.map((p) => p.h), '#d9534f', 2.4);
cont.append(svg);
}

// El método automático: una sola figura, un solo plano y una sola escala. Las barras son el recorrido de cada
// cruce cerrado en por ciento, con la escala a la derecha; la línea es el recorrido acumulado, un punto por cruce
// desde cero el 23-jun-2026, sin escala propia: solo el máximo y el valor de ahora, escritos junto a su punto.
// Los ciclos, para la gráfica de velas: un tramo por cada par de puntos de la acumulada.
// El recorrido de cada ciclo, horneado con velas de 1 minuto de todo el tramo (23-jun-2026 00:00 al
// último cruce), RELATIVO a la apertura de su propio tramo: el mínimo y el máximo del resultado dentro del ciclo,
// en por ciento, sin la apertura sumada. Así el cuadro le suma la apertura que use en su ventana y la mecha no se
// rompe cuando la serie se recalcula desde cero (14-dic-2026: guardados en absoluto, cada recálculo los dejaba
// apuntando a otra apertura y la mecha de la ventana de 100 salía enorme). El cuerpo siempre queda dentro de la
// mecha, porque el mínimo y el máximo incluyen la apertura y el cierre; en el ciclo 1, que arranca en cero exacto
// con el ancla del primer minuto corrida 2,67, el máximo llega hasta su cierre de 5,6.
// Las mechas de los tramos que caen dentro de la ventana de velas de 1 minuto, calculadas al abrir la página.
const RECORRIDO_CICLOS_MECHAS = [[-3.22,21.56],[-0.4,39.41],[-0.4,10.35],[-0.4,7.39],[-3.08,14.92],[-3.88,24.18],[-4.32,1.84],[-5.45,1.77],[-3.87,8.26],[-0.96,6.54],[-3.72,-0.4],[-2.05,5.32],[-5.17,2.76],[-2.69,3.32],[-2.13,7.74],[-3.82,0.53],[-4.72,-0.36],[-0.81,8.06],[-3.62,0.64],[-1.85,4.94],[-4.84,3.05],[-2.01,3.55],[-0.6,17.82],[-3.8,4.08],[-2.2,5.41],[-4.28,1.08],[-3.63,3.38],[-4.49,2.74],[-0.4,13.38],[-0.74,5.47],[-2.81,1.13],[-4.29,8.78],[-1.88,11.81],[-2.57,1.87],[-0.54,8.04],[-4.07,1.76],[-3.72,3.48],[-1.15,21.57],[-3.49,3.23],[-3.72,1.3],[-3.63,1.91],[-3.64,2.33],[-0.4,6.32],[-1.28,5.14],[-0.77,14.31],[-3.6,4.08],[-3.42,2.49],[-1.76,36.38],[-4.12,1.78],[-0.59,5.67],[-2.78,7.49],[-1.53,8.32],[-0.94,5.61],[-4.91,-0.21],[-1.68,3.93],[-0.68,5.59],[-3.44,1.12],[-4.11,7.11],[-4.61,3.41],[-3.63,8.01],[-4.59,2.55],[-1.92,2.18],[-1.44,6.39],[-3.86,0.3],[-0.88,10.47],[-3.56,1.93],[-0.4,21.16],[-0.91,5.84],[-2.01,25.04],[-3.3,4.78],[-1.31,17.32],[-4.11,0.09],[-4.09,0.27],[-0.82,12.77],[-2.23,8.14],[-1.12,8.31],[-4.04,1.5],[-4.92,-0.26],[-0.88,21.99],[-4.53,2.81],[-3.22,1.26],[-2.46,1.71],[-3.81,1.45],[-2.16,9.12],[-4.95,0.7],[-0.4,16.85],[-1.31,5.4],[-4.25,3.1],[-0.4,25.3],[-1.16,6.63],[-2.96,14.81],[-1.77,8.31],[-2.5,9.15],[-5.28,5.95],[-4.99,3.74],[-5.1,1],[-3.67,52.24],[-3.66,8.84],[-5.18,3.79],[-3.46,1.38],[-1.71,6.1],[-4.75,3.14],[-3.76,4.76],[-2.55,26.32],[-4.51,-0.12],[-4.44,-0.01],[-2.64,5.08],[-3.15,6.47],[-4.31,2.59],[-1.75,23.01],[-2.02,7.8],[-5.19,6.64],[-5.07,17.41],[-4.3,5.45],[-3.21,13.54],[-4.33,3.29],[-4.63,3.22],[-4.39,2.05],[-3.84,9.55],[-0.4,13.51],[-1.94,9.71],[-3.86,9.28],[-1.6,50.49],[-3.38,5.38],[-4.38,1.91],[-0.4,29.99],[-2.93,51.08],[-2,19.83],[-4.96,-0.4],[-0.4,10.29],[-4.7,7.06],[-3.45,10.57],[-9.02,2.17],[-5.1,8.6],[-5.68,1.22],[-1.17,10.53],[-2.84,3.53],[-5.03,1.06],[-3.49,2.4],[-4.62,1.05],[-4.61,2.73],[-4.23,3.34],[-3.96,4.19],[-0.7,14.53],[-2.23,16.7],[-4.52,6.37],[-3.1,13.86],[-3.17,3.44],[-1.94,9.78],[-2.27,8.91],[-4.74,-0.4],[-0.93,13.68],[-7.73,0.42],[-4.57,1.81],[-0.92,18.75],[-0.79,15.86],[-2.98,3.35],[-4.1,2.62],[-0.42,8.67],[-3.27,2]];


// La gráfica del tramo (12-dic-2026, pedido del dueño): una vela por corrida, todas
// arrancando del cero, sueltas y no encadenadas: el cuerpo va del cero al resultado de la corrida (el final menos el
// arranque) y la mecha del mínimo al máximo que alcanzó dentro de sí misma, los dos medidos desde su arranque. Escala
// redonda y simétrica, dimensionada por la vela más larga, con la línea del cero bien marcada. El eje de abajo es el
// número del cruce en todo el recorrido (14-dic-2026, pedido del dueño): el 1 es el primero después del cero del
// 23-jun-2026, y el de ahora el que diga la tabla,
// el mismo número en los dos cuadros. Encima va la acumulada del tramo entero, en azul, con su máximo y su valor
// final marcados; el cruce señalado lleva su número global en el rótulo.
function velasSueltas(cont, velas, serie, desde = 0, numeros = null) {
  if (!cont) return;
  cont.textContent = '';
  if (!velas || velas.length < 2 || !serie || serie.length < 2) return;
  const ANCHO = 1200, ALTO = 320, ML = 30, MR = 74, MT = 26, MB = 34;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  // La escala de las velas se ajusta a lo que dibuja el cuadro: ni el rango fijo de la figura del método ni uno
  // más ancho, que con ventanas cortas dejaba las velas aplastadas. El paso sale de los redondos de siempre.
  let bajo = 0, alto = 0;
  for (const v of velas) { bajo = Math.min(bajo, v.min, v.cuerpo); alto = Math.max(alto, v.max, v.cuerpo); }
  const paso = [1, 2, 5, 10, 20, 25, 50, 100].find((p) => (alto - bajo) / p <= 6) || 200;
  const lo = Math.floor(bajo / paso) * paso;
  const hi = Math.max(lo + paso, Math.ceil(alto / paso) * paso);
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  const ranura = (ANCHO - ML - MR) / velas.length;
  const X = (i) => ML + (i + 0.5) * ranura;
  const XB = (i) => ML + i * ranura;
  for (let v = lo; v <= hi + 1e-9; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#9aa0ac', 'stroke-width': v ? 1 : 1.4 }));
    svg.append(el('text', { x: ANCHO - MR + 12, y: Y(v) + 4, 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  // La acumulada de la ventana, con su propia escala pero el cero sobre el cero de las velas: lo que sube va al
  // borde de arriba y lo que baja al de abajo, para que la ventana se lea entera.
  const lMax = Math.max(0, ...serie.map((p) => p[1])), lMin = Math.min(0, ...serie.map((p) => p[1]));
  // Una sola escala para los dos lados: cada punto sube o baja en proporción a su valor, así un +1,7 no se dibuja
  // como un pico de media pantalla cuando la ventana baja a −47 (14-dic-2026: el estirón por lados hacía ver un
  // pico que no existía). El cero sigue sobre el cero de las velas.
  const pxArriba = lMax > 0 ? (Y(0) - MT) / lMax : Infinity;
  const pxAbajo = lMin < 0 ? (ALTO - MB - Y(0)) / -lMin : Infinity;
  const px = Math.min(pxArriba, pxAbajo);
  const k = Number.isFinite(px) ? px : 0;
  const YD = (v) => Y(0) - v * k;
  let d = '';
  serie.forEach((p, i) => { d += (i ? ' L ' : 'M ') + XB(i).toFixed(1) + ' ' + YD(p[1]).toFixed(1); });
  svg.append(el('path', { d, fill: 'none', stroke: '#7fb2e5', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const ancho = Math.max(1.2, ranura * 0.62);
  velas.forEach((v, i) => {
    // el ciclo que corre lleva su banda dorada y además su vela, con el valor de ahora, y se mueve en cada
    // refresco como las demás (15-dic-2026, pedido del dueño)
    if (v.enCurso) {
      const xb = XB(i).toFixed(1), an = Math.max(1, ranura).toFixed(1);
      svg.append(el('rect', { x: xb, y: MT, width: an, height: ALTO - MT - MB, fill: '#c2a15a', 'fill-opacity': 0.14 }));
      svg.append(el('rect', { x: xb, y: MT, width: an, height: ALTO - MT - MB, fill: 'none', stroke: '#c2a15a', 'stroke-width': 1.2, 'stroke-opacity': 0.85 }));
    }
    const col = v.cuerpo >= 0 ? '#7fb069' : '#c46a5a';
    svg.append(el('line', { x1: X(i).toFixed(1), y1: Y(v.max).toFixed(1), x2: X(i).toFixed(1), y2: Y(v.min).toFixed(1), stroke: col, 'stroke-width': 1.4 }));
    const y0 = Y(0), y1 = Y(v.cuerpo);
    svg.append(el('rect', { x: (X(i) - ancho / 2).toFixed(1), y: Math.min(y0, y1).toFixed(1), width: ancho.toFixed(1), height: Math.max(1, Math.abs(y1 - y0)).toFixed(1), fill: col }));
  });
  // El máximo y el valor final de la acumulada, cada uno junto a su punto, con su rótulo.
  const iMax = serie.reduce((mejor, p, i) => (p[1] > serie[mejor][1] ? i : mejor), 0);
  svg.append(el('circle', { cx: XB(iMax), cy: YD(serie[iMax][1]), r: 5, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 2 }));
  svg.append(el('text', { x: XB(iMax) - 14, y: YD(serie[iMax][1]) - 16, 'text-anchor': 'end', 'font-size': 15, fill: '#e8e3d3' }, numero(serie[iMax][1], 1)));
  const iFin = serie.length - 1, vFin = serie[iFin][1];
  // El extremo de una vela abierta aún no es un cruce; el resto usa el número del mismo eje.
  const cruceMax = iMax === iFin && velas.at(-1)?.enCurso ? 'en curso' :
    iMax === 0 ? 'inicio' : 'cierre ciclo ' + (numeros?.[iMax - 1] ?? desde + iMax);
  svg.append(el('text', { x: XB(iMax) - 14, y: YD(serie[iMax][1]) - 1, 'text-anchor': 'end', 'font-size': 11, fill: '#9aa0ac' }, cruceMax));
  svg.append(el('circle', { cx: XB(iFin), cy: YD(vFin), r: 5, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 2 }));
  // el rótulo del final va arriba a la izquierda, fuera de las velas y de la banda del ciclo en curso: pegado al
  // punto tapaba las últimas velas (15-dic-2026)
  svg.append(el('text', { x: ML + 6, y: MT + 12, 'text-anchor': 'start', 'font-size': 11, fill: '#e8e3d3' }, 'acumulada'));
  svg.append(el('text', { x: ML + 6, y: MT + 30, 'text-anchor': 'start', 'font-size': 15, fill: '#e8e3d3' }, numero(vFin, 1)));
  // Un minuto redondo por sí solo no acredita un cruce.
  if (!velas.at(-1)?.enCurso && serie[iFin][0] % 60000 === 0) {
    svg.append(el('text', { x: XB(iFin) - 12, y: YD(vFin) + 18, 'text-anchor': 'end', 'font-size': 11, fill: '#9aa0ac' }, 'cierre ciclo ' + (numeros?.[iFin - 1] ?? desde + iFin)));
  }
  const p = velas.length > 80 ? 20 : velas.length > 40 ? 10 : 5;
  const indices = velas.map((_,i)=>i).filter(i=>i === velas.length-1 || (i%p===0 && i < velas.length-2));
  for (const i of indices) {
    svg.append(el('line', { x1: X(i), y1: ALTO - MB, x2: X(i), y2: ALTO - MB + 2, stroke: '#2a3140', 'stroke-width': 1 }));
    // el número global del cruce donde abre el tramo de esa vela: el 1 es el primero después del cero del 23-jun-2026,
    // y así la de 30 va del 125 al 154 y la de 100 del 55 al 154, el mismo número en las dos
    svg.append(el('text', { x: X(i), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, String(numeros ? numeros[i] : desde + i + 1)));
  }
  cont.append(svg);
}

// La PR de cada ciclo, encadenadas (14-dic-2026, pedido del dueño): los últimos 30 cruces cerrados y el que
// corre, cada uno dibujado como su propia curva de PR desde su cruce, una detrás de otra sobre el tiempo
// acumulado. El ancho de cada bloque es lo que duró su tramo y el fondo dice de qué ficha era el ciclo; la
// curva va toda del mismo azul, porque dónde termina ya dice si ganó o perdió.
// La tabla horneada (curvas-pr.json) trae los 30 cerrados y el que corría al generarse, con un punto cada
// PASO minutos. Los cruces que llegaron después parten el tramo que corría, y la cola se dibuja con las velas
// de 1 minuto que la página ya tiene. La PR es la de siempre: el cambio del precio de la ficha desde el cierre
// de la vela del cruce, menos los 0,4 de fricción, así que cada curva arranca en su cruce y termina en el
// resultado del tramo, el mismo número de la tabla.
// La tabla se hornea una vez al día y la pestaña puede quedar abierta horas: se refresca cada media hora. Un
// fallo de lectura no se guarda, para que la vuelta siguiente lo reintente en vez de dejar las curvas sin tabla
// toda la sesión (15-dic-2026).
let TABLA_CURVAS = null, TABLA_LEIDA = 0;
// el número del ciclo en curso, para el rótulo de las curvas de PR
let CICLO_N = null;
const TABLA_VENCE = 30 * 60000;
// El registro único de cruces (16-dic-2026, pedido del dueño). Lo escribe cada cinco minutos el
// trabajo "Registro de cruces" del repositorio, con velas de Binance, la misma casa donde opera el
// Executor, y aquí lo leen la página, el aviso del Vigía y el Executor. Antes este registro nacía en
// la nube del Vigía, que no puede leer Binance y lee HTX: el mismo cruce quedaba anotado una vela
// después que en la tabla horneada y salía un ciclo falso de un minuto con su punto. La página no
// calcula cruces para el registro: los dibuja de su propia lectura de Binance, que es la misma regla
// y la misma casa, y de aquí solo toma el número del ciclo y lo que su ventana no alcanza a ver.
const REGISTRO_CRUCES = './cruces.json';
let CRUCES_REGISTRO = [], REGISTRO_CICLO = null, REGISTRO_LEIDO = 0;
const REGISTRO_VENCE = 2 * 60000;
async function registroDeCruces() {
  if (REGISTRO_LEIDO && Date.now() - REGISTRO_LEIDO < REGISTRO_VENCE) return CRUCES_REGISTRO;
  try {
    const r = await fetch(REGISTRO_CRUCES, { cache: 'no-cache' });
    if (r.ok) {
      const j = await r.json();
      if (j && Array.isArray(j.cruces)) {
        CRUCES_REGISTRO = j.cruces;
        REGISTRO_CICLO = Number.isFinite(+j.ciclo) ? +j.ciclo : null;
        REGISTRO_LEIDO = Date.now();
      }
    }
  } catch { /* sin registro queda lo que ya se tenía */ }
  return CRUCES_REGISTRO;
}

// Los cruces del registro con la ficha y el precio que les pone la página, para lo que su ventana de
// velas no alcanza a ver (un cruce que entró con la página cerrada más de tres días atrás).
export function crucesDelRegistro(registro, velas) {
  const lista = alternarCruces((registro || []).map(c => ({...c, vela:+c.vela})))
    .map(c => ({t:c.vela, pos:c.a === 'verde' ? 1 : -1}));
  const velaDe = (t) => (velas || []).find((p) => p.t === t) || null;
  for (let k = 0; k < lista.length; k++) {
    const c = lista[k], v = velaDe(c.t);
    if (v) c.p0 = c.pos === 1 ? v.l : v.s;
    const ant = lista[k - 1], va = ant ? velaDe(ant.t) : null;
    const p0ant = ant ? (Number.isFinite(ant.p0) && ant.p0 > 0 ? ant.p0 : va ? (ant.pos === 1 ? va.l : va.s) : null) : null;
    if (v && p0ant) c.pr = +(((ant.pos === 1 ? v.l : v.s) / p0ant - 1) * 100 - 0.4).toFixed(2);
  }
  return lista;
}

// La tabla horneada y el registro son el mismo registro (16-dic-2026): la identidad de un cruce es su
// vela, no una cercanía. Un cruce que la tabla ya horneó no se vuelve a dibujar, y uno que la tabla
// todavía no horneó abre su ciclo. Como los dos salen de Binance, coinciden en la vela exacta; si
// algún día no coinciden, es que una de las dos lecturas cambió de casa, y eso se arregla en la
// lectura, no aquí.
export function cortesDeCiclos(tabla, cruces) {
  const tramos = (tabla && tabla.tramos) || [];
  const cortes = tramos.map((x) => ({ t0: x.t, zona: x.zona, p0: x.p0, horneado: x }));
  const lista = (cruces || []).filter((c) => Number.isFinite(c.t)).slice().sort((a, b) => a.t - b.t);
  const usados = new Set();
  for (const c of cortes) {
    const k = lista.findIndex((v, i) => !usados.has(i) && v.t === c.t0 && (v.pos === 1 ? 'verde' : 'roja') === c.zona);
    if (k < 0) continue;
    usados.add(k);
    if (Number.isFinite(lista[k].p0) && lista[k].p0 > 0) c.p0 = lista[k].p0;
  }
  const ultimo = cortes.length ? cortes[cortes.length - 1].t0 : -Infinity;
  lista.forEach((v, k) => {
    if (usados.has(k) || !(v.t > ultimo) || !(v.pos === 1 || v.pos === -1)) return;
    const zona = v.pos === 1 ? 'verde' : 'roja';
    const previo = cortes.at(-1);
    if (previo && (previo.zona === zona || previo.t0 === v.t)) return;
    cortes.push({ t0: v.t, zona, p0: Number.isFinite(v.p0) && v.p0 > 0 ? v.p0 : null, horneado: null });
  });
  return cortes.sort((a, b) => a.t0 - b.t0);
}

async function curvasPR() {
  if (TABLA_CURVAS && Date.now() - TABLA_LEIDA < TABLA_VENCE) return TABLA_CURVAS;
  const reloj = relojDe(ESPERA_MAX);
  try {
    const r = await fetch('./curvas-pr.json', { cache: 'no-cache', signal: reloj.signal });
    if (r.ok) { TABLA_CURVAS = await r.json(); TABLA_LEIDA = Date.now(); }
  } catch { /* se queda la que había; la vuelta siguiente reintenta */ } finally { reloj.fin(); }
  return TABLA_CURVAS;
}

// Los ciclos con su curva, en minutos desde su propio cruce. `finas` y `cauce` pueden faltar: sin ellos se
// dibuja solo lo horneado, que es lo que se pinta primero, sin esperar lecturas.
export function curvasDeCiclos(tabla, finas, cauce, ahora, n = 0) {
  if (!tabla || !Array.isArray(tabla.tramos) || !tabla.tramos.length) return [];
  const PASO = tabla.paso || 5, FRIC = tabla.friccion ?? 0.4;
  const precio = (p, zona) => (zona === 'verde' ? p.l : p.s);
  const velas = finas && finas.length ? finas : [];
  // Los cortes son los de la tabla conciliada con los cruces que trae el cauce (16-dic-2026); n =
  // cuántos ciclos cerrados se dibujan (los últimos), 0 o de más, todos los que haya
  const todos = cortesDeCiclos(tabla, cauce && cauce.cruces);
  const cortes = n > 0 ? todos.slice(-(n + 1)) : todos;
  cortes.forEach((c, i) => { c.t1 = i + 1 < cortes.length ? cortes[i + 1].t0 : ahora; });
  const salida = [];
  for (const c of cortes) {
    const pts = [];
    // si la ventana de velas de 1 minuto cubre el ciclo entero, manda ella: la horneada va cada 5 minutos y la
    // curva del ciclo en curso se vería a saltos
    const fino = velas.length && c.t0 >= velas[0].t;
    if (c.horneado && !fino) {
      const h = c.horneado;
      for (let i = 0; i < h.pr.length; i++) {
        const minuto = Math.min(i * PASO, h.dur);
        if (c.t0 + minuto * 60000 > c.t1) break;
        pts.push([minuto, h.pr[i]]);
      }
    }
    // el precio de entrada del ciclo: el del corte o, si el corte llegó sin él, el de la vela del cruce (18-dic-2026)
    let p0c = c.p0;
    if (!(p0c > 0) && velas.length) {
      const v0 = velas.find((p) => p.t === c.t0);
      if (v0) p0c = precio(v0, c.zona);
    }
    if (velas.length && p0c > 0) {
      for (const p of velas) {
        // el cierre de un ciclo se valora en la vela del cruce, como la tabla horneada, el proceso diario y
        // el Executor: así el punto final de la curva y la vela de esa corrida dan el mismo número
        // (15-dic-2026, pedido del dueño)
        if (p.t < c.t0 || p.t > c.t1) continue;
        const minuto = Math.round((p.t - c.t0) / 60000);
        if (pts.length && minuto <= pts[pts.length - 1][0]) continue;
        pts.push([minuto, +((precio(p, c.zona) / p0c - 1) * 100 - FRIC).toFixed(2)]);
      }
    }
    if (pts.length > 1) salida.push({ t0: c.t0, t1: c.t1, zona: c.zona, abierto: c.t1 >= ahora, pts });
  }
  return salida;
}

// El eje del tiempo de las gráficas de PR: horas cuando el tramo es largo, minutos cuando es corto (un ciclo de
// 45 minutos no puede llevar una marca cada 48 horas). La X que llega toma minutos y devuelve el píxel.
function ejeTiempo(svg, X, total, ALTO, MB, ML, ANCHO, MR, rotulo) {
  const enMinutos = total <= 180;
  // el paso de las horas lleva 1, 2 y 3 desde el 18-dic-2026: un ciclo de seis horas se quedaba con una sola
  // marca en el eje y no dejaba leer por dónde iba
  const paso = enMinutos
    ? [1, 2, 5, 10, 15, 30, 60].find((p) => total / p <= 9) || 60
    : [1, 2, 3, 6, 12, 24, 48, 96, 192].find((p) => total / 60 / p <= 9) || 240;
  const fin = enMinutos ? total : total / 60;
  for (let k = 0; k <= fin + 1e-9; k += paso) {
    const x = X(enMinutos ? k : k * 60);
    svg.append(el('line', { x1: x.toFixed(1), y1: ALTO - MB, x2: x.toFixed(1), y2: ALTO - MB + 2, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: x.toFixed(1), y: ALTO - MB + 17, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, String(k)));
  }
  svg.append(el('text', { x: (ML + (ANCHO - MR)) / 2, y: ALTO - 3, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, (enMinutos ? 'minutos ' : 'horas ') + rotulo));
}

function dibujaPRCiclos(cont, ciclos) {
  if (!cont || !ciclos || !ciclos.length) return;
  const ANCHO = 1200, ALTO = 320, ML = 46, MR = 62, MT = 20, MB = 34;
  const span = (c) => c.pts[c.pts.length - 1][0] - c.pts[0][0];
  const total = ciclos.reduce((s, c) => s + span(c), 0);
  if (!Number.isFinite(total) || !(total > 0)) return;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  let bajo = 0, alto = 0;
  for (const c of ciclos) for (const p of c.pts) { if (p[1] < bajo) bajo = p[1]; if (p[1] > alto) alto = p[1]; }
  const paso = [1, 2, 5, 10, 20, 25, 50, 100].find((p) => (alto - bajo) / p <= 6) || 200;
  const lo = Math.floor(bajo / paso) * paso, hi = Math.max(lo + paso, Math.ceil(alto / paso) * paso);
  const X = (m) => ML + (m / total) * (ANCHO - ML - MR);
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  // el fondo de cada bloque: su ancho es lo que duró su tramo y su color, la ficha que se tenía. El que corre
  // va en dorado tenue, para que se distinga del resto sin tocar la curva.
  let x = 0;
  for (const c of ciclos) {
    const a = X(x), b = X(x + span(c));
    svg.append(el('rect', { x: a.toFixed(1), y: MT, width: Math.max(0.6, b - a).toFixed(1), height: ALTO - MT - MB,
      fill: c.abierto ? '#c2a15a' : c.zona === 'verde' ? '#7fb069' : '#c46a5a', 'fill-opacity': c.abierto ? 0.2 : 0.16 }));
    // el bloque que corre lleva borde dorado: cuando el ciclo es corto el fondo ocupa unos píxeles y el borde es
    // lo único que lo hace visible (15-dic-2026)
    if (c.abierto) svg.append(el('rect', { x: a.toFixed(1), y: MT, width: Math.max(0.6, b - a).toFixed(1), height: ALTO - MT - MB,
      fill: 'none', stroke: '#c2a15a', 'stroke-width': 1.4, 'stroke-opacity': 0.9 }));
    x += span(c);
  }
  for (let v = lo; v <= hi + 1e-9; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#9aa0ac', 'stroke-width': v ? 1 : 1.4 }));
    svg.append(el('text', { x: ANCHO - MR + 10, y: Y(v) + 4, 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  // las curvas, todas del mismo azul y en grosor 1 (14-dic-2026, pedido del dueño: a 2 engordaban al estar
  // tan apretadas)
  x = 0;
  for (const c of ciclos) {
    let d = '';
    c.pts.forEach((p, i) => { d += (i ? ' L ' : 'M ') + X(x + (p[0] - c.pts[0][0])).toFixed(1) + ' ' + Y(p[1]).toFixed(1); });
    svg.append(el('path', { d, fill: 'none', stroke: '#7fb2e5', 'stroke-width': 1, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    x += span(c);
  }
  // el punto donde muere cada ciclo cerrado (14-dic-2026, pedido del dueño): la curva acaba en su cierre y el
  // punto lo marca, verde puro si cerró por encima del cero y rojo puro si cerró por debajo. No hay nada que una
  // la curva con la siguiente, que arranca en su propio cruce.
  x = 0;
  for (const c of ciclos) {
    if (!c.abierto) {
      const xf = X(x + span(c)), yf = Y(c.pts[c.pts.length - 1][1]);
      svg.append(el('circle', { cx: xf.toFixed(1), cy: yf.toFixed(1), r: 3, fill: c.pts[c.pts.length - 1][1] >= 0 ? '#00ff00' : '#ff0000', stroke: '#131722', 'stroke-width': 1 }));
    }
    x += span(c);
  }
  // un rótulo con su fondo, para que se lea encima de la curva
  const rotulo = (x, y, texto, ancla) => {
    const w = texto.length * 6.3 + 10;
    const x0 = ancla === 'end' ? x - w + 5 : x - 5;
    svg.append(el('rect', { x: x0.toFixed(1), y: (y - 11).toFixed(1), width: w.toFixed(1), height: 16, rx: 3, fill: '#161d2b', 'fill-opacity': 0.9 }));
    svg.append(el('text', { x, y, 'text-anchor': ancla || 'start', 'font-size': 12, fill: '#c2a15a' }, texto));
  };
  // el ciclo en curso: su punto y su rótulo
  const enCurso = ciclos[ciclos.length - 1];
  if (enCurso.abierto) {
    const xf = X(total), yf = Y(enCurso.pts[enCurso.pts.length - 1][1]);
    const horas = (enCurso.pts[enCurso.pts.length - 1][0] - enCurso.pts[0][0]) / 60;
    svg.append(el('circle', { cx: xf.toFixed(1), cy: yf.toFixed(1), r: 4.5, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 2 }));
    const xr = ANCHO - MR - 6, yr = ALTO - MB - 6;
    svg.append(el('line', { x1: xr.toFixed(1), y1: (yr - 15).toFixed(1), x2: xf.toFixed(1), y2: (yf - 5).toFixed(1), stroke: '#c2a15a', 'stroke-width': 0.8, 'stroke-opacity': 0.85 }));
    rotulo(xr, yr, 'en curso · ciclo ' + (CICLO_N ?? '—') + ' · ' + numero(horas, 1) + ' h', 'end');
  }
  // la mediana de los cierres, como referencia: el que corre no entra porque todavía no tiene cierre,
  // no por ser el que corre (16-dic-2026)
  const cierres = ciclos.filter((c) => !c.abierto).map((c) => c.pts[c.pts.length - 1][1]).sort((a, b) => a - b);
  if (cierres.length) {
    const m = cierres.length % 2 ? cierres[(cierres.length - 1) / 2] : (cierres[cierres.length / 2 - 1] + cierres[cierres.length / 2]) / 2;
    rotulo(ML + 8, ALTO - MB - 6, 'mediana de los cierres ' + numero(m, 1).replace('-', '\u2212') + ' %');
  }
  // el eje: horas acumuladas, o minutos cuando el ciclo es corto
  ejeTiempo(svg, X, total, ALTO, MB, ML, ANCHO, MR, 'acumuladas');
  cont.textContent = '';
  cont.append(svg);
}

// Las barras del ciclo en curso (14-dic-2026, pedido del dueño): una barra por minuto, sin mecha, porque a esa
// resolución solo hay apertura y cierre. Cada cuerpo va del cierre del minuto anterior al de este, medido en PR
// desde el cruce, y el color dice si subió (verde) o bajó (roja).
function dibujaBarrasCiclo(cont, ciclo) {
  if (!cont || !ciclo || !ciclo.pts || ciclo.pts.length < 2) return;
  const ANCHO = 1200, ALTO = 320, ML = 46, MR = 62, MT = 20, MB = 34;
  const pts = ciclo.pts;
  const total = pts[pts.length - 1][0] - pts[0][0];
  if (!Number.isFinite(total) || !(total > 0)) return;
  let bajo = 0, alto = 0;
  for (const p of pts) { if (p[1] < bajo) bajo = p[1]; if (p[1] > alto) alto = p[1]; }
  const paso = [1, 2, 5, 10, 20, 25, 50, 100].find((p) => (alto - bajo) / p <= 6) || 200;
  const lo = Math.floor(bajo / paso) * paso, hi = Math.max(lo + paso, Math.ceil(alto / paso) * paso);
  const X = (m) => ML + ((m - pts[0][0]) / total) * (ANCHO - ML - MR);
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  for (let v = lo; v <= hi + 1e-9; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#9aa0ac', 'stroke-width': v ? 1 : 1.4 }));
    svg.append(el('text', { x: ANCHO - MR + 10, y: Y(v) + 4, 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  // una barra por minuto: el cuerpo va del cierre anterior al de este, sin mecha
  for (let i = 1; i < pts.length; i++) {
    const x0 = X(pts[i - 1][0]), x1 = X(pts[i][0]);
    const a = pts[i - 1][1], b = pts[i][1];
    const y0 = Y(a), y1 = Y(b);
    svg.append(el('rect', { x: x0.toFixed(1), y: Math.min(y0, y1).toFixed(1), width: Math.max(0.7, x1 - x0).toFixed(1),
      height: Math.max(1, Math.abs(y1 - y0)).toFixed(1), fill: b >= a ? '#7fb069' : '#c46a5a' }));
  }
  ejeTiempo(svg, (m) => X(pts[0][0] + m), total, ALTO, MB, ML, ANCHO, MR, 'desde el cruce');
  cont.textContent = '';
  cont.append(svg);
}

// La mecha de cada tramo con las velas de 1 minuto que la página ya baja (14-dic-2026): el mínimo y el máximo
// del precio real dentro del tramo, medidos desde su apertura y relativos a ella (como la tabla horneada). Alcanza
// para todo tramo que caiga
// dentro de la ventana de 4400 minutos, incluido el que corre; lo que quede más atrás sigue saliendo de
// RECORRIDO_CICLOS_MECHAS. La ficha que se tenía en cada tramo se reconoce por la que reproduce el resultado
// que ya está en la serie, así no hace falta la zona de cada cruce. Devuelve un hueco (null) donde no alcanza.
// La mecha de cada tramo, sacada de las MISMAS curvas de PR que se dibujan (15-dic-2026, pedido del dueño): el
// mínimo y el máximo de los puntos de la curva de ese ciclo, emparejados por el cruce donde abre. Una sola serie
// para las dos cosas, también la cola viva. Devuelve null donde no hay curva.
export function mechasDeCurvas(rec, ciclos) {
  const porT = new Map((ciclos || []).map((c) => [c.t0, c]));
  return (rec || []).map((p, i) => {
    const c = porT.get(p[0]);
    if (!c || c.t1 !== rec[i + 1]?.[0] || !Array.isArray(c.pts) || !c.pts.length) return null;
    let mn = Infinity, mx = -Infinity;
    for (const q of c.pts) { if (q[1] < mn) mn = q[1]; if (q[1] > mx) mx = q[1]; }
    return Number.isFinite(mn) ? [mn, mx] : null;
  });
}

export function mechasDeVelas(rec, velas) {
  const mapa = new Map((velas || []).map((v) => [v.t, v]));
  const tiempos = [...mapa.keys()].sort((a, b) => a - b);
  const salida = [];
  if (!tiempos.length) return salida;
  const primera = tiempos[0];
  for (let k = 1; k < (rec || []).length; k++) {
    const t0 = rec[k - 1][0], t1 = rec[k][0], abre = rec[k - 1][1];
    const p0 = mapa.get(t0);
    if (!p0 || t0 < primera) { salida.push(null); continue; }
    const dentro = [];
    for (const t of tiempos) { if (t >= t0 && t <= t1) dentro.push(t); else if (t > t1) break; }
    if (!dentro.length) { salida.push(null); continue; }
    const fin = mapa.get(t1) || mapa.get(dentro[dentro.length - 1]);
    const objetivo = rec[k][1] - abre;
    let campo = null, mejor = Infinity;
    for (const c of ['l', 's']) {
      if (!p0[c] || !fin || !fin[c]) continue;
      const d = Math.abs((fin[c] / p0[c] - 1) * 100 - 0.4 - objetivo);
      if (d < mejor) { mejor = d; campo = c; }
    }
    if (!campo) { salida.push(null); continue; }
    let mn = Infinity, mx = -Infinity;
    for (const t of dentro) {
      const v = mapa.get(t);
      if (!v || !v[campo]) continue;
      const pr = (v[campo] / p0[campo] - 1) * 100 - 0.4;
      if (pr < mn) mn = pr;
      if (pr > mx) mx = pr;
    }
    salida.push(Number.isFinite(mn) ? [+mn.toFixed(2), +mx.toFixed(2)] : null);
  }
  return salida;
}

// La ventana de los últimos n cruces medida desde cero: la serie acumulada (el primer punto vale 0 y desde ahí
// suma) y las velas del cuadro (cuerpo, mínimo y máximo de cada tramo, medidos desde su apertura). Las mechas
// llegan relativas a la apertura de su tramo, así que valen igual en cualquier ventana. Devuelve también el
// índice del primer tramo dentro del recorrido completo, que es el que lleva a su mecha.
export function ventanaRecorrido(rec, n, mechas = []) {
  // La ventana son n ciclos cerrados y el que corre, y la serie SIEMPRE termina en el punto de ahora: por eso son
  // n + 2 puntos, sin depender de si hay serie viva o solo la horneada (15-dic-2026, un solo camino).
  const desde = Math.max(0, (rec || []).length - 2 - n);
  const trozo = (rec || []).slice(desde);
  if (trozo.length < 2) return null;
  const cero = trozo[0][1];
  const serie = trozo.map((p) => [p[0], +(p[1] - cero).toFixed(2)]);
  const velas = trozo.slice(0, -1).map((p, i) => {
    const abre = p[1];
    // la tabla de mechas va por tramo contado desde el primero (su índice 0 es el tramo 1),
    // y la vela i cierra en el tramo desde+i+1: de ahí el índice desde+i (14-dic-2026)
    const cuerpo = +(trozo[i + 1][1] - abre).toFixed(2);
    // la mecha viene relativa a la apertura de su tramo: se usa tal cual, y se estira hasta el cuerpo
    // para que nunca quede afuera
    const m = mechas[desde + i] || [Math.min(0, cuerpo), Math.max(0, cuerpo)];
    return { cuerpo, min: Math.min(+m[0], cuerpo), max: Math.max(+m[1], cuerpo), enCurso: i === trozo.length - 2 };
  });
  return { serie, velas, desde };
}

export function numeroCicloDeApertura(base, t, curvas = []) {
  const i = (base || []).findIndex(p => p[0] === t);
  if (i >= 0) return i + 1;
  const ultimo = base?.at(-1)?.[0];
  if (!Number.isFinite(ultimo) || !(t > ultimo)) return null;
  const posteriores = [...new Set(curvas.map(c => c.t0))].filter(a => a > ultimo && a <= t);
  return posteriores.includes(t) ? base.length + posteriores.length : null;
}

async function pintar() {
  const estado = document.getElementById('estado');
  const cajaStats = document.getElementById('stats');
  // Las dos gráficas se dibujan ya, con lo último que se vio (guardado en el navegador) o con la serie horneada,
  // sin esperar a las lecturas: son la primera sección de la página. El punto de ahora entra al final de esta
  // misma vuelta, cuando llegan las velas (11-dic-2026).
  // Cada corrida, desde cero: el cuerpo es el resultado del tramo y la mecha el recorrido dentro del tramo, los
  // dos medidos desde su apertura. La mecha de un ciclo nuevo, que no tiene una horneada, es el mínimo y el
  // máximo entre su apertura y su cierre.
  // El número del ciclo en curso: el del registro único más los cruces que la página ya vio y el
  // registro todavía no publicó (16-dic-2026). El registro se escribe cada cinco minutos y la página
  // mira al minuto; entre los dos, el número tiene que ir con lo que la página dibuja.
  const cicloActual = () => {
    const base = baseRecorrido || [];
    if (!Number.isFinite(REGISTRO_CICLO)) return Math.max(0, base.length);
    const velasRegistro = (CRUCES_REGISTRO || []).map((c) => +c.vela).filter(Number.isFinite);
    const ultimoRegistro = velasRegistro.length ? Math.max(...velasRegistro) : 0;
    const despues = ((cauce && cauce.cruces) || []).filter((c) => c.t > ultimoRegistro).length;
    return REGISTRO_CICLO + despues;
  };
  const pintaVentana = (id, rec, n) => {
    // Emparejar apertura y cierre: ni la mecha de otro tramo ni la de una curva más larga.
    const curvas = CICLOS_DIBUJADOS?.length ? CICLOS_DIBUJADOS :
      curvasDeCiclos(TABLA_CURVAS, [], null, rec.at(-1)?.[0]);
    const v = ventanaRecorrido(rec, n, mechasDeCurvas(rec, curvas));
    if (!v) return;
    // Cada barra se rotula con su ciclo (1-based), no con el índice del cruce que lo abre.
    const numeros = v.velas.map((_, i) => numeroCicloDeApertura(baseRecorrido, rec[v.desde+i][0], curvas) ?? v.desde+i+1);
    velasSueltas(document.getElementById(id), v.velas, v.serie, v.desde, numeros);
  };
  // Dos ventanas del mismo recorrido, una debajo de la otra: los últimos 30 cruces y los últimos 100.
  // Se repintan con lo que llegue, siempre, de lo horneado a lo vivo. Antes la ventana se negaba a pintar una
  // serie más corta que la última vista y además la guardaba en el navegador: con eso una pestaña abierta se
  // quedaba dormida con lo que vio una vez y no volvía a actualizarse (15-dic-2026).
  // La serie que se dibuja siempre termina en el punto de ahora: si la que llega no lo trae (la horneada), se le
  // añade con el último valor. Así la ventana es la misma en los dos casos y no hay rama (15-dic-2026).
  const conAhora = (rec) => {
    if (!rec || rec.length < 2) return rec;
    const ultimo = rec[rec.length - 1];
    return ultimo[0] >= Date.now() - 6 * 60000 ? rec : [...rec, [Date.now(), ultimo[1]]];
  };
  const pintaSemestral = (rec) => {
    if (!rec || rec.length < 2) return;
    const serie = conAhora(rec);
    for (const n of VENTANAS) pintaVentana('g-corridas-' + n, serie, n);
  };
  // Cada gráfica se pinta por su cuenta: un fallo en una no puede dejar dormidas las demás ni cortar la vuelta.
  // Antes una excepción se llevaba por delante todo lo que venía después, en silencio (15-dic-2026).
  const paso = (nombre, fn) => {
    try { fn(); } catch (e) { (window.__fallos = window.__fallos || []).push(nombre + ': ' + (e && e.message)); }
  };
  // Las velas de 1 minuto llevan su propio tope: si el histórico tarda, la página pinta con lo que tenga y las
  // gráficas que dependen de él esperan a la vuelta siguiente, en vez de dejar la página en blanco.
  const conTope = (promesa, ms) => Promise.race([promesa, new Promise((r) => setTimeout(() => r(null), ms))]);
  // Una sola tanda de velas de 15 minutos para las dos cosas: la ventana de 24 horas toma las últimas 96 y la
  // erosión las últimas 384. Antes se pedían dos veces, 288 y 768 por ficha, en cada vuelta (18-dic-2026).
  const [kL, kS, dL, dS, finas1m] = await Promise.all([
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=15m&limit=768'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=15m&limit=768'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXL + '&interval=1d&limit=60'),
    trae('/api/v3/klines?symbol=' + SIMBOLOS.SOXS + '&interval=1d&limit=60'),
    conTope(velas1mDeLaRazon(), 20000), // la razón al minuto: 20 s porque son cinco tandas seguidas; si no llega, esas gráficas esperan a la vuelta siguiente
  ]);
  const finas = finas1m || [];
  const puntos2 = kL && kS ? alinearVelas(kL, kS) : []; // 8 días, velas de 15 minutos
  const puntos = puntos2.slice(-96); // ventana de 24 horas
  const diarias = dL && dS ? alinearDiarias(dL, dS) : [];
  // La base del recorrido: la que deja el proceso diario si está y sirve; si no, la horneada en el archivo.
  const tablaCruces = await fetch('./tabla-cruces.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const baseRecorrido = tablaCruces && Array.isArray(tablaCruces.recorrido) && tablaCruces.recorrido.length > 10
    ? tablaCruces.recorrido : RECORRIDO;
  // La tabla horneada de las curvas de PR, una vez por vuelta y antes de pintar: así cada gráfica se pinta una
  // sola vez y con el estado final. Antes se pintaba lo horneado al principio y lo vivo al final, y al recargar
  // se veía el salto hacia atrás (15-dic-2026).
  await curvasPR();
  // Las curvas de la PR por ciclo (10 y 30) y las barras del ciclo en curso.
  const pintaCurvas = (tabla, finasC, cauceC) => {
    try {
      const ahoraC = Date.now();
      const c10 = curvasDeCiclos(tabla, finasC, cauceC, ahoraC, 10);
      const c30 = curvasDeCiclos(tabla, finasC, cauceC, ahoraC, 30);
      if (!c10.length) return; // sin ciclos no hay nada que dibujar
      dibujaPRCiclos(document.getElementById('g-pr-ciclo'), [c10[c10.length - 1]]);
      dibujaPRCiclos(document.getElementById('g-pr-ciclos-10'), c10);
      dibujaPRCiclos(document.getElementById('g-pr-ciclos-30'), c30);
      dibujaBarrasCiclo(document.getElementById('g-barras-ciclo'), c10[c10.length - 1]);
    } catch { /* si una vuelta falla, la gráfica se queda con lo que ya estaba */ }
  };
  const pintaCiclos = (finasC, cauceC) => { if (TABLA_CURVAS) pintaCurvas(TABLA_CURVAS, finasC, cauceC); };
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
      ? { nombre: 'Movimiento', valor: '—', cambio: 0, texto: textoAct }
      : { nombre: 'Movimiento', valor: numero(recorridoPct, 1) + ' %', cambio: difAct === null ? 0 : difAct, texto: textoAct },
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
  if (cerradas1m.length > 60) paso('espejo', () => {
    const espejoL = cerradas1m.map((p) => ({ t: p.t, v: p.l })), espejoS = cerradas1m.map((p) => ({ t: p.t, v: p.s }));
    const n15 = Math.min(900, cerradas1m.length), n24 = Math.min(1440, cerradas1m.length);
    const e15L = espejoL.slice(-n15), e15S = espejoS.slice(-n15), e24L = espejoL.slice(-n24), e24S = espejoS.slice(-n24);
    graficasEspejo('15h', e15L[0].t, e15L[n15 - 1].t + 60000, e15L, e15S, horaCorta, 3600000);
    graficasEspejo('dia', e24L[0].t, e24L[n24 - 1].t + 60000, e24L, e24S, horaCorta, 7200000);
  });
  const datos = finas.slice(-HISTORIA_1M);
  let cauce = null;
  paso('cauce', () => { cauce = metodoDoble(datos); });
  // Espejo del ciclo: arranca en el cruce que abrió el tramo de ahora (14-dic-2026, pedido del dueño).
  if (cauce && cauce.desde && cerradas1m.length > 2) paso('espejo-ciclo', () => {
    const desde = cauce.desde;
    const cicloL = cerradas1m.filter((p) => p.t >= desde).map((p) => ({ t: p.t, v: p.l }));
    const cicloS = cerradas1m.filter((p) => p.t >= desde).map((p) => ({ t: p.t, v: p.s }));
    if (cicloL.length > 1) {
      const span = cicloL[cicloL.length - 1].t - cicloL[0].t;
      const paso = span <= 6 * 3600000 ? 3600000 : span <= 24 * 3600000 ? 7200000 : span <= 72 * 3600000 ? 21600000 : 86400000;
      graficaCiclo(cicloL, cicloS, paso);
    }
  });
  // Una sola pasada: el recorrido se pinta una vez, con lo vivo si lo hay y si no con la base.
  if (cauce && cauce.serie) {
    // El registro único solo aporta lo que la página no alcanza a ver con su ventana de velas (un cruce
    // que entró con la página cerrada hace más de tres días). Lo demás lo dibuja la página con la misma
    // regla y la misma casa, así que coinciden en la vela del cruce.
    const registro = await registroDeCruces();
    const delRegistro = crucesDelRegistro(registro, finas);
    if (delRegistro.length) {
      // el mismo cruce puede llegar del cauce sin precio de entrada: el del registro lo completa (18-dic-2026)
      const porVela = new Map(delRegistro.map((c) => [c.t, c]));
      for (const c of cauce.cruces || []) {
        const r = porVela.get(c.t);
        if (r && !(c.p0 > 0) && r.p0 > 0) c.p0 = r.p0;
      }
      const propios = new Set((cauce.cruces || []).map((x) => x.t));
      const extra = delRegistro.filter((c) => !propios.has(c.t));
      if (extra.length) cauce.cruces = [...(cauce.cruces || []), ...extra].sort((a, b) => a.t - b.t);
    }
    let rec = baseRecorrido;
    paso('cauce-vivo', () => {
      // primero, el recorrido armado con los ciclos de la gráfica de PR; si no alcanza, el de siempre
      // dos ciclos de más: la ventana necesita los n cerrados y el que corre, y alguno puede quedar corto
      const ciclos = TABLA_CURVAS ? curvasDeCiclos(TABLA_CURVAS, cerradas1m, cauce, ahora, Math.max(...VENTANAS) + 2) : null;
      CICLOS_DIBUJADOS = ciclos;
      const armado = recDeCiclos(ciclos, ahora);
      rec = armado.length > 2 ? armado : extenderRecorrido(baseRecorrido, cauce.serie, cauce.cruces, Date.now());
    });
    CICLO_N = cicloActual();
    paso('corridas', () => pintaSemestral(rec));
    paso('curvas', () => pintaCiclos(cerradas1m, cauce));
  } else {
    paso('corridas', () => {
      CICLOS_DIBUJADOS = curvasDeCiclos(TABLA_CURVAS, [], null, ahora, Math.max(...VENTANAS) + 2);
      const rec = recDeCiclos(CICLOS_DIBUJADOS, ahora);
      pintaSemestral(rec.length > 2 ? rec : baseRecorrido);
    });
    paso('curvas', () => pintaCiclos([], null));
  }
  paso('movimiento', () => dibujaMovimiento(document.getElementById('g-mov-1h'), movimiento1h(cerradas1m, ahora), ahora));
  // La volatilidad va debajo de la gráfica del cauce, con las mismas 15 horas (19-dic-2026, pedido del dueño).
  paso('volatilidad', () => dibujaVolatilidad(document.getElementById('g-vol-15h'), volatilidad1m(cerradas1m, ahora), ahora));
  const p3 = puntos2.slice(-384);
  if (p3.length > 192) { paso('acumulada', () => acumulada(document.getElementById('g-acum'), p3)); }
  // El monto negociado, al final de la página: entre el movimiento y la erosión no se mete nada, que van juntos.
  const monto = volumen1h(finas, ahora);
  if (monto.length) paso('monto', () => dibujaMonto(document.getElementById('g-mov-monto'), monto, ahora));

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
