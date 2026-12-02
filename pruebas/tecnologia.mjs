// Página Tecnología (2-dic-2026): SOX 15 (promedio de SOXS), SOXX y TQQQ en orden fijo, con la página de conjunto de SOXS debajo.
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
  assert.deepEqual(rutaMercado('mercado/tecnologia/'), { nivel: 'tecnologia', medida: null });
  assert.deepEqual(rutaMercado('mercado/tecnologia/soxx/'), { nivel: 'tecnologia', medida: 'soxx' });
  assert.deepEqual(rutaMercado('mercado/tecnologia/tqqq'), { nivel: 'tecnologia', medida: 'tqqq' });
  assert.equal(rutaMercado('mercado/tecnologia/otra/'), null);
  assert.equal(URL_TECNOLOGIA, 'mercado/tecnologia/');
  const { paginas } = generar(raiz, { escribir: false });
  assert.ok(paginas.get('mercado/tecnologia/').includes('<title>Tecnología · Mercado · Observatorio Bursátil</title>'));
  assert.ok(paginas.get('mercado/tecnologia/soxx/').includes('SOXX · Tecnología'));
  assert.ok(paginas.get('mercado/tecnologia/tqqq/').includes('TQQQ · Tecnología'));
});
test('SOX 15 usa los mismos 15 de SOXS; SOXX y TQQQ están en el catálogo', () => {
  assert.deepEqual(MIEMBROS, CONJUNTOS.soxs.codigos);
  const cat = new Set(JSON.parse(fs.readFileSync(new URL('../registros/catalogo/stock', import.meta.url), 'utf8')).activos.map((a) => a.codigo));
  for (const e of ETFS) assert.ok(cat.has(e.codigo), e.codigo);
  assert.equal(REFRESCO_MS, 5000);
});
test('orden fijo SOX 15, SOXX, TQQQ (las dos del SOX juntas) y promedio simple', () => {
  const bases = new Map(), precios = new Map();
  for (const c of MIEMBROS) { bases.set(c, 100); precios.set(c, c === 'AMD' ? 104 : 100); } // promedio = 4/15
  bases.set('SOXX', 100); precios.set('SOXX', 99); bases.set('TQQQ', 100); precios.set('TQQQ', 101);
  const r = medidas(precios, bases);
  assert.deepEqual(r.map((x) => x.id), ['sox15', 'SOXX', 'TQQQ']); // fijo, aunque TQQQ suba más
  assert.deepEqual(r.map((x) => x.codigo), ['SOX 15', 'SOXX', 'TQQQ']); // sin la B del token de Binance
  assert.ok(Math.abs(r[0].variacion - 4 / 15) < 1e-9);
  assert.equal(fmtVar(NaN).texto, '—');
});
test('sin dato el orden no cambia', () => {
  const r = medidas(new Map([['TQQQ', 101]]), new Map([['TQQQ', 100]]));
  assert.deepEqual(r.map((x) => x.id), ['sox15', 'SOXX', 'TQQQ']);
});
test('la página monta la tablita arriba de la vista de conjunto de SOXS', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const i = html.indexOf("if(mu.nivel==='tecnologia')");
  const trozo = html.slice(i, html.indexOf("if(mu.nivel!=='lista'", i));
  assert.ok(trozo.includes("idsConjunto('soxs')"), 'el conjunto es el de SOXS');
  assert.ok(trozo.includes('vistaMercado('), 'debajo va la misma página de conjunto (ranking, balance, barras, tabla en vivo)');
  assert.ok(trozo.includes('app/tecnologia.mjs?v=4'), 'la tablita se importa con su versión');
});
