// La fuente de las velas del método, y su única excepción.
// El 14-dic-2026 el Executor pasó a leer Binance (SOXLBUSDT y SOXSBUSDT, velas
// cerradas de 1 minuto), la misma fuente del Monitor y del Vigía local: HTX solo
// entrega 2 000 velas (33 horas), no alcanza para el recorrido y daba otro
// número en el mismo minuto.
// El Vigía de la nube no puede seguirlos: desde Cloudflare, Binance responde 403
// en data-api.binance.vision y 451 en api.binance.com (medido el 14-dic-2026), y
// ningún espejo público lo resuelve, así que lee la misma pareja en HTX. Esta
// prueba fija las dos cosas para que nadie cambie una sin la otra.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
// el vigía local toma la fuente y la pareja de su config.json, no del código
const CONFIG = 'bot-vigia/config.json';
const EN_BINANCE = {
  monitor: 'mercado/fondos/monitor-sox/monitor-sox.mjs',
  ejecutor: 'bot-executor/executor.sh',
};

test('el Monitor, el Executor y el vigía local leen las velas en Binance', () => {
  assert.match(leer(EN_BINANCE.monitor), /data-api\.binance\.vision/);
  assert.ok(leer(EN_BINANCE.ejecutor).includes('data-api.binance.vision/api/v3/klines'), 'las velas del ejecutor');
  const cfg = JSON.parse(leer(CONFIG));
  assert.match(cfg.fuente, /data-api\.binance\.vision\/api\/v3\/klines/, 'la fuente del vigía local');
  assert.equal(cfg.simbolos.verde, 'SOXLBUSDT');
  assert.equal(cfg.simbolos.roja, 'SOXSBUSDT');
});

test('la pareja es la misma en el Monitor y en el Executor: SOXLBUSDT y SOXSBUSDT', () => {
  for (const [nombre, ruta] of Object.entries(EN_BINANCE)) {
    const t = leer(ruta);
    assert.ok(t.includes('SOXLBUSDT') && t.includes('SOXSBUSDT'), nombre + ': la pareja de Binance');
  }
});

test('el ejecutor no vuelve a pedir las velas a HTX', () => {
  assert.ok(!leer(EN_BINANCE.ejecutor).includes('api.htx.com'), 'el ejecutor lee Binance');
  assert.ok(!leer(EN_BINANCE.monitor).includes('api.htx.com'), 'el monitor lee Binance');
});

test('el vigía de la nube sigue en HTX, con el motivo escrito al lado', () => {
  const w = leer('bot-vigia/worker.js');
  assert.ok(w.includes('api.htx.com'), 'la nube lee HTX: Binance la bloquea');
  assert.ok(w.includes('soxlusdt') && w.includes('soxsusdt'), 'la misma pareja, en HTX');
  assert.match(w, /403/, 'el código dice por qué no lee Binance');
});

test('el acta dice la fuente, el por qué y la excepción de la nube', () => {
  const acta = leer('docs/metodo-sox.md');
  assert.match(acta, /Fuente de las velas/, 'el acta nombra la fuente');
  assert.match(acta, /2 000/, 'el acta dice cuántas velas entrega HTX');
  assert.match(acta, /403/, 'el acta dice por qué la nube no lee Binance');
});
