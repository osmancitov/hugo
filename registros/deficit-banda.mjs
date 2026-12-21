// El déficit de la banda (20-dic-2026): la distancia entre el porcentaje de victorias de la ventana de 30 ciclos y
// la referencia de la serie, con la acumulada al lado. El método está escrito entero en el Taller («El déficit de la
// banda», 19-dic-2026). Las dos curvas van en una sola escala, en por ciento de victorias, y la raya marca la
// referencia; la escala es la misma para todos los tokens —de 20 a 60— salvo que los datos de un token no quepan,
// y entonces se ajusta a ellos para que ninguna punta se recorte (20-dic-2026, criterio del dueño: todo token del
// Registro lleva esta gráfica, con la misma lectura).
//
// Lo piden las dos vistas del Registro: la del SOX (curva.mjs deja los cierres en window.__curva y aquí se pintan)
// y la de un token suelto (token.mjs llama a pintaDeficit con sus propios cierres). Aquí solo se cuentan las
// victorias: la serie no se vuelve a bajar ni los ciclos se recalculan.
import { TOKENS, horasDe } from '../mercado/fondos/monitor-sox/tokens.mjs';

const VENTANA = 30;
const PISO = 20;   // la escala de la casa, en por ciento de victorias
const TECHO = 60;  // si los datos de un token no caben, se ajusta a ellos

// Un ciclo es una victoria cuando cierra por encima de cero, ya restada la fricción: la misma cuenta de las cajitas
// de cada registro, para que la gráfica y las cifras no digan cosas distintas.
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
      ventana.push({ ciclo: i + 1, pct: (100 * enVentana) / VENTANA });
      acumulada.push({ ciclo: i + 1, pct: (100 * suma) / (i + 1) });
    }
  }
  return { n, victorias, referencia, ventana, acumulada };
}

// La escala: la de la casa si los datos caben en ella; si no, la que los contiene con un poco de aire, en múltiplos
// de cinco. Así el pico y el valle se ven enteros en cualquier token.
function escalaDe(valores, referencia) {
  const bajo = Math.min(referencia, ...valores);
  const alto = Math.max(referencia, ...valores);
  if (bajo >= PISO && alto <= TECHO) return { piso: PISO, techo: TECHO };
  const aire = Math.max(2, (alto - bajo) * 0.15);
  return { piso: Math.floor((bajo - aire) / 5) * 5, techo: Math.ceil((alto + aire) / 5) * 5 };
}

const porCiento = (v, dec = 1) => v.toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' %';
const entero = (v) => v.toLocaleString('es-VE');

export function pintaDeficit({ lienzo, nota, cierres, token = 'SOX', friccion = null, ventana = null, k = null }) {
  const ctx = lienzo ? lienzo.getContext('2d') : null;
  if (!ctx) return;
  const T = TOKENS[token] || TOKENS.SOX;
  const velas = Number.isFinite(ventana) ? ventana : T.ventana;
  const borde = Number.isFinite(k) ? k : T.k;

  // Sin treinta ciclos no hay ventana que dibujar; se dice, no se deja el hueco.
  if (!Array.isArray(cierres) || cierres.length < VENTANA) {
    if (nota) {
      nota.textContent = 'La ventana de 30 necesita al menos treinta ciclos y ' + T.nombre + ' tiene '
        + (Array.isArray(cierres) ? entero(cierres.length) : '0') + '. La gráfica entra sola cuando llegue al trigésimo.';
    }
    return;
  }

  const { n, victorias, referencia, ventana: serieVentana, acumulada } = cuenta(cierres);
  const { piso, techo } = escalaDe([...serieVentana.map((p) => p.pct), ...acumulada.map((p) => p.pct)], referencia);
  const pasoPct = techo - piso > 30 ? 10 : 5;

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

    // la rejilla y sus números: una sola escala, en por ciento de victorias
    ctx.font = '11px Lora, Georgia, serif';
    for (let v = piso; v <= techo; v += pasoPct) {
      const yy = Y(v);
      ctx.strokeStyle = '#323b52';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ML, yy);
      ctx.lineTo(W - MR, yy);
      ctx.stroke();
      ctx.fillStyle = '#b4bac6';
      ctx.textAlign = 'right';
      ctx.fillText(v + ' %', ML - 7, yy);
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
    if (nota) {
      nota.textContent = entero(n) + ' ciclos y ' + entero(victorias) + ' victorias: la referencia es '
        + porCiento(referencia) + ' de victorias y la raya la marca. La ventana de 30 más alta cierra en el ciclo '
        + alta.ciclo + ' con ' + porCiento(alta.pct) + '; la más baja, en el ' + baja.ciclo + ' con ' + porCiento(baja.pct)
        + '. La acumulada, del ciclo 30 al ' + cierra.ciclo + ', va de ' + porCiento(Math.min(...pctsAcum)) + ' a '
        + porCiento(Math.max(...pctsAcum)) + ' y cierra en ' + porCiento(cierra.pct) + '.'
        + (serieVentana.length < 10
          ? ' La ventana lleva ' + entero(serieVentana.length) + ' ciclos dibujados: se llena sola con los que falten.'
          : '');
    }

    window.__deficit = { token: T.nombre, ciclos: n, victorias, referencia, piso, techo, ventana: serieVentana.length };
  }

  window.addEventListener('resize', dibuja);
  dibuja();
  return dibuja;
}

// El SOX se pinta solo: su curva dejó los cierres en window.__curva y avisa cuando la cola viva mueve el ciclo en
// curso. En la vista de un token suelto no hay nada que pintar aquí: token.mjs llama a pintaDeficit con sus datos.
const lienzoSox = document.getElementById('deficit');
if (lienzoSox && window.__curva && typeof window.__curva.cierres === 'function') {
  const notaSox = document.getElementById('deficit-nota');
  const pinta = () => pintaDeficit({ lienzo: lienzoSox, nota: notaSox, cierres: window.__curva.cierres(), friccion: window.__curva.friccion });
  window.addEventListener('ciclos-cambiados', pinta);
  pinta();
}
