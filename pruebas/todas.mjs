// «Todas»: la página de lista con todo el catálogo del grupo, sin ranking; un solo flujo en vivo y una tabla que solo toca las celdas que cambian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const mon = leer('app/monitor.mjs'), idx = leer('index.html'), gen = leer('app/generar-rutas-mercado.mjs');
test('«Todas» es el último eslabón de la cadena: mercado/<grupo>/todas/[<código>/]', () => {
  assert.ok(gen.includes('urlTodas(g)'));
  assert.ok(fs.existsSync(new URL('../mercado/empresas/todas/index.html', import.meta.url)));
  assert.ok(fs.existsSync(new URL('../mercado/fondos/todas/index.html', import.meta.url)));
  assert.ok(fs.existsSync(new URL('../mercado/cripto/todas/index.html', import.meta.url)));
  assert.ok(!fs.existsSync(new URL('../todos', import.meta.url)), 'la rama /todos/ ya no existe');
  assert.ok(!idx.includes('rutaTodos') && !idx.includes("RAIZ + 'todos'"), 'sin rastro de la rama /todos/ en la página');
});
test('«Todas» usa un solo flujo global y no pide las listas del Observatorio', () => {
  assert.ok(mon.includes('!miniTicker@arr'));
  assert.ok(/flujoGlobal \? null : traerJSON/.test(mon));
  assert.ok(!/@miniTicker'\)?\s*\.join/.test(mon));
});
test('la tabla se actualiza por celdas y las referencias REST se renuevan por vencimiento', () => {
  assert.ok(mon.includes('function nuevaFila') && mon.includes('function nuevaTabla'));
  assert.ok(mon.includes('selloRefs'));
  assert.ok(idx.includes('<details open>') || mon.includes('<details open>') || mon.includes("'details'"));
});
test('Todas es la página de lista de siempre con todo el catálogo del grupo, sin «Ranking actual»', () => {
  assert.ok(idx.includes("CONJUNTO_FIJO=ids;PAGINA_FIJA={nombre:nombreTodas(mu.grupo),todos:true,"), 'el nombre visible sigue al grupo («Todas» las empresas, «Todos» los fondos y los cripto)');
  assert.ok(leer('app/modulos/nucleo-regla.mjs').includes("export const nombreTodas = (grupo) => (grupo === 'empresas' ? 'Todas' : 'Todos')"), 'nombreTodas vive en nucleo-regla.mjs');
  assert.ok(idx.includes('const enTodas=Boolean(PAGINA_FIJA?.todos)'), 'la vista sabe cuándo está en Todas');
  assert.ok(idx.includes('if(!enTodas)cLista.append(tituloLista)'), 'sin «Ranking actual» en Todas');
  assert.ok(idx.includes('vistaMercado(mu.codigo?claseRuta+\':\'+mu.codigo:null,30,g2Ruta)'), 'el mismo módulo de las demás listas');
});
test('el detalle de un activo vive en mercado/<grupo>/todas/<código>/, generado por el mismo generador', () => {
  assert.ok(mon.includes('function hrefFicha') && mon.includes('fichaGeneral ? `mercado/${g}/todas/`'));
  assert.ok(gen.includes('urlTodas(g, cod)'));
  assert.ok(fs.existsSync(new URL('../mercado/empresas/todas/SHAZ/index.html', import.meta.url)));
});
