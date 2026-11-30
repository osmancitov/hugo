// «Todos»: el pulso de todo el catálogo de un grupo, con un solo flujo en vivo y una tabla que solo toca las celdas que cambian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const mon = leer('app/monitor.mjs'), idx = leer('index.html'), gen = leer('app/generar-rutas-mercado.mjs');
test('la ruta /todos/ y sus tres grupos existen en la página y en el generador', () => {
  assert.ok(idx.includes('^todos(?:\\/(empresas|fondos|cripto)(?:\\/([^\\/]+))?)?\\/?$'));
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
test('Todos es la página de lista de siempre con otro conjunto de activos, y su activo elegido vive en la misma página', () => {
  assert.ok(idx.includes("CONJUNTO_FIJO=ids;PAGINA_FIJA={nombre:'Todos',todos:true,"));
  assert.ok(idx.includes('vistaMercado(activo?mercado+\':\'+activo:null,30,grupo)'));
  assert.ok(idx.includes('rutaTodos(todM[1]||null,todM[2]?decodeURIComponent(todM[2]):null)'));
  assert.ok(!idx.includes('mod.entrar(cMon'), 'Todos ya no arma un monitor propio');
});
test('el detalle de un activo vive en /todos/<grupo>/<código>/ (sin repetir stock o empresas), generado por el mismo generador', () => {
  assert.ok(mon.includes('function hrefFicha') && mon.includes("fichaGeneral ? 'todos/'"));
  assert.ok(!/RAIZ \+ 'mercado\/' \+ (mercado|\(a\.grupo)/.test(mon), 'los enlaces de activo salen de hrefFicha');
  assert.ok(gen.includes('todos/${grupoDe(m, cod)}/${cod}/'));
  assert.ok(fs.existsSync(new URL('../todos/empresas/SHAZ/index.html', import.meta.url)));
  assert.ok(!fs.existsSync(new URL('../todos/empresas/stock', import.meta.url)));
});
test('la página de activo y la gráfica antigua ya no existen, ni el título grande de las páginas de lista', () => {
  for (const rastro of ['function radiografia', 'function radiografiaVertical', 'function preparar', 'function cargarRegistros(', 'sinGrafica', 'Grosor = volumen/precio', 'v/p`', 'Variación diaria · $', 'sinRanking', 'rotuloPagina', 'tit-pagina', "sec('mercado-titulo')"])
    assert.ok(!idx.includes(rastro), 'sin rastro: ' + rastro);
});
