// El estado del vivo: la cabecera y las barras no pueden anunciar una avería mientras cargan.
//
// La regresión del 13-dic-2026: a las 00:37Z, con los canónicos del día escritos y la tabla
// mostrando los precios del registro, la pantalla decía «en vivo · sin datos aún» y las barras
// «sin dato: 529». Nada estaba roto: el rótulo solo sabía de mensajes del WebSocket y el aviso
// inicial era una cadena fija en el HTML. El arreglo del socket del 11-dic-2026 no podía
// callarlo. Estas pruebas fijan el caso tal como se vio y vigilan la cadena que mentía.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { textoUltimo, avisoBarra, horaUTC, SIN_DATOS } from '../app/modulos/estado-vivo.mjs';
import { resultadoKlines, esperaReintento, referenciasListas } from '../app/monitor.mjs';

const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const mon = leer('app/monitor.mjs');

test('el caso del 13-dic-2026: registro del día en la tabla y ningún mensaje del vivo', () => {
  // 00:37:16Z, la lectura más reciente del registro era la de las 00:30 UTC.
  const rotulo = textoUltimo({ desdeMensaje: 0, desdeRegistro: '2026-12-13T00:30:22.837Z', ahora: Date.parse('2026-12-13T00:37:16Z'), hayDatos: true });
  assert.notEqual(rotulo, 'sin datos aún', 'con precios en la tabla la cabecera no puede decir que no hay datos');
  assert.equal(rotulo, 'registro de las 00:30 UTC', 'dice de qué registro son los datos que se ven');
});

test('sin nada todavía se está leyendo: nunca «sin datos»', () => {
  assert.ok(!SIN_DATOS.includes('sin datos'), 'el texto de espera no afirma que no haya datos');
  assert.equal(textoUltimo({ hayDatos: false }), SIN_DATOS);
  assert.equal(textoUltimo({}), SIN_DATOS);
});

test('con datos y sin sello del registro el rótulo sigue siendo cierto', () => {
  assert.equal(textoUltimo({ hayDatos: true }), 'datos del registro del día');
  assert.equal(textoUltimo({ hayDatos: true, desdeRegistro: 'no es una fecha' }), 'datos del registro del día');
});

test('cuando el vivo entrega, el rótulo vuelve a contar segundos', () => {
  const ahora = Date.parse('2026-12-13T00:40:00Z');
  assert.equal(textoUltimo({ desdeMensaje: ahora - 2000, ahora, hayDatos: true }), 'último dato ahora');
  assert.equal(textoUltimo({ desdeMensaje: ahora - 42000, ahora, hayDatos: true }), 'último dato hace 42 s');
  assert.equal(textoUltimo({ desdeMensaje: ahora - 42000, ahora, hayDatos: false }), 'último dato hace 42 s');
});

test('horaUTC lee el sello de la lectura en UTC', () => {
  assert.equal(horaUTC('2026-12-13T00:30:22.837Z'), '00:30 UTC');
  assert.equal(horaUTC('2026-12-13T21:05:00Z'), '21:05 UTC');
  assert.equal(horaUTC(null), null);
  assert.equal(horaUTC(''), null);
});

test('las barras no cuentan medio listado como «sin dato» mientras cargan', () => {
  assert.deepEqual(avisoBarra({ origen: 'rest', referenciasListas: false, sinDato: 529 }), { nota: 'cargando referencias', sinDato: 0 }, '24 h y 1 h: primero carga');
  assert.deepEqual(avisoBarra({ origen: 'buffer', sembrado: false, sinDato: 74 }), { nota: 'cargando referencias', sinDato: 0 }, '15, 5 y 1 min: primero carga');
  assert.deepEqual(avisoBarra({ origen: 'rest', referenciasListas: true, sinDato: 27 }), { nota: '', sinDato: 27 }, 'ya cargadas, el hueco real se cuenta');
  assert.deepEqual(avisoBarra({ origen: 'buffer', sembrado: true, sinDato: 0 }), { nota: '', sinDato: 0 });
  assert.deepEqual(avisoBarra({ origen: 'base', sinDato: 3 }), { nota: '', sinDato: 3 });
});

