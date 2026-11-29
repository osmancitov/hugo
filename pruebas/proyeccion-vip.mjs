import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { oscilacion, proyectarActivo, calcularProyeccion, escribirProyeccion } from '../app/modulos/proyeccion-vip.mjs';
import { DIA } from '../app/modulos/nucleo.mjs';

const dms = (s) => Date.parse(`${s}T00:00:00Z`);
test('oscilación: una onda pura de periodo 5 se extrapola exacta con factor 1', () => {
  const f = (k) => 2 + 3 * Math.cos(2 * Math.PI * k / 5 + 0.7);
  const y = Array.from({ length: 14 }, (_, k) => f(k - 14));
  assert.ok(Math.abs(oscilacion(y, 5, 1) - f(0)) < 1e-9);
  assert.ok(Math.abs(oscilacion(y, 5, 0) - y.reduce((a, b) => a + b) / 14) < 1e-9);
});
// velas sintéticas: sesión = apertura 100, cierre 100+x, máx/mín derivados; fines de semana y feriados con rango fijo
function velas(desde, hasta, f) {
  const m = new Map();
  for (let t = dms(desde); t <= dms(hasta); t += DIA) m.set(t, f(t));
  return m;
}
const plana = (t) => [100, 101, 103, 99];
test('jornada sin sesión (domingo 29 nov): media de días sin sesión; coherencia max>=cierre>=min y contiene 0', () => {
  const p = proyectarActivo(velas('2026-09-01', '2026-11-28', plana), dms('2026-11-29'));
  assert.ok(p);
  assert.equal(p.cierre, 1); assert.equal(p.maximo, 3); assert.equal(p.minimo, -1); assert.equal(p.posicion, 0.5);
  assert.equal(p.ajustado, false);
});
test('no usa la vela de D ni posteriores', () => {
  const a = velas('2026-09-01', '2026-11-28', plana);
  const b = velas('2026-09-01', '2026-12-05', (t) => (t >= dms('2026-11-29') ? [100, 150, 200, 50] : plana(t)));
  const c = new Map([...b].filter(([t]) => t < dms('2026-11-29'))); // lo que lee el paso diario
  assert.deepEqual(proyectarActivo(c, dms('2026-11-29')), proyectarActivo(a, dms('2026-11-29')));
});
test('jornada con sesión (lunes 30 nov): oscilación, máximo no baja del cierre ni de 0, mínimo no sube', () => {
  const v = velas('2026-09-01', '2026-11-29', (t) => { const k = Math.round(t / DIA); return [100, 100 - 5, 100 + 1, 100 - 6 - (k % 5)]; });
  const p = proyectarActivo(v, dms('2026-11-30'));
  assert.ok(p && p.maximo >= Math.max(0, p.cierre) && p.minimo <= Math.min(0, p.cierre));
  assert.ok(p.ref.cierre < 0);
});
test('sin historia suficiente o fuera del calendario: null, no inventa', () => {
  assert.equal(proyectarActivo(velas('2026-11-20', '2026-11-28', plana), dms('2026-11-29')), null);
  assert.equal(proyectarActivo(velas('2030-01-01', '2030-03-01', plana), dms('2030-03-02')), null);
});
test('escribirProyeccion no sobrescribe y marca emisión tras inicio de vela', () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'proy-'));
  fs.mkdirSync(path.join(raiz, 'nucleo/stock'), { recursive: true });
  const dir = path.join(raiz, 'velas-24h/stock/ABC'); fs.mkdirSync(dir, { recursive: true });
  const porMes = {};
  for (const [t, v] of velas('2026-08-20', '2026-11-28', plana)) { const k = new Date(t).toISOString().slice(2, 4) + new Date(t).toISOString().slice(5, 7); (porMes[k] ||= []).push([t, v[0], v[2], v[3], v[1]]); }
  for (const [k, a] of Object.entries(porMes)) fs.writeFileSync(path.join(dir, `${k}_ABC`), JSON.stringify(a));
  const ap = 54;
  fs.writeFileSync(path.join(raiz, 'nucleo/stock/261128_nucleo'), JSON.stringify({ version: 1, mercado: 'stock', cierre: '2026-11-28', nucleo: ['ABC'], activos: [{ codigo: 'ABC', apariciones: ap }], regla: { minimo: 41, total: 54 } }));
  const ahora = Date.parse('2026-11-30T00:10:00Z');
  const r1 = escribirProyeccion({ raiz, mercado: 'stock', dia: '2026-11-29', ahora });
  assert.equal(r1.escrito, true); assert.equal(r1.proyeccion.emitida_tras_inicio_de_vela, true);
  assert.equal(calcularProyeccion({ raiz, mercado: 'stock', dia: '2026-11-29', ahora: Date.parse('2026-11-28T23:00:00Z') }).emitida_tras_inicio_de_vela, false);
  const r2 = escribirProyeccion({ raiz, mercado: 'stock', dia: '2026-11-29', ahora: ahora + 3600000 });
  assert.equal(r2.escrito, false); assert.equal(r2.proyeccion.emitida_utc, r1.proyeccion.emitida_utc);
  assert.throws(() => calcularProyeccion({ raiz, mercado: 'stock', dia: '2026-12-02' }), /Falta el núcleo/);
  fs.rmSync(path.join(raiz, 'proyecciones'), { recursive: true });
  const mes = path.join(dir, '2611_ABC'), v = JSON.parse(fs.readFileSync(mes, 'utf8'));
  fs.writeFileSync(mes, JSON.stringify(v.filter((x) => x[0] < dms('2026-11-28')))); // proveedor atrasado: falta la vela del 28
  assert.throws(() => calcularProyeccion({ raiz, mercado: 'stock', dia: '2026-11-29', ahora }), /Sin ningún VIP proyectable/);
  fs.writeFileSync(mes, JSON.stringify(v));
  const n = path.join(raiz, 'nucleo/stock/261128_nucleo'), j = JSON.parse(fs.readFileSync(n, 'utf8'));
  fs.writeFileSync(n, JSON.stringify({ ...j, cierre: '2026-11-27' }));
  assert.throws(() => calcularProyeccion({ raiz, mercado: 'stock', dia: '2026-11-29', ahora }), /no 2026-11-28/);
});
test('flujo diario: la proyección corre después del núcleo y no esconde sus fallos', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/actualizacion-diaria.yml', import.meta.url), 'utf8');
  const i = y.indexOf('node .github/proyeccion-diaria.mjs');
  assert.ok(i > y.indexOf('node .github/nucleo-diario.mjs') && i > y.indexOf('node .github/historial-monitor.mjs'));
  assert.ok(!/continue-on-error:\s*true/.test(y.slice(y.lastIndexOf('- name:', i))));
});
test('método v2: una sola ventana de 14 sesiones para cierre, máximo y mínimo; sin sesión, media de 14', async () => {
  const m = await import('../app/modulos/proyeccion-vip.mjs');
  assert.equal(m.VERSION, 2);
  assert.deepEqual(m.METODO.sesion.ventanas, { cierre: 14, maximo: 14, minimo: 14 });
  assert.equal(m.METODO.sesion.periodo_sesiones, 5); assert.equal(m.METODO.sesion.factor, 0.5);
  assert.equal(m.METODO.sin_sesion.ventana, 14);
});
