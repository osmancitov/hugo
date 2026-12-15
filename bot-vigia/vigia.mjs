// Vigía, paso 1 (6-dic-2026): monitoreo y decisión con la Doble franja, un dato por minuto.
// Lee los precios de la moneda verde y la roja, calcula la razón, el eje y el rango 15 h,
// y devuelve verde, roja o dormido. No avisa a nadie ni opera: solo responde.
// Uso: node vigia.mjs   (Node 18 o superior; sin dependencias, sin claves)
// Todo su mundo es esta carpeta: no lee ni toca nada del Observatorio.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const aqui = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(aqui, 'config.json'), 'utf8'));

const N = cfg.ventanaMinutos;              // 15 horas en minutos
const TOTAL = N + cfg.historiaExtraMinutos; // ventana + historia para ver el último cruce
// Constantes del método, en un solo sitio (banda fija desde el 10-dic-2026, pedido del dueño):
//   PISO = 2 × FIJO (8 %): rango 15 h mínimo; por debajo el método se apaga y mantiene la posición.
//   FIJO = 0,04: la banda fija y el único disparo, a ±4 % del eje (8 % de borde a borde),
//   fijada directa por el dueño el 11-dic-2026.
const FIJO = 0.04, PISO = 2 * FIJO;

// Descarga velas de 1 minuto y devuelve { minuto: cierre }.
// Binance devuelve 1 000 velas por petición, así que la ventana larga se pide en tandas seguidas.
async function precios(simbolo) {
  const desde = Date.now() - TOTAL * 60000;
  const salida = new Map();
  let start = desde;
  while (salida.size < TOTAL) {
    const falta = Math.min(1000, TOTAL - salida.size);
    const r = await fetch(`${cfg.fuente}?symbol=${simbolo}&interval=1m&startTime=${start}&limit=${falta}`);
    if (!r.ok) throw new Error(`la fuente respondió ${r.status} para ${simbolo}`);
    const k = await r.json();
    if (!k.length) break;
    for (const v of k) salida.set(v[0], +v[4]);
    if (k.length < falta) break;
    start = k[k.length - 1][0] + 60000;
  }
  return salida;
}

const [verde, roja] = await Promise.all([precios(cfg.simbolos.verde), precios(cfg.simbolos.roja)]);
const minutos = [...verde.keys()].filter((t) => roja.has(t)).sort((a, b) => a - b);
if (minutos.length < N + 8) {
  console.log(JSON.stringify({ estado: 'sin datos', detalle: `solo ${minutos.length} minutos alineados` }));
  process.exit(1);
}

// Doble franja minuto a minuto, igual que el método del monitor.
const lr = minutos.map((t) => Math.log(verde.get(t) / roja.get(t)));
let pos = null, desde = null, ultimo = null;
// El cruce se busca como paso del borde de una vela a la siguiente, no como un estado que se
// arrastra desde verde: si la ventana empieza en mitad de un ciclo rojo, el cruce de vuelta a
// verde no cambiaba nada y el bot se quedaba con el color viejo (15-dic-2026).
const ARRIBA = Math.log(1 + FIJO), ABAJO = Math.log(1 - FIJO);
let cAntes = null;
for (let i = N - 1; i < minutos.length; i++) {
  let mn = Infinity, mx = -Infinity;
  for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
  const c = (mx + mn) / 2, h = (mx - mn) / 2;
  const franja15 = 2 * h;
  const modo = franja15 < PISO ? 'apagado' : 'fija';
  if (modo === 'fija' && cAntes !== null) {
    const deAntes = lr[i - 1] - cAntes, deAhora = lr[i] - c;
    // solo cuenta cuando cambia la ficha: volver a cruzar el mismo borde no es un ciclo nuevo
    const lado = deAntes < ARRIBA && deAhora >= ARRIBA ? 1
      : deAntes > ABAJO && deAhora <= ABAJO ? -1 : null;
    if (lado !== null && lado !== pos) { pos = lado; desde = minutos[i]; ultimo = lado; }
  }
  cAntes = c;
  if (i === minutos.length - 1) {
    const eje = Math.exp(c), razon = Math.exp(lr[i]);
    const estado = franja15 < PISO ? 'dormido' : pos === 1 ? 'verde' : 'roja';
    const salida = {
      estado,
      modo,
      razon: +razon.toFixed(4),
      eje: +eje.toFixed(4),
      franja15: +(franja15 * 100).toFixed(2) + ' %',
      bandaAlta: +(eje * (1 + FIJO)).toFixed(4),
      bandaBaja: +(eje * (1 - FIJO)).toFixed(4),
      ultimoCruce: desde ? { a: new Date(desde).toISOString(), hacia: ultimo === 1 ? 'verde' : 'roja' } : null,
      minutosLeidos: minutos.length,
      ahora: new Date().toISOString(),
    };
    console.log(JSON.stringify(salida, null, 2));
  }
}
