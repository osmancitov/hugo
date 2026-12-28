// Tabla de los últimos cruces para las dos probabilidades del bloque (11-dic-2026).
//
// El bloque del Vigía y del Executor muestra, pegado a la PR del momento, dos
// porcentajes: cuántos de los últimos cruces cerraron en ese nivel o más, y
// cuántos llegaron a ese nivel en su mejor momento. Los dos se calculan aquí una
// vez y se publican como tabla; los dos programas solo comparan la PR contra la
// tabla, sin bajar historia.
//
// Desde el 11-dic-2026 la tabla lleva también la duración de cada cruce (dur,
// en minutos): con ella el bloque pone el puesto de lo que lleva la operación en
// curso, con el 1º para la más larga.
//
// La historia es de velas de 1 minuto de Binance (SOXLBUSDT / SOXSBUSDT), la
// única fuente con meses de historial, y la misma que usan la gráfica y el
// Executor desde el 14-dic-2026: HTX solo entrega 2 000 velas, unas 33 h.
// Mismo motor que el método: ventana de 15 h (N = 900) y banda fija al 4 %
// (FIJO = 0,04). Un cruce es un cambio de posición;
// el episodio va del cruce al cruce siguiente. La PR de un episodio es el cambio
// del precio de la ficha que se tiene (SOXL en verde, SOXS en roja) desde el
// cierre de la vela del cruce, menos los 0,4 de fricción de la entrada.
//
// Escribe mercado/fondos/monitor-sox/tabla-cruces.json. Si la variable DATOS
// trae un archivo con las velas ya bajadas ({SOXLBUSDT:{ts:cierre},...}) se usa
// ese en vez de pedirlas, para probar sin gastar consultas.
//
// Desde el 28-dic-2026 escribe también la serie del Registro de las dos fichas del par (SOXL y SOXS) sobre TODA la
// historia del par —las mismas velas alineadas y la misma ventana del conteo del SOX—, y la cuenta del par en
// cuenta-par.json. Antes esa serie se horneaba en registro-tokens sobre 90.000 velas y no se podía leer contra el
// par: 45 y 48 ciclos contra 175. El método de cada ficha es el de precio de `docs/metodo-sox.md` (eje en la raíz
// de máximo × mínimo de la ventana y las rayas al 2 % del precio), el que ya declara `registro` en tokens.mjs.

import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { TOKENS, ORDEN } from '../mercado/fondos/monitor-sox/tokens.mjs';
import { ciclosDePrecio } from '../mercado/fondos/monitor-sox/motor-token.mjs';

