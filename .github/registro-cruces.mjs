// Registro único de cruces (16-dic-2026, pedido del dueño). Uno solo, y sale de Binance, que es donde
// opera el Executor: la página, el aviso del Vigía y el Executor leen lo mismo.
//
// Vive en el repositorio porque es el único sitio siempre encendido que alcanza Binance: desde
// Cloudflare, data-api.binance.vision responde 403 y api.binance.com 451 (medido el 14-dic-2026), y
// por eso el Vigía de la nube leía HTX y marcaba el mismo cruce una vela después que la tabla. De ahí
// salía el ciclo falso de un minuto que el dueño vio en la gráfica de ciclos.
//
// Lo escribe el trabajo "Registro de cruces" cada cinco minutos, con la misma regla del método
// (docs/metodo-sox.md): ventana de 900 velas cerradas de un minuto, eje = raíz de máximo × mínimo de
// la razón SOXL/SOXS, y un cruce cuando la razón pasa el borde de la banda fija del ±4 % del eje.
// Solo se guarda cuando cambia: entre cruces el archivo no se toca y no hay nada que publicar.
import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alternarCruces } from '../mercado/fondos/monitor-sox/cruces-logicos.mjs';

const FUENTE = 'https://data-api.binance.vision/api/v3/klines';
const SIMBOLOS = { verde: 'SOXLBUSDT', roja: 'SOXSBUSDT' };
const N = 900;          // 15 horas de velas de un minuto
const FIJO = 0.04;      // la banda fija del método
const VELAS = 3000;     // 50 horas: alcanza para ver el cruce que abrió el ciclo y el anterior
const MAX_CRUCES = 300;

const RUTA_REGISTRO = 'mercado/fondos/monitor-sox/cruces.json';
const RUTA_TABLA = 'mercado/fondos/monitor-sox/tabla-cruces.json';

async function velas(simbolo, n) {
  const salida = [];
  let fin = null;
  while (salida.length < n) {
    const falta = Math.min(1000, n - salida.length);
    const url = `${FUENTE}?symbol=${simbolo}&interval=1m&limit=${falta}` + (fin ? `&endTime=${fin}` : '');
    const r = await fetch(url);
    if (!r.ok) throw new Error(`la fuente respondió ${r.status} para ${simbolo}`);
    const j = await r.json();
    if (!Array.isArray(j) || !j.length) throw new Error(`la fuente no dio velas para ${simbolo}`);
    salida.unshift(...j);
    if (j.length < falta) break;
    fin = j[0][0] - 1;
  }
  return salida;
}

// Un cruce por cada paso del borde de la banda, de una vela cerrada a la siguiente, con la ficha a la
// que se pasa. Los dos bordes no pueden cruzarse dos veces seguidas al mismo lado sin pasar por el
// otro: si eso aparece, es la misma vuelta y no cuenta como ciclo nuevo.
export function crucesDeLaSerie(minutos) {
  const lr = minutos.map((m) => Math.log(m.l / m.s));
  const fuera = [];
  for (let i = N - 1; i < minutos.length; i++) {
    let mn = Infinity, mx = -Infinity;
    for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
    const eje = Math.exp((mx + mn) / 2), r = Math.exp(lr[i]);
    const desvio = Math.log(r / eje);
    fuera.push({ t: minutos[i].t, desvio });
  }
  const arriba = Math.log(1 + FIJO), abajo = Math.log(1 - FIJO);
  const crudos = [];
  for (let k = 1; k < fuera.length; k++) {
    const previo = fuera[k - 1], actual = fuera[k];
    if (previo.desvio < arriba && actual.desvio >= arriba) crudos.push({ vela: actual.t, a: 'verde' });
    else if (previo.desvio > abajo && actual.desvio <= abajo) crudos.push({ vela: actual.t, a: 'roja' });
  }
  return alternarCruces(crudos);
}

