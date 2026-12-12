// El vivo de Binance: una conexión por símbolo solo si la lista cabe en ella.
// El maestro «Todos» junta los miembros de sus 21 promedios (529 activos, 1 058 flujos,
// 20 KB de dirección): Binance cortaba el saludo con 414 y la página se quedaba en
// «reconectando…» con todos los valores en raya. La elección de los flujos ahora cae al
// flujo global cuando la lista no cabe, y esto lo vigila esta prueba.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { elegirFlujo, flujosPorSimbolo, urlDeFlujos, TOPE_BYTES, TOPE_FLUJOS, FLUJO_GLOBAL } from '../app/modulos/flujos-binance.mjs';

const leer = (r) => JSON.parse(fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8'));
// Límite medido en el navegador el 11-dic-2026: 745 flujos (16 327 caracteres) abren, 750 (16 437) no.
const LIMITE_MEDIDO = 16384;
const simbolos = (n) => Array.from({ length: n }, (_, i) => 'AAA' + i + 'BUSDT');
// Los símbolos como los arma el monitor: código + BUSDT (stock) o + USDT (cripto).
const simbolosDelCatalogo = () => [
  ...leer('registros/catalogo/stock').activos.map((a) => a.codigo + 'BUSDT'),
  ...leer('registros/catalogo/cripto').activos.map((a) => a.codigo + 'USDT'),
];

test('una lista corta va por símbolo, con sus dos flujos', () => {
  const e = elegirFlujo({ simbolos: ['AAPLBUSDT', 'BTCUSDT'] });
  assert.equal(e.compacto, false);
  assert.deepEqual(e.flujos, ['aaplbusdt@miniTicker', 'aaplbusdt@kline_1d', 'btcusdt@miniTicker', 'btcusdt@kline_1d']);
  assert.equal(e.url, 'wss://data-stream.binance.vision/stream?streams=' + e.flujos.join('/'));
});

test('el maestro «Todos» no arma una dirección que Binance corta', () => {
  const simbolos = simbolosDelCatalogo();
  assert.ok(simbolos.length >= 500, 'el catálogo pasa de 500 activos: es el caso que rompió la página');
  const porSimbolo = urlDeFlujos('wss://data-stream.binance.vision/stream', flujosPorSimbolo(simbolos));
  assert.ok(porSimbolo.length > LIMITE_MEDIDO, 'por símbolo la dirección pasa del límite medido de 16 KB: por eso la conexión moría');
  const e = elegirFlujo({ simbolos });
  assert.equal(e.compacto, true, 'con la lista entera hay que caer al flujo global');
  assert.deepEqual(e.flujos, [FLUJO_GLOBAL]);
  assert.ok(e.url.length <= TOPE_BYTES, 'la dirección elegida queda bajo el tope');
});

test('el flujo global se usa cuando la página lo pide, aunque la lista sea corta', () => {
  const e = elegirFlujo({ simbolos: ['BTCUSDT'], global: true });
  assert.equal(e.compacto, true);
  assert.deepEqual(e.flujos, [FLUJO_GLOBAL]);
});

test('ninguna elección pasa los topes, sea cual sea el tamaño de la lista', () => {
  for (const n of [0, 1, 50, 150, 280, 400, 529, 2000]) {
    const e = elegirFlujo({ simbolos: simbolos(n) });
    assert.ok(e.flujos.length <= TOPE_FLUJOS, n + ' activos: ' + e.flujos.length + ' flujos');
    assert.ok(e.url.length <= TOPE_BYTES, n + ' activos: dirección de ' + e.url.length + ' caracteres');
    if (!e.compacto) assert.equal(e.flujos.length, 2 * n, n + ' activos: dos flujos por activo');
  }
});

test('el monitor decide con esta misma función y no arma la dirección a mano', () => {
  const mon = fs.readFileSync(new URL('../app/monitor.mjs', import.meta.url), 'utf8');
  assert.ok(mon.includes("from './modulos/flujos-binance.mjs'"), 'monitor.mjs importa la decisión de los flujos');
  assert.ok(mon.includes('elegirFlujo({ host, simbolos: simbolosDeEstado(), global: flujoGlobal })'), 'conectar() usa la elección');
  assert.ok(!/@miniTicker'\)?\s*\.join/.test(mon), 'ya no arma la lista de flujos a mano');
});
