// El déficit de la banda (20-dic-2026): la distancia entre el porcentaje de victorias de la ventana de 30 ciclos y
// la referencia de la serie, en puntos, con la acumulada al lado en su propio eje. El método está escrito entero en
// el Taller («El déficit de la banda», 19-dic-2026). Los ciclos y sus cierres son los mismos que dibuja la curva de
// arriba: curva.mjs los deja en window.__curva, así que aquí solo se cuentan las victorias, sin volver a bajar la
// serie ni recalcular los ciclos. Cuando la cola viva mueve el ciclo en curso, la gráfica se rehace con él.
import { TOKENS, horasDe } from '../mercado/fondos/monitor-sox/tokens.mjs';

const VENTANA = 30;
const lienzo = document.getElementById('deficit');
const nota = document.getElementById('deficit-nota');
const ctx = lienzo ? lienzo.getContext('2d') : null;
const fuente = window.__curva;
const cierresDe = () => (fuente && typeof fuente.cierres === 'function' ? fuente.cierres() : null);

// Un ciclo es una victoria cuando cierra por encima de cero, ya restada la fricción: la misma cuenta de las cajitas
// de arriba, para que la gráfica y las cifras no digan cosas distintas.
function cuenta(cierres) {
  const n = cierres.length;
  const gana = cierres.map((v) => (v > 0 ? 1 : 0));
  const victorias = gana.reduce((s, v) => s + v, 0);
  const referencia = (100 * victorias) / n;
  const ventana = [];
  const acumulada = [];
  let enVentana = 0;
  let suma = 0;
  for (let i = 0; i < n; i++) {
    enVentana += gana[i];
    if (i >= VENTANA) enVentana -= gana[i - VENTANA];
    suma += gana[i];
    if (i + 1 >= VENTANA) {
      ventana.push({ ciclo: i + 1, puntos: (100 * enVentana) / VENTANA - referencia });
      acumulada.push({ ciclo: i + 1, pct: (100 * suma) / (i + 1) });
    }
  }
  return { n, victorias, referencia, ventana, acumulada };
}

const signo = (v, dec = 1) => {
  const t = Math.abs(v).toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return (v > 0 ? '+' : v < 0 ? '\u2212' : '') + t;
};
const porCiento = (v, dec = 1) => v.toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' %';

