// Mareas: el reloj diario de las bolsas y la lectura de la marea de SOXL, todo en UTC-4.
// El modelo distingue dos clases de puntos de inflexión: los internos y programados (aperturas
// y cierres de los mercados, dibujados en el reloj) y los externos (la narrativa, que llega sin
// horario; su efecto se lee en «La marea de hoy»).
import { estadoBolsa, textoCorto, FERIADOS, CIERRE_ANTICIPADO } from '../../app/modulos/bolsa-nyse.mjs';

const MERCADOS = [
  { nombre: 'Tokio', tz: 'Asia/Tokyo', abre: [9, 0], cierra: [15, 0], banda: 'asia' },
  { nombre: 'Seúl', tz: 'Asia/Seoul', abre: [9, 0], cierra: [15, 30], banda: 'asia' },
  { nombre: 'Taiwán', tz: 'Asia/Taipei', abre: [9, 0], cierra: [13, 30], banda: 'asia' },
  { nombre: 'Hong Kong', tz: 'Asia/Hong_Kong', abre: [9, 30], cierra: [16, 0], banda: 'asia' },
  { nombre: 'Shanghái', tz: 'Asia/Shanghai', abre: [9, 30], cierra: [15, 0], banda: 'asia' },
  { nombre: 'Londres', tz: 'Europe/London', abre: [8, 0], cierra: [16, 30], banda: 'europa' },
  { nombre: 'Fráncfort y Ámsterdam', tz: 'Europe/Berlin', abre: [9, 0], cierra: [17, 30], banda: 'europa' },
];
const NY = { nombre: 'Nueva York', tz: 'America/New_York', abre: [9, 30], cierra: [16, 0], banda: 'ny' };
const ANFITRIONES = ['https://data-api.binance.vision', 'https://api.binance.com'];

// Los tramos del día, entre punto de inflexión y punto de inflexión (horas del ciclo, UTC-4; 24+ = madrugada).
// Lectura del registro: 60 días de velas de 15 minutos de SOXL, del 4-oct al 2-dic-2026.
// mediana y tamano en %; sube = % de tramos en alza; giro = % de veces que la dirección cambia al empezar el tramo.
export const TRAMOS = [
  { nombre: 'Asia', desde: 20, hasta: 25.5, mediana: -0.41, sube: 42, tamano: 1.75, giro: 54 },
  { nombre: 'Cierre de Asia', desde: 25.5, hasta: 28, mediana: -0.10, sube: 48, tamano: 0.89, giro: 48 },
  { nombre: 'Europa', desde: 28, hasta: 29, mediana: 0.11, sube: 53, tamano: 1.01, giro: 53 },
  { nombre: 'Premercado', desde: 29, hasta: 33.5, mediana: -0.37, sube: 42, tamano: 2.02, giro: 48 },
  { nombre: 'Datos', desde: 33.5, hasta: 34.5, mediana: -0.30, sube: 38, tamano: 1.05, giro: 55 },
  { nombre: 'Nueva York, mañana', desde: 34.5, hasta: 36.5, mediana: -0.20, sube: 47, tamano: 1.48, giro: 42 },
  { nombre: 'Nueva York, tarde', desde: 36.5, hasta: 41, mediana: -0.09, sube: 48, tamano: 1.73, giro: 55 },
  { nombre: 'Extendido', desde: 41, hasta: 44, mediana: -0.14, sube: 45, tamano: 1.55, giro: 47 },
];

// El tramo de una hora UTC-4 (0-24); la noche de Asia cruza medianoche.
export function tramoEn(horaUTC4) {
  const h = horaUTC4 < 20 ? horaUTC4 + 24 : horaUTC4;
  for (let i = TRAMOS.length - 1; i >= 0; i--) if (h >= TRAMOS[i].desde) return TRAMOS[i];
  return TRAMOS[0];
}

function fmtHoraTramo(h) {
  const hh = h % 24, H = Math.floor(hh), M = Math.round((hh - H) * 60);
  return (H % 12 || 12) + ':' + dos(M) + (H < 12 ? ' am' : ' pm');
}

const formatos = new Map();
function partes(tz, t) {
  if (!formatos.has(tz)) formatos.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }));
  const o = {};
  for (const p of formatos.get(tz).formatToParts(new Date(t))) o[p.type] = p.value;
  return o;
}

// Instante UTC (ms) de una hora local en tz; el cambio de horario lo resuelve Intl.
export function instanteLocal(tz, y, m, d, h, mi) {
  for (let desf = -12; desf <= 14; desf++) {
    const t = Date.UTC(y, m - 1, d, h + desf, mi), p = partes(tz, t);
    if (+p.year === y && +p.month === m && +p.day === d && +p.hour === h && +p.minute === mi) return t;
  }
  return null;
}

const esDiaDeSemana = (y, m, d) => { const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return w >= 1 && w <= 5; };
const clave = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
const dos = (n) => String(n).padStart(2, '0');
const horaCorta = (t) => { const f = new Date(t - 4 * 3600000), h = f.getUTCHours(); return (h % 12 || 12) + ':' + dos(f.getUTCMinutes()) + (h < 12 ? ' am' : ' pm'); };
const numero = (x) => x.toFixed(2).replace('.', ',');

// Sesión regular de Nueva York de una fecha de calendario; null si no hay (fin de semana o feriado).
function sesionNY(y, m, d) {
  if (!esDiaDeSemana(y, m, d)) return null;
  const c = clave(y, m, d);
  if (FERIADOS[c]) return null;
  const anticipado = CIERRE_ANTICIPADO.has(c);
  const abre = instanteLocal(NY.tz, y, m, d, 9, 30), cierra = instanteLocal(NY.tz, y, m, d, anticipado ? 13 : 16, 0);
  return abre && cierra ? { abre, cierra, anticipado } : null;
}

