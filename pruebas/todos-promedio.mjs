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
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generar } from '../app/generar-rutas-mercado.mjs';
const raiz = fileURLToPath(new URL('../', import.meta.url));
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const monitor = fs.readFileSync(new URL('../app/monitor.mjs', import.meta.url), 'utf8');
test('Todos entra en la serie de Variación diaria después de los conteos del balance, y en horizontes y campo', () => {
  assert.ok(html.indexOf('return [Date.parse(f') < html.indexOf('promediarSeries(series, miembros'));
  assert.match(html, /gruposVar\[idT\]='todos'/); assert.match(html, /gruposHor\[idT\]='todos'/);
  assert.match(html, /datoTodos=\(\)=>/); assert.match(html, /grupo:'todos'/);
});
test('Todos corona el Ranking actual (dueño, 30-nov-2026): fila propia, seleccionable y con su valor de la ventana', () => {
  assert.match(html, /camp-fila camp-fila-todos/);
  assert.match(html, /filas\.set\(idT,f\);lista\.append\(f\)/);
  assert.match(html, /pintarValorTodos=\(\)=>/);
});
test('la curva sintética de Todos en el relieve usa el primer precio real del día de cada activo', () => {
  assert.match(html, /base instanceof Map\?base:preciosBase\(base\)/);
  assert.match(html, /const baseDia = \(reg\) =>/);
});
test('las series y los horizontes se guardan por lista: al cambiar de lista no se reusa lo de la anterior', () => {
  assert.match(html, /const clave = listaActual\(\) \+ '\|' \+ n/);
  assert.match(html, /'hor\|'\+listaActual\(\)/);
});
test('la tabla en vivo lleva la fila Todos arriba, con «Actual» en raya', () => {
  assert.match(monitor, /function filaTodos/); assert.match(monitor, /f\.tdP\.textContent = '—'/); assert.match(monitor, /filaTodos\(t, grupo, filas\)/);
});
test('el generador crea las direcciones de Todos por grupo, lista y en Todas', () => {
  const { paginas } = generar(raiz, { escribir: false }); // generadas en memoria: los archivos son gitignored y no existen en un clon limpio
  for (const r of ['mercado/empresas/campana/lideres/TODOS/', 'mercado/cripto/constancia/medianos/TODOS/', 'mercado/fondos/todas/TODOS/']) assert.ok(paginas.has(r), r);
});
