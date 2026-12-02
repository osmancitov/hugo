// Posiciones: el relieve parte de la compra y la altura es el cambio contra el precio de compra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { armarLecturas, cambio, ganancia, clasificar } from '../app/posiciones.mjs';
const pos = [
  { codigo: 'GLW', simbolo: 'GLWBUSDT', cantidad: 0.5, precio_compra: 100, comprada: '2026-11-30T07:27:53-04:00' },
  { codigo: 'GME', simbolo: 'GMEBUSDT', cantidad: 2, precio_compra: 20, comprada: '2026-11-30T07:29:01-04:00' },
];
const t0 = Date.parse('2026-11-30T07:27:53-04:00');
test('cambio y ganancia contra el precio de compra', () => {
  assert.ok(Math.abs(cambio(110, 100) - 10) < 1e-9);
  assert.ok(Number.isNaN(cambio(undefined, 100)));
  assert.equal(ganancia(110, 100, 0.5), 5);
});
test('la primera lectura es la compra y la última el precio vivo', () => {
  const velas = { GLWBUSDT: [[t0 + 60000, 101], [t0 + 120000, 102]], GMEBUSDT: [[t0 + 60000, 21]] };
  const l = armarLecturas(pos, velas, t0 + 150000, { GLWBUSDT: 105, GMEBUSDT: 19 });
  assert.equal(l[0].generada, new Date(t0).toISOString());
  assert.match(l[0].texto, /GLW ultimo: 100\n/);
  assert.match(l.at(-1).texto, /GLW ultimo: 105/);
  assert.match(l.at(-1).texto, /GME ultimo: 19/);
  assert.match(l.at(-1).texto, /suben: 1\nbajan: 1/);
  const ts = l.map((x) => Date.parse(x.generada));
  assert.deepEqual(ts, [...ts].sort((a, b) => a - b));
});
test('con muchas velas se reduce a un tope de franjas', () => {
  const velas = { GLWBUSDT: Array.from({ length: 900 }, (_, i) => [t0 + (i + 1) * 60000, 100 + i / 100]), GMEBUSDT: [] };
  const l = armarLecturas(pos, velas, t0 + 901 * 60000, {});
  assert.ok(l.length <= 153);
});

test('cada posición se clasifica en su mercado según el catálogo', () => {
  const catS = { activos: [{ codigo: 'AAPL', nombre: 'Apple', tipo: 'empresa' }, { codigo: 'SPY', nombre: 'SPDR', tipo: 'fondo ETF' }] };
  const catC = { activos: [{ codigo: 'MMT', nombre: 'Momentum' }] };
  assert.deepEqual(clasificar({ codigo: 'AAPL', simbolo: 'AAPLBUSDT' }, catS, catC), { mercado: 'stock', grupo: 'empresas', nombre: 'Apple' });
  assert.deepEqual(clasificar({ codigo: 'SPY', simbolo: 'SPYBUSDT' }, catS, catC), { mercado: 'stock', grupo: 'fondos', nombre: 'SPDR' });
  assert.deepEqual(clasificar({ codigo: 'MMT', simbolo: 'MMTUSDT' }, catS, catC), { mercado: 'cripto', grupo: 'cripto', nombre: 'Momentum' });
  assert.equal(clasificar({ codigo: 'XXX', simbolo: 'XXXBUSDT' }, catS, catC).mercado, 'stock'); // fuera de catálogo: el sufijo BUSDT del bStock decide
  assert.equal(clasificar({ codigo: 'YYY', simbolo: 'YYYUSDT' }, catS, catC).mercado, 'cripto');
});

test('compras repetidas del mismo código mantienen una curva independiente', () => {
  const ps = [
    { codigo: 'ALAB', simbolo: 'ALABBUSDT', precio_compra: 100, comprada: '2026-11-30T07:27:53-04:00' },
    { codigo: 'ALAB', simbolo: 'ALABBUSDT', precio_compra: 110, comprada: '2026-11-30T07:28:53-04:00' },
  ];
  const t = Date.parse('2026-11-30T07:29:53-04:00');
  const l = armarLecturas(ps, { ALABBUSDT: [[t, 120]] }, t, { ALABBUSDT: 121 });
  assert.match(l[0].texto, /ALAB ultimo: 100/);
  assert.match(l[0].texto, /ALABPOS2 ultimo: 110/);
  assert.match(l.at(-1).texto, /ALAB ultimo: 121/);
  assert.match(l.at(-1).texto, /ALABPOS2 ultimo: 121/);
});