const FUENTE = 'https://data-api.binance.vision/api/v3/klines';
const SIMBOLOS = { verde: 'SOXLBUSDT', roja: 'SOXSBUSDT' };
const N = 900, FIJO = 0.04;
const CRUCES = 30;          // los últimos 30 cruces cerrados, los de la tabla de probabilidades
const CRUCES_CURVAS = 101;  // tramos que se publican para las gráficas: cubren la ventana de 100
// El cero del recorrido: el 23-jun-2026 a las 0:00 UTC, decidido por el dueño el 15-dic-2026. Es la
// única renumeración que hubo: de aquí en adelante no se mueve nunca, así que el corte de la descarga
// es fijo (un día antes, para que la ventana del método tenga sus 900 velas al llegar al cero) y no
// una ventana que se desliza con el calendario.
const CERO_RECORRIDO = Date.UTC(2026, 5, 23, 0, 0, 0);
const SALIDA = 'mercado/fondos/monitor-sox/tabla-cruces.json';
const SALIDA_CURVAS = 'mercado/fondos/monitor-sox/curvas-pr.json';
const PASO = 1;             // minutos entre puntos de las curvas de PR (15-dic-2026: al minuto, pedido del dueño)

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function pagina(simbolo, fin) {
  const url = `${FUENTE}?symbol=${simbolo}&interval=1m&limit=1000&endTime=${fin}`;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`la fuente respondió ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i === 3) throw e;
      await dormir(600 * (i + 1));
    }
  }
}

// { minuto: cierre } desde `desdeMs` hasta ahora, de atrás hacia adelante
async function velas(simbolo, desdeMs) {
  const salida = new Map();
  let fin = Date.now();
  for (;;) {
    const d = await pagina(simbolo, fin);
    if (!Array.isArray(d) || !d.length) break;
    for (const v of d) salida.set(Math.floor(v[0] / 1000), +v[4]);
    const primera = d[0][0];
    if (primera <= desdeMs || d.length < 2) break;
    fin = primera - 1;
  }
  return salida;
}

const desde = CERO_RECORRIDO - 86400000;
let verde, roja;
if (process.env.DATOS) {
  const d = JSON.parse(readFileSync(process.env.DATOS, 'utf8'));
  verde = new Map(Object.entries(d[SIMBOLOS.verde]).map(([t, c]) => [+t, c]));
  roja = new Map(Object.entries(d[SIMBOLOS.roja]).map(([t, c]) => [+t, c]));
} else {
  verde = await velas(SIMBOLOS.verde, desde);
  roja = await velas(SIMBOLOS.roja, desde);
}

const minutos = [...verde.keys()].filter((t) => roja.has(t)).sort((a, b) => a - b);
if (minutos.length < N + 60) {
  console.error(`solo ${minutos.length} minutos alineados: no alcanza`);
  process.exit(1);
}
const lr = minutos.map((t) => Math.log(verde.get(t) / roja.get(t)));

// Volatilidad de la razón (19-dic-2026, pedido del dueño): media del valor absoluto del cambio por minuto de la
// razón SOXL/SOXS, en centésimas de por ciento por minuto (0,05 % se escribe 5), sobre las últimas N velas de 1
// minuto, la misma ventana de 15 h del cauce.
// Es el vaivén por minuto, sin importar para dónde. La última vela está abierta cuando corre el programa: no entra.
// La página del monitor hace esta misma cuenta al minuto con las velas que ya tiene.
const cerradasVol = minutos.slice(0, -1);
const razonVol = cerradasVol.slice(-N).map((t) => verde.get(t) / roja.get(t));
let sumaVol = 0;
for (let i = 1; i < razonVol.length; i++) sumaVol += Math.abs(razonVol[i] / razonVol[i - 1] - 1) * 10000;
const volatilidad = razonVol.length > 1 ? Math.round(sumaVol / (razonVol.length - 1)) : null;

// Las dos normas con las que el bloque compara el movimiento de la hora (27-dic-2026, pedido del dueño). Se miden
// en por ciento del eje, la misma unidad de la M del parte, y salen de las velas que ya se bajaron para la tabla:
// no piden una consulta más.
//   clase    la mediana de esa misma hora y ese mismo tipo de día (lunes a viernes contra sábados y domingos) en
//            los últimos DIAS_NORMA días, en hora de Caracas. Dice si esta hora es normal para su clase.
//   conjunto la mediana de todas las horas de esos DIAS_NORMA días, mezcladas. Dice si el mercado está muerto.
const DIAS_NORMA = 14;
// Los rangos horarios de la ventana: una entrada por hora cerrada con 50 de sus 60 minutos.
function rangosHorarios() {
  const horaEnCurso = Math.floor(Date.now() / 1000 / 3600) * 3600;
  const desdeNorma = horaEnCurso - DIAS_NORMA * 86400;
  const salida = [];
  let hora = null, vals = [];
  const cierra = () => {
    if (hora !== null && hora !== horaEnCurso && vals.length >= 50) {
      salida.push({ hora, rango: (Math.max(...vals) / Math.min(...vals) - 1) * 100 });
    }
    vals = [];
  };
  for (const t of minutos) {
    if (t < desdeNorma) continue;
    const h = Math.floor(t / 3600) * 3600;
    if (h !== hora) { cierra(); hora = h; }
    vals.push(verde.get(t) / roja.get(t));
  }
  cierra();
  return salida;
}
const mediana = (v) => {
  const s = v.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
function normasVolatilidad() {
  const rangos = rangosHorarios();
  if (rangos.length < 24) return { clase: null, conjunto: null };   // sin un día largo de horas no hay norma
  const porHora = new Map();      // "hora|tipo" -> rangos de esa clase
  for (const { hora, rango } of rangos) {
    const t = new Date((hora - 4 * 3600) * 1000);   // hora de Caracas (UTC-4)
    const dia = t.getUTCDay();
    const clave = `${t.getUTCHours()}|${dia === 0 || dia === 6 ? 'finde' : 'semana'}`;
    if (!porHora.has(clave)) porHora.set(clave, []);
    porHora.get(clave).push(rango);
  }
  // con menos de dos días de muestra en una clase no hay norma que valga para esa hora
  const fila = (tipo) => Array.from({ length: 24 }, (_, h) => {
    const v = porHora.get(`${h}|${tipo}`);
    return v && v.length >= 2 ? +mediana(v).toFixed(2) : null;
  });
  return {
    clase: {
      unidad: 'por ciento del eje',
      dias: DIAS_NORMA,
      zona: 'America/Caracas',
      horas: { semana: fila('semana'), finde: fila('finde') },
    },
    conjunto: {
      unidad: 'por ciento del eje',
      dias: DIAS_NORMA,
      horas: rangos.length,
      mediana: +mediana(rangos.map((r) => r.rango)).toFixed(2),
    },
  };
}
const NORMAS = normasVolatilidad();

// misma cuenta que decidir() del Worker y que zona_actual del Executor
let pos = 1;
const eps = [];
for (let i = N - 1; i < minutos.length; i++) {
  let mn = Infinity, mx = -Infinity;
  for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
  const c = (mx + mn) / 2;
  const sube = lr[i] >= c + Math.log(1 + FIJO);
  const baja = lr[i] <= c + Math.log(1 - FIJO);
  const antes = pos;
  if (sube) pos = 1; else if (baja) pos = -1;
  if (pos !== antes) {
    const zona = pos === 1 ? 'verde' : 'roja';
    // la anterior termina en el minuto de antes: de ahí sale su duración
    if (eps.length) {
      const e = eps[eps.length - 1];
      e.tfin = minutos[i - 1];
      // lo que dejó el tramo que se cierra, valorado en la vela del cruce: es la convención del recorrido
      // horneado y la del Executor (no la del minuto anterior, que es la que usa fin para la tabla)
      e.resultado = ((antes === 1 ? verde : roja).get(minutos[i]) / e.precio - 1) * 100 - 0.4;
    }
    eps.push({ t: minutos[i], zona, precio: (pos === 1 ? verde : roja).get(minutos[i]), max: null, fin: null, tfin: null });
  }
  if (eps.length) {
    const e = eps[eps.length - 1];
    const precio = (pos === 1 ? verde : roja).get(minutos[i]);
    const pr = (precio / e.precio - 1) * 100 - 0.4;
    if (e.max === null || pr > e.max) e.max = pr;
    e.fin = pr;
  }
}

// La PR de cada ciclo minuto a minuto (14-dic-2026, pedido del dueño): los últimos 30 cruces cerrados y el que
// corre, para dibujarlos como curvas encadenadas en la página. Un punto cada PASO minutos, siempre con el
// primero y el último. La PR es la de siempre: el cambio del precio de la ficha que se tenía desde el cierre de
// la vela del cruce, menos los 0,4 de fricción; por eso la curva arranca en −0,4 y termina en el resultado del
// tramo, el mismo número de la tabla.
const ultimoMinuto = minutos[minutos.length - 1];
const curvaDe = (e) => {  const mapa = e.zona === 'verde' ? verde : roja;
  // la curva de un tramo cerrado termina en la vela del cruce que lo cierra, no en el minuto
  // anterior: así su último punto es el mismo número que la tabla y que el recorrido (15-dic-2026)
  // el tramo que corre se valora hasta el último minuto que hay, igual que uno cerrado hasta su cierre: sin rama
  // (15-dic-2026). Si no cerró, su tfin es el último minuto; el tope deja el mismo último punto de siempre.
  const fin = Math.min((e.tfin == null ? ultimoMinuto : e.tfin) + 60, ultimoMinuto);
  const puntos = [];
  for (let t = e.t; t <= fin; t += 60) {
    const p = mapa.get(t);
    if (p == null) continue;
    puntos.push(+((p / e.precio - 1) * 100 - 0.4).toFixed(2));
  }
  const pr = puntos.filter((_, i) => i % PASO === 0 || i === puntos.length - 1);
  return { t: e.t * 1000, zona: e.zona, p0: e.precio, dur: Math.round((fin - e.t) / 60), abierto: e === eps[eps.length - 1], pr };
};

const cerrados = eps.slice(0, -1);          // el último sigue abierto
const ultimos = cerrados.slice(-CRUCES);
// Recorrido acumulado desde el cero del 23-jun-2026: la misma serie que dibuja Rendimiento semestral, un punto por cruce
// cerrado con lo que dejó la ficha que se tenía, sin componer. Va solo con los cerrados; el punto del tramo en
// curso lo pone la página con el precio del minuto, así que aquí no se guarda.
let acumulado = 0;
const recorrido = [[CERO_RECORRIDO, 0]];
const numeroDeCruce = new Map();
// El resultado de un tramo va en el cruce donde CIERRA, no donde abre
// (14-dic-2026). El tramo que empieza en e.t cierra en el cruce siguiente, y es
// ahí donde el punto se publica: el mismo criterio de la serie horneada del
// monitor. Antes iba un cruce corrido y las dos gráficas de cruces cambiaban de
// número al pasar a leer este archivo.
for (let k = 0; k < cerrados.length; k++) {
  const e = cerrados[k];
  const cierre = eps[k + 1];                 // el cruce donde el tramo cierra
  if (!cierre || cierre.t * 1000 < CERO_RECORRIDO) continue;
  const r = Number.isFinite(e.resultado) ? e.resultado : e.fin;
  if (!Number.isFinite(r)) continue;
  acumulado += r;
  recorrido.push([cierre.t * 1000, +acumulado.toFixed(2)]);
  // el número de ciclo es el índice en el recorrido: el 1 es el primero que cerró después del
  // cero del 23-jun-2026, y de ahí no se mueve nunca más (15-dic-2026)
  numeroDeCruce.set(cierre.t * 1000, recorrido.length - 1);
}
if (ultimos.length < CRUCES) {
  console.error(`solo ${ultimos.length} cruces cerrados: se publican esos`);
}
const iso = (s) => new Date(s * 1000).toISOString();
const r1 = (x) => +x.toFixed(1);
const tabla = {
  generado: new Date().toISOString(),
  fuente: 'binance.vision velas de 1 minuto',
  metodo: { ventana: N, fijo: FIJO, friccion: 0.4 },
 // volatilidad por minuto de la razón en la ventana del cauce, en centésimas de % por minuto (19-dic-2026)
 volatilidad: { ventana: N, unidad: 'centésimas de % por minuto', porMinuto: volatilidad },
 // Las dos normas de la V (27-dic-2026, pedido del dueño): la de su clase y la del conjunto. V = M / norma.
 volatilidadClase: NORMAS.clase,
 volatilidadConjunto: NORMAS.conjunto,
  n: ultimos.length,
  desde: iso(ultimos[0].t),
  hasta: iso(ultimos[ultimos.length - 1].t),
  // dur: minutos que duró el cruce, del minuto del cruce al último minuto con
  // esa posición (los dos contados, como el tiempo en la zona de los bloques).
  // Lo lee el puesto de duración que va pegado al tiempo en la zona.
  cruces: ultimos.map((e) => ({ t: iso(e.t), n: numeroDeCruce.get(e.t * 1000) ?? null, zona: e.zona, max: r1(e.max), fin: r1(e.fin), dur: Math.round((e.tfin - e.t) / 60) + 1 })),
  // el número del ciclo que CORRE al generarse (15-dic-2026, decisión del dueño): el recorrido lleva el cero
  // del 23-jun-2026 más un punto por cruce cerrado, así que los ciclos son uno más que esos puntos cerrados.
  // Antes iba "recorrido menos uno", que son los cerrados, y el número salía uno corto en el Vigía y el Executor.
  ciclo: recorrido.length,
  // El recorrido completo desde el cero del 23-jun-2026, para la gráfica semestral del monitor: [[ms, puntos], ...].
  recorrido,
};
mkdirSync(dirname(SALIDA), { recursive: true });
writeFileSync(SALIDA, JSON.stringify(tabla, null, 1) + '\n');
// Las curvas van en su propio archivo, compacto y sin sangría: son miles de números y la página las pide una
// sola vez, no en cada vuelta.
const curvas = {
  generado: tabla.generado,
  fuente: tabla.fuente,
  paso: PASO,
  friccion: 0.4,
  tramos: eps.slice(-(CRUCES_CURVAS + 1)).map(curvaDe),
};
writeFileSync(SALIDA_CURVAS, JSON.stringify(curvas) + '\n');
// La curva de PR de TODOS los ciclos, al minuto (15-dic-2026, pedido del dueño): una entrada por ciclo con su
// cruce de apertura y su PR desde −0,4, sin encadenar un ciclo con el anterior. Es la serie de la página de
// Ciclos SOX, donde el zoom decide el detalle; va aparte de las 101 del monitor para no cargar esa página.
const SALIDA_TODAS = 'mercado/fondos/monitor-sox/curvas-todas.json';
const todas = eps.filter((e) => e.t * 1000 >= CERO_RECORRIDO).map(curvaDe);
writeFileSync(SALIDA_TODAS, JSON.stringify({ generado: tabla.generado, fuente: tabla.fuente, paso: 1, friccion: 0.4, ciclos: todas }) + '\n');
console.log(`${todas.length} ciclos al minuto -> ${SALIDA_TODAS}`);

// La cuenta del par, para que la página de cada ficha diga con qué se corresponde: cuántos ciclos tiene el
// recorrido entero y cuántos son verdes y cuántos rojos. Es un archivo chiquito; la serie del par ya está arriba.
const SALIDA_CUENTA = 'mercado/fondos/monitor-sox/cuenta-par.json';
writeFileSync(SALIDA_CUENTA, JSON.stringify({
  generado: tabla.generado,
  fuente: tabla.fuente,
  par: `${SIMBOLOS.verde} / ${SIMBOLOS.roja}`,
  metodo: { ventana: N, fijo: FIJO },
  desde: iso(minutos[0]),
  hasta: iso(minutos[minutos.length - 1]),
  total: eps.length,
  verdes: eps.filter((e) => e.zona === 'verde').length,
  rojas: eps.filter((e) => e.zona === 'roja').length,
  abierto: eps.length ? eps[eps.length - 1].zona : null,
}) + '\n');
console.log(`${eps.length} ciclos del par -> ${SALIDA_CUENTA}`);

// La serie del Registro de cada ficha del par, sobre la ventana del par (28-dic-2026). La forma es la misma que
// deja registro-tokens para los tokens sueltos, así que la página la lee sin saber quién la horneó.
const dosDecimales = (v) => +v.toFixed(2);
const SALIDA_FICHA = (clave) => 'mercado/fondos/monitor-sox/registro-' + clave + '.json';
for (const clave of ORDEN) {
  const T = TOKENS[clave];
  if (T.historia !== 'par') continue;
  const mapa = T.simbolos[0] === SIMBOLOS.verde ? verde : roja;
  const banda = T.registro || T.banda;
  const puntos = minutos.map((t) => ({ t: t * 1000, c: mapa.get(t) }));
  const { ciclos } = ciclosDePrecio(puntos, { ventana: T.ventana, pct: banda.valor });
  const serie = ciclos
    .filter((c) => Array.isArray(c.pts) && c.pts.length > 1)
    .map((c) => ({
      t0: c.t0, t1: c.t1 ?? null, dur: c.pts.length, abierto: !!c.abierto,
      pr: c.pts.map((p) => dosDecimales(p[1])),
    }));
  writeFileSync(SALIDA_FICHA(clave), JSON.stringify({
    generado: tabla.generado,
    fuente: tabla.fuente,
    token: clave,
    ventana: T.ventana,
    k: banda.valor,
    banda,
    friccion: 0.4,
    velas: puntos.length,
    ciclos: serie,
  }) + '\n');
  console.log(`${serie.length} ciclos de ${clave} sobre ${puntos.length} velas -> ${SALIDA_FICHA(clave)}`);
}
console.log(`${ultimos.length} cruces, de ${tabla.desde} a ${tabla.hasta} -> ${SALIDA}`);
console.log(`${curvas.tramos.length} curvas de PR -> ${SALIDA_CURVAS}`);