// La tabla reconstruye de manera continua desde junio. Corrige los cortes viejos que se
// colaron al juntar ventanas, y su ficha en curso ancla todos los cortes posteriores.
export function conciliarRegistro(previos, nuevos, tabla) {
  const porVela = new Map();
  for (const c of [...(previos || []), ...(nuevos || [])]) {
    if (c && Number.isFinite(+c.vela) && (c.a === 'verde' || c.a === 'roja')) porVela.set(+c.vela, {vela:+c.vela,a:c.a});
  }
  const candidatos = [...porVela.values()];
  const desde = tabla?.recorrido?.at(-1)?.[0];
  const archivo = (tabla?.cruces || []).map(c => ({vela:Date.parse(c.t),a:c.zona}))
    .filter(c => Number.isFinite(c.vela) && (c.a === 'verde' || c.a === 'roja')).sort((a,b) => a.vela-b.vela);
  const cerrado = archivo.at(-1);
  if (!Number.isFinite(desde) || !cerrado || cerrado.vela >= desde) return alternarCruces(candidatos);
  const ancla = {vela:desde, a:cerrado.a === 'verde' ? 'roja' : 'verde'};
  const inicio = candidatos.length ? Math.min(...candidatos.map(c => c.vela)) : desde;
  const prefijo = alternarCruces(candidatos.filter(c => c.vela < archivo[0].vela));
  if (prefijo.at(-1)?.a === archivo[0].a) prefijo.pop(); // el archivo tiene la apertura verificada
  const canon = alternarCruces([...archivo, ancla]).filter(c => c.vela >= inicio || c.vela === desde);
  const cola = alternarCruces(candidatos.filter(c => c.vela > desde), ancla.a);
  return [...prefijo, ...canon, ...cola];
}

function leer(ruta, porDefecto) {
  try { return JSON.parse(fs.readFileSync(ruta, 'utf8')); } catch { return porDefecto; }
}

async function principal() {
  const [l, s] = await Promise.all([velas(SIMBOLOS.verde, VELAS), velas(SIMBOLOS.roja, VELAS)]);
  const porT = new Map(l.map((v) => [v[0], +v[4]]));
  const minutos = [];
  for (const v of s) if (porT.has(v[0])) minutos.push({ t: v[0], l: porT.get(v[0]), s: +v[4] });
  minutos.sort((a, b) => a.t - b.t);
  // la vela del minuto en curso no entra
  const cerradas = minutos.filter((m) => m.t + 60000 <= Date.now());
  if (cerradas.length < N + 8) throw new Error(`solo ${cerradas.length} velas alineadas`);

  const previo = leer(RUTA_REGISTRO, { cruces: [] });
  const tabla = leer(RUTA_TABLA, null);
  const cruces = conciliarRegistro(previo.cruces, crucesDeLaSerie(cerradas), tabla).slice(-MAX_CRUCES);
  // Cuenta solo cambios de ficha posteriores a la última apertura confirmada por la tabla.
  const recorrido = tabla && Array.isArray(tabla.recorrido) ? tabla.recorrido : [];
  const base = Number.isFinite(tabla && tabla.ciclo) ? tabla.ciclo : null;
  const desde = recorrido.length ? recorrido[recorrido.length - 1][0] : null;
  const despues = desde === null ? 0 : cruces.filter((c) => c.vela > desde).length;
  const ciclo = base === null ? null : base + despues;

  const salida = {
    generado: new Date().toISOString(),
    fuente: 'data-api.binance.vision velas de 1 minuto',
    metodo: '900/4',
    ciclo,
    cruces,
  };
  const texto = JSON.stringify(salida, null, 1) + '\n';
  const antes = fs.existsSync(RUTA_REGISTRO) ? fs.readFileSync(RUTA_REGISTRO, 'utf8') : null;
  const sinSello = (t) => t && JSON.stringify({ ...JSON.parse(t), generado: null });
  if (antes && JSON.stringify(sinSello(antes)) === JSON.stringify(sinSello(texto))) {
    console.log('El registro no cambió.');
    return;
  }
  fs.writeFileSync(RUTA_REGISTRO, texto);
  console.log(`Registro escrito: ${cruces.length} cruces, ciclo ${ciclo}, último ${new Date(cruces[cruces.length - 1].vela).toISOString()}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((e) => { console.error(e); process.exit(1); });
}
