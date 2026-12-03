import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const mod = fs.readFileSync(new URL('../app/monitor.mjs', import.meta.url), 'utf8');
test('el monitor se monta dentro de la página de cada lista, con módulo por import dinámico y sin botón propio', () => {
  assert.ok(!html.includes('id="monitor-enlace"')); // el Monitor ya no es un botón: cada lista trae el suyo
  assert.ok(html.includes("id=\"cimiento-enlace\"") && html.includes("rutaCimiento(Boolean(cimM[1]))"));
  assert.ok(html.includes("import(RAIZ+'app/monitor.mjs"));
  assert.ok(html.includes("monSalir();monSalir=()=>{};")); // al dejar el Monitor se cierra el WebSocket
  assert.ok(!html.includes("RAIZ + 'monitor'") && !html.includes('rutaMonitor'));
  assert.ok(!html.includes("'#/monitor"));
});
test('el módulo conserva las fuentes y reglas del Monitor (en vivo e historial) sin duplicarlas', () => {
  for (const f of ['archivoActualLista(lista', 'registros/catalogo/', 'registros/intradia/', 'registros/historial-monitor/', 'wss://data-stream.binance.vision/stream']) assert.ok(mod.includes(f), f);
  assert.match(mod, /export function entrar\(/);
  assert.match(mod, /export function salir\(/);
  assert.ok(mod.includes('if (cerrado) return;')); // sin reconexión tras salir
});
test('el filtro de grupo vale también para el día cerrado y se conserva con el día', () => {
  assert.ok(mod.includes("if (grupoFiltro && grupo.toLowerCase() !== grupoFiltro) continue;")); // en vivo
  assert.ok(mod.includes("if (grupoFiltro && g.toLowerCase() !== grupoFiltro) continue;")); // día cerrado
});
test('el día cerrado muestra solo la tabla (sin notas, resumen ni rótulo de estado) y el título es Monitor', () => {
  assert.ok(!mod.includes('resultadoGrupo') && !mod.includes('hist-nota') && !mod.includes('estado-historial'));
  assert.ok(mod.includes('<h1>Monitor</h1>'));
  assert.ok(!mod.includes('Monitor activos'));
});
test('lectura en vivo: la variación usa la base del día UTC y no hay columnas de mínimo y máximo', () => {
  assert.ok(!mod.includes('Mín / Máx') && !mod.includes('guardarExtremos') && !mod.includes('function extremo'));
  assert.ok(!mod.includes('.ext {'));
  assert.ok(mod.includes('/ a.base - 1) * 100')); // la tabla principal usa la base del día
  assert.ok(!mod.includes('a.altoSesion')); // no se acumula solo desde que se abre la página
});
test('Mercado: un activo del catálogo que no está en la lista se dibuja resaltado en Horizontes y Variación diaria con su propia serie', () => {
  assert.ok(html.includes("cargarHorizontesCampana(u,g2,id)"));
  assert.ok(html.includes("if (extra && !ids.includes(extra)) ids.push(extra);"));
  assert.ok(html.includes("gruposVar[id]='fuera';gruposHor[id]='fuera'"));
  assert.ok(html.includes("if(sel===id){aplicarExtra();pintarVar();pintarHor();}")); // al cambiar de selección vuelve a los datos de solo la lista
});
test('sin compatibilidad con enlaces antiguos: ni redirecciones de rachas/persistencia ni conversión de # dentro de Mercado', () => {
  assert.ok(!html.includes("hash==='#/stock/rachas'"));
  assert.ok(!html.includes("hash==='#/cripto/rachas'"));
  assert.ok(!html.includes("replaceState(null,'',RAIZ+location.hash)"));
});
test('variación actual: el cero va en gris y sin triángulo, sin cambiar los demás formatos', () => {
  const mod = fs.readFileSync(new URL('../app/monitor.mjs', import.meta.url), 'utf8');
  const src = mod.slice(mod.indexOf('function fmtVariacion(v) {'), mod.indexOf('async function traerJSON'));
  const f = new Function(src + '; return fmtVariacion;')();
  assert.deepEqual(f(0), { texto: '0.00 %', clase: 'igual' });
  assert.deepEqual(f(-0.002), { texto: '0.00 %', clase: 'igual' });
  assert.deepEqual(f(3.11), { texto: '▲ +3.11 %', clase: 'sube' });
  assert.deepEqual(f(0.04), { texto: '▲ +0.04 %', clase: 'sube' });
  assert.deepEqual(f(-1.14), { texto: '▼ -1.14 %', clase: 'baja' });
  assert.deepEqual(f(NaN), { texto: '—', clase: 'igual' });
});

test('cada barra lleva su tabla plegable «Ver tabla» (activo con enlace, precio, variación; cero gris sin triángulo); la tabla principal reemplaza a la barra del inicio del día', () => {
  assert.ok(mod.includes('tablasDeBarra(') && mod.includes('id="grupos"') && mod.includes("textContent = 'Ver tabla'"));
  assert.ok(mod.indexOf('id="mv-balance"') < mod.indexOf('id="grupos"') && mod.indexOf('id="grupos"') < mod.indexOf('id="mv-barras"')); // balance, tabla principal, barras
  const f = new Function(mod.slice(mod.indexOf('function fmtVariacion(v) {'), mod.indexOf('async function traerJSON')) + '; return fmtVariacion;')();
  assert.deepEqual(f(0), { texto: '0.00 %', clase: 'igual' });
  assert.deepEqual(f(0.003), { texto: '0.00 %', clase: 'igual' });
  assert.deepEqual(f(3.11), { texto: '▲ +3.11 %', clase: 'sube' });
  assert.deepEqual(f(-1.14), { texto: '▼ -1.14 %', clase: 'baja' });
});
test('lo que se ve en el Monitor no nombra a Binance', () => {
  assert.ok(!mod.includes("'Binance en vivo"));
});
test('Monitor lleva Balance del mes y las cinco barras en vivo, con referencia de inicio del día', () => {
  const m = fs.readFileSync(new URL('../app/monitor.mjs', import.meta.url), 'utf8');
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(m.includes("import { VENTANAS, nuevoBuffer"));
  assert.ok(m.includes('id="mv-balance"') && m.includes('id="mv-barras"'));
  assert.ok(m.includes('if (v.origen === \'base\') ref = a.base;'));
  assert.ok(m.includes('temporizar(refrescarRefsRest, 60000)'));
  assert.ok(m.includes('pintarBarras();\n  if (diaHistorial) return;')); // cada lectura de 5 s repinta las barras
  assert.ok(h.includes('balanceMes:(el,g)=>vistaBalanceGrupo(el,30,g)'));
  assert.ok(h.includes("textContent = 'Balance del mes'"));
});
test('al cambiar de lista dentro de la página, el ranking y lo de abajo se piden de la lista nueva: el núcleo se carga antes de usar la caché', () => {
  assert.match(html, /async function cargarCampana\(n\)\{\s*await cargarNucleoTodo\(\);/); // el núcleo se carga primero, también en la rama del maestro
  assert.ok(html.includes('if(campanaDatos[n])return campanaDatos[n];'), 'la caché por lista se usa solo después del núcleo');
});
test('Posiciones usa la página de lista con sus activos como conjunto fijo, sin duplicar secciones', () => {
  assert.ok(html.includes("CONJUNTO_FIJO=codigos.map(c=>c.includes(':')?c:'stock:'+c);PAGINA_FIJA={nombre:'Posiciones',url:()=>RAIZ+'cimiento/posiciones/'};vistaMercado(null,30,"));
  assert.ok(html.includes('const enGrupoPagina=(id,g2)=>!g2||sinFiltroGrupo()||grupoMercadoDe(id)===g2;')); // Posiciones mezcla mercados: el filtro de grupo no la vacía
  assert.ok(html.includes('&&enGrupoPagina(a.id,g2));')); // el ranking entero usa el predicado sin filtro de grupo
  assert.ok(html.includes("activosMon=CONJUNTO_FIJO?{stock:CONJUNTO_FIJO.filter(i=>i.startsWith('stock:')).map(i=>i.slice(6)),cripto:CONJUNTO_FIJO.filter(i=>i.startsWith('cripto:')).map(i=>i.slice(7))}:null") && html.includes('activos:activosMon'), 'el conjunto fijo pasa sus activos al monitor');
  assert.ok(mod.includes('activosFijos ? { nucleo: activosFijos.stock }'));
});
test('conjuntos, «Todas» y Posiciones también eligen día: la jornada se arma de las velas diarias guardadas', () => {
  assert.ok(mod.includes("if (lista === 'posiciones')"), 'rama del día cerrado sin jornadas de lista');
  assert.ok(mod.includes('registros/velas-24h/'), 'la misma fuente de velas del historial de las listas');
  assert.ok(mod.includes("campo.min = '2026-08-01'"), 'el campo queda habilitado con el piso de las velas');
});
