// Página Tecnología (2-dic-2026): SOX 15 (promedio de SOXS), SOXXB y TQQQB, ordenadas por la variación de hoy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { medidas, fmtVar, MIEMBROS, ETFS, REFRESCO_MS } from '../app/tecnologia.mjs';
import { CONJUNTOS } from '../app/modulos/conjuntos.mjs';
import { rutaMercado, URL_TECNOLOGIA } from '../app/modulos/nucleo-regla.mjs';
import { generar } from '../app/generar-rutas-mercado.mjs';
const raiz = fileURLToPath(new URL('../', import.meta.url));
test('dirección y página generada', () => {
  assert.deepEqual(rutaMercado('mercado/tecnologia/'), { nivel: 'tecnologia' });
  assert.equal(URL_TECNOLOGIA, 'mercado/tecnologia/');
  const { paginas } = generar(raiz, { escribir: false });
  assert.ok(paginas.get('mercado/tecnologia/').includes('<title>Tecnología · Mercado · Observatorio Bursátil</title>'));
});
test('SOX 15 usa los mismos 15 de SOXS; SOXX y TQQQ están en el catálogo', () => {
  assert.deepEqual(MIEMBROS, CONJUNTOS.soxs.codigos);
  const cat = new Set(JSON.parse(fs.readFileSync(new URL('../registros/catalogo/stock', import.meta.url), 'utf8')).activos.map((a) => a.codigo));
  for (const e of ETFS) assert.ok(cat.has(e.codigo), e.codigo);
  assert.equal(REFRESCO_MS, 5000);
});
test('orden por variación y promedio simple', () => {
  const bases = new Map(), precios = new Map();
  for (const c of MIEMBROS) { bases.set(c, 100); precios.set(c, c === 'AMD' ? 104 : 100); } // promedio = 4/15
  bases.set('SOXX', 100); precios.set('SOXX', 99); bases.set('TQQQ', 100); precios.set('TQQQ', 101);
  const r = medidas(precios, bases);
  assert.deepEqual(r.map((x) => x.id), ['TQQQ', 'sox15', 'SOXX']);
  assert.ok(Math.abs(r[1].variacion - 4 / 15) < 1e-9);
  assert.equal(fmtVar(NaN).texto, '—');
});
test('sin dato queda al final', () => {
  const r = medidas(new Map([['TQQQ', 101]]), new Map([['TQQQ', 100]]));
  assert.equal(r[0].id, 'TQQQ');
});
