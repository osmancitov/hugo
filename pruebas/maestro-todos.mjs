// La página del botón maestro «Todos» es la lista de los 21 «Todos» como activos (corrección del dueño,
// 30-nov-2026, mensaje de las 20:57): tabla en vivo, ranking, relieve y selección por fila, con los datos de
// los registros precalculados del módulo 1 (registros/todos/<grupo>/<clave>.json), sin recalcular en el navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { IDS_TODOS_MAESTRO, GRUPOS_TODOS_MAESTRO, CLAVES_TODOS_MAESTRO, esTodosMaestro, idTodosMaestro, partesTodosMaestro, urlMaestro, rutaMercado } from '../app/modulos/nucleo-regla.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const mod = readFileSync(new URL('../app/monitor.mjs', import.meta.url), 'utf8');

test('los 21 activos del maestro: 7 por grupo, una sola fuente, identidad todos:<grupo>:<clave>', () => {
  assert.equal(IDS_TODOS_MAESTRO.length, 21);
  assert.equal(new Set(IDS_TODOS_MAESTRO).size, 21);
  for (const g of GRUPOS_TODOS_MAESTRO) assert.equal(IDS_TODOS_MAESTRO.filter((id) => partesTodosMaestro(id).grupo === g).length, CLAVES_TODOS_MAESTRO.length, g);
  assert.ok(esTodosMaestro('todos:empresas:campana-lideres'));
  assert.ok(!esTodosMaestro('stock:TODOS') && !esTodosMaestro('todos:otra:campana-lideres'));
  assert.deepEqual(partesTodosMaestro('todos:cripto:todas'), { grupo: 'cripto', clave: 'todas', mercado: 'cripto' });
  assert.equal(idTodosMaestro('fondos', 'potencia-medianos'), 'todos:fondos:potencia-medianos');
});

test('las rutas del maestro sirven de dirección de cada activo (selección incluida)', () => {
  for (const id of IDS_TODOS_MAESTRO) {
    const p = partesTodosMaestro(id);
    assert.deepEqual(rutaMercado(urlMaestro(p.grupo, p.clave).replace(/\/$/, '')), { nivel: 'maestro', grupo: p.grupo, clave: p.clave }, id);
  }
});

test('la página del maestro es la vista de activos con las series precalculadas, no un índice de enlaces', () => {
  assert.ok(html.includes('CONJUNTO_FIJO = IDS_TODOS_MAESTRO') && html.includes("maestro: true"), 'conjunto fijo de los 21');
  assert.ok(!html.includes("className = 'maestro-lista'"), 'sin el índice de enlaces del módulo 2');
  assert.ok(html.includes("cargarRegistroTodos(p.grupo,p.clave)") || html.includes('cargarRegistroTodos(p.grupo, p.clave)'), 'las series salen de registros/todos/ (módulo 1), sin recalcular en el navegador');
  assert.ok(html.includes('esTodosMaestro(id))return entradaTodosMaestro(id)'), 'cada «Todos» tiene su ficha (sin enlaces externos)');
  assert.ok(html.includes('sinteticos: new Map(IDS_TODOS_MAESTRO.map'), 'el relieve dibuja una curva por «Todos», promedio de los miembros de su lista');
});

test('el monitor muestra los 21 como filas sintéticas elegibles (7 por grupo), con el promedio en vivo de los miembros', () => {
  assert.ok(html.includes('sinteticosMon=IDS_TODOS_MAESTRO.map') && html.includes('sinteticos:sinteticosMon'), 'la página pasa los 21 al monitor');
  assert.ok(mod.includes('sinteticos = opciones.sinteticos || null;'), 'la opción del monitor');
  assert.ok(mod.includes('function filaSintetica(t, s)'), 'la fila de cada «Todos»: promedio en vivo de su lista, Actual en raya');
  assert.ok(mod.includes('if (t.sint) for (const [id2, f] of t.sint)'), 'la fila elegida se marca, como en las demás tablas');
});
