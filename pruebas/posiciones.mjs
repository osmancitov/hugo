// Posiciones: el relieve parte de la compra y la altura es el cambio contra el precio de compra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { armarLecturas, cambio, ganancia, clasificar, enCero, rotuloBase } from '../app/posiciones.mjs';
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

test('una fila con cantidad 0 mide desde su precio de cierre y sigue pintando su curva', () => {
  const cero = { codigo: 'SOXS', simbolo: 'SOXSBUSDT', cantidad: 0, precio_compra: 45.59103, comprada: '2026-12-02T06:49:00-04:00' };
  const abierta = { codigo: 'SOXL', simbolo: 'SOXLBUSDT', cantidad: 5.393, precio_compra: 41.05, comprada: '2026-12-02T06:54:00-04:00' };
  assert.ok(enCero(cero)); assert.ok(!enCero(abierta));
  assert.equal(rotuloBase(cero), 'cierre'); assert.equal(rotuloBase(abierta), 'compra');
  assert.equal(ganancia(46, cero.precio_compra, cero.cantidad), 0);
  assert.ok(Math.abs(cambio(45.59103 * 1.1, cero.precio_compra) - 10) < 1e-9);
  const t1 = Date.parse(cero.comprada);
  const l = armarLecturas([cero, abierta], { SOXSBUSDT: [[t1 + 60000, 45.8]], SOXLBUSDT: [[t1 + 60000, 41]] }, t1 + 120000, { SOXSBUSDT: 46, SOXLBUSDT: 40.9 });
  assert.equal(l[0].generada, new Date(t1).toISOString());
  assert.match(l[0].texto, /SOXS ultimo: 45.59103\n/);
  assert.match(l.at(-1).texto, /SOXS ultimo: 46\n/);
  assert.match(l.at(-1).texto, /SOXL ultimo: 40.9/);
  assert.match(l.at(-1).texto, /con_dato: 2/);
});
test('un solo activo en cero produce curva (cero y sin abiertas)', () => {
  const cero = { codigo: 'SOXS', simbolo: 'SOXSBUSDT', cantidad: 0, precio_compra: 45.59, comprada: '2026-12-02T06:49:00-04:00' };
  const t1 = Date.parse(cero.comprada);
  const l = armarLecturas([cero], { SOXSBUSDT: [[t1 + 60000, 45.7]] }, t1 + 90000, { SOXSBUSDT: 45.8 });
  assert.ok(l.length >= 2);
});

test('con las dos con dinero, cada lado guarda su cantidad y las dos curvas parten de la referencia', () => {
  const t1 = Date.parse('2026-12-02T09:14:00-04:00');
  const l = [{ codigo: 'SOXL', simbolo: 'SOXLBUSDT', cantidad: 2.632219, precio_compra: 41.89, comprada: '2026-12-02T09:14:00-04:00' }, { codigo: 'SOXS', simbolo: 'SOXSBUSDT', cantidad: 2.45269, precio_compra: 44.96, comprada: '2026-12-02T09:14:00-04:00' }];
  assert.ok(!enCero(l[0]) && !enCero(l[1]));
  const w = armarLecturas(l, { SOXLBUSDT: [[t1 + 60000, 42]], SOXSBUSDT: [[t1 + 60000, 44.9]] }, t1 + 90000, { SOXLBUSDT: 42.1, SOXSBUSDT: 44.8 });
  assert.match(w[0].texto, /SOXL ultimo: 41.89\n/); assert.match(w[0].texto, /SOXS ultimo: 44.96/);
  assert.match(w.at(-1).texto, /SOXL ultimo: 42.1\n/);
  const aprox = 2.632219 * 42.1 + 2.45269 * 44.8; assert.ok(Math.abs(aprox - 220.7) < 1);
});
