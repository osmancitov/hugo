// La marea, en un solo sitio (25-dic-2026, pedido del dueño). Antes vivía dentro de la página de Mareas con el
// SOXL fijo; ahora la calcula una función y la leen dos páginas: Mercado (la del SOX, con el reloj y las franjas
// del día) y el Registro de cada token (la de su familia, con su precio).
//
// La regla del dueño: SOX, SOXL y SOXS son el mismo mar —SOXL es el índice apalancado 3x y SOXS el inverso—, así
// que la marea se mide UNA vez sobre el subyacente y cada token la hereda; lo que cambia es el barco, el símbolo
// del que se lee el precio. EDEN tiene su propio mar. Los mares están en tokens.mjs (MARES), no aquí.
//
//   lecturaMarea     el estado (calma o expansión) y las líneas que lo explican. La regla del 5 % viene del
//                    registro de 63 días.
//   mareaDelMar      baja las velas del símbolo y devuelve la lectura ya hecha.
//   dibujaMarea      la curva del día sobre una escala de precio, con el cierre de ayer de raya.
//   dibujaComparada  la misma curva sobre las franjas de sesiones del reloj.
// Los ayudantes del dibujo (el, ejeHoras, X, MARGEN, ANCHO, COLORES) viven aquí porque el reloj de la página de
// Mareas los usa también: una sola copia para las dos páginas.
const ANFITRIONES = ['https://data-api.binance.vision', 'https://api.binance.com'];

export const COLORES = { asia: '#1a2233', europa: '#1f2a3f', pre: '#273350', ny: '#31405f', ext: '#1f2a3f' };
const NS = 'http://www.w3.org/2000/svg';
export const MARGEN = 64, ANCHO = 1728, PASO = (ANCHO - 2 * MARGEN) / 24;
export const X = (pos) => MARGEN + pos * PASO;
// Los decimales siguen al tamaño del precio: EDEN ronda los seis centavos y con dos cifras se leería «0,06».
const numero = (x) => {
  const a = Math.abs(x), d = a >= 1 ? 2 : a >= 0.1 ? 3 : a >= 0.01 ? 4 : 5;
  return x.toFixed(d).replace('.', ',');
};

export function el(nombre, atributos, texto) {
  const e = document.createElementNS(NS, nombre);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  if (texto != null) e.textContent = texto;
  return e;
}

export function ejeHoras(svg, yLinea, yTexto) {
  svg.append(el('line', { x1: MARGEN, y1: yLinea, x2: ANCHO - MARGEN, y2: yLinea, stroke: '#2a3140', 'stroke-width': 1 }));
  for (let h = 0; h <= 24; h++) {
    svg.append(el('line', { x1: X(h), y1: yLinea, x2: X(h), y2: yLinea + (h % 2 === 0 ? 7 : 4), stroke: '#2a3140', 'stroke-width': 1 }));
    if (h % 2 === 0) {
      const etiqueta = h === 0 || h === 24 ? '12 am' : (h < 12 ? h + ' am' : (h === 12 ? '12 pm' : (h - 12) + ' pm'));
      svg.append(el('text', { x: X(h), y: yTexto, 'text-anchor': 'middle', fill: '#9aa0ac', 'font-size': 13 }, etiqueta));
    }
  }
}

async function trae(ruta) {
  for (const h of ANFITRIONES) {
    try { const r = await fetch(h + ruta); if (r.ok) return await r.json(); } catch { /* sigue el siguiente */ }
  }
  return null;
}

// Las velas del símbolo: 96 de 15 minutos (24 horas) y las dos diarias que dan la apertura de hoy y el cierre de ayer.
export async function traeVelas(simbolo) {
  const [k15, k1d] = await Promise.all([
    trae('/api/v3/klines?symbol=' + simbolo + '&interval=15m&limit=96'),
    trae('/api/v3/klines?symbol=' + simbolo + '&interval=1d&limit=2'),
  ]);
  return k15 && k1d && k1d.length >= 2 ? { k15, k1d } : null;
}

