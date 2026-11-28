import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevoBuffer, anadirPunto, sembrar, precioEn, contar, cubreDesde, RETENCION_MS, VENTANAS } from '../app/modulos/barras-vivas.mjs';

test('el buffer devuelve el último precio en o antes del instante y nunca uno posterior', () => {
  const b = nuevoBuffer();
  sembrar(b, [[1000, 10], [2000, 11], [3000, 12]]);
  assert.equal(precioEn(b, 2500), 11);
  assert.equal(precioEn(b, 3000), 12);
  assert.equal(precioEn(b, 999), null); // sin lookahead: antes del primer punto no hay referencia
});
test('sin duplicados ni reordenamiento: el punto repetido se actualiza y el atrasado se descarta', () => {
  const b = nuevoBuffer();
  anadirPunto(b, 5000, 1); anadirPunto(b, 6000, 2);
  assert.equal(anadirPunto(b, 5500, 9), false);
  anadirPunto(b, 6000, 3);
  assert.deepEqual(b.pts, [[5000, 1], [6000, 3]]);
  sembrar(b, [[4000, 0.5], [5000, 7], [5500, 8]]); // la siembra no pisa lo recibido en vivo
  assert.deepEqual(b.pts, [[4000, 0.5], [5000, 1], [5500, 8], [6000, 3]]);
});
test('conserva al menos 15 minutos de historia y poda lo anterior', () => {
  const b = nuevoBuffer(), t0 = 1_000_000_000;
  for (let i = 0; i <= 3000; i++) anadirPunto(b, t0 + i * 1000, 100 + i); // 50 min a 1 s
  const fin = t0 + 3000 * 1000;
  assert.ok(RETENCION_MS >= 15 * 60000);
  assert.ok(cubreDesde(b) <= fin - 15 * 60000);
  assert.ok(cubreDesde(b) > fin - RETENCION_MS - 1000);
  assert.equal(precioEn(b, fin - 15 * 60000), 100 + 3000 - 900);
  assert.equal(precioEn(b, fin - 60000), 100 + 3000 - 60);
});
test('conteo: verde sube, gris igual, rojo baja; sin referencia o precio queda fuera y anotado', () => {
  const c = contar([[2, 1], [1, 1], [0.5, 1], [null, 1], [1, null], [1, 0]]);
  assert.deepEqual(c, { suben: 2, bajan: 1, iguales: 1, sinDato: 3, conDato: 3 });
});
test('las seis ventanas: 24 h, inicio del día, 1 h, 15 min, 5 min y 1 min', () => {
  assert.deepEqual(VENTANAS.map((v) => v.clave), ['24h', 'dia', '1h', '15m', '5m', '1m']);
  assert.equal(VENTANAS.find((v) => v.clave === 'dia').origen, 'base');
});

test('tabla en vivo: resultado por activo, verdes primero, referencia y actual visibles', async () => {
  const { resultado, tablaBarra } = await import('../app/modulos/barras-vivas.mjs');
  assert.equal(resultado(2, 1), 'Verde'); assert.equal(resultado(1, 2), 'Rojo');
  assert.equal(resultado(1, 1), 'Igual'); assert.equal(resultado(1, null), 'Sin dato');
  const mk = (t) => { const e = { tag: t, children: [], className: '', set textContent(v) { this.t = v; }, get textContent() { return this.t ?? this.children.map((c) => c.textContent).join(''); }, append(...n) { this.children.push(...n); } }; return e; };
  const doc = { createElement: mk };
  const d = tablaBarra(doc, [{ codigo: 'B', precio: 1, ref: 2 }, { codigo: 'A', precio: 3, ref: 2 }, { codigo: 'C', precio: 1, ref: null }]);
  const filas = d.children[1].children.slice(1).map((r) => r.children.map((c) => c.textContent).join('|'));
  assert.deepEqual(filas, ['A|2|3|Verde', 'B|2|1|Rojo', 'C|—|1|Sin dato']);
});
