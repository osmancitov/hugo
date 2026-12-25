// Las dos gráficas del Registro (20-dic-2026). «El déficit de la banda» cuenta victorias; «El tamaño de los
// cierres» mide el resultado de cada ciclo. Las dos llevan las mismas tres curvas —la ventana de 7, la de 30 y la
// acumulada—, una sola escala y la raya de la referencia; el método está escrito en el Taller («El déficit de la
// banda», 19-dic-2026). La de 7 se agregó el 25-dic-2026, pedido del dueño: avisa el cruce por debajo de la
// referencia antes de que lo confirme la de 30, y se calcula con los cierres que la página ya tiene en memoria,
// sin bajar un byte más.
//
// Las dos escalas se ajustan siempre a los datos del token (21-dic-2026, criterio del dueño: la de la casa, de 20
// a 60 por ciento de victorias, aplastaba contra el suelo a un token que se mueve entre 20 y 33, con media gráfica
// vacía). No hay escala fija. Cada gráfica lleva un solo eje, sin recortar ninguna punta: la referencia y las dos
// curvas caben con un poco de aire arriba y abajo, y un recorrido mínimo impide que una serie casi plana se amplíe
// hasta parecer un sismograma.
//
// Lo piden las dos vistas del Registro: la del SOX (curva.mjs deja los cierres en window.__curva y aquí se pintan)
// y la de un token suelto (token.mjs llama a pintaDeficit y a pintaTamano con sus propios cierres). Los dos dibujos
// salen de la misma lista de cierres y del mismo dibujante: aquí no se vuelve a bajar la serie ni se recalculan los
// ciclos.
import { TOKENS } from '../mercado/fondos/monitor-sox/tokens.mjs';

const VENTANA = 30;
const VENTANA_CORTA = 7; // la ventana corta: avisa el cruce antes de que lo confirme la de 30 (25-dic-2026)
const AIRE = 0.1;  // el aire de cada lado: un décimo del recorrido de los datos

// El recorrido mínimo de cada gráfica y el aire que nunca baja de ahí, para que una serie casi plana no se estire.
const ESCALA_VICTORIAS = { minimo: 6, aireMinimo: 1, pasos: [1, 2, 5, 10, 20], tope: [0, 100] };
const ESCALA_CIERRES = { minimo: 0.5, aireMinimo: 0.2, pasos: [0.2, 0.5, 1, 2, 5, 10, 20, 50], tope: null };

// Un ciclo es una victoria cuando cierra por encima de cero, ya restada la fricción: la misma cuenta de las cajitas
// de cada registro, para que la gráfica y las cifras no digan cosas distintas.
function cuentaVictorias(cierres) {
  const n = cierres.length;
  const gana = cierres.map((v) => (v > 0 ? 1 : 0));
  const victorias = gana.reduce((s, v) => s + v, 0);
  const referencia = (100 * victorias) / n;
  const ventana = [];
  const acumulada = [];
  const ventana7 = [];
  let enVentana = 0;
  let enCorta = 0;
  let suma = 0;
  for (let i = 0; i < n; i++) {
    enVentana += gana[i];
    if (i >= VENTANA) enVentana -= gana[i - VENTANA];
    enCorta += gana[i];
    if (i >= VENTANA_CORTA) enCorta -= gana[i - VENTANA_CORTA];
    suma += gana[i];
    if (i + 1 >= VENTANA) {
      ventana.push({ ciclo: i + 1, pct: (100 * enVentana) / VENTANA });
      acumulada.push({ ciclo: i + 1, pct: (100 * suma) / (i + 1) });
    }
    if (i + 1 >= VENTANA_CORTA) ventana7.push({ ciclo: i + 1, pct: (100 * enCorta) / VENTANA_CORTA });
  }
  return { n, victorias, referencia, ventana, acumulada, ventana7 };
}