test('el monitor usa el módulo y no lleva el rótulo fijo que mentía', () => {
  assert.ok(mon.includes("from './modulos/estado-vivo.mjs'"), 'la decisión del rótulo vive en el módulo');
  assert.ok(mon.includes('pintarEstadoVivo()'), 'la cabecera se repinta con los datos, no solo con el latido');
  assert.ok(!mon.includes('sin datos aún'), 'la cadena que se veía con la página llena no vuelve al monitor');
  assert.ok(!/<span id="ultimo">[^<]*sin datos/.test(mon), 'el HTML inicial no afirma que no haya datos');
});


test('las referencias REST distinguen datos válidos de fallos explícitos', () => {
  assert.deepEqual(resultadoKlines({ status: 200, datos: [[1, '12.5']] }), {
    ok: true, host: 'https://data-api.binance.vision', status: 200, precio: 12.5, datos: [[1, '12.5']]
  });
  assert.equal(resultadoKlines({ status: 429 }).ok, false);
  assert.match(resultadoKlines({ status: 429 }).error, /HTTP 429/);
  assert.match(resultadoKlines({ status: 200, datos: [] }).error, /vacía/);
  assert.match(resultadoKlines({ status: 200, datos: [[1, '0']] }).error, /inválido/);
  assert.match(resultadoKlines({ error: 'timeout (10000 ms)' }).error, /timeout/);
});

test('los reintentos de referencias usan backoff exponencial con tope de dos minutos', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(esperaReintento), [60000, 120000, 120000, 120000, 120000]);
  assert.equal(esperaReintento(8), 120000);
});

test('el monitor limita cada consulta REST y muestra progreso/error mientras termina', () => {
  assert.ok(mon.includes('AbortSignal.timeout(timeoutMs)'), 'una consulta lenta no deja la carga colgada');
  assert.ok(mon.includes('Promise.all(ventanas.map'), 'las dos ventanas REST de cada activo se piden en paralelo');
  assert.ok(mon.includes('refsRestProgreso.ultimoError'), 'el error de referencia se conserva para mostrarlo');
  assert.ok(mon.includes('reintento en ${refsRestProgreso.siguiente}s'), 'la nota indica cuándo se reintenta');
  assert.ok(mon.includes('temporizar(refrescarRefsRest, 60000)'), 'el ciclo revisa el vencimiento al menos cada minuto');
  assert.ok(mon.includes('refsRestProgreso.fallos))'), 'el error se mantiene visible incluso después de haber cargado referencias válidas');
});


test('las referencias solo se declaran listas cuando cada activo tiene 24 h y 1 h válidas', () => {
  const activos = [{ id: 'a' }, { id: 'b' }];
  const refs = new Map([['a', { '24h': 1, '1h': 2 }], ['b', { '24h': 3 }]]);
  assert.equal(referenciasListas(activos, refs), false);
  refs.get('b')['1h'] = 4;
  assert.equal(referenciasListas(activos, refs), true);
  refs.get('b')['24h'] = NaN;
  assert.equal(referenciasListas(activos, refs), false);
});


test('el estado de reintento vive fuera de montar y entrar puede reiniciarlo', () => {
  const montar = mon.indexOf('function montar() {');
  const entrar = mon.indexOf('export function entrar(');
  for (const nombre of ['refsRestEnCurso', 'semillaEnCurso', 'refsRestProgreso', 'semillaProgreso', 'fallosRefs', 'fallosSemilla']) {
    const declaracion = mon.indexOf(nombre);
    assert.ok(declaracion >= 0 && declaracion < montar, `${nombre} debe existir en ámbito de módulo antes de montar()`);
    assert.ok(mon.slice(entrar).includes(`${nombre}.clear()`) || mon.slice(entrar).includes(`${nombre} =`), `${nombre} debe reiniciarse al entrar()`);
  }
});
