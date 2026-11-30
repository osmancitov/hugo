import test from 'node:test';
import assert from 'node:assert/strict';
import { idTodos, esTodos, promediarSeries, potenciaConstancia, campanaDe } from '../app/modulos/todos-promedio.mjs';
import { grupoDe } from '../app/modulos/campana-carrera.mjs';
test('Todos es un id propio y no choca con un código real', () => {
  assert.equal(idTodos('cripto'), 'cripto:TODOS'); assert.ok(esTodos('stock:TODOS')); assert.ok(!esTodos('stock:NVDA'));
});
test('el promedio de cada día usa solo los activos con vela ese día y suma los que aparecen', () => {
  const s = { a: [1, 3, null], b: [3, null, 5], c: [null, null, 1] };
  const { valores, n } = promediarSeries(s, ['a', 'b', 'c'], 3);
  assert.deepEqual(valores, [2, 3, 3]); assert.deepEqual(n, [2, 1, 2]);
  assert.deepEqual(promediarSeries({}, ['a'], 2).valores, [null, null]);
});
test('potencia y constancia de la serie promedio, igual que para un activo', () => {
  const pc = potenciaConstancia([2, -1, 3, -1, 1], 5);
  assert.equal(pc.potencia, 3); assert.equal(pc.constancia, 1.5);
  assert.equal(potenciaConstancia([1, null, 1], 3), null);
  assert.equal(potenciaConstancia([1, 2], 3), null);
  assert.equal(potenciaConstancia([1, 2], 2).potencia, Infinity);
  assert.equal(potenciaConstancia([0, 0], 2), null);
});
test('grupos: rezagados bajo 1, premium con P y C de 1 o más, potentes, constantes', () => {
  assert.equal(grupoDe(0.5, 0.5), 'rezagados');
  assert.equal(grupoDe(1.2, 1.1), 'premium');
  assert.equal(grupoDe(1.5, 0.9), 'potentes');
  assert.equal(grupoDe(0.9, 1.5), 'constantes');
  assert.ok(Math.abs(campanaDe({ potencia: 3, constancia: 1.5 }) - Math.sqrt(5.625)) < 1e-9);
});
