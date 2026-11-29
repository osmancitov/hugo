// node --test pruebas/barra-movil.mjs. Guardia de la barra móvil 24 h de los stocks
// (decisión del usuario, 20-nov-2026): dos tandas equilibradas estables, ventana móvil de
// Binance (no el día cerrado del iceberg), plano cuenta como sube (la regla del iceberg:
// «solo es pérdida o no»), instantánea desechable que se pisa atómica, un dato por línea,
// y el bloque del visor solo en el iceberg de stocks y ausente si el archivo falta.
import { catalogoDeCarpetas } from './_catalogo.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  universoBarra, particionar, consultarTanda, calcularBarra, calcularMovimiento,
  cierreVelaDiaAnterior, calcularDia,
  formatearBarra, leerBarra, generarBarra,
  simboloStock, RUTA_BARRA,
} from '../app/modulos/barra-movil.mjs';

const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const ticker = (symbol, openPrice, lastPrice, openTime, closeTime) => ({ symbol, openPrice: String(openPrice), lastPrice: String(lastPrice), openTime, closeTime });

test('particionar reparte en dos tandas equilibradas y estables: la primera se lleva el sobrante', () => {
  const u113 = Array.from({ length: 113 }, (_, i) => `S${String(i).padStart(3, '0')}`);
  const [a, b] = particionar(u113);
  assert.equal(a.length, 57);
  assert.equal(b.length, 56);
  assert.deepEqual([...a, ...b], u113); // sin perder ni repetir, en orden
  assert.deepEqual(particionar(u113)[0], a); // estable: mismo universo, misma partición
  assert.deepEqual(particionar([]), [[], []]);
  const [c, d] = particionar(['A', 'B']);
  assert.deepEqual(c, ['A']);
  assert.deepEqual(d, ['B']);
});

test('simboloStock aplica la regla del registro: CODIGO + B + USDT', () => {
  assert.equal(simboloStock('AAPL'), 'AAPLBUSDT');
});