function unionNombres(nombres, banda) {
  if (banda === 'europa' && nombres.length > 1) return 'Europa';
  if (nombres.length === 1) return nombres[0];
  return nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1];
}

// El ciclo de un día con sesión, en posiciones 0-24 del día UTC-4 que contiene la sesión de Nueva York.
// ahora: instante (ms). Devuelve { inicio, esHoy, puntos, bandas } con puntos { t, pos, tipo, texto, banda }.
export function cicloDelDia(ahora) {
  const f = new Date(ahora - 4 * 3600000);
  const y0 = f.getUTCFullYear(), m0 = f.getUTCMonth() + 1, d0 = f.getUTCDate();
  let canon = null, esHoy = false; // fecha UTC-4 del día del ciclo
  for (let k = 0; k >= -6 && !canon; k--) {
    const g = new Date(Date.UTC(y0, m0 - 1, d0 + k));
    if (sesionNY(g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate())) { canon = g; esHoy = k === 0; }
  }
  if (!canon) { for (let k = 1; k <= 6 && !canon; k++) { const g = new Date(Date.UTC(y0, m0 - 1, d0 + k)); if (sesionNY(g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate())) canon = g; } }
  const inicio = Date.UTC(canon.getUTCFullYear(), canon.getUTCMonth(), canon.getUTCDate(), 4, 0);
  const fin = inicio + 86400000;
  const crudos = []; // { t, tipo, nombre, banda }
  const dentro = (t) => t >= inicio && t < fin;
  for (let k = -1; k <= 1; k++) {
    const g = new Date(Date.UTC(canon.getUTCFullYear(), canon.getUTCMonth(), canon.getUTCDate() + k));
    const y = g.getUTCFullYear(), m = g.getUTCMonth() + 1, d = g.getUTCDate();
    const ny = sesionNY(y, m, d);
    if (ny) {
      if (dentro(ny.abre)) crudos.push({ t: ny.abre, tipo: 'abre', nombre: NY.nombre, banda: 'ny' });
      if (dentro(ny.cierra)) crudos.push({ t: ny.cierra, tipo: 'cierra', nombre: NY.nombre, banda: 'ny' });
      const pre = instanteLocal(NY.tz, y, m, d, 4, 0);
      if (pre && dentro(pre)) crudos.push({ t: pre, tipo: 'abre', nombre: 'el premercado', banda: 'pre' });
      const datos = instanteLocal(NY.tz, y, m, d, 8, 30);
      if (datos && dentro(datos)) crudos.push({ t: datos, tipo: 'dato', nombre: 'datos de EE. UU.', banda: 'ny' });
      const fed = instanteLocal(NY.tz, y, m, d, 14, 0);
      if (fed && dentro(fed)) crudos.push({ t: fed, tipo: 'dato', nombre: 'la Fed, si hay reunión', banda: 'ny' });
      const ext = instanteLocal(NY.tz, y, m, d, 20, 0);
      if (ext && dentro(ext)) crudos.push({ t: ext, tipo: 'cierra', nombre: 'el extendido', banda: 'ext' });
    }
    if (!esDiaDeSemana(y, m, d)) continue;
    for (const mc of MERCADOS) {
      const abre = instanteLocal(mc.tz, y, m, d, mc.abre[0], mc.abre[1]);
      const cierra = instanteLocal(mc.tz, y, m, d, mc.cierra[0], mc.cierra[1]);
      if (abre && dentro(abre)) crudos.push({ t: abre, tipo: 'abre', nombre: mc.nombre, banda: mc.banda });
      if (cierra && dentro(cierra)) crudos.push({ t: cierra, tipo: 'cierra', nombre: mc.nombre, banda: mc.banda });
    }
  }
  crudos.sort((a, b) => a.t - b.t);
  const grupos = new Map(); // media hora redondeada -> evento combinado
  for (const e of crudos) {
    const c = Math.round(e.t / 1800000) * 1800000, id = c + '';
    if (!grupos.has(id)) grupos.set(id, { t: c, abre: [], cierra: [], dato: [], bandas: new Set() });
    const g = grupos.get(id);
    if (!g[e.tipo].includes(e.nombre)) g[e.tipo].push(e.nombre);
    g.bandas.add(e.banda);
  }
  const puntos = [...grupos.values()].sort((a, b) => a.t - b.t).map((g) => {
    const partesTexto = [];
    if (g.abre.length) partesTexto.push((g.abre.length > 1 ? 'abren ' : 'abre ') + unionNombres(g.abre, g.abre.length > 1 ? [...g.bandas].find((b) => b === 'europa') : null));
    if (g.cierra.length) partesTexto.push((g.cierra.length > 1 ? 'cierran ' : 'cierra ') + unionNombres(g.cierra, g.cierra.length > 1 ? [...g.bandas].find((b) => b === 'europa') : null));
    for (const n of g.dato) partesTexto.push(n);
    return { t: g.t, pos: (g.t - inicio) / 3600000, tipo: g.abre.length && !g.cierra.length ? 'abre' : (g.cierra.length && !g.abre.length ? 'cierra' : 'otro'), texto: partesTexto.join(' · '), banda: [...g.bandas][0] };
  });
  const bandas = [];
  const asiaA = Math.min(...puntos.filter((p) => p.banda === 'asia' && p.tipo !== 'cierra').map((p) => p.pos));
  const asiaC = Math.max(...puntos.filter((p) => p.banda === 'asia' && p.tipo === 'cierra').map((p) => p.pos));
  if (isFinite(asiaA)) bandas.push({ id: 'asia', nombre: 'Asia', desde: asiaA, hasta: 24 }, { id: 'asia', nombre: 'Asia', desde: 0, hasta: isFinite(asiaC) ? asiaC : 4 });
  const euA = Math.min(...puntos.filter((p) => p.banda === 'europa' && p.tipo === 'abre').map((p) => p.pos));
  const euC = Math.max(...puntos.filter((p) => p.banda === 'europa' && p.tipo === 'cierra').map((p) => p.pos));
  if (isFinite(euA) && isFinite(euC)) bandas.push({ id: 'europa', nombre: 'Europa', desde: euA, hasta: euC });
  const nyA = puntos.find((p) => p.texto === 'abre Nueva York'), nyC = puntos.find((p) => p.texto === 'cierra Nueva York');
  const pre = puntos.find((p) => p.texto === 'abre el premercado'), ext = puntos.find((p) => p.texto === 'cierra el extendido');
  if (pre && nyA) bandas.push({ id: 'pre', nombre: 'Premercado', desde: pre.pos, hasta: nyA.pos });
  if (nyA && nyC) bandas.push({ id: 'ny', nombre: 'Nueva York', desde: nyA.pos, hasta: nyC.pos });
  if (nyC && ext) bandas.push({ id: 'ext', nombre: 'Extendido', desde: nyC.pos, hasta: ext.pos });
  return { inicio, esHoy, puntos, bandas };
}

