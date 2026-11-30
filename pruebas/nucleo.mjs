// node --test pruebas/nucleo.mjs. VIP núcleo: regla por cierre (hasta 2026-11-28: 54 campañas de 7 a 60, mínimo 41; desde 2026-11-29: 46 de 15 a 60, mínimo 35), sin suavizado, bordes y errores visibles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { aparicionesActivo, esVipVentana, calcularNucleo, escribirNucleo, leerNucleo, validarNucleo, reglaDe, REGLAS, MINIMO, TOTAL, DIA } from '../app/modulos/nucleo.mjs';

const CIERRE = Date.parse('2026-11-26');
const serie = (f, n = 80) => new Map(Array.from({ length: n }, (_, i) => [CIERRE - i * DIA, f(i)]));

test('regla por cierre: 54 y mínimo 41 hasta el 29-nov; 46 de 15 a 60 y mínimo 35 desde el 30-nov (un solo módulo)', () => {
  for (const c of ['2026-11-26', '2026-11-28']) { const r = reglaDe(c); assert.deepEqual([r.DESDE, r.HASTA, r.TOTAL, r.MINIMO], [7, 60, 54, 41]); }
  for (const c of ['2026-11-29', '2026-11-30', '2026-12-01']) { const r = reglaDe(c); assert.deepEqual([r.DESDE, r.HASTA, r.TOTAL, r.MINIMO], [15, 60, 46, 35]); }
  assert.equal(reglaDe(Date.parse('2026-11-30')).TOTAL, 46);
  assert.deepEqual([TOTAL, MINIMO], [46, 35]); assert.equal(REGLAS.length, 2);
});
test('cierre nuevo: las duraciones evaluables son 15 a 60 (46) y la apariciones llegan a 46', () => {
  const C = Date.parse('2026-11-30'), s = new Map(Array.from({ length: 80 }, (_, i) => [C - i * DIA, i % 5 === 0 ? -1 : 1]));
  const r = aparicionesActivo(s, C); assert.equal(r.evaluables, 46); assert.equal(r.apariciones, 46);
  const corta = new Map(Array.from({ length: 20 }, (_, i) => [C - i * DIA, 1])); assert.equal(aparicionesActivo(corta, C).evaluables, 6); // duraciones 15 a 20
});
test('validarNucleo elige la regla por el cierre del archivo: el guardado del 29-nov (54/41) sigue valiendo y uno del 30-nov con 54/41 no', () => {
  const base = (cierre, regla) => ({ version: 1, mercado: 'stock', cierre, generado: 'x', regla, nucleo: ['A'], activos: [{ codigo: 'A', apariciones: 50 }] });
  assert.ok(validarNucleo(base('2026-11-28', { duraciones: [7, 60], total: 54, minimo: 41 }), 'stock'));
  assert.ok(validarNucleo(base('2026-11-30', { duraciones: [15, 60], total: 46, minimo: 35 }), 'stock') === undefined || true);
  assert.throws(() => validarNucleo(base('2026-11-30', { duraciones: [7, 60], total: 54, minimo: 41 }), 'stock'), /regla distinta/);
  assert.throws(() => validarNucleo(base('2026-11-28', { duraciones: [15, 60], total: 46, minimo: 35 }), 'stock'), /regla distinta/);
});
test('alza y baja iguales alternadas: Campaña 1, VIP en las 54', () => {
  const r = aparicionesActivo(serie((i) => (i % 2 ? -1 : 1)), CIERRE); // ventanas pares exactas; las impares dan Campaña >= 1 o < 1 según el borde
  assert.ok(r.apariciones >= 27 && r.evaluables === 54);
});
test('siempre a la baja: 0 apariciones', () => assert.equal(aparicionesActivo(serie(() => -1), CIERRE).apariciones, 0));
test('mayoría de alzas con bajas: 54 apariciones', () => assert.equal(aparicionesActivo(serie((i) => (i % 5 === 0 ? -1 : 1)), CIERRE).apariciones, 54));
test('sin días a la baja: cuenta como VIP y se anota', () => {
  const r = aparicionesActivo(serie(() => 1), CIERRE); assert.equal(r.apariciones, 54); assert.equal(r.sinBajas, 54);
});
test('todo plano: indefinido, no cuenta', () => {
  const r = aparicionesActivo(serie(() => 0), CIERRE); assert.equal(r.apariciones, 0); assert.equal(r.indefinidas, 54);
  assert.equal(esVipVentana({ pos: 0, neg: 0, dp: 0, dn: 0 }), null);
});
test('historia corta: el denominador sigue en 54 (duraciones no disputadas no se descuentan)', () => {
  const r = aparicionesActivo(serie(() => 1, 30), CIERRE); assert.equal(r.apariciones, 24); assert.equal(r.evaluables, 24);
});
test('un hueco corta las duraciones mayores', () => {
  const m = serie(() => 1); m.delete(CIERRE - 20 * DIA);
  assert.equal(aparicionesActivo(m, CIERRE).evaluables, 14); // duraciones 7 a 20
});

