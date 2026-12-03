import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { partirIndice, reubicarImportaciones, entrada, generar, GRUPOS } from '../app/generar-rutas-mercado.mjs';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('index.html se parte en estilos, shell y script module', () => {
  const p = partirIndice(html);
  assert.ok(p.css.includes('.camp-dia'));
  assert.ok(p.js.includes('async function ruta()'));
  assert.ok(p.medio.includes('<main id="app">'));
});
test('las importaciones del script pasan a ser relativas a app/', () => {
  const j = reubicarImportaciones("import { a } from './app/modulos/x.mjs?v=1';\nimport { b } from './visor-rachas.mjs?v=10';\nconst r = import('./app/modulos/y.mjs');");
  assert.ok(j.includes("from './modulos/x.mjs?v=1'"));
  assert.ok(j.includes("from '../visor-rachas.mjs?v=10'"));
  assert.ok(j.includes("import('./modulos/y.mjs')"));
  assert.ok(!/['"]\.\/app\//.test(reubicarImportaciones(partirIndice(html).js)));
});
test('cada dirección tiene entrada mínima con base, og propio y los mismos archivos compartidos', () => {
  const { paginas, base } = generar(raiz, { escribir: false });
  assert.equal(base, '/hugo/');
  assert.ok(paginas.has('mercado/'));
  for (const g of GRUPOS) assert.ok(paginas.has(`mercado/${g}/`));
  const gme = paginas.get('mercado/empresas/campana/lideres/GME/');
  assert.ok(gme.includes('<base href="/hugo/">'));
  assert.ok(gme.includes('<title>GME · campana-lideres · Observatorio Bursátil</title>'));
  assert.ok(gme.includes('content="https://osmancitov.github.io/hugo/mercado/empresas/campana/lideres/GME/"'));
  assert.ok(paginas.has('mercado/empresas/todas/') && paginas.has('mercado/empresas/todas/GME/'));
  assert.ok(paginas.has('mercado/todos/'), 'la página del botón maestro «Todos»');
  const mst = paginas.get('mercado/todos/fondos/todas/');
  assert.ok(mst, 'cada uno de los 3 tiene su entrada');
  assert.ok(mst.includes('<title>Fondos · Todos · Mercado · Observatorio Bursátil</title>'));
  assert.ok(mst.includes('<base href="/hugo/">') && mst.includes('app/observatorio.mjs?v='));
  assert.equal([...paginas.keys()].filter((r) => r.startsWith('mercado/todos/')).length, 4, 'la del maestro y las 3');
  assert.ok(!paginas.has('mercado/todos/fondos/potencia-medianos/'), 'las combinaciones por lista ya no se generan');
  assert.ok(!paginas.has('mercado/stock/GME/'), 'el esquema anterior no se genera');
  assert.ok(/<script type="module" src="app\/observatorio\.mjs\?v=[0-9a-f]{10}"><\/script>/.test(gme));
  assert.ok(gme.length < 20000);
  assert.ok(!gme.includes('async function ruta()'));
});
test('el botón maestro «Todos» sale en el menú Mercado y su página junta los 3', () => {
  assert.ok(html.includes("botonNav(navCat,'Todos',RAIZ+urlMaestro(),false)"), 'el botón maestro junto a Empresas, Fondos y Cripto');
  assert.ok(html.includes('function vistaMaestro(mu)') && html.includes("if(mu.nivel==='maestro'){vistaMaestro(mu);return;}"), 'la página del maestro se monta al entrar a su dirección');
  assert.ok(html.includes("if(mu.nivel==='maestro'){fija('Todos',RAIZ+'mercado/')"), 'la cadena encendida: Mercado → Todos');
  assert.ok(html.includes('CONJUNTO_FIJO = IDS_TODOS_MAESTRO') && html.includes("maestro: true"), 'la página del maestro es la lista de los 3 como activos (simplificación del dueño, 3-dic-2026), no un índice de enlaces');
  assert.ok(!html.includes("className = 'maestro-lista'"), 'sin el índice de enlaces del módulo 2');
});
test('el enrutador usa direcciones limpias de Mercado y no deja restos del formato antiguo', () => {
  assert.ok(!html.includes('unificada/30d'));
  assert.ok(!html.includes("'#/unificada"));
  assert.ok(html.includes("const urlMercado = "));
});