// Lectura de la marea de hoy según el modelo: expansión de más de 5 % sin narrativa nueva se devuelve;
// con narrativa nueva en la misma dirección, la expansión sigue. Los números vienen del registro de 63 días.
export function lecturaMarea({ apertura, actual, cierreAyer, horas }) {
  const mov = (actual / apertura - 1) * 100;
  const h = Math.max(1, Math.round(horas));
  const lineas = [];
  const signo = mov >= 0 ? '+' : '−';
  lineas.push('El SOX abrió hoy en ' + numero(apertura) + ' y está en ' + numero(actual) + ': ' + signo + Math.abs(mov).toFixed(1).replace('.', ',') + ' % en ' + h + (h === 1 ? ' hora.' : ' horas.') + ' La zona de partida, el cierre de ayer, es ' + numero(cierreAyer) + '.');
  let estado;
  if (mov >= 5) {
    estado = 'expansión al alza';
    lineas.push('La regla del modelo: una expansión de más de 5 % sin narrativa nueva se devuelve; si la narrativa sigue alimentando, continúa. En el registro, 7 de 16 subidas así se devolvieron más de 5 % al día siguiente.');
  } else if (mov <= -5) {
    estado = 'expansión a la baja';
    lineas.push('La regla del modelo: la contracción vuelve a la zona de antes de la narrativa. En el registro, tras 17 caídas de más de 5 % la mediana del día siguiente fue −1,8 %.');
  } else {
    estado = 'calma';
    lineas.push('Movimiento dentro de la calma: el registro solo habla de expansiones de más de 5 %.');
  }
  return { estado, mov, lineas };
}

// Feriados y cierres anticipados de Nueva York en los próximos `dias` días, desde el calendario cargado (2026-2028).
export function cierresProximos(ahora, dias = 40) {
  const f = new Date(ahora - 4 * 3600000), salida = [];
  for (let k = 1; k <= dias; k++) {
    const g = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate() + k));
    const y = g.getUTCFullYear(), m = g.getUTCMonth() + 1, d = g.getUTCDate(), c = clave(y, m, d);
    if (!esDiaDeSemana(y, m, d)) continue;
    if (FERIADOS[c]) salida.push({ t: Date.UTC(y, m - 1, d, 4), texto: 'Nueva York cerrada: ' + FERIADOS[c] });
    else if (CIERRE_ANTICIPADO.has(c)) {
      const cierra = instanteLocal(NY.tz, y, m, d, 13, 0);
      if (cierra) salida.push({ t: Date.UTC(y, m - 1, d, 4), texto: 'Nueva York cierra temprano, ' + horaCorta(cierra) });
    }
  }
  return salida;
}

// Fechas de la temporada con hora, cargadas a mano. `cargado` dice cuándo se cargaron.
const EVENTOS_TEMPORADA = {
  cargado: '3 de diciembre de 2026',
  lista: [
    { t: 'jue 3 dic', texto: 'testimonio de Huang en el Senado de EE. UU., 11:00 am' },
    { t: 'vie 4 dic', texto: 'empleo de EE. UU., 9:30 am' },
    { t: 'mié 9 dic', texto: 'decisión de la Fed, 3:00 pm, rueda de prensa 3:30 pm' },
    { t: 'mié 9 dic', texto: 'resultados de Broadcom al cierre' },
    { t: 'jue 10 dic', texto: 'inflación de EE. UU. (IPC), 9:30 am' },
    { t: 'jue 17 dic', texto: 'resultados de Micron al cierre' },
    { t: 'mié 30 dic', texto: 'minutas de la Fed, 3:00 pm' },
  ],
};

async function trae(ruta) {
  for (const h of ANFITRIONES) {
    try { const r = await fetch(h + ruta); if (r.ok) return await r.json(); } catch { /* sigue el siguiente */ }
  }
  return null;
}