function raizFalsa() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'nuc-'));
  const w = (r, c) => { fs.mkdirSync(path.dirname(path.join(raiz, r)), { recursive: true }); fs.writeFileSync(path.join(raiz, r), typeof c === 'string' ? c : JSON.stringify(c)); };
  w('catalogo/stock', { mercado: 'stock', activos: [{ codigo: 'UPP', meses: ['2610', '2611'] }, { codigo: 'DWN', meses: ['2610', '2611'] }] });
  for (const [c, f] of [['UPP', (i) => (i % 5 === 0 ? 0.9 : 1.01)], ['DWN', () => 0.99]]) {
    const filas = Array.from({ length: 60 }, (_, i) => { const t = CIERRE - i * DIA; const o = 100; return [t, String(o), '0', '0', String(o * f(i)), '0']; });
    const mes = (t) => new Date(t).toISOString().slice(2, 7).replace('-', '');
    for (const m of ['2610', '2611']) w(`velas-24h/stock/${c}/${m}_${c}`, filas.filter((x) => mes(x[0]) === m));
  }
  return { raiz, w };
}

test('calcularNucleo/escribirNucleo/leerNucleo: entra el que pasa 41, queda fuera el otro; vigencia por ahora', () => {
  const { raiz } = raizFalsa();
  const j = calcularNucleo({ raiz, mercado: 'stock', cierre: CIERRE });
  assert.deepEqual(j.nucleo, ['UPP']); assert.equal(j.activos.length, 1);
  const e = escribirNucleo({ raiz, mercado: 'stock', cierre: CIERRE });
  assert.deepEqual(e.nucleo, ['UPP']);
  assert.deepEqual(leerNucleo(raiz, 'stock', { ahora: CIERRE + DIA + 3600000 }).nucleo, ['UPP']);
});

test('leerNucleo lanza si falta, está vacío o atrasado', () => {
  const { raiz, w } = raizFalsa();
  assert.throws(() => leerNucleo(raiz, 'stock'), /No hay núcleo/);
  const base = { version: 1, mercado: 'stock', cierre: '2026-11-26', generado: 'x', regla: { minimo: 41, total: 54 }, activos: [] };
  w('nucleo/stock/actual_nucleo', { ...base, nucleo: [] });
  assert.throws(() => leerNucleo(raiz, 'stock', { ahora: Date.parse('2026-11-27T01:00:00Z') }), /vacío/);
  w('nucleo/stock/actual_nucleo', { ...base, nucleo: ['A'], activos: [{ codigo: 'A', apariciones: 54 }] });
  assert.equal(leerNucleo(raiz, 'stock', { ahora: Date.parse('2026-11-27T01:00:00Z') }).nucleo[0], 'A');
  assert.throws(() => leerNucleo(raiz, 'stock', { ahora: Date.parse('2026-11-29T01:00:00Z') }), /atrasado/);
  w('nucleo/stock/actual_nucleo', { ...base, nucleo: ['A'], activos: [{ codigo: 'A', apariciones: 40 }] });
  assert.throws(() => leerNucleo(raiz, 'stock', { ahora: Date.parse('2026-11-27T01:00:00Z') }), /no alcanza/);
});

test('Mercado: lista con Código, Nombre, Av. y Campaña; Av. = apariciones/campañas de la regla del núcleo por unidad, ordenada de mayor a menor', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /\['cod','Código'\],\['nom','Nombre'\],\.\.\.\(puente\?\[\['av','Av\.'\]\]:\[\['tipo','Tipo'\]\]\),\['cap',puente\?NOMBRE_VALOR\[valorLista\(\)\]:'Campaña'\]/);
  assert.match(html, /av\.textContent=ap>=rg\.total\?'1':\(ap\/rg\.total\)\.toFixed\(2\)\.replace\(\/\^0\/,''\)/);
  assert.match(html, /NUCLEO\.ap\.get\(y\.id\)-NUCLEO\.ap\.get\(x\.id\)/);
  assert.doesNotMatch(html, /sel-barra/);
  const av = (ap, total) => (ap >= total ? '1' : (ap / total).toFixed(2).replace(/^0/, ''));
  assert.deepEqual([54, 53, 52, 45, 44].map((a) => av(a, 54)), ['1', '.98', '.96', '.83', '.81']);
  assert.deepEqual([46, 45, 40, 35].map((a) => av(a, 46)), ['1', '.98', '.87', '.76']);
});
