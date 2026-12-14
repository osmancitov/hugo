// Una sola fuente de velas para las tres pantallas.
// El 14-dic-2026 el Vigía de la nube y el Executor pasaron a Binance
// (SOXLBUSDT y SOXSBUSDT, velas cerradas de 1 minuto), la misma fuente del
// Monitor: HTX solo entrega 2 000 velas (33 horas), no alcanza para el
// recorrido y daba otro número en el mismo minuto. Esta prueba impide que uno
// de los programas vuelva a leer otra casa sin que se note.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const PROGRAMA = {
  monitor: 'mercado/fondos/monitor-sox/monitor-sox.mjs',
  'vigía de la nube': 'bot-vigia/worker.js',
  ejecutor: 'bot-executor/executor.sh',
};
// el vigía local toma la fuente y la pareja de su config.json, no del código
const CONFIG = 'bot-vigia/config.json';

test('los cuatro programas leen las velas en Binance', () => {
  assert.match(leer(PROGRAMA.monitor), /data-api\.binance\.vision/);
  assert.match(leer(PROGRAMA['vigía de la nube']), /data-api\.binance\.vision\/api\/v3\/klines/);
  const cfg = JSON.parse(leer(CONFIG));
  assert.match(cfg.fuente, /data-api\.binance\.vision\/api\/v3\/klines/, 'la fuente del vigía local');
  assert.ok(leer(PROGRAMA.ejecutor).includes('data-api.binance.vision/api/v3/klines'), 'las velas del ejecutor');
});

test('la pareja es la misma en los cuatro: SOXLBUSDT y SOXSBUSDT', () => {
  const cfg = JSON.parse(leer(CONFIG));
  for (const [nombre, ruta] of Object.entries(PROGRAMA)) {
    const t = leer(ruta);
    assert.ok(t.includes('SOXLBUSDT') && t.includes('SOXSBUSDT'), nombre + ': la pareja de Binance');
  }
  assert.equal(cfg.simbolos.verde, 'SOXLBUSDT', 'el vigía local: la verde');
  assert.equal(cfg.simbolos.roja, 'SOXSBUSDT', 'el vigía local: la roja');
});

test('ninguno vuelve a pedir las velas a HTX', () => {
  for (const [nombre, ruta] of Object.entries({ ...PROGRAMA, 'vigía local': CONFIG })) {
    assert.ok(!leer(ruta).includes('api.htx.com'), nombre + ' no puede leer las velas en HTX');
  }
});

test('el acta dice la fuente y por qué', () => {
  const acta = leer('docs/metodo-sox.md');
  assert.match(acta, /Fuente de las velas/, 'el acta nombra la fuente');
  assert.match(acta, /2 000/, 'el acta dice cuántas velas entrega HTX');
});