/* ---------- dibujo ---------- */
const COLORES = { asia: '#1a2233', europa: '#1f2a3f', pre: '#273350', ny: '#31405f', ext: '#1f2a3f' };
const NS = 'http://www.w3.org/2000/svg';
const MARGEN = 64, ANCHO = 1728, PASO = (ANCHO - 2 * MARGEN) / 24;
const X = (pos) => MARGEN + pos * PASO;
function el(nombre, atributos, texto) {
  const e = document.createElementNS(NS, nombre);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto != null) e.textContent = texto;
  return e;
}
function ejeHoras(svg, yLinea, yTexto) {
  svg.append(el('line', { x1: MARGEN, y1: yLinea, x2: ANCHO - MARGEN, y2: yLinea, stroke: '#2a3140', 'stroke-width': 1 }));
  for (let h = 0; h <= 24; h++) {
    svg.append(el('line', { x1: X(h), y1: yLinea, x2: X(h), y2: yLinea + (h % 2 === 0 ? 7 : 4), stroke: '#2a3140', 'stroke-width': 1 }));
    if (h % 2 === 0) {
      const etiqueta = h === 0 || h === 24 ? '12 am' : (h < 12 ? h + ' am' : (h === 12 ? '12 pm' : (h - 12) + ' pm'));
      svg.append(el('text', { x: X(h), y: yTexto, 'text-anchor': 'middle', fill: '#9aa0ac', 'font-size': 13 }, etiqueta));
    }
  }
}