test('universoBarra lista solo carpetas de stocks, ordenadas', () => {
  const dir = tmp('hugo-barra-u-');
  try {
    const velas = path.join(dir, 'velas-24h');
    const stock = path.join(velas, 'stock');
    fs.mkdirSync(path.join(stock, 'ZZZ'), { recursive: true });
    fs.mkdirSync(path.join(stock, 'AAA'), { recursive: true });
    fs.writeFileSync(path.join(stock, 'SUELTO'), '{}'); // un archivo no es un activo
    fs.mkdirSync(path.join(velas, 'cripto', 'BTC'), { recursive: true }); // otra clase no entra
    catalogoDeCarpetas(dir);
    assert.deepEqual(universoBarra(velas), ['AAA', 'ZZZ']);
    assert.throws(() => universoBarra(path.join(dir, 'no-existe', 'velas-24h')), /catálogo de stock ausente/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('consultarTanda pide la lista codificada al host dado y rechaza tandas de más de 100', async () => {
  let url = null;
  const fetchFalso = async (u) => { url = u; return { ok: true, text: async () => '[]' }; };
  await consultarTanda(['AAPL', 'MSFT'], { fetchImpl: fetchFalso, host: 'https://data-api.binance.vision' });
  assert.equal(url, 'https://data-api.binance.vision/api/v3/ticker?symbols=' + encodeURIComponent('["AAPLBUSDT","MSFTBUSDT"]') + '&windowSize=1d');
  await assert.rejects(() => consultarTanda(Array.from({ length: 101 }, (_, i) => `S${i}`), { fetchImpl: fetchFalso }), /100/);
  assert.deepEqual(await consultarTanda([], { fetchImpl: fetchFalso }), []);
  const errorHttp = async () => ({ ok: false, status: 451, text: async () => '{}' });
  await assert.rejects(() => consultarTanda(['AAPL'], { fetchImpl: errorHttp }), /HTTP 451/);
  const noJson = async () => ({ ok: true, text: async () => '<html>' });
  await assert.rejects(() => consultarTanda(['AAPL'], { fetchImpl: noJson }), /JSON/);
});

test('calcularBarra: frontera suben/bajan, plano cuenta como sube, sin dato aparte y dispersión medida', () => {
  const universo = ['AAA', 'BBB', 'CCC', 'DDD', 'EEE'];
  const tandas = [[
    ticker('AAAABUSDT', 10, 11, 1000, 2000), // sube
    ticker('BBBBUSDT', 10, 9, 1000, 2500),  // baja
    ticker('CCCCUSDT', 10, 10, 1000, 1500), // plana: cuenta como sube (regla del iceberg)
    { symbol: 'DDDDUSDT', openPrice: 'x', lastPrice: '1', openTime: 1000, closeTime: 1800 }, // ilegible: sin dato
  ]];
  // EEE no respondió: también cuenta como sin dato, nunca se inventa.
  const b = calcularBarra(tandas, universo);
  assert.equal(b.suben, 2);
  assert.equal(b.bajan, 1);
  assert.equal(b.conDato, 3);
  assert.equal(b.sinDato, 2);
  assert.equal(b.consultados, 5);
  assert.equal(b.respondieron, 4);
  assert.equal(b.inicio, 1000);
  assert.equal(b.fin, 2500);
  assert.equal(b.cierreMin, 1500);
  assert.equal(b.dispersionMs, 1000); // max cierre 2500 - min cierre 1500
});

test('formatearBarra y leerBarra: ida y vuelta, un dato por línea, y el validador rechaza cuentas que no cierran', () => {
  const b = { inicio: 1763726077718, cierreMin: 1763812477718, fin: 1763814879711, dispersionMs: 2401993, consultados: 113, respondieron: 113, conDato: 113, sinDato: 0, suben: 11, bajan: 102 };
  const texto = formatearBarra(b, 1763814880000);
  const q = leerBarra(texto);
  assert.equal(q.suben, 11);
  assert.equal(q.bajan, 102);
  assert.equal(q.conDato, 113);
  assert.equal(q.consultados, 113);
  assert.equal(q.dispersionMs, 2401993);
  assert.equal(q.inicio, b.inicio);
  assert.equal(q.cierreMin, b.cierreMin);
  assert.equal(q.fin, b.fin);
  assert.throws(() => leerBarra(texto.replace('suben: 11', 'suben: 12')), /no cierran/);
  assert.throws(() => leerBarra('suben: 1\nbajan: 1\n'), /Instantanea|Fecha|NaN|undefined/);
});

test('generarBarra: universo del registro, dos tandas, barra e instantánea en disco', async () => {
  const dir = tmp('hugo-barra-g-');
  try {
    const velas = path.join(dir, 'velas-24h');
    for (const c of ['AAA', 'BBB', 'CCC']) fs.mkdirSync(path.join(velas, 'stock', c), { recursive: true });
    catalogoDeCarpetas(dir);
    const pedidas = [];
    const fetchFalso = async (u) => {
      pedidas.push(u);
      const simbolos = JSON.parse(new URL(u).searchParams.get('symbols'));
      const cuerpo = simbolos.map((s, i) => ticker(s, 10, i % 2 ? 9 : 11, 1000, 2000));
      return { ok: true, text: async () => JSON.stringify(cuerpo) };
    };
    const { barra, rel } = await generarBarra({ dirVelas: velas, fetchImpl: fetchFalso, host: 'https://data-api.binance.vision', ahora: 5000 });
    assert.equal(pedidas.length, 2); // dos tandas equilibradas: 2 + 1
    assert.equal(barra.consultados, 3);
    assert.equal(barra.suben, 2);
    assert.equal(barra.bajan, 1);
    assert.equal(rel, undefined);
    assert.ok(!fs.existsSync(path.join(dir, 'pre-calculado', 'stock', 'barra-24h', 'actual_barra')));
    await assert.rejects(() => generarBarra({ dirVelas: path.join(dir, 'vacio'), fetchImpl: fetchFalso }), /no invento/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('calcularMovimiento: sube, baja, cero cuenta verde, sin cierre nuevo y sin previa, todo por símbolo', () => {
  const actuales = [
    { codigo: 'SUB', ultimo: 11, ultimoTexto: '11', cierre: 2000 },  // subió con cierre nuevo
    { codigo: 'BAJ', ultimo: 9, ultimoTexto: '9', cierre: 2000 },    // bajó
    { codigo: 'PLA', ultimo: 10, ultimoTexto: '10', cierre: 2000 },  // cero con cierre nuevo: verde («solo es pérdida o no»)
    { codigo: 'QUI', ultimo: 10, ultimoTexto: '10', cierre: 1500 },  // cierre sin avanzar: sin cierre nuevo, fuera de la frontera
    { codigo: 'NUE', ultimo: 5, ultimoTexto: '5', cierre: 2000 },    // sin previa: no se inventa
  ];
  const previos = new Map([
    ['SUB', { ultimo: 10, cierre: 1500 }],
    ['BAJ', { ultimo: 10, cierre: 1500 }],
    ['PLA', { ultimo: 10, cierre: 1500 }],
    ['QUI', { ultimo: 10, cierre: 1500 }],
  ]);
  const m = calcularMovimiento(actuales, previos);
  const { detalle, ...conteos } = m;
  assert.deepEqual(conteos, { suben: 2, bajan: 1, iguales: 1, sinCierreNuevo: 1, sinPrevia: 1 });
  assert.deepEqual(detalle.get('SUB'), { previoTexto: '10', resultado: 'sube' });
  assert.deepEqual(detalle.get('PLA'), { previoTexto: '10', resultado: 'igual' });
  assert.deepEqual(detalle.get('BAJ'), { previoTexto: '10', resultado: 'baja' });
  assert.deepEqual(detalle.get('QUI'), { previoTexto: '10', resultado: 'sin_cierre_nuevo' });
  assert.deepEqual(detalle.get('NUE'), { previoTexto: 'sin dato', resultado: 'sin_previa' });
  assert.equal(calcularMovimiento(actuales, null), null);       // sin archivo previo: no hay bloque
  assert.equal(calcularMovimiento(actuales, new Map()), null);  // previa sin detalle por activo: tampoco
});

test('cierreVelaDiaAnterior: lee el CIERRE de la vela del día dado en el registro local, sin buscar velas más viejas', () => {
  const dir = tmp('hugo-barra-d-');
  try {
    const velas = path.join(dir, 'velas-24h');
    fs.mkdirSync(path.join(velas, 'stock', 'AAA'), { recursive: true });
    catalogoDeCarpetas(dir);
    const ref = Date.UTC(2026, 9, 31); // 31-oct-2026: mes distinto del de la consulta (1-nov)
    const otra = Date.UTC(2026, 9, 30);
    const vela = (t, open, close) => [t, String(open), '1', '1', String(close), '1', t + 86399999, '1', 1, '1', '1', '0'];
    fs.writeFileSync(path.join(velas, 'stock', 'AAA', '2610_AAA'), JSON.stringify([vela(otra, 5, 6), vela(ref, 10, 12)]));
    assert.equal(cierreVelaDiaAnterior(velas, 'AAA', ref), '12', 'toma k[4], el cierre, no la apertura, tal cual vino escrito');
    assert.equal(cierreVelaDiaAnterior(velas, 'AAA', Date.UTC(2026, 9, 29)), null, 'sin vela de ese día no usa una más vieja');
    assert.equal(cierreVelaDiaAnterior(velas, 'BBB', ref), null, 'sin archivo, sin dato');
    fs.writeFileSync(path.join(velas, 'stock', 'AAA', '2611_AAA'), 'no es json');
    assert.equal(cierreVelaDiaAnterior(velas, 'AAA', Date.UTC(2026, 10, 1)), null, 'archivo ilegible, sin dato');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('calcularDia: frontera contra el cierre del día anterior, cero verde con iguales aparte, sin vela o sin ticker fuera', () => {
  const dir = tmp('hugo-barra-cd-');
  try {
    const velas = path.join(dir, 'velas-24h');
    const ref = Date.UTC(2026, 10, 20);
    const vela = (t, close) => [[t, '1', '1', '1', String(close), '1', t + 86399999, '1', 1, '1', '1', '0']];
    for (const [c, close] of [['AAA', 10], ['BBB', 10], ['CCC', 10]]) {
      fs.mkdirSync(path.join(velas, 'stock', c), { recursive: true });
      if (c !== 'CCC') fs.writeFileSync(path.join(velas, 'stock', c, `2611_${c}`), JSON.stringify(vela(ref, close)));
    }
    const activos = [
      { codigo: 'AAA', ultimo: 11, ultimoTexto: '11', cierre: 1 }, // sube
      { codigo: 'BBB', ultimo: 10, ultimoTexto: '10', cierre: 1 }, // igual: verde, contado aparte
      // CCC: con ticker pero sin vela local del día anterior
    ];
    const d = calcularDia(activos, velas, ['AAA', 'BBB', 'CCC', 'DDD'], ref); // DDD: sin ticker
    assert.deepEqual(d, { ref: '2026-11-20', suben: 2, bajan: 0, iguales: 1, sinDato: 2 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('formatearBarra y leerBarra con el bloque del día: ida y vuelta y validaciones', () => {
  const b = { inicio: 1000, cierreMin: 1500, fin: 2000, dispersionMs: 5, consultados: 4, respondieron: 4, conDato: 4, sinDato: 0, suben: 1, bajan: 3,
    dia: { ref: '2026-11-20', suben: 2, bajan: 1, iguales: 1, sinDato: 1 } };
  const texto = formatearBarra(b, 3000);
  const q = leerBarra(texto);
  assert.deepEqual(q.dia, b.dia);
  assert.throws(() => leerBarra(texto.replace('dia_suben: 2', 'dia_suben: 3')), /el dia anterior no cierra/);
  assert.throws(() => leerBarra(texto.replace('dia_iguales: 1', 'dia_iguales: 3')), /los iguales del dia no caben/);
  assert.throws(() => leerBarra(texto.replace('dia_ref: 2026-11-20', 'dia_ref: ayer')), /dia_ref ilegible/);
  assert.equal(leerBarra(formatearBarra({ ...b, dia: undefined }, 3000)).dia, undefined, 'instantáneas viejas sin el bloque siguen siendo válidas');
});

test('formatearBarra y leerBarra con movimiento y detalle por activo: ida y vuelta y validaciones', () => {
  const b = {
    inicio: 1000, cierreMin: 2000, fin: 3000, dispersionMs: 1000,
    consultados: 3, respondieron: 3, conDato: 3, sinDato: 0, suben: 2, bajan: 1,
    comparadaCon: 1763814880000,
    movimiento: { suben: 1, bajan: 1, iguales: 1, sinCierreNuevo: 1, sinPrevia: 0 },
    activos: [
      { codigo: 'BBB', ultimo: 9, ultimoTexto: '9.00', aperturaTexto: '9.50', cierre: 3000, previoTexto: '10.00', movResultado: 'baja' },
      { codigo: 'AAA', ultimo: 11, ultimoTexto: '11.00', aperturaTexto: '10.50', cierre: 2000, previoTexto: '10.00', movResultado: 'sube' },
      { codigo: 'CCC', ultimo: 10, ultimoTexto: '10.00', aperturaTexto: '10.00', cierre: 2000, previoTexto: '10.00', movResultado: 'igual' },
    ],
  };
  const texto = formatearBarra(b, 4000);
  const q = leerBarra(texto);
  assert.deepEqual(q.movimiento, { comparadaCon: 1763814880000, suben: 1, bajan: 1, iguales: 1, sinCierreNuevo: 1, sinPrevia: 0 });
  assert.equal(q.activos.size, 3);
  assert.deepEqual(q.activos.get('AAA'), { apertura: '10.50', ultimo: 11, ultimoTexto: '11.00', cierre: 2000, previo: '10.00', mov: 'sube' });
  assert.match(texto, /\nAAA apertura: 10\.50\nAAA ultimo: 11\.00\nAAA cierre: /); // un dato por línea, texto tal cual vino
  assert.match(texto, /\nAAA previo: 10\.00\nAAA mov: sube\n/); // el precio comparado y el resultado medido, por activo
  assert.ok(texto.indexOf('AAA ultimo') < texto.indexOf('BBB ultimo')); // detalle ordenado por código
  // el movimiento debe cerrar contra los con dato
  assert.throws(() => leerBarra(texto.replace('mov_suben: 1', 'mov_suben: 2')), /movimiento no cierra/);
  assert.throws(() => leerBarra(texto.replace('mov_iguales: 1', 'mov_iguales: 2')), /los iguales no caben/);
  // resultado desconocido o previo ilegible: instantánea incoherente
  assert.throws(() => leerBarra(texto.replace('AAA mov: sube', 'AAA mov: vuelo')), /mov desconocido/);
  assert.throws(() => leerBarra(texto.replace('AAA previo: 10.00', 'AAA previo: mil')), /sin previo legible/);
  // una instantánea anterior al desglose (sin mov_iguales) sigue siendo válida: iguales desconocido, no cero
  assert.equal(leerBarra(texto.replace(/mov_iguales: 1\n/, '')).movimiento.iguales, null);
  // el detalle por activo, cuando está, cubre exactamente a los con dato
  const sinCCC = texto.split('\n').filter((l) => !l.startsWith('CCC ')).join('\n');
  assert.throws(() => leerBarra(sinCCC), /detalle por activo/);
  // sin líneas por activo la instantánea vieja sigue siendo válida (pero no sirve de previa)
  const vieja = formatearBarra({ inicio: 1000, cierreMin: 2000, fin: 3000, dispersionMs: 0, consultados: 1, respondieron: 1, conDato: 1, sinDato: 0, suben: 1, bajan: 0 }, 3000);
  assert.equal(leerBarra(vieja).activos.size, 0);
  assert.equal(leerBarra(vieja).movimiento, undefined);
});

test('generarBarra compara con la lectura anterior del propio archivo vivo; sin previa no escribe movimiento', async () => {
  const dir = tmp('hugo-barra-m-');
  try {
    const velas = path.join(dir, 'velas-24h');
    for (const c of ['AAA', 'BBB']) fs.mkdirSync(path.join(velas, 'stock', c), { recursive: true });
    catalogoDeCarpetas(dir);
    const responder = (precios, cierres) => async (u) => {
      const simbolos = JSON.parse(new URL(u).searchParams.get('symbols'));
      return { ok: true, text: async () => JSON.stringify(simbolos.map((s) => ticker(s, 10, precios[s], 1000, cierres[s]))) };
    };
    const p1 = { AAABUSDT: 10, BBBBUSDT: 20 };
    const c1 = { AAABUSDT: 2000, BBBBUSDT: 2000 };
    const r1 = await generarBarra({ dirVelas: velas, fetchImpl: responder(p1, c1), host: 'https://data-api.binance.vision', ahora: 5000 });
    assert.equal(r1.barra.movimiento.iguales, 2); // primera lectura contra sí misma, cero gris
    assert.ok(r1.texto.includes('mov_iguales: 2'));
    const p2 = { AAABUSDT: 12, BBBBUSDT: 20 }; // AAA subió con cierre nuevo; BBB sin cierre nuevo
    const c2 = { AAABUSDT: 2500, BBBBUSDT: 2000 };
    const r2 = await generarBarra({ dirVelas: velas, fetchImpl: responder(p2, c2), host: 'https://data-api.binance.vision', ahora: 9000, anteriorTexto: r1.texto });
    const { detalle, ...conteos } = r2.barra.movimiento;
    assert.deepEqual(conteos, { suben: 1, bajan: 0, iguales: 0, sinCierreNuevo: 1, sinPrevia: 0 });
    assert.deepEqual(detalle.get('AAA'), { previoTexto: '10', resultado: 'sube' }); // el previo viaja con el texto exacto de la lectura anterior
    assert.deepEqual(detalle.get('BBB'), { previoTexto: '20', resultado: 'sin_cierre_nuevo' });
    assert.equal(r2.barra.comparadaCon, 5000);
    assert.match(r2.texto, /comparada_con: 1970-01-01T00:00:05\.000Z/);
    assert.match(r2.texto, /\nAAA previo: 10\nAAA mov: sube\n/);
    assert.equal(leerBarra(r2.texto).movimiento.suben, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('guardia del visor: la Superficie 3D, sus barras y sus tablas ya no están en el visor (retiradas el 29-nov-2026, obsoletas frente al Relieve del día; las barras en vivo están en el Monitor)', () => {
  const visor = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(visor, /actual_barra|vistaBarra|BARRAS_TABLA|vistaTablaBarra|barraContextual|periodoBarra|duracionBarra|pctTabla|precioTabla/);
  assert.ok(!visor.includes("urlIndicador('iceberg-stock/barra-"));
  // La única mención que queda es la redirección de la dirección vieja hacia Mercado.
  assert.match(visor, /if\(hash==='#\/i\/iceberg-stock\/superficie'\)\{location\.replace\(urlMercado\(\)\);return;\}/);
});

test('la copia retirada no participa en la sincronización ni el visor', () => {
  const sync = fs.readFileSync(new URL('../app/modulos/sincronizar-registros.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(sync, /esRutaBarra|actual_barra/);
  const visor = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(visor, /actual_barra|RUTA_BARRA/);
});
