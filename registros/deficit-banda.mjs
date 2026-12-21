// Las dos gráficas del Registro (20-dic-2026). «El déficit de la banda» cuenta victorias; «El tamaño de los
// cierres» mide el resultado de cada ciclo. Las dos llevan las mismas dos curvas —la ventana de 30 y la
// acumulada—, una sola escala y la raya de la referencia; el método está escrito en el Taller («El déficit de la
// banda», 19-dic-2026).
//
// La escala de las victorias es la de la casa —de 20 a 60 por ciento— salvo que los datos de un token no quepan, y
// entonces se ajusta a ellos para que ninguna punta se recorte (20-dic-2026, criterio del dueño: todo token del
// Registro lleva esa gráfica, con la misma lectura). La del tamaño se ajusta siempre a los datos: los cierres van
// de negativos a positivos y cada token tiene los suyos, así que una escala fija no serviría a dos.
//
// Lo piden las dos vistas del Registro: la del SOX (curva.mjs deja los cierres en window.__curva y aquí se pintan)
// y la de un token suelto (token.mjs llama a pintaDeficit y a pintaTamano con sus propios cierres). Los dos dibujos
// salen de la misma lista de cierres y del mismo dibujante: aquí no se vuelve a bajar la serie ni se recalculan los
// ciclos.
import { TOKENS } from '../mercado/fondos/monitor-sox/tokens.mjs';

const VENTANA = 30;
const PISO = 20;   // la escala de la casa, en por ciento de victorias
const TECHO = 60;  // si los datos de un token no caben, se ajusta a ellos

// Un ciclo es una victoria cuando cierra por encima de cero, ya restada la fricción: la misma cuenta de las cajitas
// de cada registro, para que la gráfica y las cifras no digan cosas distintas.
function cuentaVictorias(cierres) {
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
      ventana.push({ ciclo: i + 1, pct: (100 * enVentana) / VENTANA });
      acumulada.push({ ciclo: i + 1, pct: (100 * suma) / (i + 1) });
    }
  }
  return { n, victorias, referencia, ventana, acumulada };
}

// El tamaño: cada ciclo vale su cierre en por ciento, el mismo número que usan las cajitas. La referencia es el
// promedio de los cierres de la serie; la ventana de 30, el promedio de los últimos treinta; la acumulada, el
// promedio desde el primer ciclo.
function cuentaCierres(cierres) {
  const n = cierres.length;
  const referencia = cierres.reduce((s, v) => s + v, 0) / n;
  const ventana = [];
  const acumulada = [];
  let enVentana = 0;
  let suma = 0;
  for (let i = 0; i < n; i++) {
    enVentana += cierres[i];
    if (i >= VENTANA) enVentana -= cierres[i - VENTANA];
    suma += cierres[i];
    if (i + 1 >= VENTANA) {
      ventana.push({ ciclo: i + 1, pct: enVentana / VENTANA });
      acumulada.push({ ciclo: i + 1, pct: suma / (i + 1) });
    }
  }
  return { n, referencia, ventana, acumulada };
}

// La escala de las victorias: la de la casa si los datos caben en ella; si no, la que los contiene con un poco de
// aire, en múltiplos de cinco. Así el pico y el valle se ven enteros en cualquier token.
function escalaDeVictorias(valores, referencia) {
  const bajo = Math.min(referencia, ...valores);
  const alto = Math.max(referencia, ...valores);
  if (bajo >= PISO && alto <= TECHO) return { piso: PISO, techo: TECHO, paso: TECHO - PISO > 30 ? 10 : 5 };
  const aire = Math.max(2, (alto - bajo) * 0.15);
  const piso = Math.floor((bajo - aire) / 5) * 5;
  const techo = Math.ceil((alto + aire) / 5) * 5;
  return { piso, techo, paso: techo - piso > 30 ? 10 : 5 };
}

// La escala del tamaño: siempre la de los datos, con aire arriba y abajo y las rayas en un paso redondo, para que
// ni el pico ni el valle toquen el borde.
function escalaDeCierres(valores, referencia) {
  const bajo = Math.min(referencia, ...valores);
  const alto = Math.max(referencia, ...valores);
  const aire = Math.max(0.5, (alto - bajo) * 0.12);
  const ancho = alto - bajo + 2 * aire;
  const paso = [0.5, 1, 2, 5, 10, 20, 25, 50].find((p) => ancho / p <= 7) || 100;
  return { piso: Math.floor((bajo - aire) / paso) * paso, techo: Math.ceil((alto + aire) / paso) * paso, paso };
}