function dibujaReloj(cont, ciclo, ahora) {
  cont.textContent = '';
  const ALTO = 360, Y_CARRIL = 150, Y_EJE = 286;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img', 'aria-label': 'Reloj de 24 horas con las aperturas y cierres de los mercados' });
  svg.style.width = '100%';
  for (const b of ciclo.bandas) svg.append(el('rect', { x: X(b.desde), y: 20, width: X(b.hasta) - X(b.desde), height: Y_EJE - 20, fill: COLORES[b.id], opacity: 0.5 }));
  ejeHoras(svg, Y_EJE, Y_EJE + 20);
  // Solo horarios: una marca por hora crítica sobre un mismo carril, sin dibujar subidas ni bajadas.
  svg.append(el('line', { x1: MARGEN, y1: Y_CARRIL, x2: ANCHO - MARGEN, y2: Y_CARRIL, stroke: '#2a3140', 'stroke-width': 1 }));
  for (const p of ciclo.puntos) {
    const x = X(p.pos);
    if (p.tipo === 'abre') svg.append(el('path', { d: 'M ' + (x - 6) + ' ' + (Y_CARRIL + 5) + ' L ' + (x + 6) + ' ' + (Y_CARRIL + 5) + ' L ' + x + ' ' + (Y_CARRIL - 6) + ' Z', fill: '#7fb069' }));
    else if (p.tipo === 'cierra') svg.append(el('path', { d: 'M ' + (x - 6) + ' ' + (Y_CARRIL - 5) + ' L ' + (x + 6) + ' ' + (Y_CARRIL - 5) + ' L ' + x + ' ' + (Y_CARRIL + 6) + ' Z', fill: '#c46a5a' }));
    else svg.append(el('circle', { cx: x, cy: Y_CARRIL, r: 5, fill: '#c2a15a' }));
  }
  // Etiquetas: filas escalonadas, alternando sobre y bajo el carril, cuando se juntan.
  const filas = { arriba: [118, 90, 62, 34], abajo: [196, 224, 252] };
  const ocupado = { arriba: [-1e9, -1e9, -1e9, -1e9], abajo: [-1e9, -1e9, -1e9] };
  ciclo.puntos.forEach((p, i) => {
    const x = X(p.pos), lado = i % 2 === 0 ? 'arriba' : 'abajo';
    const ancho = Math.max(p.texto.length, 8) * 6.4 + 20;
    let fila = 0;
    while (fila < filas[lado].length - 1 && x - ocupado[lado][fila] < ancho) fila++;
    ocupado[lado][fila] = x + ancho / 2;
    const yE = filas[lado][fila];
    const t = el('text', { x, y: yE, 'text-anchor': 'middle', 'font-size': 13, fill: '#e8eaed' });
    t.append(el('tspan', { x, dy: 0, 'font-weight': 'bold', fill: '#c2a15a' }, horaCorta(p.t)));
    t.append(el('tspan', { x, dy: 16, fill: '#9aa0ac' }, p.texto));
    svg.append(el('line', { x1: x, y1: lado === 'arriba' ? yE + 20 : yE - 32, x2: x, y2: Y_CARRIL + (lado === 'arriba' ? -10 : 10), stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(t);
  });
  // La tira de tramos bajo el eje; el tramo actual se marca en oro.
  const horaAhora = ((ahora - 4 * 3600000) / 3600000) % 24;
  const actual = tramoEn(horaAhora);
  TRAMOS.forEach((t, i) => {
    const segs = t.desde >= 24 ? [[t.desde - 24, t.hasta - 24]] : (t.hasta <= 24 ? [[t.desde, t.hasta]] : [[t.desde, 24], [0, t.hasta - 24]]);
    const esActual = ciclo.esHoy && t === actual;
    for (const [a, b] of segs) {
      svg.append(el('rect', { x: X(a) + 1, y: Y_EJE + 34, width: X(b) - X(a) - 2, height: 20, rx: 3, fill: esActual ? '#3a3325' : (i % 2 ? '#151b29' : '#10151f'), stroke: esActual ? '#c2a15a' : '#2a3140', 'stroke-width': 1 }));
      if (b - a >= 0.9) svg.append(el('text', { x: (X(a) + X(b)) / 2, y: Y_EJE + 48, 'text-anchor': 'middle', 'font-size': 11.5, fill: esActual ? '#c2a15a' : '#9aa0ac' }, t.nombre));
    }
  });
  if (ciclo.esHoy) {
    const pos = (ahora - ciclo.inicio) / 3600000;
    if (pos >= 0 && pos <= 24) {
      svg.append(el('line', { id: 'linea-ahora', x1: X(pos), y1: 20, x2: X(pos), y2: Y_EJE, stroke: '#c2a15a', 'stroke-width': 2 }));
      svg.append(el('text', { id: 'reloj-ahora', x: ANCHO - MARGEN, y: 14, 'text-anchor': 'end', fill: '#c2a15a', 'font-size': 14, 'font-weight': 'bold' }, 'ahora, ' + horaCorta(ahora)));
    }
  }
  cont.append(svg);
  const leyenda = document.createElement('p');
  leyenda.className = 'leyenda';
  leyenda.innerHTML = '<span class="m arriba"></span>abre&nbsp;&nbsp;<span class="m abajo"></span>cierra&nbsp;&nbsp;<span class="m dato"></span>anuncios del gobierno&nbsp;&nbsp;·&nbsp;&nbsp;<span class="b asia"></span>Asia&nbsp;<span class="b europa"></span>Europa&nbsp;<span class="b pre"></span>Premercado&nbsp;<span class="b ny"></span>Nueva York&nbsp;<span class="b ext"></span>Extendido';
  cont.append(leyenda);
}

// Los tramos en el registro, tabla de respaldo al final de la página: etiquetas llanas, al ancho del teléfono.
function dibujaTabla(cont, ahora) {
  cont.textContent = '';
  const CORTO = { 'Nueva York, mañana': 'NY mañana', 'Nueva York, tarde': 'NY tarde', 'Cierre de Asia': 'Cierre Asia' };
  const horaCompacta = (h) => { const hh = h % 24, H = Math.floor(hh), M = Math.round((hh - H) * 60); return (M ? H % 12 || 12 : (H % 12 || 12)) + (M ? ':' + dos(M) : '') + (H < 12 ? ' am' : ' pm'); };
  const actual = cicloDelDia(ahora).esHoy ? tramoEn(((ahora - 4 * 3600000) / 3600000) % 24) : null;
  const tabla = document.createElement('table');
  tabla.className = 'tramos';
  const fmtPct = (x) => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(1).replace('.', ',') + ' %';
  tabla.innerHTML = '<thead><tr><th>Tramo</th><th>Horario</th><th>Típico</th><th>En alza</th><th>Recorrido</th><th>Cambios</th></tr></thead>';
  const cuerpo = document.createElement('tbody');
  // Cada valor en puntos porcentuales por encima del mínimo de su columna (el mínimo vale +0).
  const base = {};
  for (const k of ['mediana', 'sube', 'tamano', 'giro']) base[k] = Math.min(...TRAMOS.map((t) => t[k]));
  const horaExacta = (h) => { const hh = h % 24, H = Math.floor(hh), M = Math.round((hh - H) * 60); return (H % 12 || 12) + ':' + dos(M) + (H < 12 ? ' am' : ' pm'); };
  const mas = (x, d) => '+' + Math.max(0, x).toFixed(d).replace('.', ',');
  for (const t of TRAMOS) {
    const tr = document.createElement('tr');
    if (t === actual) tr.className = 'actual';
    const celdas = [CORTO[t.nombre] || t.nombre, horaExacta(t.desde) + '\n' + horaExacta(t.hasta), mas(t.mediana - base.mediana, 2), mas(t.sube - base.sube, 0), mas(t.tamano - base.tamano, 2), mas(t.giro - base.giro, 0)];
    celdas.forEach((c, i) => { const td = document.createElement('td'); if (i === 1) td.className = 'hora'; else if (i > 1) td.className = 'num'; td.textContent = c; tr.append(td); });
    cuerpo.append(tr);
  }
  tabla.append(cuerpo);
  cont.append(tabla);
  const nota = document.createElement('p');
  nota.className = 'nota-tabla';
  nota.textContent = 'Los tramos en el registro de 60 días (4-oct al 2-dic-2026).';
  cont.append(nota);
}

function dibujaMarea(cont, ciclo, k15, inicioHoy) {
  cont.textContent = '';
  const ALTO = 420, Y_TOPE = 30, Y_FONDO = 330;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img', 'aria-label': 'La marea del SOX, hora a hora' });
  svg.style.width = '100%';
  const velas = k15.map((k) => ({ t: k[0], c: +k[4] })).filter((v) => v.t >= inicioHoy - 86400000 && v.t < inicioHoy + 86400000);
  const hoy = velas.filter((v) => v.t >= inicioHoy);
  const ayer = velas.filter((v) => v.t < inicioHoy);
  if (!hoy.length) return null;
  const precios = velas.map((v) => v.c);
  let min = Math.min(...precios), max = Math.max(...precios);
  const margenP = Math.max((max - min) * 0.08, 0.05);
  min -= margenP; max += margenP;
  const Y = (p) => Y_FONDO - ((p - min) / (max - min)) * (Y_FONDO - Y_TOPE);
  for (let i = 0; i <= 4; i++) {
    const p = min + ((max - min) * i) / 4, y = Y(p);
    svg.append(el('line', { x1: MARGEN, y1: y, x2: ANCHO - MARGEN, y2: y, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: MARGEN - 8, y: y + 4, 'text-anchor': 'end', fill: '#9aa0ac', 'font-size': 13 }, numero(p)));
  }
  for (const p of ciclo.puntos) {
    if (p.texto !== 'abre Nueva York' && p.texto !== 'cierra Nueva York') continue;
    svg.append(el('line', { x1: X(p.pos), y1: Y_TOPE, x2: X(p.pos), y2: Y_FONDO, stroke: '#c2a15a', 'stroke-width': 1, 'stroke-dasharray': '4 5', opacity: 0.55 }));
  }
  const trazo = (vs, atributos) => {
    if (vs.length < 2) return;
    const d = vs.map((v, i) => (i ? 'L ' : 'M ') + X((v.t - inicioHoy) / 3600000).toFixed(1) + ' ' + Y(v.c).toFixed(1)).join(' ');
    svg.append(el('path', { d, fill: 'none', ...atributos }));
  };
  if (ayer.length) {
    const ultima = ayer[ayer.length - 1];
    svg.append(el('line', { x1: X(0), y1: Y(ultima.c), x2: ANCHO - MARGEN, y2: Y(ultima.c), stroke: '#e8eaed', 'stroke-width': 1, 'stroke-dasharray': '2 5', opacity: 0.5 }));
    svg.append(el('text', { x: ANCHO - MARGEN + 0, y: Y(ultima.c) - 6, 'text-anchor': 'end', fill: '#9aa0ac', 'font-size': 12 }, 'cierre de ayer'));
  }
  trazo(ayer.map((v) => ({ t: v.t, c: v.c })), { stroke: '#9aa0ac', 'stroke-width': 1.5, opacity: 0.45 });
  trazo(hoy, { stroke: '#c2a15a', 'stroke-width': 2.5, 'stroke-linejoin': 'round' });
  const ultimaHoy = hoy[hoy.length - 1];
  svg.append(el('circle', { cx: X((ultimaHoy.t - inicioHoy) / 3600000), cy: Y(ultimaHoy.c), r: 5, fill: '#c2a15a' }));
  svg.append(el('text', { x: Math.min(X((ultimaHoy.t - inicioHoy) / 3600000) + 10, ANCHO - MARGEN - 60), y: Y(ultimaHoy.c) + 4, fill: '#e8eaed', 'font-size': 15, 'font-weight': 'bold' }, numero(ultimaHoy.c)));
  ejeHoras(svg, 356, 376);
  cont.append(svg);
  return { hoy, ultima: ultimaHoy };
}

// La marea comparada: la curva de SOXL de hoy sobre las franjas de sesiones del reloj, con el cierre de ayer como referencia.
function dibujaComparada(cont, ciclo, k15, inicioHoy, ahora, cierreAyer) {
  cont.textContent = '';
  const ALTO = 560, Y_TOPE = 44, Y_FONDO = 470;
  const hoy = k15.map((k) => ({ t: k[0], c: +k[4] })).filter((v) => v.t >= inicioHoy && v.t < inicioHoy + 86400000);
  if (!hoy.length) return null;
  const precios = hoy.map((v) => v.c).concat([cierreAyer]);
  let min = Math.min(...precios), max = Math.max(...precios);
  const margenP = Math.max((max - min) * 0.08, 0.05);
  min -= margenP; max += margenP;
  const Y = (p) => Y_FONDO - ((p - min) / (max - min)) * (Y_FONDO - Y_TOPE);
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img', 'aria-label': 'La marea del SOX sobre las franjas del reloj' });
  svg.style.width = '100%';
  for (const b of ciclo.bandas) {
    svg.append(el('rect', { x: X(b.desde), y: Y_TOPE, width: X(b.hasta) - X(b.desde), height: Y_FONDO - Y_TOPE, fill: COLORES[b.id], opacity: 0.55 }));
    if (b.hasta - b.desde >= 1.4) svg.append(el('text', { x: (X(b.desde) + X(b.hasta)) / 2, y: Y_TOPE + 16, 'text-anchor': 'middle', fill: '#9aa0ac', 'font-size': 12 }, b.nombre));
  }
  for (let i = 0; i <= 4; i++) {
    const p = min + ((max - min) * i) / 4, y = Y(p);
    svg.append(el('line', { x1: MARGEN, y1: y, x2: ANCHO - MARGEN, y2: y, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: MARGEN - 6, y: y + 4, 'text-anchor': 'end', fill: '#9aa0ac', 'font-size': 12 }, p.toFixed(2).replace('.', ',')));
  }
  svg.append(el('line', { x1: MARGEN, y1: Y(cierreAyer), x2: ANCHO - MARGEN, y2: Y(cierreAyer), stroke: '#e8eaed', 'stroke-width': 1, 'stroke-dasharray': '2 5', opacity: 0.5 }));
  svg.append(el('text', { x: ANCHO - MARGEN, y: Y(cierreAyer) - 6, 'text-anchor': 'end', fill: '#9aa0ac', 'font-size': 12 }, 'cierre de ayer'));
  const pts = hoy.map((v) => ({ x: X((v.t - inicioHoy) / 3600000), y: Y(v.c) }));
  const trazo = pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
  svg.append(el('path', { d: trazo, fill: 'none', stroke: '#c2a15a', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  const u = pts[pts.length - 1], ult = hoy[hoy.length - 1];
  svg.append(el('circle', { cx: u.x, cy: u.y, r: 4, fill: '#c2a15a' }));
  svg.append(el('text', { x: u.x, y: u.y - 10, 'text-anchor': 'end', fill: '#c2a15a', 'font-size': 14, 'font-weight': 'bold' }, ult.c.toFixed(2).replace('.', ',')));
  ejeHoras(svg, 500, 522);
  if (ciclo.esHoy) {
    const pos = (ahora - ciclo.inicio) / 3600000;
    if (pos >= 0 && pos <= 24) svg.append(el('line', { x1: X(pos), y1: Y_TOPE, x2: X(pos), y2: Y_FONDO, stroke: '#c2a15a', 'stroke-width': 1.5 }));
  }
  cont.append(svg);
  return { ultima: ult };
}

// Registro del SOX: la historia tramo a tramo, cargada de registro.json (se escribe a mano o con el trabajo programado).
async function pintaRegistro() {
  const caja = document.getElementById('registro');
  let datos = null;
  try { const r = await fetch('registro.json', { cache: 'no-cache' }); if (r.ok) datos = await r.json(); } catch { /* sin registro */ }
  caja.innerHTML = '';
  if (!datos || !datos.length) { caja.hidden = true; document.getElementById('titulo-registro').hidden = true; return; }
  let resto = null;
  for (const [i, e] of datos.entries()) {
    const det = document.createElement('details');
    det.className = 'entrada';
    const res = document.createElement('summary');
    const fecha = document.createElement('p');
    fecha.className = 'fecha';
    fecha.textContent = e.fecha + ' · ' + e.tramo; // fecha y rango cortos, sin año ni UTC (3-dic-2026, pedido del dueño)
    const h3 = document.createElement('h3');
    h3.textContent = e.franja;
    const desenlace = document.createElement('p');
    desenlace.textContent = e.desenlace;
    res.append(fecha, h3, desenlace);
    det.append(res);
    if (e.titulo) { const p = document.createElement('p'); const em = document.createElement('em'); em.textContent = e.titulo; p.append(em); det.append(p); }
    for (const [rotulo, valor] of [['Lo que se vio', e.visto], ['Lo que decía el modelo', e.modelo], ['Lo que pasó', e.paso]]) {
      if (!valor) continue;
      const p = document.createElement('p');
      const b = document.createElement('strong');
      b.textContent = rotulo + '. ';
      p.append(b, valor);
      det.append(p);
    }
    if (i < 3) caja.append(det);
    else {
      if (!resto) { resto = document.createElement('details'); resto.className = 'anteriores'; const s = document.createElement('summary'); s.textContent = 'Ver más'; resto.append(s); caja.append(resto); }
      resto.append(det);
    }
  }
}

// Estado de la bolsa apilado, un dato por línea, horas completas (3-dic-2026, pedido del dueño).
function fraseBolsa(e, esHoy) {
  if (e.sinCalendario) return 'Nueva York: sin calendario cargado.';
  const NOM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const dia = (t) => { const g = new Date(t - 4 * 3600000); return NOM[g.getUTCDay()] + ' ' + g.getUTCDate(); };
  const l = e.abierta ? ['Bolsa abierta.', 'Cierra a las ' + horaCorta(e.cierra)] : ['Bolsa cerrada.', 'Próxima sesión: ' + dia(e.abre) + ', de ' + horaCorta(e.abre) + ' a ' + horaCorta(e.cierra)];
  if (e.anticipado) l.push('Cierre anticipado.');
  if (!esHoy) l.push('El reloj muestra el último día con sesión.');
  return l.join('\n');
}

async function pintar() {
  const ahora = Date.now();
  const ciclo = cicloDelDia(ahora);
  const f = new Date(ahora - 4 * 3600000);
  const inicioHoy = Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate(), 4, 0);
  const e = estadoBolsa(ahora);
  document.getElementById('estado').textContent =
    'Franja actual: ' + tramoEn(((ahora - 4 * 3600000) / 3600000) % 24).nombre + '.\n' + fraseBolsa(e, ciclo.esHoy);
  dibujaReloj(document.getElementById('reloj'), ciclo, ahora);
  dibujaTabla(document.getElementById('tabla-tramos'), ahora);
  const cajaMarea = document.getElementById('marea');
  const [k15, k1d] = await Promise.all([
    trae('/api/v3/klines?symbol=SOXLBUSDT&interval=15m&limit=96'),
    trae('/api/v3/klines?symbol=SOXLBUSDT&interval=1d&limit=2'),
  ]);
  if (!k15 || !k1d || k1d.length < 2) {
    cajaMarea.innerHTML = '<p class="aviso">No se pudo cargar el precio ahora.</p>';
    document.getElementById('comparada').textContent = '';
    document.getElementById('lectura').textContent = '';
  } else {
    const dibujo = dibujaMarea(cajaMarea, ciclo, k15, inicioHoy);
    const apertura = +k1d[1][1], antes = k15.filter((k) => k[0] < inicioHoy), cierreAyer = antes.length ? +antes[antes.length - 1][4] : +k1d[0][4]; // el mismo cierre de ayer que dibuja la marea del SOX
    dibujaComparada(document.getElementById('comparada'), ciclo, k15, inicioHoy, ahora, cierreAyer);
    const actual = dibujo ? dibujo.ultima.c : +k15[k15.length - 1][4];
    const lectura = lecturaMarea({ apertura, actual, cierreAyer, horas: (ahora - inicioHoy) / 3600000 });
    const cajaLectura = document.getElementById('lectura'); // la lectura va después de las dos gráficas, seguidas (3-dic-2026, pedido del dueño)
    cajaLectura.innerHTML = '';
    const tituloLectura = document.createElement('p');
    tituloLectura.className = 'estado-marea';
    tituloLectura.textContent = 'La marea ahora: ' + lectura.estado;
    cajaLectura.append(tituloLectura);
    for (const l of lectura.lineas) { const p = document.createElement('p'); p.textContent = l; cajaLectura.append(p); }
  }
  pintaRegistro();
  const cajaEventos = document.getElementById('eventos');
  cajaEventos.innerHTML = '';
  const h3a = document.createElement('h3');
  h3a.textContent = 'Nueva York';
  cajaEventos.append(h3a);
  const ul = document.createElement('ul');
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  for (const c of cierresProximos(ahora)) {
    const g = new Date(c.t);
    const li = document.createElement('li');
    li.textContent = DIAS[g.getUTCDay()] + ' ' + g.getUTCDate() + ' ' + MESES[g.getUTCMonth()] + ': ' + c.texto;
    ul.append(li);
  }
  cajaEventos.append(ul);
  const h3b = document.createElement('h3');
  h3b.textContent = 'Datos, Fed y resultados';
  cajaEventos.append(h3b);
  const ul2 = document.createElement('ul');
  const hoyF = f.getUTCFullYear() * 10000 + f.getUTCMonth() * 100 + f.getUTCDate();
  // El año de cada fecha sale de `cargado`: la primera vez que ese día llega a partir de la carga.
  const mc = EVENTOS_TEMPORADA.cargado.match(/(\d+) de (\S+) de (\d{4})/);
  const cargadoMD = mc ? ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'].indexOf(mc[2]) * 100 + +mc[1] : 0;
  const vigentes = EVENTOS_TEMPORADA.lista.filter((ev) => { const m = ev.t.match(/(\d+) (\S+)$/), mi = m ? MESES.indexOf(m[2]) : -1; if (mi < 0 || !mc) return true; const md = mi * 100 + +m[1]; return (+mc[3] + (md < cargadoMD ? 1 : 0)) * 10000 + md >= hoyF; });
  for (const ev of vigentes) { const li = document.createElement('li'); li.textContent = ev.t + ': ' + ev.texto; ul2.append(li); }
  cajaEventos.append(ul2);
}

if (typeof document !== 'undefined') {
  // Descarga del reloj como imagen PNG a 3 veces el tamaño (3-dic-2026, pedido del dueño).
  const bajar = document.getElementById('bajar-reloj');
  if (bajar) bajar.addEventListener('click', () => {
    const svg = document.querySelector('#reloj svg');
    if (!svg) return;
    const vb = svg.viewBox.baseVal, W = vb.width, H = vb.height, esc = 3;
    const c = svg.cloneNode(true);
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    c.setAttribute('width', W * esc);
    c.setAttribute('height', H * esc);
    c.setAttribute('font-family', 'Lora, Georgia, serif');
    c.style.width = '';
    const fondo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [k, v] of Object.entries({ x: 0, y: 0, width: W, height: H, fill: '#131722' })) fondo.setAttribute(k, v);
    c.insertBefore(fondo, c.firstChild);
    const NS = 'http://www.w3.org/2000/svg', cielo = {"e":[[72,8,0.75],[78,14,0.75],[84,9,0.75],[90,16,0.75],[95,10,0.75],[5,50,0.75],[11,57,0.75],[17,53,0.75],[21,62,0.75],[14,69,0.75],[8,12,0.5],[24,6,0.4],[38,14,0.6],[55,5,0.4],[63,20,0.5],[47,32,0.35],[30,40,0.4],[88,36,0.5],[60,48,0.35],[40,60,0.5],[78,58,0.4],[93,66,0.55],[52,78,0.4],[26,86,0.5],[70,90,0.4],[10,92,0.45],[97,88,0.35],[85,80,0.4],[35,24,0.35],[66,70,0.3]],"c":[[[72,8],[78,14],[84,9],[90,16],[95,10]],[[5,50],[11,57],[17,53],[21,62],[14,69]]]};
    const cap = document.createElementNS(NS, 'g');
    const pt = (p) => [p[0] / 100 * W, p[1] / 100 * H];
    for (const cs of cielo.c) for (let i = 1; i < cs.length; i++) {
      const l = document.createElementNS(NS, 'line'), a = pt(cs[i - 1]), b = pt(cs[i]);
      for (const [k, v] of Object.entries({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: 'rgba(170,185,225,.25)', 'stroke-width': 1 })) l.setAttribute(k, v);
      cap.append(l);
    }
    for (const [x, y, o] of cielo.e) {
      const s = document.createElementNS(NS, 'circle'), p = pt([x, y]);
      for (const [k, v] of Object.entries({ cx: p[0], cy: p[1], r: 1.5, fill: 'rgba(235,240,255,' + o + ')' })) s.setAttribute(k, v);
      cap.append(s);
    }
    c.insertBefore(cap, fondo.nextSibling);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = W * esc; cv.height = H * esc;
      cv.getContext('2d').drawImage(img, 0, 0, W * esc, H * esc);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'reloj-de-la-marea.png'; document.body.append(a); a.click(); a.remove(); }, 'image/png');
    };
    img.src = url;
  });
}

if (typeof document !== 'undefined') {
  pintar();
  setInterval(() => {
    const ahora = Date.now(), ciclo = cicloDelDia(ahora);
    if (ciclo.esHoy) {
      const linea = document.getElementById('linea-ahora'), texto = document.getElementById('reloj-ahora');
      const pos = (ahora - ciclo.inicio) / 3600000;
      if (linea && texto && pos >= 0 && pos <= 24) {
        linea.setAttribute('x1', X(pos)); linea.setAttribute('x2', X(pos));
        texto.setAttribute('x', ANCHO - MARGEN);
        texto.textContent = 'ahora, ' + horaCorta(ahora);
      }
    }
  }, 30000);
  setInterval(pintar, 5 * 60000);
}