// Lectura de la marea de hoy según el modelo: expansión de más de 5 % sin narrativa nueva se devuelve; con
// narrativa nueva en la misma dirección, la expansión sigue. Los números vienen del registro de 63 días.
// `instrumento` es el nombre con que la lectura habla del precio: el del mar (SOXL para el SOX, EDEN para EDEN).
export function lecturaMarea({ apertura, actual, cierreAyer, horas, instrumento = 'SOXL' }) {
  const mov = (actual / apertura - 1) * 100;
  const h = Math.max(1, Math.round(horas));
  const lineas = [];
  const signo = mov >= 0 ? '+' : '−';
  lineas.push('El ' + instrumento + ' abrió hoy en ' + numero(apertura) + ' y está en ' + numero(actual) + ': ' + signo + Math.abs(mov).toFixed(1).replace('.', ',') + ' % en ' + h + (h === 1 ? ' hora.' : ' horas.') + ' La zona de partida, el cierre de ayer, es ' + numero(cierreAyer) + '.');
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

// El mismo estado leído por el barco inverso: lo que para el índice es subida, para el SOXS es bajada.
export function estadoAlReves(estado) {
  if (estado === 'expansión al alza') return 'expansión a la baja';
  if (estado === 'expansión a la baja') return 'expansión al alza';
  return estado;
}

// La marea de un mar: las velas del símbolo, el cierre de ayer que hace de zona de partida y la lectura hecha.
export async function mareaDelMar({ simbolo, ahora = Date.now() }) {
  const velas = await traeVelas(simbolo);
  if (!velas) return null;
  const { k15, k1d } = velas;
  const f = new Date(ahora - 4 * 3600000);
  const inicioHoy = Date.UTC(f.getUTCFullYear(), f.getUTCMonth(), f.getUTCDate(), 4, 0);
  const antes = k15.filter((k) => k[0] < inicioHoy);
  const apertura = +k1d[1][1];
  const cierreAyer = antes.length ? +antes[antes.length - 1][4] : +k1d[0][4];
  const hoy = k15.filter((k) => k[0] >= inicioHoy && k[0] < inicioHoy + 86400000);
  const actual = hoy.length ? +hoy[hoy.length - 1][4] : +k15[k15.length - 1][4];
  return { simbolo, k15, k1d, inicioHoy, apertura, cierreAyer, actual, horas: (ahora - inicioHoy) / 3600000 };
}

// La marea: la curva de hoy sobre una escala de precio, con la de ayer apagada detrás y el cierre de ayer de raya.
export function dibujaMarea(cont, { ciclo, k15, inicioHoy, rotulo = 'La marea' }) {
  cont.textContent = '';
  const ALTO = 420, Y_TOPE = 30, Y_FONDO = 330;
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img', 'aria-label': rotulo + ', hora a hora' });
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

// La marea comparada: la curva de hoy sobre las franjas de sesiones del reloj, con el cierre de ayer de referencia.
export function dibujaComparada(cont, { ciclo, k15, inicioHoy, ahora, cierreAyer, rotulo = 'La marea' }) {
  cont.textContent = '';
  const ALTO = 560, Y_TOPE = 44, Y_FONDO = 470;
  const hoy = k15.map((k) => ({ t: k[0], c: +k[4] })).filter((v) => v.t >= inicioHoy && v.t < inicioHoy + 86400000);
  if (!hoy.length) return null;
  const precios = hoy.map((v) => v.c).concat([cierreAyer]);
  let min = Math.min(...precios), max = Math.max(...precios);
  const margenP = Math.max((max - min) * 0.08, 0.05);
  min -= margenP; max += margenP;
  const Y = (p) => Y_FONDO - ((p - min) / (max - min)) * (Y_FONDO - Y_TOPE);
  const svg = el('svg', { viewBox: '0 0 ' + ANCHO + ' ' + ALTO, role: 'img', 'aria-label': rotulo + ' sobre las franjas del reloj' });
  svg.style.width = '100%';
  for (const b of ciclo.bandas) {
    svg.append(el('rect', { x: X(b.desde), y: Y_TOPE, width: X(b.hasta) - X(b.desde), height: Y_FONDO - Y_TOPE, fill: COLORES[b.id], opacity: 0.55 }));
    if (b.hasta - b.desde >= 1.4) svg.append(el('text', { x: (X(b.desde) + X(b.hasta)) / 2, y: Y_TOPE + 16, 'text-anchor': 'middle', fill: '#9aa0ac', 'font-size': 12 }, b.nombre));
  }
  for (let i = 0; i <= 4; i++) {
    const p = min + ((max - min) * i) / 4, y = Y(p);
    svg.append(el('line', { x1: MARGEN, y1: y, x2: ANCHO - MARGEN, y2: y, stroke: '#2a3140', 'stroke-width': 1 }));
    svg.append(el('text', { x: MARGEN - 6, y: y + 4, 'text-anchor': 'end', fill: '#9aa0ac', 'font-size': 12 }, numero(p)));
  }
  svg.append(el('line', { x1: MARGEN, y1: Y(cierreAyer), x2: ANCHO - MARGEN, y2: Y(cierreAyer), stroke: '#e8eaed', 'stroke-width': 1, 'stroke-dasharray': '2 5', opacity: 0.5 }));
  svg.append(el('text', { x: ANCHO - MARGEN, y: Y(cierreAyer) - 6, 'text-anchor': 'end', fill: '#9aa0ac', 'font-size': 12 }, 'cierre de ayer'));
  const pts = hoy.map((v) => ({ x: X((v.t - inicioHoy) / 3600000), y: Y(v.c) }));
  const trazo = pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' ');
  svg.append(el('path', { d: trazo, fill: 'none', stroke: '#c2a15a', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
  const u = pts[pts.length - 1], ult = hoy[hoy.length - 1];
  svg.append(el('circle', { cx: u.x, cy: u.y, r: 4, fill: '#c2a15a' }));
  svg.append(el('text', { x: u.x, y: u.y - 10, 'text-anchor': 'end', fill: '#c2a15a', 'font-size': 14, 'font-weight': 'bold' }, numero(ult.c)));
  ejeHoras(svg, 500, 522);
  if (ciclo.esHoy) {
    const pos = (ahora - ciclo.inicio) / 3600000;
    if (pos >= 0 && pos <= 24) svg.append(el('line', { x1: X(pos), y1: Y_TOPE, x2: X(pos), y2: Y_FONDO, stroke: '#c2a15a', 'stroke-width': 1.5 }));
  }
  cont.append(svg);
  return { ultima: ult };
}
