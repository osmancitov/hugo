// Monitor de un token suelto (19-dic-2026, pedido del dueño): la misma página del Monitor SOX con el token que se
// elija en el selector. El SOX tiene su motor porque es una pareja (SOXL/SOXS); aquí hay un solo precio, así que el
// ciclo está dentro o fuera de la banda y la fricción se paga al salir. Los parámetros (ventana, banda, símbolo)
// salen de tokens.mjs: agregar un token es una línea de esa lista.
import { TOKENS, tokenElegido, horasDe } from './tokens.mjs';
import { velas1m, cerradas, ciclosDePuntos, ejeYBanda, movimiento1h, volatilidad1m, volumen1h, erosionDeSostener } from './motor-token.mjs';
import { tramoEn } from './tramos.mjs';

const CLAVE = tokenElegido();
const T = TOKENS[CLAVE];
const HORAS = horasDe(T);
const VENTANA = T.ventana;
const K = T.banda.valor;
const SIMBOLO = T.simbolos[0];
const HISTORIA = 90000; // 62 días de velas de un minuto: alcanza para los últimos 30 ciclos

const dos = (n) => String(n).padStart(2, '0');
const horaCorta = (t) => { const f = new Date(t - 4 * 3600000), h = f.getUTCHours(); return (h % 12 || 12) + ':' + dos(f.getUTCMinutes()) + (h < 12 ? ' am' : ' pm'); };
const numero = (x, d = 2) => x.toFixed(d).replace('.', ',');
const porcentaje = (x) => (x >= 0 ? '+' : '\u2212') + Math.abs(x).toFixed(1).replace('.', ',') + ' %';
const horaUTC4 = (t) => ((t - 4 * 3600000) / 3600000) % 24;
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const NS = 'http://www.w3.org/2000/svg';
let RECORTES = 0;
const el = (nombre, atributos, texto) => { const e = document.createElementNS(NS, nombre); for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v); if (texto != null) e.textContent = texto; return e; };

/* ---------- dibujo genérico ---------- */
function dibujaGrafica(cont, { t0, t1, series, formatoY, etiquetaX, pasoX, tramos = false, alto = 300, fijo = null, centro = null }) {
  if (!cont) return;
  cont.textContent = '';
  const ANCHO = 1200, ALTO = alto, ML = 70, MR = 26, MT = tramos ? 34 : 18, MB = 34;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  const X = (t) => ML + ((t - t0) / (t1 - t0)) * (ANCHO - ML - MR);
  let min = Infinity, max = -Infinity;
  for (const s of series) { if (s.sinEscala) continue; for (const p of s.datos) { if (p.v < min) min = p.v; if (p.v > max) max = p.v; } }
  if (!isFinite(min)) return;
  let paso;
  if (fijo) {
    paso = fijo.paso;
    let lo = fijo.min, hi = fijo.max;
    while (min < lo) lo -= paso;
    while (max > hi) hi += paso;
    min = lo; max = hi;
  } else {
    const crudo = ((max - min) || 1) / 5, mag = Math.pow(10, Math.floor(Math.log10(crudo)));
    // sin piso fijo: un precio de 0,07 necesita pasos de milésimas, y el 0,1 de antes dejaba el eje en 0..0,1
    paso = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= crudo) || mag;
    min = Math.floor(min / paso) * paso; max = Math.ceil(max / paso) * paso;
  }
  const Y = (v) => MT + (1 - (v - min) / (max - min)) * (ALTO - MT - MB);
  const ahora = Date.now();
  if (tramos) {
    const tonos = ['#151a27', '#10141f'];
    let previo = null, inicio = t0, i = 0;
    const bandas = [];
    for (let t = t0; t <= t1; t += 60000) {
      const tr = tramoEn(horaUTC4(t));
      if (previo && tr !== previo) { bandas.push({ desde: inicio, hasta: t, tramo: previo, i: i++ }); inicio = t; }
      previo = tr;
    }
    if (previo) bandas.push({ desde: inicio, hasta: t1, tramo: previo, i });
    const actual = tramoEn(horaUTC4(ahora));
    for (const b of bandas) {
      svg.append(el('rect', { x: X(b.desde), y: MT, width: Math.max(0, X(b.hasta) - X(b.desde)), height: ALTO - MT - MB, fill: tonos[b.i % 2] }));
      if (b.tramo === actual && ahora >= b.desde && ahora <= b.hasta) svg.append(el('rect', { x: X(b.desde), y: MT, width: Math.max(0, X(Math.min(b.hasta, ahora)) - X(b.desde)), height: 3, fill: '#c2a15a' }));
      if (X(b.hasta) - X(b.desde) > 70) svg.append(el('text', { x: (X(b.desde) + X(b.hasta)) / 2, y: MT + 14, 'text-anchor': 'middle', 'font-size': 11, fill: '#7d8494' }, b.tramo.nombre.replace('Nueva York, ', 'NY ')));
    }
  }
  const nLineas = Math.round((max - min) / paso);
  for (let i = 0; i <= nLineas; i++) {
    const v = min + i * paso;
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: '#323b52', 'stroke-width': 1 }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#b4bac6' }, formatoY(v)));
  }
  if (centro !== null && centro >= min && centro <= max) svg.append(el('line', { x1: ML, y1: Y(centro), x2: ANCHO - MR, y2: Y(centro), stroke: '#9aa0ac', 'stroke-width': 1.3 }));
  const primera = Math.ceil(t0 / pasoX) * pasoX;
  for (let t = primera; t <= t1; t += pasoX) {
    svg.append(el('line', { x1: X(t), y1: ALTO - MB, x2: X(t), y2: ALTO - MB + 5, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(t), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, etiquetaX(t)));
  }
  // Las curvas se recortan al marco: la que no abre la escala (la PR del cauce) sale por arriba y vuelve, en vez de
  // quedarse pegada al borde como una raya falsa.
  const idRecorte = 'recorte-' + (++RECORTES);
  const defs = el('defs', {});
  const cp = el('clipPath', { id: idRecorte });
  cp.append(el('rect', { x: ML, y: MT, width: ANCHO - ML - MR, height: ALTO - MT - MB }));
  defs.append(cp);
  svg.append(defs);
  const dentro = el('g', { 'clip-path': 'url(#' + idRecorte + ')' });
  for (const s of series) {
    let d = '';
    s.datos.forEach((p, i) => { d += (i === 0 ? 'M ' : ' L ') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); });
    dentro.append(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': s.ancho || 2, 'stroke-linejoin': 'round', opacity: s.opacidad === undefined ? 1 : s.opacidad }));
    const u = s.datos[s.datos.length - 1];
    if (u) dentro.append(el('circle', { cx: X(u.t), cy: Y(u.v), r: 3.5, fill: s.color, opacity: s.opacidad === undefined ? 1 : s.opacidad }));
  }
  svg.append(dentro);
  if (ahora >= t0) {
    const xa = Math.min(X(ahora), ANCHO - MR);
    svg.append(el('line', { x1: xa, y1: MT, x2: xa, y2: ALTO - MB, stroke: '#c2a15a', 'stroke-width': 1, 'stroke-dasharray': '3 4', opacity: 0.8 }));
  }
  cont.append(svg);
}

