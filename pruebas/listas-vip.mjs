// Listas VIP del menú Mercado: criterio de cada lista (Líderes: valor >= 1; Medianos: cerca de 1) y rutas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { entraEnLista, valorVentana, LISTAS, listaDeRuta, urlEntradaLista, RAMAS, MODOS } from '../app/modulos/nucleo-regla.mjs';
import { aparicionesLista } from '../app/modulos/listas-vip.mjs';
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
test('rutas: seis listas, tres ramas y dos modos; Campaña Líderes y Constancia Medianos conservan su dirección', () => {
  assert.equal(LISTAS.length, 6);
  assert.deepEqual(RAMAS.map((r) => r[0]), ['campana', 'potencia', 'constancia']);
  assert.deepEqual(MODOS.map((m) => m[1]), ['Líderes', 'Medianos']);
  assert.equal(listaDeRuta('mercado/empresas/'), 'campana-lideres');
  assert.equal(listaDeRuta('constancia/cripto/'), 'constancia-medianos');
  assert.equal(listaDeRuta('potencia-medianos/fondos/'), 'potencia-medianos');
  assert.equal(listaDeRuta('potencia/stock/AAPL/'), 'potencia-lideres');
  assert.equal(urlEntradaLista('campana-lideres'), 'mercado/campana/lideres/');
  assert.equal(urlEntradaLista('constancia-medianos'), 'constancia/');
});