// Reparte un texto en las líneas que caben en un ancho, sin partir palabras.
function envuelve(texto, anchoMax) {
  const palabras = texto.split(' ');
  const lineas = [];
  let actual = '';
  for (const p of palabras) {
    const prueba = actual ? actual + ' ' + p : p;
    if (actual && ctx.measureText(prueba).width > anchoMax) {
      lineas.push(actual);
      actual = p;
    } else {
      actual = prueba;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

const ancho = () => lienzo.clientWidth || 1200;
const alto = () => lienzo.clientHeight || 400;

function dibuja() {
  const cierres = cierresDe();
  if (!ctx || !cierres || cierres.length <= VENTANA) {
    if (nota) nota.textContent = 'No se pudo leer la serie de los ciclos. Recarga en un momento y vuelve a intentarlo.';
    return;
  }
  const { n, victorias, referencia, ventana, acumulada } = cuenta(cierres);

  // El eje de la izquierda es la ventana, en puntos; el de la derecha, la acumulada, en por ciento de victorias. Los
  // dos se recortan a lo que ocupan sus curvas y se centran en la referencia: así la raya de la referencia es una
  // sola y las dos curvas se leen contra ella.
  const topePuntos = Math.max(1, ...ventana.map((p) => Math.abs(p.puntos)));
  const topePct = Math.max(0.5, ...acumulada.map((p) => Math.abs(p.pct - referencia)));
  const L = topePuntos * 1.12;
  const Rp = topePct * 1.12;
  const pasoPuntos = [0.5, 1, 2, 5, 10, 20, 25, 50, 100].find((p) => (2 * L) / p <= 5) || 500;
  const pasoPct = [1, 2, 5, 10, 25, 50].find((p) => (2 * Rp) / p <= 8) || 500;

  const T = TOKENS.SOX;
  const friccion = Number.isFinite(fuente.friccion) ? fuente.friccion : null;
  const parametros = 'banda de ' + horasDe(T) + ' h (' + T.ventana + ' velas), bordes al ' + Math.round(T.k * 100)
    + ' % del rango' + (friccion === null ? '' : ' · fricción ' + friccion.toLocaleString('es-VE', { maximumFractionDigits: 2 }) + ' %');

  const W = ancho();
  const H = alto();
  const dpr = window.devicePixelRatio || 1;
  if (lienzo.width !== Math.round(W * dpr) || lienzo.height !== Math.round(H * dpr)) {
    lienzo.width = Math.round(W * dpr);
    lienzo.height = Math.round(H * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const angosto = W < 660;
  const ML = angosto ? 38 : 52;
  const MR = angosto ? 44 : 54;
  const disponible = W - ML - MR;

  // el encabezado: el token y los parámetros de su banda (el método los pide en el título), y la leyenda de las dos
  // curvas con su eje. En el teléfono se reparte en las líneas que hagan falta.
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = '600 14px Cinzel, Georgia, serif';
  const anchoToken = ctx.measureText(T.nombre).width;
  ctx.font = '12px Lora, Georgia, serif';
  let y = 16;
  const cabenJuntos = ML + anchoToken + 10 + ctx.measureText(parametros).width <= W - MR;
  ctx.font = '600 14px Cinzel, Georgia, serif';
  ctx.fillStyle = '#f0e2bd';
  ctx.fillText(T.nombre, ML, y);
  ctx.font = '12px Lora, Georgia, serif';
  ctx.fillStyle = '#9aa0ac';
  if (cabenJuntos) {
    ctx.fillText(parametros, ML + anchoToken + 10, y + 1);
    y += 19;
  } else {
    y += 16;
    for (const linea of envuelve(parametros, disponible)) {
      ctx.fillText(linea, ML, y);
      y += 15;
    }
  }

  // la leyenda, en las filas que quepan
  const leyenda = [
    { color: '#7fb2e5', texto: 'ventana de 30 (puntos, eje izquierdo)', trazo: false },
    { color: '#e0c07a', texto: 'acumulada (%, eje derecho)', trazo: false },
    { color: '#8b8f9a', texto: 'referencia ' + porCiento(referencia), trazo: true },
  ];
  ctx.font = '11px Lora, Georgia, serif';
  let xl = ML;
  y += 4;
  for (const l of leyenda) {
    const anchoTexto = ctx.measureText(l.texto).width;
    if (xl > ML && xl + 24 + anchoTexto > W - MR) {
      xl = ML;
      y += 16;
    }
    ctx.strokeStyle = l.color;
    ctx.lineWidth = 2;
    if (l.trazo) ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(xl, y);
    ctx.lineTo(xl + 18, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#9aa0ac';
    ctx.fillText(l.texto, xl + 24, y);
    xl += 24 + anchoTexto + 18;
  }
  const MT = y + 20;
  const MB = 30;

  const X = (ciclo) => ML + ((ciclo - VENTANA) / Math.max(1, n - VENTANA)) * disponible;
  const Yp = (puntos) => MT + (1 - (puntos + L) / (2 * L)) * (H - MT - MB);
  const Yc = (pct) => MT + (1 - (pct - referencia + Rp) / (2 * Rp)) * (H - MT - MB);

  // la rejilla sale del eje de la izquierda, en puntos; el de la derecha pone sus marcas y sus números al borde
  ctx.font = '11px Lora, Georgia, serif';
  for (let v = Math.ceil(-L / pasoPuntos) * pasoPuntos; v <= L; v += pasoPuntos) {
    if (Math.abs(v) < 1e-9) continue;
    const yy = Yp(v);
    ctx.strokeStyle = '#323b52';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ML, yy);
    ctx.lineTo(W - MR, yy);
    ctx.stroke();
    ctx.fillStyle = '#b4bac6';
    ctx.textAlign = 'right';
    ctx.fillText(signo(v, pasoPuntos < 1 ? 1 : 0), ML - 7, yy);
  }

  // la raya de la referencia: el cero del eje de la izquierda y el tanto por ciento de la serie en el de la derecha
  const yRef = Yp(0);
  ctx.strokeStyle = '#8b8f9a';
  ctx.lineWidth = 1.3;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(ML, yRef);
  ctx.lineTo(W - MR, yRef);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#b4bac6';
  ctx.textAlign = 'right';
  ctx.fillText('0', ML - 7, yRef);

  // el eje de la derecha: el porcentaje de victorias de la acumulada, con sus marcas
  for (let v = Math.ceil((referencia - Rp) / pasoPct) * pasoPct; v <= referencia + Rp; v += pasoPct) {
    const yy = Yc(v);
    ctx.strokeStyle = '#4a5470';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W - MR, yy);
    ctx.lineTo(W - MR + 4, yy);
    ctx.stroke();
    ctx.fillStyle = '#b4bac6';
    ctx.textAlign = 'left';
    ctx.fillText(v.toLocaleString('es-VE', { maximumFractionDigits: pasoPct < 1 ? 1 : 0 }) + ' %', W - MR + 8, yy);
  }

  // el eje de abajo: los ciclos, desde el 30, que es donde arrancan las dos curvas
  ctx.textAlign = 'center';
  const pasoCiclos = angosto ? 40 : n - VENTANA > 120 ? 20 : n - VENTANA > 60 ? 10 : 5;
  let ultimoTick = null;
  for (let c = VENTANA; c <= n; c += pasoCiclos) {
    const x = X(c);
    ultimoTick = c;
    ctx.strokeStyle = '#2a3140';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, MT);
    ctx.lineTo(x, H - MB);
    ctx.stroke();
    ctx.fillStyle = '#9aa0ac';
    ctx.fillText(String(c), x, H - MB + 14);
  }
  // el último ciclo, solo si no pisa la marca anterior
  if ((n - VENTANA) % pasoCiclos && (ultimoTick === null || X(n) - X(ultimoTick) > 40)) {
    ctx.fillStyle = '#9aa0ac';
    ctx.textAlign = 'right';
    ctx.fillText(String(n), W - MR, H - MB + 14);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9aa0ac';
  ctx.fillText('ciclos', W - MR, H - MB + 27);

  // las dos curvas
  ctx.save();
  ctx.beginPath();
  ctx.rect(ML, MT, disponible, H - MT - MB);
  ctx.clip();
  const traza = (serie, Y, color) => {
    ctx.beginPath();
    for (let i = 0; i < serie.length; i++) {
      const x = X(serie[i].ciclo);
      const yy = Y(serie[i].puntos !== undefined ? serie[i].puntos : serie[i].pct);
      if (i === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    const fin = serie[serie.length - 1];
    ctx.beginPath();
    ctx.arc(X(fin.ciclo), Y(fin.puntos !== undefined ? fin.puntos : fin.pct), 3, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  traza(ventana, Yp, '#7fb2e5');
  traza(acumulada, Yc, '#e0c07a');
  ctx.restore();

  // la nota con las cifras del método: la ventana que más sube, la que más baja y el recorrido de la acumulada
  const alta = ventana.reduce((a, b) => (b.puntos > a.puntos ? b : a));
  const baja = ventana.reduce((a, b) => (b.puntos < a.puntos ? b : a));
  const pcts = acumulada.map((p) => p.pct);
  const cierra = acumulada[acumulada.length - 1];
  if (nota) {
    nota.textContent = n.toLocaleString('es-VE') + ' ciclos y ' + victorias.toLocaleString('es-VE')
      + ' victorias: la referencia es ' + porCiento(referencia) + ', el cero de la izquierda y la raya. '
      + 'La ventana de 30 más alta cierra en el ciclo ' + alta.ciclo + ' con ' + signo(alta.puntos) + ' puntos; la más baja, en el '
      + baja.ciclo + ' con ' + signo(baja.puntos) + '. La acumulada, del ciclo 30 al ' + cierra.ciclo + ', va de '
      + porCiento(Math.min(...pcts)) + ' a ' + porCiento(Math.max(...pcts)) + ' y cierra en ' + porCiento(cierra.pct) + '.';
  }

  window.__deficit = { ciclos: n, victorias, referencia, ventana: ventana.length };
}

if (ctx) {
  window.addEventListener('resize', dibuja);
  window.addEventListener('ciclos-cambiados', dibuja);
  dibuja();
}
