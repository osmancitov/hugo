// node --test pruebas/constancia.mjs. Lista de constancia: mismas campañas y 75 % que el núcleo, criterio por cercanía de la constancia a 1 (por arriba o por abajo).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { aparicionesConstancia, validarConstancia, nombreConstancia } from '../app/modulos/constancia.mjs';
import { cercaDeUno, CONSTANCIA_DELTA, reglaDe } from '../app/modulos/nucleo-regla.mjs';
import { DIA } from '../app/modulos/nucleo.mjs';

const C = Date.parse('2026-11-30');
const serie = (f, n = 80) => new Map(Array.from({ length: n }, (_, i) => [C - i * DIA, f(i)]));

test('cercaDeUno: por arriba o por abajo del 1 vale igual; los extremos y la constancia infinita no cuentan', () => {
  assert.ok(cercaDeUno(1)); assert.ok(cercaDeUno(1 + CONSTANCIA_DELTA)); assert.ok(cercaDeUno(1 - CONSTANCIA_DELTA));
  assert.ok(!cercaDeUno(1 + CONSTANCIA_DELTA + 0.01)); assert.ok(!cercaDeUno(1 - CONSTANCIA_DELTA - 0.01));
  assert.ok(!cercaDeUno(3)); assert.ok(!cercaDeUno(0.2)); assert.ok(!cercaDeUno(Infinity));
});
test('alza y baja alternadas: constancia cerca de 1 en las 46 campañas; siempre al alza: ninguna', () => {
  const alt = aparicionesConstancia(serie((i) => (i % 2 ? -1 : 1)), C);
  assert.equal(alt.evaluables, 46); assert.ok(alt.apariciones >= 40 && alt.desvio < 0.1);
  assert.equal(aparicionesConstancia(serie(() => 1), C).apariciones, 0);
  assert.equal(aparicionesConstancia(serie(() => -1), C).apariciones, 0);
});
test('la banda es un parámetro: más ancha, más apariciones', () => {
  const s = serie((i) => (i % 3 === 0 ? -1 : 1)); // constancia ~2: lejos de 1 con 0,15 y cerca con 1,5
  assert.equal(aparicionesConstancia(s, C).apariciones, 0);
  assert.ok(aparicionesConstancia(s, C, reglaDe(C), 1.5).apariciones > 40);
});
test('archivo propio, con la forma del núcleo y su misma regla por cierre', () => {
  assert.equal(nombreConstancia(Date.parse('2026-11-29')), '261129_constancia');
  const base = { version: 1, mercado: 'stock', cierre: '2026-11-30', generado: 'x', regla: { duraciones: [15, 60], total: 46, minimo: 35 }, nucleo: ['A'], activos: [{ codigo: 'A', apariciones: 40 }] };
  assert.ok(validarConstancia(base, 'stock'));
  assert.throws(() => validarConstancia({ ...base, regla: { duraciones: [7, 60], total: 54, minimo: 41 } }, 'stock'), /regla distinta/);
  assert.throws(() => validarConstancia({ ...base, activos: [{ codigo: 'A', apariciones: 10 }] }, 'stock'), /no alcanza/);
});
import { archivoActualLista } from '../app/modulos/nucleo-regla.mjs';
test('archivo de cada lista: núcleo, constancia y registros/listas', () => {
  assert.equal(archivoActualLista('campana-lideres', 'stock'), 'registros/nucleo/stock/actual_nucleo');
  assert.equal(archivoActualLista('constancia-medianos', 'cripto'), 'registros/constancia/cripto/actual_constancia');
  assert.equal(archivoActualLista('potencia-medianos', 'stock'), 'registros/listas/potencia-medianos/stock/actual');
});
test('el visor y las rutas: menú Mercado con ramas y listas, títulos y archivo propio, sin tocar actual_nucleo', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id="mercado-enlace">Mercado<\/a>/);
  assert.ok(!html.includes('id="constancia-enlace"')); // Constancia ya no es botón del menú: es una rama de Mercado
  assert.ok(!html.includes("tit-pagina") && html.includes("const nombreListaDe = (v, m) => nombreRamaModo(v, m)")); // el nombre sale de la fuente rectora (nucleo-regla.mjs), en el orden del menú (1-dic-2026)
  assert.ok(html.includes('archivoActualLista(lk,m)'));
  assert.ok(html.includes("rr=limpio&&valorLista()==='constancia'?(a=>a.constancia)"));
});