// El tamaño: cada ciclo vale su cierre en por ciento, el mismo número que usan las cajitas. La referencia es el
// promedio de los cierres de la serie; la ventana de 30, el promedio de los últimos treinta; la acumulada, el
// promedio desde el primer ciclo.
function cuentaCierres(cierres) {
  const n = cierres.length;
  const referencia = cierres.reduce((s, v) => s + v, 0) / n;
  const ventana = [];
  const acumulada = [];
  const ventana7 = [];
  let enVentana = 0;
  let enCorta = 0;
  let suma = 0;
  for (let i = 0; i < n; i++) {
    enVentana += cierres[i];
    if (i >= VENTANA) enVentana -= cierres[i - VENTANA];
    enCorta += cierres[i];
    if (i >= VENTANA_CORTA) enCorta -= cierres[i - VENTANA_CORTA];
    suma += cierres[i];
    if (i + 1 >= VENTANA) {
      ventana.push({ ciclo: i + 1, pct: enVentana / VENTANA });
      acumulada.push({ ciclo: i + 1, pct: suma / (i + 1) });
    }
    if (i + 1 >= VENTANA_CORTA) ventana7.push({ ciclo: i + 1, pct: enCorta / VENTANA_CORTA });
  }
  return { n, referencia, ventana, acumulada, ventana7 };
}

// El paso de las rayas: el menor de la lista que deje la rejilla en ocho intervalos o menos.
function pasoDe(ancho, pasos) {
  return pasos.find((p) => ancho / p <= 8 + 1e-9) || pasos[pasos.length - 1];
}

// La escala de una gráfica, siempre la de los datos: el recorrido de la referencia y de las dos curvas, abierto al
// recorrido mínimo si viene más apretado y con su aire a los dos lados. Los bordes no se redondean a un múltiplo
// del paso (eso abría la escala de más): las rayas caen en los múltiplos que quedan dentro, y así el pico y el
// valle se ven enteros sin que la gráfica pierda el cuerpo.
function escalaDeDatos(valores, referencia, { minimo, aireMinimo, pasos, tope }) {
  let bajo = Math.min(referencia, ...valores);
  let alto = Math.max(referencia, ...valores);
  const centro = (bajo + alto) / 2;
  if (alto - bajo < minimo) { bajo = centro - minimo / 2; alto = centro + minimo / 2; }
  const aire = Math.max(aireMinimo, (alto - bajo) * AIRE);
  bajo -= aire;
  alto += aire;
  if (tope) { bajo = Math.max(tope[0], bajo); alto = Math.min(tope[1], alto); }
  return { piso: bajo, techo: alto, paso: pasoDe(alto - bajo, pasos) };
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
  const { n, referencia, ventana: serieVentana, acumulada, ventana7: serieCorta, victorias } = serie;
  const valores = [...serieCorta.map((p) => p.pct), ...serieVentana.map((p) => p.pct), ...acumulada.map((p) => p.pct)];
  const { piso, techo, paso } = escalaDeDatos(valores, referencia, esTamano ? ESCALA_CIERRES : ESCALA_VICTORIAS);
  const decimales = paso < 0.5 ? 2 : paso < 1 ? 1 : 0;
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
      { color: '#c46a5a', texto: 'ventana de 7', trazo: false },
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
    const primera = Math.ceil(piso / paso - 1e-9) * paso;
    const rayas = Math.floor((techo - primera) / paso + 1e-9);
    for (let i = 0; i <= rayas; i++) {
      const v = primera + i * paso;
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
    traza(serieCorta, '#c46a5a');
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
          + ' a ' + conSigno(Math.max(...pctsAcum)) + ' y cierra en ' + conSigno(cierra.pct) + '. La ventana de 7 cierra en '
          + conSigno(serieCorta[serieCorta.length - 1].pct) + '.' + pocas
        : entero(n) + ' ciclos y ' + entero(victorias) + ' victorias: la referencia es '
          + porCiento(referencia) + ' de victorias y la raya la marca. La ventana de 30 más alta cierra en el ciclo '
          + alta.ciclo + ' con ' + porCiento(alta.pct) + '; la más baja, en el ' + baja.ciclo + ' con ' + porCiento(baja.pct)
          + '. La acumulada, del ciclo 30 al ' + cierra.ciclo + ', va de ' + porCiento(Math.min(...pctsAcum)) + ' a '
          + porCiento(Math.max(...pctsAcum)) + ' y cierra en ' + porCiento(cierra.pct) + '. La ventana de 7 cierra en '
          + porCiento(serieCorta[serieCorta.length - 1].pct) + '.' + pocas;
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
