// Listas del menú Mercado: criterio de cada lista (Líderes: valor >= 1; Medianos: cerca de 1) y rutas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { entraEnLista, valorVentana, LISTAS, listaDeRuta, rutaMercado, urlLista, urlTodas, urlMaestro, CLAVES_TODOS_MAESTRO, RAMAS, MODOS } from '../app/modulos/nucleo-regla.mjs';
import { aparicionesLista } from '../app/modulos/listas.mjs';
const DIA = 86400000;
test('valor de la ventana: potencia, constancia y campaña', () => {
  const v = { pos: 6, neg: -3, dp: 3, dn: 2 }; // P = 2, C = 1,5
  assert.equal(valorVentana('potencia', v), 2);
  assert.equal(valorVentana('constancia', v), 1.5);
  assert.ok(Math.abs(valorVentana('campana', v) - Math.sqrt((4 + 2.25) / 2)) < 1e-12);
  assert.equal(valorVentana('potencia', { pos: 1, neg: 0, dp: 1, dn: 0 }), Infinity);
  assert.equal(valorVentana('potencia', { pos: 0, neg: 0, dp: 0, dn: 0 }), null);
});
test('Líderes es valor >= 1; Medianos es |valor - 1| <= 0,15, por arriba o por abajo', () => {
  const con = (c) => ({ pos: 0, neg: -1, dp: c * 100, dn: 100 });
  assert.equal(entraEnLista('constancia-lideres', con(1)), true);
  assert.equal(entraEnLista('constancia-lideres', con(0.99)), false);
  assert.equal(entraEnLista('constancia-medianos', con(1.15)), true);
  assert.equal(entraEnLista('constancia-medianos', con(0.85)), true);
  assert.equal(entraEnLista('constancia-medianos', con(1.16)), false);
  assert.equal(entraEnLista('potencia-medianos', { pos: 1.1, neg: -1, dp: 1, dn: 1 }), true);
  assert.equal(entraEnLista('potencia-lideres', { pos: 5, neg: 0, dp: 5, dn: 0 }), true); // sin bajas y con alzas: sin límite, cuenta
  assert.equal(entraEnLista('potencia-medianos', { pos: 5, neg: 0, dp: 5, dn: 0 }), false);
});
test('las apariciones cuentan campañas de 15 a 60 días que terminan en el cierre', () => {
  const cierre = Date.UTC(2026, 10, 29), rets = new Map();
  for (let i = 0; i < 60; i++) rets.set(cierre - i * DIA, i % 2 ? -1 : 2); // P = 2 siempre que hay ambos
  const r = aparicionesLista('potencia-lideres', rets, cierre);
  assert.equal(r.evaluables, 46);
  assert.equal(r.apariciones, 46);
  assert.equal(aparicionesLista('potencia-medianos', rets, cierre).apariciones, 0);
});
test('rutas: seis listas, tres ramas y dos modos; un solo esquema de dirección, leído y escrito en nucleo-regla.mjs', () => {
  assert.equal(LISTAS.length, 6);
  assert.deepEqual(RAMAS.map((r) => r[0]), ['campana', 'potencia', 'constancia']);
  assert.deepEqual(MODOS.map((m) => m[1]), ['Líderes', 'Medianos']);
  assert.equal(listaDeRuta('mercado/empresas/'), 'campana-lideres');
  assert.equal(listaDeRuta('mercado/cripto/constancia/medianos/'), 'constancia-medianos');
  assert.equal(listaDeRuta('mercado/fondos/potencia/medianos/'), 'potencia-medianos');
  assert.equal(listaDeRuta('mercado/empresas/potencia/lideres/AAPL/'), 'potencia-lideres');
  assert.equal(urlLista('empresas', 'campana-lideres'), 'mercado/empresas/campana/lideres/');
  assert.equal(urlLista('cripto', 'constancia-medianos', 'BTC-USD'), 'mercado/cripto/constancia/medianos/BTC-USD/');
  assert.equal(urlTodas('empresas'), 'mercado/empresas/todas/');
  assert.equal(urlTodas('empresas', 'SHAZ'), 'mercado/empresas/todas/SHAZ/');
  assert.equal(rutaMercado('mercado/empresas/todas/').nivel, 'todas');
  assert.deepEqual(rutaMercado('mercado/cripto/todas/BTC-USD/').codigo, 'BTC-USD');
  assert.equal(rutaMercado('mercado/empresas/campana/').nivel, 'rama');
  assert.equal(rutaMercado('mercado/').nivel, 'mercado');
  assert.equal(rutaMercado('mercado/stock/AAPL/'), null); // el esquema anterior no abre
});

test('el botón maestro «Todos» tiene su dirección y la de cada uno de los 21 (megareto, módulo 2)', () => {
  assert.deepEqual(rutaMercado('mercado/todos/'), { nivel: 'maestro', grupo: null, clave: null });
  assert.deepEqual(rutaMercado('mercado/todos'), { nivel: 'maestro', grupo: null, clave: null });
  assert.deepEqual(rutaMercado('mercado/todos/empresas/campana-lideres/'), { nivel: 'maestro', grupo: 'empresas', clave: 'campana-lideres' });
  assert.deepEqual(rutaMercado('mercado/todos/cripto/todas/'), { nivel: 'maestro', grupo: 'cripto', clave: 'todas' });
  assert.equal(rutaMercado('mercado/todos/empresas/no-existe/'), null, 'una clave que no es de las 7 no abre');
  assert.equal(rutaMercado('mercado/todos/otro-grupo/todas/'), null, 'un grupo fuera de los tres no abre');
  assert.equal(urlMaestro(), 'mercado/todos/');
  assert.equal(urlMaestro('fondos', 'potencia-medianos'), 'mercado/todos/fondos/potencia-medianos/');
  assert.equal(CLAVES_TODOS_MAESTRO.length, 7, 'las seis listas y «todas»');
});
