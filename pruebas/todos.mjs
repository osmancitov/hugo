// «Todos»: el pulso de todo el catálogo de un grupo, con un solo flujo en vivo y una tabla que solo toca las celdas que cambian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const mon = leer('app/monitor.mjs'), idx = leer('index.html'), gen = leer('app/generar-rutas-mercado.mjs');
test('la ruta /todos/ y sus tres grupos existen en la página y en el generador', () => {
  assert.ok(idx.includes('^todos(?:\\/(empresas|fondos|cripto)(?:\\/(stock|cripto)\\/([^\\/]+))?)?\\/?$'));
  assert.ok(idx.includes('async function rutaTodos(grupo,'));
  assert.ok(idx.includes("RAIZ + 'todos'"));
  assert.ok(gen.includes('todos'));
  assert.ok(/\|todos\)/.test(idx.split('\n').find((l) => l.startsWith('const RAIZ'))), 'RAIZ reconoce la carpeta todos');
});
test('«Todos» usa un solo flujo global y no pide las listas del Observatorio', () => {
  assert.ok(mon.includes('!miniTicker@arr'));
  assert.ok(/flujoGlobal \? null : traerJSON/.test(mon));
  assert.ok(!/@miniTicker'\)?\s*\.join/.test(mon));
});
test('la tabla se actualiza por celdas y las referencias REST se renuevan por vencimiento', () => {
  assert.ok(mon.includes('function nuevaFila') && mon.includes('function nuevaTabla'));
  assert.ok(mon.includes('selloRefs'));
  assert.ok(idx.includes('<details open>') || mon.includes('<details open>') || mon.includes("'details'"));
});
test('el pulso va arriba y la tabla debajo', () => {
  assert.ok(idx.includes("const cMon=sec('mercado-monitor'),cTick=sec('mercado-ticker')"));
});
test('el detalle de un activo de Todos y de Posiciones vive en /todos/<grupo>/<mercado>/<código>/, sin pasar por ninguna lista', () => {
  assert.ok(mon.includes('function hrefFicha') && mon.includes("fichaGeneral ? 'todos/'"));
  assert.ok(!/RAIZ \+ 'mercado\/' \+ (mercado|\(a\.grupo)/.test(mon), 'los enlaces de activo salen de hrefFicha');
  assert.ok(/fichaGeneral:true,lista:'todos'/.test(idx) && idx.includes('fichaGeneral:Boolean(CONJUNTO_FIJO)'));
  assert.ok(idx.includes('rutaTodos(todM[1]||null,todM[2]'));
  assert.ok(gen.includes('todos/${grupoDe(m, cod)}/${m}/${cod}/'));
  assert.ok(fs.existsSync(new URL('../todos/empresas/stock/SHAZ/index.html', import.meta.url)));
});
