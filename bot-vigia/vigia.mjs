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
//   PISO = 0,03: rango 15 h mínimo; por debajo el método se apaga y mantiene la posición.
//   FIJO = 0,04: la banda fija y el único disparo, a ±4 % del eje (8 % de borde a borde),
//   fijada directa por el dueño el 11-dic-2026. Antes salía de K x TOPE/2 = 0,033333
//   (±3,333 %); K = 5/3 y TOPE = 0,04 quedan como el registro de esa cuenta.
const K = 5 / 3, PISO = 0.03, TOPE = 0.04, FIJO = 0.04;

// Descarga velas de 1 minuto y devuelve { minuto: cierre }.
async function precios(simbolo) {
  const desde = Date.now() - TOTAL * 60000;
  const url = `${cfg.fuente}?symbol=${simbolo}&interval=1m&startTime=${desde}&limit=1000`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`la fuente respondió ${r.status} para ${simbolo}`);
  const k = await r.json();
  return new Map(k.map((v) => [v[0], +v[4]]));
}

const [verde, roja] = await Promise.all([precios(cfg.simbolos.verde), precios(cfg.simbolos.roja)]);
const minutos = [...verde.keys()].filter((t) => roja.has(t)).sort((a, b) => a - b);
if (minutos.length < N + 8) {
  console.log(JSON.stringify({ estado: 'sin datos', detalle: `solo ${minutos.length} minutos alineados` }));
  process.exit(1);
}

// Doble franja minuto a minuto, igual que el método del monitor.
const lr = minutos.map((t) => Math.log(verde.get(t) / roja.get(t)));
let pos = 1, desde = null, ultimo = null;
for (let i = N - 1; i < minutos.length; i++) {
  let mn = Infinity, mx = -Infinity;
  for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
  const c = (mx + mn) / 2, h = (mx - mn) / 2;
  const franja15 = 2 * h;
  const modo = franja15 < PISO ? 'apagado' : 'fija';
  const sube = modo === 'fija' && lr[i] >= c + Math.log(1 + FIJO);
  const baja = modo === 'fija' && lr[i] <= c + Math.log(1 - FIJO);
  const antes = pos;
  if (sube) pos = 1; else if (baja) pos = -1;
  if (pos !== antes) { desde = minutos[i]; ultimo = pos; }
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