function pintaStats(caja, items) {
  caja.innerHTML = '';
  for (const it of items) {
    const caja1 = document.createElement('div');
    caja1.className = 'stat';
    const n = document.createElement('p'); n.className = 'stat-nombre'; n.textContent = it.nombre;
    const v = document.createElement('p'); v.className = 'stat-valor'; v.textContent = it.valor;
    const c = document.createElement('p'); c.className = 'stat-cambio ' + (it.cambio >= 0 ? 'sube' : 'baja');
    c.textContent = it.texto || (porcentaje(it.cambio) + ' ' + (it.sufijo || 'en 24 h'));
    caja1.append(n, v, c);
    caja.append(caja1);
  }
}

const dinero = (v) => (v >= 1e6 ? numero(v / 1e6, 1) + ' M' : v >= 1e3 ? numero(v / 1e3, 0) + ' k' : numero(v, 0));

// Área y línea, la figura del movimiento y del monto del Monitor SOX: un punto por minuto, tres días de ventana.
function dibujaArea(cont, datos, ahora, { alto = 300, color = '#c2a15a', pasoY, formatoY, rotulo, aria }) {
  if (!cont || !datos || datos.length < 2) return;
  const W = 1200, H = alto, ML = 70, MR = 30, MT = 23, MB = 42, minuto = 60000;
  const t1 = Math.floor(ahora / minuto) * minuto, t0 = t1 - 72 * 60 * minuto;
  const Wp = W - ML - MR, base = H - MB;
  const altoDatos = Math.max(...datos.map((p) => p.v));
  const tope = Math.max(pasoY, Math.ceil(altoDatos / pasoY) * pasoY);
  const X = (t) => ML + (t - t0) / (t1 - t0) * Wp;
  const Y = (v) => base - Math.min(v, tope) / tope * (base - MT);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': aria || '' });
  for (let v = 0; v <= tope + 1e-9; v += pasoY) {
    svg.append(el('line', { x1: ML, x2: W - MR, y1: Y(v), y2: Y(v), stroke: '#323b52' }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 13, fill: '#b4bac6' }, formatoY(v)));
  }
  const paso = 12 * 60 * minuto, desfase = 4 * 60 * minuto;
  for (let t = Math.ceil((t0 - desfase) / paso) * paso + desfase; t <= t1; t += paso) {
    const x = X(t), f = new Date(t - desfase);
    svg.append(el('line', { x1: x, x2: x, y1: MT, y2: base, stroke: '#232a3a' }));
    svg.append(el('text', { x, y: base + 22, 'text-anchor': 'middle', 'font-size': 13, fill: '#b4bac6' }, `${dos(f.getUTCDate())}/${dos(f.getUTCMonth() + 1)} · ${horaCorta(t)}`));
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
  svg.append(el('path', { d: area, fill: color, opacity: 0.14 }));
  svg.append(el('path', { d: linea, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
  svg.append(el('circle', { cx: X(anterior.t), cy: Y(anterior.v), r: 4, fill: color, stroke: '#131722', 'stroke-width': 1.5 }));
  const rot = { 'paint-order': 'stroke', stroke: '#131722', 'stroke-width': 4, 'stroke-linejoin': 'round' };
  svg.append(el('text', { ...rot, x: W - MR - 12, y: Math.max(MT + 12, Y(anterior.v) - 13), 'text-anchor': 'end', 'font-size': 16, fill: '#e8e3d3' },
    `${anterior.t === t1 ? 'Ahora' : 'Último dato'} ${rotulo(anterior.v)}`));
  cont.replaceChildren(svg);
}

/* ---------- las gráficas del token ---------- */
// Espejo: el precio solo, normalizado contra su propio mínimo y máximo de la ventana (logarítmico), de −100 a +100.
function dibujaEspejo(id, datos, t0, t1, etiquetaX, pasoX, tramos = false) {
  if (!datos || datos.length < 2) return;
  let mn = Infinity, mx = -Infinity;
  for (const p of datos) { if (p.v < mn) mn = p.v; if (p.v > mx) mx = p.v; }
  if (!(mn > 0) || !(mx > mn)) return;
  const centro = Math.sqrt(mn * mx), h = Math.log(Math.sqrt(mx / mn));
  const serie = datos.map((p) => ({ t: p.t, v: Math.max(-100, Math.min(100, (Math.log(p.v / centro) / h) * 100)) }));
  const pc = (v) => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(Math.round(v)) + ' %';
  dibujaGrafica(document.getElementById(id), { t0, t1, tramos, centro: 0, formatoY: pc, etiquetaX, pasoX,
    fijo: { min: -100, max: 100, paso: 25 }, series: [{ datos: serie, color: '#7fb069' }] });
}

// Cauce: el precio, el eje de la ventana, los dos bordes de la banda y la PR del ciclo que corre, dibujada como
// eje × (1 + PR/100), igual que la curva violeta del Monitor SOX.
function dibujaCauce(id, filas, pr, t0, t1, etiquetaX, pasoX) {
  if (!filas || filas.length < 2) return;
  const serie = (f) => filas.map((p) => ({ t: p.t, v: p[f] }));
  const series = [
    { datos: serie('c'), color: '#e8eaed', ancho: 2.2 },
    { datos: serie('eje'), color: '#e0b64f', ancho: 1.6 },
    { datos: serie('arriba'), color: '#7fb069', ancho: 1.4 },
    { datos: serie('abajo'), color: '#c46a5a', ancho: 1.4 },
  ];
  if (pr && pr.length > 1) series.push({ datos: pr.map((p) => ({ t: p.t, v: p.eje * (1 + p.pr / 100) })), color: '#a98bff', ancho: 1.6, sinEscala: true });
  const precio = (v) => (v >= 1 ? numero(v, 2) : numero(v, 5));
  dibujaGrafica(document.getElementById(id), { t0, t1, formatoY: precio, etiquetaX, pasoX, series });
}

function ejeTiempo(svg, X, total, ALTO, MB, ML, ANCHO, MR) {
  const enMinutos = total <= 180 * 60000;
  const totalMin = total / 60000;
  const paso = enMinutos
    ? [1, 2, 5, 10, 15, 30, 60].find((p) => totalMin / p <= 9) || 60
    : [1, 2, 3, 6, 12, 24, 48, 96, 192].find((p) => totalMin / 60 / p <= 9) || 240;
  const fin = enMinutos ? totalMin : totalMin / 60;
  for (let k = 0; k <= fin + 1e-9; k += paso) {
    const x = X(enMinutos ? k * 60000 : k * 3600000);
    svg.append(el('line', { x1: x.toFixed(1), y1: ALTO - MB, x2: x.toFixed(1), y2: ALTO - MB + 2, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: x.toFixed(1), y: ALTO - MB + 17, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, String(k)));
  }
  svg.append(el('text', { x: (ML + (ANCHO - MR)) / 2, y: ALTO - 3, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, (enMinutos ? 'minutos ' : 'horas ') + 'acumuladas'));
}

// Las curvas de PR de los últimos ciclos, encadenadas (la misma figura del Monitor SOX): cada ciclo arranca en su
// cruce, en −0,4, y su ancho es lo que duró. El que corre va en dorado tenue.
function dibujaPRCiclos(cont, ciclos) {
  if (!cont || !ciclos || !ciclos.length) return;
  const ANCHO = 1200, ALTO = 320, ML = 46, MR = 62, MT = 20, MB = 34;
  const span = (c) => c.pts[c.pts.length - 1][0] - c.pts[0][0];
  const total = ciclos.reduce((s, c) => s + span(c), 0);
  if (!(total > 0)) return;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  let bajo = 0, alto = 0;
  for (const c of ciclos) for (const p of c.pts) { if (p[1] < bajo) bajo = p[1]; if (p[1] > alto) alto = p[1]; }
  const paso = [1, 2, 5, 10, 20, 25, 50, 100].find((p) => (alto - bajo) / p <= 6) || 200;
  const lo = Math.floor(bajo / paso) * paso, hi = Math.max(lo + paso, Math.ceil(alto / paso) * paso);
  const X = (m) => ML + (m / total) * (ANCHO - ML - MR);
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  let x = 0;
  for (const c of ciclos) {
    const a = X(x), b = X(x + span(c));
    svg.append(el('rect', { x: a.toFixed(1), y: MT, width: Math.max(0.6, b - a).toFixed(1), height: ALTO - MT - MB,
      fill: c.abierto ? '#c2a15a' : '#3b4a63', 'fill-opacity': c.abierto ? 0.2 : 0.28 }));
    if (c.abierto) svg.append(el('rect', { x: a.toFixed(1), y: MT, width: Math.max(0.6, b - a).toFixed(1), height: ALTO - MT - MB, fill: 'none', stroke: '#c2a15a', 'stroke-width': 1.4, 'stroke-opacity': 0.9 }));
    x += span(c);
  }
  for (let v = lo; v <= hi + 1e-9; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#9aa0ac', 'stroke-width': v ? 1 : 1.4 }));
    svg.append(el('text', { x: ANCHO - MR + 10, y: Y(v) + 4, 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  x = 0;
  for (const c of ciclos) {
    let d = '';
    c.pts.forEach((p, i) => { d += (i ? ' L ' : 'M ') + X(x + (p[0] - c.pts[0][0])).toFixed(1) + ' ' + Y(p[1]).toFixed(1); });
    svg.append(el('path', { d, fill: 'none', stroke: '#7fb2e5', 'stroke-width': 1, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    x += span(c);
  }
  x = 0;
  for (const c of ciclos) {
    if (!c.abierto) {
      const xf = X(x + span(c)), yf = Y(c.pts[c.pts.length - 1][1]);
      svg.append(el('circle', { cx: xf.toFixed(1), cy: yf.toFixed(1), r: 3, fill: c.pts[c.pts.length - 1][1] >= 0 ? '#00ff00' : '#ff0000', stroke: '#131722', 'stroke-width': 1 }));
    }
    x += span(c);
  }
  const rotulo = (xx, yy, texto, ancla) => {
    const w = texto.length * 6.3 + 10;
    const x0 = ancla === 'end' ? xx - w + 5 : xx - 5;
    svg.append(el('rect', { x: x0.toFixed(1), y: (yy - 11).toFixed(1), width: w.toFixed(1), height: 16, rx: 3, fill: '#161d2b', 'fill-opacity': 0.9 }));
    svg.append(el('text', { x: xx, y: yy, 'text-anchor': ancla || 'start', 'font-size': 12, fill: '#c2a15a' }, texto));
  };
  const enCurso = ciclos[ciclos.length - 1];
  if (enCurso.abierto) {
    const xf = X(total), yf = Y(enCurso.pts[enCurso.pts.length - 1][1]);
    const horas = (enCurso.pts[enCurso.pts.length - 1][0] - enCurso.pts[0][0]) / 3600000;
    svg.append(el('circle', { cx: xf.toFixed(1), cy: yf.toFixed(1), r: 4.5, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 2 }));
    rotulo(ANCHO - MR - 6, ALTO - MB - 6, 'en curso · ' + numero(horas, 1) + ' h', 'end');
  }
  const cierres = ciclos.filter((c) => !c.abierto).map((c) => c.pts[c.pts.length - 1][1]).sort((a, b) => a - b);
  if (cierres.length) {
    const m = cierres.length % 2 ? cierres[(cierres.length - 1) / 2] : (cierres[cierres.length / 2 - 1] + cierres[cierres.length / 2]) / 2;
    rotulo(ML + 8, ALTO - MB - 6, 'mediana de los cierres ' + numero(m, 1).replace('-', '\u2212') + ' %');
  }
  ejeTiempo(svg, X, total, ALTO, MB, ML, ANCHO, MR);
  cont.textContent = '';
  cont.append(svg);
}

// Las barras del ciclo en curso: una por minuto, del cierre anterior a este.
function dibujaBarrasCiclo(cont, ciclo) {
  if (!cont || !ciclo || ciclo.pts.length < 2) return;
  const ANCHO = 1200, ALTO = 320, ML = 46, MR = 62, MT = 20, MB = 34;
  const pts = ciclo.pts, total = pts[pts.length - 1][0] - pts[0][0];
  if (!(total > 0)) return;
  let bajo = 0, alto = 0;
  for (const p of pts) { if (p[1] < bajo) bajo = p[1]; if (p[1] > alto) alto = p[1]; }
  const paso = [1, 2, 5, 10, 20, 25, 50, 100].find((p) => (alto - bajo) / p <= 6) || 200;
  const lo = Math.floor(bajo / paso) * paso, hi = Math.max(lo + paso, Math.ceil(alto / paso) * paso);
  const X = (t) => ML + ((t - pts[0][0]) / total) * (ANCHO - ML - MR);
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  for (let v = lo; v <= hi + 1e-9; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#9aa0ac', 'stroke-width': v ? 1 : 1.4 }));
    svg.append(el('text', { x: ANCHO - MR + 10, y: Y(v) + 4, 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  for (let i = 1; i < pts.length; i++) {
    const x0 = X(pts[i - 1][0]), x1 = X(pts[i][0]), a = pts[i - 1][1], b = pts[i][1];
    const y0 = Y(a), y1 = Y(b);
    svg.append(el('rect', { x: x0.toFixed(1), y: Math.min(y0, y1).toFixed(1), width: Math.max(0.7, x1 - x0).toFixed(1), height: Math.max(1, Math.abs(y1 - y0)).toFixed(1), fill: b >= a ? '#7fb069' : '#c46a5a' }));
  }
  ejeTiempo(svg, (m) => X(pts[0][0] + m), total, ALTO, MB, ML, ANCHO, MR);
  cont.textContent = '';
  cont.append(svg);
}

// El recorrido de los últimos N ciclos: una vela por ciclo (cuerpo = su cierre, mecha = lo que recorrió dentro) y
// la acumulada encima, con la misma figura del Monitor SOX.
function dibujaRecorrido(cont, ciclos) {
  if (!cont || !ciclos || ciclos.length < 2) return;
  const ANCHO = 1200, ALTO = 320, ML = 30, MR = 74, MT = 26, MB = 34;
  const velas = ciclos.map((c) => {
    let mn = Infinity, mx = -Infinity;
    for (const p of c.pts) { if (p[1] < mn) mn = p[1]; if (p[1] > mx) mx = p[1]; }
    return { min: Math.min(mn, 0), max: Math.max(mx, 0), cuerpo: c.pts[c.pts.length - 1][1], enCurso: Boolean(c.abierto) };
  });
  const serie = [];
  let acum = 0;
  ciclos.forEach((c) => { acum = +(acum + c.pts[c.pts.length - 1][1]).toFixed(2); serie.push([c.pts[c.pts.length - 1][0], acum]); });
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  let bajo = 0, alto = 0;
  for (const v of velas) { bajo = Math.min(bajo, v.min, v.cuerpo); alto = Math.max(alto, v.max, v.cuerpo); }
  const paso = [1, 2, 5, 10, 20, 25, 50, 100].find((p) => (alto - bajo) / p <= 6) || 200;
  const lo = Math.floor(bajo / paso) * paso, hi = Math.max(lo + paso, Math.ceil(alto / paso) * paso);
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  const ranura = (ANCHO - ML - MR) / velas.length;
  const X = (i) => ML + (i + 0.5) * ranura;
  const XB = (i) => ML + i * ranura;
  for (let v = lo; v <= hi + 1e-9; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#9aa0ac', 'stroke-width': v ? 1 : 1.4 }));
    svg.append(el('text', { x: ANCHO - MR + 12, y: Y(v) + 4, 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  const lMax = Math.max(0, ...serie.map((p) => p[1])), lMin = Math.min(0, ...serie.map((p) => p[1]));
  const pxArriba = lMax > 0 ? (Y(0) - MT) / lMax : Infinity;
  const pxAbajo = lMin < 0 ? (ALTO - MB - Y(0)) / -lMin : Infinity;
  const k = Number.isFinite(Math.min(pxArriba, pxAbajo)) ? Math.min(pxArriba, pxAbajo) : 0;
  const YD = (v) => Y(0) - v * k;
  let d = '';
  serie.forEach((p, i) => { d += (i ? ' L ' : 'M ') + XB(i).toFixed(1) + ' ' + YD(p[1]).toFixed(1); });
  svg.append(el('path', { d, fill: 'none', stroke: '#7fb2e5', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  const ancho = Math.max(1.2, ranura * 0.62);
  velas.forEach((v, i) => {
    if (v.enCurso) {
      svg.append(el('rect', { x: XB(i).toFixed(1), y: MT, width: Math.max(1, ranura).toFixed(1), height: ALTO - MT - MB, fill: '#c2a15a', 'fill-opacity': 0.14 }));
      svg.append(el('rect', { x: XB(i).toFixed(1), y: MT, width: Math.max(1, ranura).toFixed(1), height: ALTO - MT - MB, fill: 'none', stroke: '#c2a15a', 'stroke-width': 1.2, 'stroke-opacity': 0.85 }));
    }
    const col = v.cuerpo >= 0 ? '#7fb069' : '#c46a5a';
    svg.append(el('line', { x1: X(i).toFixed(1), y1: Y(v.max).toFixed(1), x2: X(i).toFixed(1), y2: Y(v.min).toFixed(1), stroke: col, 'stroke-width': 1.4 }));
    const y0 = Y(0), y1 = Y(v.cuerpo);
    svg.append(el('rect', { x: (X(i) - ancho / 2).toFixed(1), y: Math.min(y0, y1).toFixed(1), width: ancho.toFixed(1), height: Math.max(1, Math.abs(y1 - y0)).toFixed(1), fill: col }));
  });
  const iMax = serie.reduce((mejor, p, i) => (p[1] > serie[mejor][1] ? i : mejor), 0);
  svg.append(el('circle', { cx: XB(iMax), cy: YD(serie[iMax][1]), r: 5, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 2 }));
  svg.append(el('text', { x: XB(iMax) - 14, y: YD(serie[iMax][1]) - 16, 'text-anchor': 'end', 'font-size': 15, fill: '#e8e3d3' }, numero(serie[iMax][1], 1)));
  const iFin = serie.length - 1, vFin = serie[iFin][1];
  svg.append(el('circle', { cx: XB(iFin), cy: YD(vFin), r: 5, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 2 }));
  svg.append(el('text', { x: ML + 6, y: MT + 12, 'text-anchor': 'start', 'font-size': 11, fill: '#e8e3d3' }, 'acumulada'));
  svg.append(el('text', { x: ML + 6, y: MT + 30, 'text-anchor': 'start', 'font-size': 15, fill: '#e8e3d3' }, numero(vFin, 1)));
  const p = velas.length > 80 ? 20 : velas.length > 40 ? 10 : 5;
  for (let i = 0; i < velas.length; i++) {
    if (!(i === velas.length - 1 || (i % p === 0 && i < velas.length - 2))) continue;
    svg.append(el('line', { x1: X(i), y1: ALTO - MB, x2: X(i), y2: ALTO - MB + 2, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: X(i), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, String(i + 1)));
  }
  cont.textContent = '';
  cont.append(svg);
}

// La erosión de sostener, con la misma figura del SOX: la curva real del ciclo en curso sobre la mediana histórica
// y su franja 25-75 %, calculadas con la historia que la página tiene de este token.
function dibujaErosion(cont, bandas, actual) {
  if (!cont || !bandas || bandas.length < 4) return;
  const ANCHO = 1200, ALTO = 320, ML = 70, MR = 26, MT = 18, MB = 34;
  const H = bandas[bandas.length - 1].h;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img' });
  svg.style.width = '100%';
  let bajo = 0, alto = 0;
  for (const b of bandas) { bajo = Math.min(bajo, b.abajo); alto = Math.max(alto, b.arriba); }
  if (actual) for (const p of actual) { bajo = Math.min(bajo, p.v); alto = Math.max(alto, p.v); }
  const paso = [1, 2, 5, 10, 20, 25, 50, 100].find((p) => (alto - bajo) / p <= 6) || 200;
  const lo = Math.floor(bajo / paso) * paso, hi = Math.max(lo + paso, Math.ceil(alto / paso) * paso);
  const X = (h) => ML + (h / H) * (ANCHO - ML - MR);
  const Y = (v) => MT + (1 - (v - lo) / (hi - lo)) * (ALTO - MT - MB);
  for (let v = lo; v <= hi + 1e-9; v += paso) {
    svg.append(el('line', { x1: ML, y1: Y(v), x2: ANCHO - MR, y2: Y(v), stroke: v ? '#323b52' : '#9aa0ac', 'stroke-width': v ? 1 : 1.4 }));
    svg.append(el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: v ? '#b4bac6' : '#e8e3d3' }, numero(v, 0)));
  }
  for (let h = 0; h <= H; h += 12) {
    svg.append(el('line', { x1: X(h), y1: ALTO - MB, x2: X(h), y2: ALTO - MB + 4, stroke: '#2a3140' }));
    svg.append(el('text', { x: X(h), y: ALTO - MB + 20, 'text-anchor': 'middle', 'font-size': 11, fill: '#9aa0ac' }, h + ' h'));
  }
  let arriba = '', abajo = '';
  bandas.forEach((b, i) => { arriba += (i ? ' L ' : 'M ') + X(b.h).toFixed(1) + ' ' + Y(b.arriba).toFixed(1); });
  for (let i = bandas.length - 1; i >= 0; i--) abajo += ' L ' + X(bandas[i].h).toFixed(1) + ' ' + Y(bandas[i].abajo).toFixed(1);
  svg.append(el('path', { d: arriba + abajo + ' Z', fill: '#c2a15a', 'fill-opacity': 0.12 }));
  let med = '';
  bandas.forEach((b, i) => { med += (i ? ' L ' : 'M ') + X(b.h).toFixed(1) + ' ' + Y(b.mediana).toFixed(1); });
  svg.append(el('path', { d: med, fill: 'none', stroke: '#c2a15a', 'stroke-width': 1.6, 'stroke-dasharray': '6 5' }));
  if (actual && actual.length > 1) {
    let d = '';
    actual.forEach((p, i) => { d += (i ? ' L ' : 'M ') + X(p.h).toFixed(1) + ' ' + Y(p.v).toFixed(1); });
    svg.append(el('path', { d, fill: 'none', stroke: '#7fb2e5', 'stroke-width': 2.2, 'stroke-linejoin': 'round' }));
    const u = actual[actual.length - 1];
    svg.append(el('circle', { cx: X(u.h), cy: Y(u.v), r: 4, fill: '#7fb2e5', stroke: '#131722', 'stroke-width': 1.5 }));
  }
  const rot = { 'paint-order': 'stroke', stroke: '#131722', 'stroke-width': 4, 'stroke-linejoin': 'round' };
  svg.append(el('text', { ...rot, x: ML + 8, y: MT + 14, 'font-size': 12, fill: '#c2a15a' }, 'mediana de sostener (punteada) y franja 25-75 %'));
  cont.textContent = '';
  cont.append(svg);
}

/* ---------- la página ---------- */
const buffer = new Map();
let pintando = false, pendiente = false, ultimoPintado = 0;

function puntosDelBuffer() {
  const arr = [...buffer.values()].sort((a, b) => a[0] - b[0]);
  return cerradas(arr.map((k) => ({ t: k[0], c: +k[4], q: +k[7] })));
}

function programar() {
  const ahora = Date.now();
  if (pintando) { pendiente = true; return; }
  const falta = 3000 - (ahora - ultimoPintado);
  if (falta > 0) {
    if (!pendiente) { pendiente = true; setTimeout(() => { pendiente = false; programar(); }, falta); }
    return;
  }
  ultimoPintado = ahora;
  pintando = true;
  try { pintar(puntosDelBuffer()); } catch (e) { (window.__fallos = window.__fallos || []).push(String(e && e.message)); }
  pintando = false;
}

function pintar(puntos) {
  const estado = document.getElementById('estado');
  if (!estado) return;
  const ahora = Date.now();
  const tramoEl = document.getElementById('tramo-actual');
  const nombreTramo = tramoEn(horaUTC4(ahora)).nombre;
  if (puntos.length < VENTANA + 120) {
    estado.textContent = 'Bajando las velas de ' + CLAVE + ': ' + puntos.length.toLocaleString('es-VE') + ' de ' + VENTANA.toLocaleString('es-VE') + '.';
    return;
  }
  estado.textContent = 'Actualizado a las ' + horaCorta(ahora) + ' · ' + puntos.length.toLocaleString('es-VE') + ' velas de 1 minuto';
  const ult = puntos[puntos.length - 1];
  const { ciclos } = ciclosDePuntos(puntos, { ventana: VENTANA, k: K });
  const abierto = ciclos.length && ciclos[ciclos.length - 1].abierto ? ciclos[ciclos.length - 1] : null;
  // Un token suelto puede estar fuera de la banda: ahí no hay ciclo que corra, y las gráficas del ciclo enseñan el
  // último cerrado con su rótulo, en vez de quedarse en blanco.
  const mostrado = abierto || (ciclos.length ? ciclos[ciclos.length - 1] : null);
  const filas = ejeYBanda(puntos, { ventana: VENTANA, k: K });
  const f = filas[filas.length - 1];
  const ventanaPts = puntos.slice(-VENTANA);
  const cambio = (ult.c / ventanaPts[0].c - 1) * 100;
  const vol = volatilidad1m(puntos, ahora, VENTANA);
  const volAhora = vol.length ? vol[vol.length - 1].v : null;
  const mov = movimiento1h(puntos, ahora);
  const movAhora = mov.length ? mov[mov.length - 1].v : null;
  const anchoBanda = f ? ((f.arriba - f.abajo) / f.eje) * 100 : null;
  const fuera = !abierto && mostrado ? ' · fuera de la banda: se enseña el último ciclo, cerrado a las ' + horaCorta(mostrado.t1) : '';
  for (const [id, texto] of [['t-ciclo-0', 'PR '], ['t-ciclo-1', ''], ['t-ciclo-2', ''], ['t-ciclo-3', '']]) {
    const e = document.getElementById(id);
    if (e) e.textContent = texto + (abierto ? 'ciclo actual' : 'último ciclo');
  }
  if (tramoEl) tramoEl.textContent = 'Franja actual: ' + nombreTramo + fuera;
  pintaStats(document.getElementById('stats'), [
    { nombre: CLAVE, valor: ult.c >= 1 ? numero(ult.c, 2) : numero(ult.c, 5), cambio, sufijo: 'en ' + HORAS + ' h' },
    { nombre: 'Banda', valor: anchoBanda === null ? '—' : numero(anchoBanda, 1) + ' %', cambio: 0, texto: 'k ' + numero(K, 2) + ' × rango · ' + HORAS + ' h' },
    { nombre: 'Movimiento', valor: movAhora === null ? '—' : numero(movAhora, 1) + ' %', cambio: 0, texto: 'rango de la última hora' },
    { nombre: 'Volatilidad', valor: volAhora === null ? '—' : numero(volAhora, 0), cambio: 0, texto: 'centésimas por minuto · ' + HORAS + ' h' },
  ]);

  // Cruces: las curvas de PR, la del ciclo que corre y las de los últimos 10 y 30.
  const pr = mostrado ? mostrado.pts : null;
  const c10 = ciclos.slice(-11), c30 = ciclos.slice(-31);
  if (pr && pr.length > 1) dibujaPRCiclos(document.getElementById('g-pr-ciclo'), [mostrado]);
  if (c10.length) dibujaPRCiclos(document.getElementById('g-pr-ciclos-10'), c10);
  if (c30.length) dibujaPRCiclos(document.getElementById('g-pr-ciclos-30'), c30);
  if (mostrado) dibujaBarrasCiclo(document.getElementById('g-barras-ciclo'), mostrado);
  if (ciclos.length >= 3) dibujaRecorrido(document.getElementById('g-corridas-30'), ciclos.slice(-30));
  if (ciclos.length >= 3) dibujaRecorrido(document.getElementById('g-corridas-100'), ciclos.slice(-100));

  // Espejo: el precio solo, en las tres ventanas del SOX.
  const precio = puntos.map((p) => ({ t: p.t, v: p.c }));
  if (mostrado) {
    const delCiclo = precio.filter((p) => p.t >= mostrado.t0 && p.t <= (mostrado.t1 || ahora));
    if (delCiclo.length > 1) {
      const span = delCiclo[delCiclo.length - 1].t - delCiclo[0].t;
      const paso = span <= 6 * 3600000 ? 3600000 : span <= 24 * 3600000 ? 7200000 : span <= 72 * 3600000 ? 21600000 : 86400000;
      dibujaEspejo('g-le-ciclo', delCiclo, delCiclo[0].t, delCiclo[delCiclo.length - 1].t, horaCorta, paso);
    }
  }
  const e20 = precio.slice(-VENTANA), e24 = precio.slice(-1440);
  dibujaEspejo('g-le-15h', e20, e20[0].t, e20[e20.length - 1].t + 60000, horaCorta, Math.max(60000, Math.round(VENTANA / 8 / 60000) * 60000), true);
  dibujaEspejo('g-le-dia', e24, e24[0].t, e24[e24.length - 1].t + 60000, horaCorta, 7200000, true);

  // Cauce: precio, eje, banda y la PR del ciclo.
  const ejePorT = new Map(filas.map((q) => [q.t, q.eje]));
  const prCauce = mostrado ? mostrado.pts.map((p) => ({ t: p[0], pr: p[1], eje: ejePorT.get(p[0]) || ult.c })) : null;
  if (mostrado) {
    const desde = filas.filter((q) => q.t >= mostrado.t0 && q.t <= (mostrado.t1 || ahora));
    if (desde.length > 1) {
      const span = desde[desde.length - 1].t - desde[0].t;
      const paso = span <= 6 * 3600000 ? 3600000 : span <= 24 * 3600000 ? 7200000 : span <= 72 * 3600000 ? 21600000 : 86400000;
      dibujaCauce('g-dbl-ciclo', desde, prCauce, desde[0].t, desde[desde.length - 1].t, horaCorta, paso);
    }
  }
  const f20 = filas.slice(-VENTANA), f24 = filas.slice(-1440);
  dibujaCauce('g-dbl-v15h', f20, prCauce, f20[0].t, f20[f20.length - 1].t, horaCorta, Math.max(60000, Math.round(VENTANA / 8 / 60000) * 60000));
  dibujaCauce('g-dbl-v1d', f24, prCauce, f24[0].t, f24[f24.length - 1].t, horaCorta, 7200000);

  // Volatilidad, monto y movimiento.
  if (vol.length) {
    const alto = Math.max(...vol.map((p) => p.v));
    const pasoY = [1, 2, 5, 10, 20, 25, 50, 100, 200].find((p) => alto / p <= 5) || 500;
    dibujaArea(document.getElementById('g-vol-15h'), vol, ahora, { alto: 240, color: '#7fb2e5', pasoY, formatoY: (v) => numero(v, 0), rotulo: (v) => numero(v, 0), aria: 'Volatilidad por minuto en centésimas de por ciento' });
  }
  const monto = volumen1h(puntos, ahora);
  if (monto.length) {
    const alto = Math.max(...monto.map((p) => p.v));
    const pasos = [1e3, 2e3, 5e3, 1e4, 2.5e4, 5e4, 1e5, 2.5e5, 5e5, 1e6, 2.5e6, 5e6, 1e7];
    const pasoY = pasos.find((p) => alto / p <= 5) || 2e7;
    dibujaArea(document.getElementById('g-mov-monto'), monto, ahora, { alto: 300, color: '#c2a15a', pasoY, formatoY: dinero, rotulo: (v) => dinero(v) + ' en 1 h', aria: 'Monto negociado en 1 hora' });
  }
  if (mov.length) {
    const alto = Math.max(5, Math.ceil(Math.max(...mov.map((p) => p.v)) * 1.08 / 5) * 5);
    dibujaArea(document.getElementById('g-mov-1h'), mov, ahora, { alto: 300, color: '#c2a15a', pasoY: Math.max(1, alto / 5), formatoY: (v) => numero(v, 0) + ' %', rotulo: (v) => numero(v, 2) + ' %', aria: 'Movimiento de la razón en 1 hora' });
  }

  // Erosión: la mediana de sostener horas, con la historia que hay.
  const bandas = erosionDeSostener(puntos, 72);
  let actual = null;
  if (abierto) {
    actual = [];
    for (let h = 1; h <= 72; h++) {
      const idx = abierto.pts.findIndex((p) => p[0] >= abierto.t0 + h * 3600000);
      if (idx < 0) break;
      actual.push({ h, v: abierto.pts[idx][1] });
    }
  }
  if (bandas.length) dibujaErosion(document.getElementById('g-acum'), bandas, actual);
}

async function ciclo() {
  try {
    const nuevas = await velas1m(SIMBOLO, buffer.size ? 180 : 90000, {
      alProgresar: (mapa) => { for (const [t, k] of mapa) buffer.set(t, k); programar(); },
    });
    for (const k of nuevas) buffer.set(k.t, [k.t, String(k.a), String(k.h), String(k.l), String(k.c), String(k.v), 0, String(k.q)]);
    programar();
  } catch { /* el reloj sigue aunque falle una lectura */ }
  const falta = 60000 - (Date.now() % 60000) + 2500;
  setTimeout(ciclo, falta > 1000 ? falta : 1000);
}

if (typeof document !== 'undefined' && document.getElementById('stats')) {
  for (const id of ['t-ventana-1', 't-ventana-2']) { const e = document.getElementById(id); if (e) e.textContent = HORAS + ' horas'; }
  const e3 = document.getElementById('t-vol'); if (e3) e3.textContent = 'Volatilidad ' + HORAS + ' h';
  ciclo();
}