const porCiento = (v, dec = 1) => v.toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace('-', '\u2212') + ' %';
const conSigno = (v) => (v > 0 ? '+' : '') + porCiento(v);
const entero = (v) => v.toLocaleString('es-VE');

// El lienzo guarda su último dibujo para que la ventana tenga un solo oyente del cambio de tamaño, aunque la
// gráfica se repinte cada minuto con la cola viva.
function alCambiarTamano(lienzo, dibuja) {
  if (!lienzo.__escuchaTamano) {
    lienzo.__escuchaTamano = true;
    window.addEventListener('resize', () => { if (typeof lienzo.__dibuja === 'function') lienzo.__dibuja(); });
  }
  lienzo.__dibuja = dibuja;
}

function pinta({ lienzo, nota, cierres, token = 'SOX', friccion = null, ventana = null, k = null, modo = 'victorias' }) {
  const ctx = lienzo ? lienzo.getContext('2d') : null;
  if (!ctx) return;
  const T = TOKENS[token] || TOKENS.SOX;
  const velas = Number.isFinite(ventana) ? ventana : T.ventana;
  const borde = Number.isFinite(k) ? k : T.k;
  const esTamano = modo === 'tamano';

  // Sin treinta ciclos no hay ventana que dibujar; se dice, no se deja el hueco.
  if (!Array.isArray(cierres) || cierres.length < VENTANA) {
    if (nota) {
      nota.textContent = 'La ventana de 30 necesita al menos treinta ciclos y ' + T.nombre + ' tiene '
        + (Array.isArray(cierres) ? entero(cierres.length) : '0') + '. La gráfica entra sola cuando llegue al trigésimo.';
    }
    return;
  }

  const serie = esTamano ? cuentaCierres(cierres) : cuentaVictorias(cierres);
  const { n, referencia, ventana: serieVentana, acumulada, victorias } = serie;
  const valores = [...serieVentana.map((p) => p.pct), ...acumulada.map((p) => p.pct)];
  const { piso, techo, paso } = esTamano ? escalaDeCierres(valores, referencia) : escalaDeVictorias(valores, referencia);
  const decimales = paso < 1 ? 1 : 0;
  const rotulo = (v) => {
    const s = Math.abs(v).toLocaleString('es-VE', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
    return (v < 0 ? '\u2212' : '') + s + ' %';
  };

  const parametros = 'banda de ' + Math.round(velas / 60) + ' h (' + entero(velas) + ' velas), bordes al '
    + Math.round(borde * 100) + ' % del rango'
    + (Number.isFinite(friccion) ? ' · fricción ' + friccion.toLocaleString('es-VE', { maximumFractionDigits: 2 }) + ' %' : '');

  const ancho = () => lienzo.clientWidth || 1200;
  const alto = () => lienzo.clientHeight || 400;

  // Reparte un texto en las líneas que caben en un ancho, sin partir palabras.
  const envuelve = (texto, anchoMax) => {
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
  };

  function dibuja() {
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
    const ML = angosto ? 42 : 54;
    const MR = angosto ? 12 : 16;
    const disponible = W - ML - MR;

    // el encabezado: el token y los parámetros de su banda (el método los pide en el título), y la leyenda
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

    const leyenda = [
      { color: '#7fb2e5', texto: 'ventana de 30', trazo: false },
      { color: '#e0c07a', texto: 'acumulada', trazo: false },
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
    const Y = (pct) => MT + (1 - (pct - piso) / (techo - piso)) * (H - MT - MB);

    // la rejilla y sus números: una sola escala, en por ciento de victorias o en por ciento del cierre
    ctx.font = '11px Lora, Georgia, serif';
    const rayas = Math.round((techo - piso) / paso);
    for (let i = 0; i <= rayas; i++) {
      const v = piso + i * paso;
      const yy = Y(v);
      const esCero = Math.abs(v) < 1e-9;
      ctx.strokeStyle = esCero ? '#5b6478' : '#323b52';
      ctx.lineWidth = esCero ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(ML, yy);
      ctx.lineTo(W - MR, yy);
      ctx.stroke();
      ctx.fillStyle = '#b4bac6';
      ctx.textAlign = 'right';
      ctx.fillText(rotulo(v), ML - 7, yy);
    }

    // la raya de la referencia, con su tanto por ciento
    const yRef = Y(referencia);
    ctx.strokeStyle = '#8b8f9a';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(ML, yRef);
    ctx.lineTo(W - MR, yRef);
    ctx.stroke();
    ctx.setLineDash([]);

    // el eje de abajo: los ciclos, desde el 30, que es donde arrancan las dos curvas
    ctx.textAlign = 'center';
    const pasoCiclos = angosto ? 40 : n - VENTANA > 120 ? 20 : n - VENTANA > 60 ? 10 : n - VENTANA > 20 ? 5 : 1;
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

    // las dos curvas, con la misma escala
    ctx.save();
    ctx.beginPath();
    ctx.rect(ML, MT, disponible, H - MT - MB);
    ctx.clip();
    const traza = (serie, color) => {
      ctx.beginPath();
      for (let i = 0; i < serie.length; i++) {
        const x = X(serie[i].ciclo);
        const yy = Y(serie[i].pct);
        if (i === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
      const fin = serie[serie.length - 1];
      ctx.beginPath();
      ctx.arc(X(fin.ciclo), Y(fin.pct), 3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    };
    traza(serieVentana, '#7fb2e5');
    traza(acumulada, '#e0c07a');
    ctx.restore();

    // la nota con las cifras del método: la ventana que más sube, la que más baja y el recorrido de la acumulada
    const alta = serieVentana.reduce((a, b) => (b.pct > a.pct ? b : a));
    const baja = serieVentana.reduce((a, b) => (b.pct < a.pct ? b : a));
    const pctsAcum = acumulada.map((p) => p.pct);
    const cierra = acumulada[acumulada.length - 1];
    const pocas = serieVentana.length < 10
      ? ' La ventana lleva ' + entero(serieVentana.length) + ' ciclos dibujados: se llena sola con los que falten.'
      : '';
    if (nota) {
      nota.textContent = esTamano
        ? entero(n) + ' ciclos: la referencia es el promedio de los cierres, ' + conSigno(referencia)
          + ', y la raya la marca. La ventana de 30 más alta cierra en el ciclo ' + alta.ciclo + ' con '
          + conSigno(alta.pct) + '; la más baja, en el ' + baja.ciclo + ' con ' + conSigno(baja.pct)
          + '. La acumulada, del ciclo 30 al ' + cierra.ciclo + ', va de ' + conSigno(Math.min(...pctsAcum))
          + ' a ' + conSigno(Math.max(...pctsAcum)) + ' y cierra en ' + conSigno(cierra.pct) + '.' + pocas
        : entero(n) + ' ciclos y ' + entero(victorias) + ' victorias: la referencia es '
          + porCiento(referencia) + ' de victorias y la raya la marca. La ventana de 30 más alta cierra en el ciclo '
          + alta.ciclo + ' con ' + porCiento(alta.pct) + '; la más baja, en el ' + baja.ciclo + ' con ' + porCiento(baja.pct)
          + '. La acumulada, del ciclo 30 al ' + cierra.ciclo + ', va de ' + porCiento(Math.min(...pctsAcum)) + ' a '
          + porCiento(Math.max(...pctsAcum)) + ' y cierra en ' + porCiento(cierra.pct) + '.' + pocas;
    }

    if (esTamano) {
      window.__tamano = { token: T.nombre, ciclos: n, referencia, piso, techo, ventana: serieVentana.length };
    } else {
      window.__deficit = { token: T.nombre, ciclos: n, victorias, referencia, piso, techo, ventana: serieVentana.length };
    }
  }

  alCambiarTamano(lienzo, dibuja);
  dibuja();
  return dibuja;
}

// El déficit de la banda: las dos curvas en por ciento de victorias.
export function pintaDeficit(opciones) {
  return pinta({ ...opciones, modo: 'victorias' });
}

// El tamaño de los cierres: las mismas dos curvas, en por ciento del cierre de cada ciclo.
export function pintaTamano(opciones) {
  return pinta({ ...opciones, modo: 'tamano' });
}

// El SOX se pinta solo: su curva dejó los cierres en window.__curva y avisa cuando la cola viva mueve el ciclo en
// curso. Las dos gráficas salen de esa misma lista. En la vista de un token suelto no hay nada que pintar aquí:
// token.mjs llama a pintaDeficit y a pintaTamano con sus datos.
const lienzoSox = document.getElementById('deficit');
if (lienzoSox && window.__curva && typeof window.__curva.cierres === 'function') {
  const notaSox = document.getElementById('deficit-nota');
  const lienzoTamano = document.getElementById('tamano');
  const notaTamano = document.getElementById('tamano-nota');
  const pintaTodas = () => {
    const cierres = window.__curva.cierres();
    pintaDeficit({ lienzo: lienzoSox, nota: notaSox, cierres, friccion: window.__curva.friccion });
    if (lienzoTamano) pintaTamano({ lienzo: lienzoTamano, nota: notaTamano, cierres, friccion: window.__curva.friccion });
  };
  window.addEventListener('ciclos-cambiados', pintaTodas);
  pintaTodas();
}
