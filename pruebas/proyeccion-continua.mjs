import test from 'node:test';
import assert from 'node:assert/strict';
import { proyectarSerie, serieCorrida, proyectarContinuas } from '../app/modulos/proyeccion-continua.mjs';
import { DIA } from '../app/modulos/nucleo.mjs';

const dms = (s) => Date.parse(`${s}T00:00:00Z`);
const velas = (f) => { const m = new Map(); for (let t = dms('2026-09-01'); t <= dms('2026-11-29'); t += DIA) m.set(t, f(t)); return m; };
const plana = () => [100, 101, 103, 99];
test('serie corrida: usa los 14 días anteriores a D, con y sin sesión, y salta los que no tienen vela', () => {
  const v = velas(plana); v.delete(dms('2026-11-25'));
  const s = serieCorrida([v], dms('2026-11-30'));
  assert.equal(s.length, 14);
  const b = serieCorrida([velas((t) => (t === dms('2026-11-29') ? [100, 150, 200, 50] : plana()))], dms('2026-11-29'));
  assert.ok(b.every((x) => Math.abs(x.c - 1) < 1e-9)); // la vela de D no entra
});
test('proyección de serie plana: cierre 1, máx 3, mín -1, dirección sube, franja 4', () => {
  const p = proyectarSerie(serieCorrida([velas(plana)], dms('2026-11-30')));
  assert.equal(p.cierre, 1); assert.equal(p.maximo, 3); assert.equal(p.minimo, -1); assert.equal(p.direccion, 'sube'); assert.equal(p.franja, 4);
});
test('coherencia: máx >= 0 y >= cierre; mín <= 0 y <= cierre', () => {
  const p = proyectarSerie(serieCorrida([velas((t) => [100, 95, 96, 90 - (t / DIA) % 5])], dms('2026-11-30')));
  assert.ok(p.maximo >= 0 && p.maximo >= p.cierre && p.minimo <= 0 && p.minimo <= p.cierre);
  assert.equal(p.direccion, 'baja');
});
test('promedio: el promedio de dos VIP opuestos da la media; grupos por tipo; sin vela de D-1 no se proyecta', () => {
  const a = velas(() => [100, 102, 104, 100]), b = velas(() => [100, 98, 100, 96]);
  const tipos = new Map([['A', 'empresa'], ['B', 'etf']]);
  const r = proyectarContinuas(new Map([['A', a], ['B', b]]), dms('2026-11-30'), tipos);
  assert.equal(r.promedio.todos.cierre, 0); assert.equal(r.promedio.todos.direccion, 'igual'); assert.equal(r.promedio.todos.n, 2);
  assert.equal(r.promedio.empresas.cierre, 2); assert.deepEqual(r.promedio.fondos.miembros, ['B']);
  const c = new Map(a); c.delete(dms('2026-11-29'));
  const r2 = proyectarContinuas(new Map([['A', c], ['B', b]]), dms('2026-11-30'), tipos);
  assert.deepEqual(r2.sin_proyeccion, ['A']); assert.ok(!r2.promedio.todos && !r2.promedio.empresas && r2.promedio.fondos);
});
