// Grupos de conjunto fijo SOX y QQQ: direcciones, códigos del catálogo y ids por mercado (sin choque con cripto: STX, BB).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CONJUNTOS, CLAVES_CONJUNTO, idsConjunto } from '../app/modulos/conjuntos.mjs';
import { rutaMercado, urlConjunto } from '../app/modulos/nucleo-regla.mjs';
import { generar } from '../app/generar-rutas-mercado.mjs';
const raiz = fileURLToPath(new URL('../', import.meta.url));
const cat = (m) => JSON.parse(fs.readFileSync(new URL('../registros/catalogo/' + m, import.meta.url), 'utf8')).activos;
test('cada código de SOX y QQQ es una empresa del catálogo de stocks, sin repetidos', () => {
  const stock = new Map(cat('stock').map((a) => [a.codigo, a]));
  for (const k of CLAVES_CONJUNTO) {
    const cods = CONJUNTOS[k].codigos;
    assert.equal(new Set(cods).size, cods.length, k + ' sin repetidos');
    for (const c of cods) assert.ok(stock.has(c), `${k}: ${c} está en el catálogo de stocks`);
  }
  assert.equal(CONJUNTOS.sox.codigos.length, 15);
  assert.equal(CONJUNTOS.sox.nombre, 'SOX'); // el nombre del índice
  assert.equal(CONJUNTOS.qqq.codigos.length, 36);
});
test('los ids llevan el mercado (stock:) y así un código repetido con cripto no se pisa', () => {
  const cripto = new Set(cat('cripto').map((a) => a.codigo));
  const repetidos = CONJUNTOS.qqq.codigos.filter((c) => cripto.has(c));
  assert.ok(repetidos.includes('STX'), 'STX (Seagate) también es un cripto: el id por mercado es necesario');
  for (const k of CLAVES_CONJUNTO) for (const id of idsConjunto(k)) assert.match(id, /^stock:/);
});
test('direcciones: mercado/sox/ y mercado/qqq/, con ficha y TODOS; no chocan con los grupos de siempre', () => {
  assert.deepEqual(rutaMercado('mercado/sox/'), { nivel: 'conjunto', grupo: 'sox', codigo: null });
  assert.deepEqual(rutaMercado('mercado/qqq/AAPL/'), { nivel: 'conjunto', grupo: 'qqq', codigo: 'AAPL' });
  assert.equal(urlConjunto('qqq'), 'mercado/qqq/');
  assert.equal(urlConjunto('sox', 'NVDA'), 'mercado/sox/NVDA/');
  assert.equal(rutaMercado('mercado/empresas/')?.nivel, 'grupo');
  const { paginas } = generar(raiz, { escribir: false });
  for (const r of ['mercado/sox/', 'mercado/qqq/', 'mercado/sox/TODOS/', 'mercado/qqq/STX/', 'mercado/sox/SKHY/']) assert.ok(paginas.has(r), r);
  assert.ok(paginas.get('mercado/qqq/').includes('<title>QQQ · Mercado · Observatorio Bursátil</title>'));
});
