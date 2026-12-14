// «Todas»: la página de lista con todo el catálogo del grupo, sin ranking; un solo flujo en vivo y una tabla que solo toca las celdas que cambian.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generar } from '../app/generar-rutas-mercado.mjs';
const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const mon = leer('app/monitor.mjs'), idx = leer('index.html'), gen = leer('app/generar-rutas-mercado.mjs');
const raiz = fileURLToPath(new URL('../', import.meta.url));
// Las entradas se verifican generadas EN MEMORIA (escribir:false): los archivos de mercado/ son gitignored
// y no existen en un clon limpio; con existsSync la prueba dependía de haber corrido el generador antes.
test('«Todas» es el último eslabón de la cadena: mercado/<grupo>/todas/[<código>/]', () => {
  assert.ok(gen.includes('urlTodas(g)'));
  const { paginas } = generar(raiz, { escribir: false });
  assert.ok(paginas.has('mercado/empresas/todas/') && paginas.has('mercado/fondos/todas/') && paginas.has('mercado/cripto/todas/'), 'las tres páginas «Todas» se generan');
  assert.ok(!fs.existsSync(new URL('../todos', import.meta.url)), 'la rama /todos/ ya no existe');
  assert.ok(!idx.includes('rutaTodos') && !idx.includes("RAIZ + 'todos'"), 'sin rastro de la rama /todos/ en la página');
});
test('«Todas» usa un solo flujo global y no pide las listas del Observatorio', () => {
  assert.ok(leer('app/modulos/flujos-binance.mjs').includes('!miniTicker@arr') && mon.includes('elegirFlujo'), 'el flujo global vive en la decisión de los flujos y el monitor la usa');
  assert.ok(/flujoGlobal \? null : traerJSON/.test(mon));
  assert.ok(!/@miniTicker'\)?\s*\.join/.test(mon));
});
test('la tabla del Monitor se actualiza por celdas y las barras de referencia no vuelven', () => {
  assert.ok(mon.includes('function nuevaFila') && mon.includes('function nuevaTabla'));
  assert.ok(!mon.includes('selloRefs') && !mon.includes('mv-barras'));
  assert.ok(idx.includes('<details open>') || mon.includes('<details open>') || mon.includes("'details'"));
});
test('Todas es la página de lista de siempre con todo el catálogo del grupo, con «Ranking actual» (30-nov-2026, pedido del dueño)', () => {
  assert.ok(idx.includes("CONJUNTO_FIJO=ids;PAGINA_FIJA={nombre:nombreTodas(mu.grupo),todos:true,"), 'el nombre visible sigue al grupo («Todas» las empresas, «Todos» los fondos y los cripto)');
  assert.ok(leer('app/modulos/nucleo-regla.mjs').includes("export const nombreTodas = (grupo) => (grupo === 'empresas' ? 'Todas' : 'Todos')"), 'nombreTodas vive en nucleo-regla.mjs');
  assert.ok(idx.includes('const enTodas=Boolean(PAGINA_FIJA?.todos)'), 'la vista sabe cuándo está en Todas');
  assert.ok(idx.includes("const cLista=sec('mercado-lista')") && idx.includes('cLista.append(tituloLista)'), 'el Ranking actual también corona «Todas»');
  assert.ok(/PAGINA_FIJA\?\.todos\)\{[^}]*cargarNucleo\('stock'\)/.test(idx.replace(/\n/g,'')), 'el Av. del ranking en «Todas» son las apariciones reales en el núcleo, no una marca plana');
  assert.ok(idx.includes('vistaMercado(mu.codigo?claseRuta+\':\'+mu.codigo:null,30,g2Ruta)'), 'el mismo módulo de las demás listas');
});
test('la tabla en vivo elige en el sitio, sin saltar a la ficha, en todas las páginas (30-nov-2026, pedido del dueño)', () => {
  assert.ok(idx.includes("montarMonitorLista(cMon,PAGINA_FIJA?.conjunto?null:grupo2,(id)=>elegido(id,'mon'))"), 'la página pasa al monitor la elección en el sitio en TODAS las páginas de lista, no solo en «Todas»');
  assert.ok(idx.includes('.then(()=>marcarMonitor?.(sel||null))'), 'la elección con la que se entró queda marcada en la tabla');
  assert.ok(!idx.includes("elegido(id,'mon'):null"), 'ninguna página de lista se queda sin elección por fila (campaña medianos y demás, 30-nov-2026)');
  assert.ok(mon.includes('seleccionar = opciones.alElegirActivo || null'), 'el monitor recibe la elección');
  assert.ok(mon.includes("tr.classList.add('elegible')") && mon.includes('alPulsar'), 'la fila entera es elegible');
  assert.ok(mon.includes('function marcarActivo(id)') && mon.includes('return { marcar: marcarActivo }'), 'la página refleja en la tabla el activo elegido');
  assert.ok(/function marcarActivo\(id\) \{[\s\S]*?\n\}\nexport function entrar/.test(mon), 'marcarActivo queda fuera de montar(), al alcance de entrar (regresión 30-nov-2026)');
  assert.ok(idx.includes('marcarMonitor?.(id||null)'), 'elegir en la página marca la fila de la tabla');
  assert.ok(mon.includes("det.className = 'grupo-tabla'") && mon.includes('.grupo-tabla > summary'), 'el encabezado «grupo · n» lleva aire y formato');
  assert.ok(idx.includes('.mercado-bloque.mercado-monitor { margin-top: 2.2rem; }'), 'aire entre el ranking y el Balance del mes: el CSS del monitor (margin:0) no aplana el bloque (30-nov-2026, pedido del dueño)');
});
test('el detalle de un activo vive en mercado/<grupo>/todas/<código>/, generado por el mismo generador', () => {
  assert.ok(mon.includes('function hrefFicha') && mon.includes('fichaGeneral ? `mercado/${g}/todas/`'));
  assert.ok(gen.includes('urlTodas(g, cod)'));
  assert.ok(generar(raiz, { escribir: false }).paginas.has('mercado/empresas/todas/SHAZ/'), 'la ficha de cada activo en «Todas» se genera');
});
