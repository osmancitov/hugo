// Monitor dentro del mismo shell que Mercado (sin recargar): entrar(contenedor, opciones) y salir().
// Fuentes y reglas son las de siempre (núcleo, catálogo, intradía, historial-monitor y Binance WS); no se duplican en otro lado.
import { fechaLegibleUTC } from './modulos/fechas-visor.mjs';
import { CODIGO_TODOS } from './modulos/todos-promedio.mjs';
import { reglaDe, archivoActualLista } from './modulos/nucleo-regla.mjs';
import { CODIGOS_FUERA_DE_FONDOS } from './modulos/conjuntos.mjs';
import { VENTANAS, nuevoBuffer, anadirPunto, sembrar, precioEn, contar, seccionBarra } from './modulos/barras-vivas.mjs';
import { elegirFlujo, cabePorSimbolo } from './modulos/flujos-binance.mjs';
import { textoUltimo, avisoBarra } from './modulos/estado-vivo.mjs';
const CSS = `
  .monitor-lista {
    --fondo: #10141a;
    --panel: #181e27;
    --borde: #262f3b;
    --texto: #e8edf3;
    --tenue: #8b98a8;
    --verde: #2ecc71;
    --rojo: #e74c3c;
  }
  .monitor-lista, .monitor-lista * { box-sizing: border-box; }
  .monitor-lista {
    margin: 0;
    background: var(--fondo);
    color: var(--texto);
    font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 15px;
  }
  .monitor-lista .mv-cab {
    padding: 14px 16px 10px;
    border-bottom: 1px solid var(--borde);
  }
  .monitor-lista h1 { font-size: 18px; margin: 0 0 4px; }
  .monitor-lista .estado { text-align: left; font-style: normal; color: var(--tenue); font-size: 13px; line-height: 1.5; }
  .monitor-lista .estado #reloj { display: block; min-height: 1.5em; }
  .monitor-lista .punto { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; background: var(--tenue); }
  .monitor-lista .punto.vivo { background: var(--verde); }
  .monitor-lista .punto.caido { background: var(--rojo); }
  .monitor-lista main { max-width: 720px; margin: 0 auto; padding: 8px 12px 40px; }
  .monitor-lista h2 {
    font-size: 13px; text-transform: uppercase; letter-spacing: .08em;
    color: var(--tenue); margin: 22px 4px 6px;
  }
  .monitor-lista .grupo-tabla > summary { cursor: pointer; margin: 16px 4px 0; padding: 4px 2px 10px; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; color: var(--tenue); } /* aire y formato de título para «grupo · n» sobre cada tabla (30-nov-2026, pedido del dueño) */
  .monitor-lista tr.elegible { cursor: pointer; }
  .monitor-lista tr.elegida td { background: rgba(194, 161, 90, .14); } /* el dorado suave de .activo-fila.resaltado del Observatorio */
  .monitor-lista tr.elegida td:first-child { box-shadow: inset 2px 0 0 rgba(194, 161, 90, .8); }
  .monitor-lista table { width: 100%; border-collapse: collapse; background: var(--panel); border: 1px solid var(--borde); border-radius: 8px; overflow: hidden; }
  .monitor-lista #historia section { overflow-x: auto; } /* la tabla del día cerrado se desplaza horizontal en pantallas angostas: con Mín y Máx no caben las 6 columnas a 390 px */
  .monitor-lista td,.monitor-lista th { padding: 8px 10px; text-align: right; border-bottom: 1px solid var(--borde); }
  .monitor-lista th { font-size: 12px; color: var(--tenue); font-weight: 600; }
  .monitor-lista td:first-child,.monitor-lista th:first-child { text-align: left; }
  .monitor-lista tr:last-child td { border-bottom: none; }
  .monitor-lista .codigo { font-weight: 700; }
  .monitor-lista .nombre { color: var(--tenue); font-size: 12px; }
  .monitor-lista .sube { color: var(--verde); }
  .monitor-lista .baja { color: var(--rojo); }
  .monitor-lista .igual { color: var(--tenue); }
  .monitor-lista .var { font-variant-numeric: tabular-nums; font-weight: 600; }
  .monitor-lista .precio { font-variant-numeric: tabular-nums; }
  .monitor-lista #grupos { display: flow-root; }
  .monitor-lista .barra-movil-tabla td, .monitor-lista .barra-movil-tabla th { text-align: right; padding: 8px 10px; }
  .monitor-lista .barra-movil-tabla td:first-child, .monitor-lista .barra-movil-tabla th:first-child { text-align: left; }
  .monitor-lista .barra-movil-tabla table { width: 100%; }
  .monitor-lista #mv-balance { display: flow-root; }
  .monitor-lista .pie { color: var(--tenue); font-size: 12px; margin-top: 24px; line-height: 1.6; padding: 0 4px; }
  .monitor-lista a { color: #6ab0f3; text-decoration: none; }
  .monitor-lista .aviso { background: var(--panel); border: 1px solid var(--borde); border-radius: 8px; padding: 10px 12px; margin-top: 16px; color: var(--tenue); font-size: 13px; }
  .monitor-lista .barra-fecha { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 12px 4px 8px; font-size: 13px; color: var(--tenue); }
  .monitor-lista .barra-fecha input { background: var(--panel); color: var(--texto); border: 1px solid var(--borde); border-radius: 6px; padding: 6px 8px; font: inherit; color-scheme: dark; }
  .monitor-lista .barra-fecha button { background: var(--panel); color: var(--texto); border: 1px solid var(--borde); border-radius: 6px; padding: 6px 10px; font: inherit; cursor: pointer; }
  .monitor-lista .barra-fecha button[aria-pressed="true"] { border-color: #6ab0f3; color: #6ab0f3; }
  .monitor-lista .var { white-space: nowrap; }
  .monitor-lista tr.fila-todos td { border-bottom: 1px solid var(--borde); font-weight: 600; }
  .monitor-lista td.apilado { line-height: 1.35; }
  .monitor-lista td.apilado div { text-align: right; }
  .monitor-lista td.fraccion { text-align: right; line-height: 1.3; }
  .monitor-lista td.fraccion .fr-compra { border-top: 1px solid var(--borde); color: var(--tenue); }
  .monitor-lista .etiqueta { display: inline-block; border: 1px solid var(--borde); border-radius: 4px; padding: 0 6px; font-size: 12px; color: var(--texto); }
`;
// Los estilos del Monitor salen de una sola hoja (estilosMonitor).
export function estilosMonitor() { if (!document.getElementById('monitor-lista-css')) { const st = document.createElement('style'); st.id = 'monitor-lista-css'; st.textContent = CSS; document.head.append(st); } }
const HTML = `<header class="mv-cab">
  <h1>Monitor</h1>
  <div class="estado">
    <span id="estado-vivo"><span id="punto" class="punto"></span><span id="conexion">iniciando…</span> · <span id="ultimo">leyendo los registros…</span><br></span>
    <span id="reloj"></span>
  </div>
</header>
<main>
  <div id="aviso" class="aviso" style="display:none"></div>
  <section id="mv-balance"></section>
  <div class="barra-fecha">
    <label for="fecha">Día</label>
    <input id="fecha" type="date" min="2026-09-30" aria-label="Elegir el día">
  </div>
  <div id="historia" style="display:none"></div>
  <section id="grupos"></section>
  <section id="mv-barras" class="mv-barras"><div class="barra-movil" id="mv-barras-caja"></div></section>
</main>
`;
const selloRefs = new Map(), semillaSellos = new Set();
let fichaGeneral = false; // «Todas» y Posiciones: el detalle de cada activo vive en la lista general del grupo
let porSimbolo = new Map(), armado = false, tablas = new Map(); // «armado»: la tabla en vivo ya existe y solo se actualizan sus celdas
let balanceMes = null, buferes = new Map(), refsRest = new Map(), sembrado = false, contenedor = null, RAIZ = '/', grupoFiltro = null, activosFijos = null, flujoGlobal = false, compacto = false, soloFijos = false, lista = 'campana-lideres', grupoFijo = null, alCambiarDia = () => {};
// compacto: el vivo va por el flujo global (!miniTicker@arr) porque la lista no cabe en una conexión por símbolo
// (el maestro «Todos» junta 529 activos). Lo decide app/modulos/flujos-binance.mjs en cada carga.
let relieveDia = null, graficaHist = null; // relieve del día cerrado consultado (lo monta el shell, que tiene la superficie)
// El rótulo de la cabecera sale de lo que hay en la tabla, no solo de la conexión: mientras no llegue
// el vivo se nombra la lectura del registro que se está mostrando (app/modulos/estado-vivo.mjs).
// Viven aquí, con el resto del estado de la vista, porque entrar() los limpia en cada montaje.
let selloRegistro = null; // «generada» de la última lectura del registro usada como semilla
let refsRestListas = false; // la primera pasada de referencias (24 h y 1 h) ya terminó: hasta entonces las barras dicen que cargan
let temporizadores = [], cerrado = true, liberar = () => {}, opcionesDia = null;
let controles = null, ticker = null; // opcional: encabezado de hora y almanaque fuera del contenedor (página de cada lista)
let seleccionar = null, elegidoMon = null, sinteticos = null; // sinteticos: las filas del maestro de «Todos» (21 activos promedio), cada una con los miembros de su lista // la fila pulsada elige el activo en la página, sin saltar: en «Todas» primero y luego en todas las páginas de lista (30-nov-2026, pedido del dueño)
const $ = (id) => contenedor.querySelector('#' + id) || (controles && controles.querySelector('#' + id)) || (ticker && ticker.querySelector('#' + id));
const estadoEl = () => (controles && controles.querySelector('.estado')) || contenedor.querySelector('.estado');
const temporizar = (f, ms) => { const t = setInterval(f, ms); temporizadores.push(t); return t; };
const aplazar = (f, ms) => { if (cerrado) return 0;  const t = setTimeout(f, ms); temporizadores.push(t); return t; };


let diagnosticoBarras = '';
let refsRestEnCurso = false, semillaEnCurso = false;
let refsRestProgreso = { total: 0, atendidos: 0, fallos: 0, ultimoError: '', siguiente: 0 };
let semillaProgreso = { total: 0, atendidos: 0, fallos: 0, ultimoError: '', siguiente: 0 };
const fallosRefs = new Map(), fallosSemilla = new Map();
const REST_LOTES = 20;
const resumenProgreso = (p, titulo) => p.fallos
  ? `${titulo}: ${p.atendidos}/${p.total}; ${p.fallos} fallidas; ${p.ultimoError || 'reintento pendiente'}`
  : p.total ? `${p.atendidos}/${p.total}` : (diagnosticoBarras || `${titulo}: preparando solicitudes`);
const RAW = 'https://raw.githubusercontent.com/osmancitov/hugo/main/';
const HOSTS_WS = ['wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream'];
const REVISION_MS = 5000;
const RECARGA_MS = 15 * 60 * 1000;
// Barras en vivo (24 h, inicio del día, 1 h, 15 min, 5 min, 1 min): ver app/modulos/barras-vivas.mjs.
// La fuente `api.binance.com` no da CORS desde esta página pública (TypeError: Failed to fetch).
// El host de datos públicos sí responde 200 y es el único que el navegador puede leer.
const HOST_KLINES = 'https://data-api.binance.vision';
const BACKOFF_MAX_MS = 120000;
export function resultadoKlines({ host = HOST_KLINES, status = null, datos = null, error = null } = {}) {
  if (error) return { ok: false, host, status, error: String(error) };
  if (status !== 200) return { ok: false, host, status, error: `HTTP ${status ?? 'sin respuesta'}` };
  if (!Array.isArray(datos) || !datos.length) return { ok: false, host, status, error: 'respuesta vacía o no es una lista' };
  const precio = Number(datos[0]?.[1]);
  if (!Number.isFinite(precio) || precio <= 0) return { ok: false, host, status, error: 'precio de referencia inválido' };
  return { ok: true, host, status, precio, datos };
}
export function esperaReintento(intento) { return Math.min(BACKOFF_MAX_MS, 60000 * (2 ** Math.max(0, intento - 1))); }
export function referenciasListas(activos, refs) { return activos.every(x => Number.isFinite(refs.get(x.id)?.['24h']) && Number.isFinite(refs.get(x.id)?.['1h'])); }
async function klines1s(simbolo, params) {
  const start = Date.now(), timeoutMs = 10000;
  const url = HOST_KLINES + '/api/v3/klines?symbol=' + simbolo + '&interval=1s&' + params;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return resultadoKlines({ status: r.status });
    return resultadoKlines({ status: r.status, datos: await r.json() });
  } catch (e) { return resultadoKlines({ error: e?.name === 'TimeoutError' || e?.name === 'AbortError' ? `timeout (${timeoutMs} ms)` : e?.message || e }); }
  finally { diagnosticoBarras = `Última referencia ${simbolo}: ${HOST_KLINES}; ${Date.now()-start} ms`; }
}

function montar() {


// estado: Map codigo -> {codigo, nombre, grupo, simbolo, base, fuenteBase, precio, ultimoDato}
const estado = new Map();
let ws = null, indiceHost = 0, esperaReintento = 2000, temporizadorReintento = null;
let ultimoMensaje = 0;
let diaUTC = hoyUTC();

function hoyUTC() { return new Date().toISOString().slice(0, 10); }

function fmtPrecio(n) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return n.toLocaleString('en-US', { maximumFractionDigits: 8 });
}

function fmtVariacion(v) {
  if (!Number.isFinite(v)) return { texto: '—', clase: 'igual' };
  // El cero (0.00 %) va en gris y sin triángulo, en todas las tablas.
  if (Math.abs(v) < 0.005) return { texto: '0.00 %', clase: 'igual' };
  const signo = v > 0 ? '+' : '';
  const clase = v > 0 ? 'sube' : 'baja';
  const flecha = v > 0 ? '▲ ' : '▼ ';
  return { texto: flecha + signo + v.toFixed(2) + ' %', clase };
}

async function traerJSON(ruta) {
  const r = await fetch(RAW + ruta + '?v=' + Date.now());
  if (!r.ok) throw new Error(ruta + ': HTTP ' + r.status);
  return r.json();
}

// Lee las líneas "CODIGO ultimo: precio" de una lectura de la barra móvil.
function preciosDeLectura(texto) {
  const mapa = new Map();
  for (const linea of texto.split('\n')) {
    const m = /^([A-Z0-9]+) ultimo: ([0-9.]+)$/.exec(linea.trim());
    if (m) mapa.set(m[1], Number(m[2]));
  }
  return mapa;
}

async function cargarTodo() {
  let [nucStock, nucCripto, catStock, catCripto] = await Promise.all([
    activosFijos ? { nucleo: activosFijos.stock } : flujoGlobal ? null : traerJSON(archivoActualLista(lista, 'stock')), // activosFijos: un conjunto dado (Posiciones) en lugar del archivo de una lista
    activosFijos ? { nucleo: activosFijos.cripto } : flujoGlobal ? null : traerJSON(archivoActualLista(lista, 'cripto')),
    traerJSON('registros/catalogo/stock'),
    traerJSON('registros/catalogo/cripto'),
  ]);
  if (flujoGlobal && !soloFijos) { nucStock = { nucleo: catStock.activos.map(a => a.codigo) }; nucCripto = { nucleo: catCripto.activos.map(a => a.codigo) }; } // «Todos»: todo el catálogo
  const infoStock = new Map(catStock.activos.map(a => [a.codigo, a]));
  const infoCripto = new Map(catCripto.activos.map(a => [a.codigo, a]));

  estado.clear();
  const sobra = (grupo) => flujoGlobal && grupoFiltro && grupo.toLowerCase() !== grupoFiltro; // «Todos» solo sigue el grupo de la página
  for (const codigo of nucStock.nucleo) {
    const info = infoStock.get(codigo) || {};
    if (!soloFijos && CODIGOS_FUERA_DE_FONDOS.has(codigo)) continue; // los de un conjunto de nivel Mercado (UVXY) no son del grupo Fondos
    if (sobra(soloFijos ? (grupoFijo || 'Empresas') : info.tipo === 'empresa' ? 'Empresas' : 'Fondos')) continue;
    estado.set('stock:' + codigo, {
      id: 'stock:' + codigo,
      codigo,
      nombre: info.nombre || codigo,
      grupo: soloFijos ? (grupoFijo || 'Empresas') : info.tipo === 'empresa' ? 'Empresas' : 'Fondos', // un conjunto fijo rotula sus activos con su grupo declarado; sin él, empresa (una recién listada puede no traer tipo todavía)
      simbolo: codigo + 'BUSDT',
      base: null, fuenteBase: null, precio: null, ultimoDato: null,
    });
  }
  for (const codigo of nucCripto.nucleo) {
    const info = infoCripto.get(codigo) || {};
    if (sobra('Cripto')) continue;
    estado.set('cripto:' + codigo, {
      id: 'cripto:' + codigo,
      codigo,
      nombre: info.nombre || codigo,
      grupo: 'Cripto',
      simbolo: codigo + 'USDT',
      base: null, fuenteBase: null, precio: null, ultimoDato: null,
    });
  }

  // Base del día: primera lectura guardada por el Observatorio (00:00 UTC aprox.).
  // Semilla de precio: última lectura guardada, hasta que llegue el dato en vivo.
  const aviso = $('aviso');
  aviso.style.display = 'none';
  selloRegistro = null; // cada carga vuelve a decidir de qué registro son los datos que se ven
  for (const mercado of ['stock', 'cripto']) {
    try {
      const intra = await traerJSON('registros/intradia/' + mercado + '/' + diaUTC + '.json');
      const primera = preciosDeLectura(intra.lecturas[0].texto);
      const ultima = preciosDeLectura(intra.lecturas[intra.lecturas.length - 1].texto);
      const sello = intra.lecturas[intra.lecturas.length - 1].generada; // la hora del registro que se usa: la cabecera la nombra mientras no llegue el vivo
      if (sello && (!selloRegistro || String(sello) > String(selloRegistro))) selloRegistro = sello;
      for (const a of estado.values()) {
        if ((a.grupo === 'Cripto' ? 'cripto' : 'stock') !== mercado) continue; // por mercado, no por sufijo del símbolo: la cripto BB (BBUSDT) acababa leyendo la acción BB
        if (primera.has(a.codigo)) { a.base = primera.get(a.codigo); a.fuenteBase = 'observatorio'; }
        if (ultima.has(a.codigo)) a.precio = ultima.get(a.codigo);
      }
    } catch (e) {
      aviso.style.display = '';
      aviso.textContent = 'Aún no está la primera lectura de hoy (' + fechaLegibleUTC(diaUTC) + '); la base aparece en cuanto el Observatorio la guarde o llegue la vela del día por el vivo.';
    }
  }
  porSimbolo = new Map([...estado.values()].map(a => [a.simbolo, a]));
  compacto = flujoGlobal || !cabePorSimbolo(simbolosDeEstado()); // la lista grande va por el flujo global: por símbolo la dirección pasa de 16 KB y Binance corta el saludo
  armado = false;
  pintar();
  rellenarBasesPorVela();
  if (soloFijos && estado.size <= 5) { sondearPrecios(); temporizar(sondearPrecios, 5000); } // un conjunto de pocos activos (Fear lleva uno solo) opera poco: el vivo puede tardar minutos; el precio por REST cada 5 s lo mantiene al día (2-dic-2026)
}
async function sondearPrecios() {
  const lista = [...estado.values()].filter(a => a.grupo !== 'Cripto');
  if (cerrado || !lista.length) return;
  for (const host of ['https://data-api.binance.vision', 'https://api.binance.com']) {
    try {
      const r = await fetch(host + '/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(lista.map(a => a.simbolo))));
      if (!r.ok) continue;
      const filas = await r.json();
      for (const x of filas) { const a = porSimbolo.get(x.symbol); if (!a || !(Number(x.price) > 0)) continue; a.precio = Number(x.price); a.ultimoDato = Date.now(); registrarPunto(a); }
      if (!cerrado) pintar();
      return;
    } catch (e) { /* siguiente host */ }
  }
}

// Para los activos sin base en el registro del Observatorio, intenta la vela diaria de
// Binance (apertura 00:00 UTC) por REST. Si el navegador no puede leer esa API (CORS o
// ubicación), no pasa nada: la misma vela llega por el vivo en cuanto haya una operación.
async function rellenarBasesPorVela() {
  const HOSTS_REST = ['https://api.binance.com', 'https://data-api.binance.vision'];
  await enLotes([...estado.values()].filter(a => a.base === null), compacto ? 20 : 1, async (a) => {
    for (const host of HOSTS_REST) {
      try {
        const r = await fetch(host + '/api/v3/klines?symbol=' + a.simbolo + '&interval=1d&limit=1');
        if (!r.ok) break;
        const k = await r.json();
        const apertura = Number(k?.[0]?.[1]);
        if (a.base === null && Number.isFinite(apertura) && apertura > 0) { a.base = apertura; a.fuenteBase = 'vela'; }
        break;
      } catch (e) { /* prueba el siguiente host */ }
    }
  });
  pintar();
}

function conectar() {
  if (cerrado) return;
  if (ws) { try { ws.close(); } catch (e) {} ws = null; }
  const host = HOSTS_WS[indiceHost % HOSTS_WS.length];
  indiceHost++;
  const eleccion = elegirFlujo({ host, simbolos: simbolosDeEstado(), global: flujoGlobal });
  compacto = eleccion.compacto;
  const conexion = $('conexion');
  conexion.textContent = 'conectando…';
  ws = new WebSocket(eleccion.url);
  ws.onopen = () => {
    esperaReintento = 2000;
    ultimoMensaje = Date.now();
    conexion.textContent = 'en vivo';
    $('punto').className = 'punto vivo';
    sembrarBuferes();
  };
  ws.onmessage = (ev) => {
    ultimoMensaje = Date.now();
    let m;
    try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (Array.isArray(m.data)) { // flujo global: solo los símbolos que seguimos
      for (const d of m.data) { const a = porSimbolo.get(d.s); if (!a) continue; a.precio = Number(d.c); a.ultimoDato = Date.now(); registrarPunto(a); }
      return;
    }
    const d = m.data;
    if (!d || !d.s) return;
    const a = porSimbolo.get(d.s);
    if (!a) return;
    if (d.e === '24hrMiniTicker') {
      a.precio = Number(d.c);
      a.ultimoDato = Date.now();
      registrarPunto(a);
    } else if (d.e === 'kline') {
      a.precio = Number(d.k.c);
      a.ultimoDato = Date.now();
      registrarPunto(a);
      if (a.base === null) { a.base = Number(d.k.o); a.fuenteBase = 'vela'; }
      // Si la vela abierta es de un día nuevo, el día UTC cambió: recargar bases.
      const diaVela = new Date(d.k.t).toISOString().slice(0, 10);
      if (diaVela !== diaUTC) { diaUTC = diaVela; recargar(); }
    }
  };
  ws.onclose = () => {
    $('punto').className = 'punto caido';
    conexion.textContent = 'reconectando…';
    clearTimeout(temporizadorReintento);
    temporizadorReintento = aplazar(conectar, esperaReintento);
    esperaReintento = Math.min(esperaReintento * 2, 30000);
  };
  ws.onerror = () => { try { ws.close(); } catch (e) {} };
}

let recargando = false;
async function recargar() {
  if (recargando) return;
  recargando = true;
  try { await cargarTodo(); } catch (e) { /* se reintenta en el próximo ciclo */ }
  recargando = false;
}

async function enLotes(items, n, f) { for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(f)); }
const simbolosDeEstado = () => [...estado.values()].map(a => a.simbolo);
const activosBarras = () => [...estado.values()].filter(a => !grupoFiltro || a.grupo.toLowerCase() === grupoFiltro);
function registrarPunto(a) {
  let b = buferes.get(a.id);
  if (!b) { b = nuevoBuffer(); buferes.set(a.id, b); }
  anadirPunto(b, Date.now(), a.precio);
}
async function sembrarBuferes() { // al conectar y reconectar: ~16 min de velas de 1 s por activo
  if (cerrado || semillaEnCurso) return;
  semillaEnCurso = true;
  const ahora = Date.now(), activos = activosBarras();
  const pendientes = activos.filter(a => !semillaSellos.has(a.id) && (fallosSemilla.get(a.id)?.hasta || 0) <= ahora);
  semillaProgreso = { total: activos.length, atendidos: semillaSellos.size, fallos: fallosSemilla.size, ultimoError: semillaProgreso.ultimoError, siguiente: 0 };
  try { await enLotes(pendientes, compacto ? REST_LOTES : 20, async (a) => {
    const k = await klines1s(a.simbolo, 'limit=1000');
    if (cerrado) return;
    if (k.ok && Array.isArray(k.datos)) {
      let b = buferes.get(a.id);
      if (!b) { b = nuevoBuffer(); buferes.set(a.id, b); }
      sembrar(b, k.datos.map(v => [Number(v[0]), Number(v[1])]));
      semillaSellos.add(a.id); fallosSemilla.delete(a.id);
    } else {
      const prev = fallosSemilla.get(a.id), intento = (prev?.intento || 0) + 1;
      fallosSemilla.set(a.id, { intento, hasta: Date.now() + esperaReintento(intento) });
      semillaProgreso.ultimoError = `${k.host} ${k.status || ''} ${k.error}`.trim();
    }
    semillaProgreso.atendidos++; semillaProgreso.fallos = fallosSemilla.size;
    semillaProgreso.siguiente = fallosSemilla.size ? Math.max(0, Math.ceil((Math.min(...[...fallosSemilla.values()].map(x => x.hasta)) - Date.now()) / 1000)) : 0;
    pintarBarras();
  });
  if (!cerrado) { sembrado = activos.every(a => semillaSellos.has(a.id)); pintarBarras(); }
  } finally { semillaEnCurso = false; }
}
async function refrescarRefsRest() {
  if (cerrado || refsRestEnCurso) return;
  refsRestEnCurso = true;
  const ahora = Date.now(), activos = activosBarras(), ventanas = VENTANAS.filter(w => w.origen === 'rest');
  const vigentes = compacto ? 5 * 60000 : 0;
  const pendientes = activos.filter(a => (fallosRefs.get(a.id)?.hasta || 0) <= ahora && (!vigentes || ahora - (selloRefs.get(a.id) || 0) >= vigentes));
  refsRestProgreso = { total: activos.length, atendidos: Math.max(0, activos.length - pendientes.length), fallos: fallosRefs.size, ultimoError: refsRestProgreso.ultimoError, siguiente: 0 };
  try { await enLotes(pendientes, compacto ? REST_LOTES : 20, async (a) => {
    const r = refsRest.get(a.id) || {};
    // Ventanas por activo en paralelo, y varios activos por lote: no encadenar cientos de 6–14 s requests.
    const respuestas = await Promise.all(ventanas.map(async v => [v, await klines1s(a.simbolo, 'endTime=' + (ahora - v.ms) + '&limit=1')]));
    if (cerrado) return;
    let completo = true;
    for (const [v, respuesta] of respuestas) {
      if (respuesta.ok) r[v.clave] = respuesta.precio;
      else {
        completo = false;
        refsRestProgreso.ultimoError = `${a.codigo}: ${respuesta.host} ${respuesta.status || ''} ${respuesta.error}`.trim();
      }
    }
    refsRest.set(a.id, r);
    if (completo) { selloRefs.set(a.id, ahora); fallosRefs.delete(a.id); }
    else {
      const prev = fallosRefs.get(a.id), intento = (prev?.intento || 0) + 1;
      fallosRefs.set(a.id, { intento, hasta: Date.now() + esperaReintento(intento) });
    }
    refsRestProgreso.atendidos++; refsRestProgreso.fallos = fallosRefs.size;
    refsRestProgreso.siguiente = fallosRefs.size ? Math.max(0, Math.ceil((Math.min(...[...fallosRefs.values()].map(x => x.hasta)) - Date.now()) / 1000)) : 0;
    refsRestListas = referenciasListas(activos, refsRest);
    pintarBarras();
  });
  refsRestListas = referenciasListas(activos, refsRest);
  if (!cerrado) pintarBarras();
  } finally { refsRestEnCurso = false; }
}
// Tabla bajo cada barra: activo con enlace a su ficha, precio de referencia de esa barra (cabecera «Hace 1 h», etc.) y variación del precio actual contra esa referencia.
function tablasDeBarra(act, refs, columna) {
  const out = [];
  for (const grupo of ['Empresas', 'Fondos', 'Cripto']) {
    const items = act.filter(a => a.grupo === grupo).map(a => {
      const r = refs.get(a.id);
      return { a, v: Number.isFinite(a.precio) && Number.isFinite(r) && r > 0 ? (a.precio / r - 1) * 100 : NaN };
    });
    if (!items.length) continue;
    items.sort((x, y) => (Number.isFinite(y.v) ? y.v : -Infinity) - (Number.isFinite(x.v) ? x.v : -Infinity));
    const sec = document.createElement('section');
    const tabla = document.createElement('table');
    tabla.innerHTML = '<tr><th>Activo</th><th></th><th>Variación</th></tr>';
    tabla.rows[0].cells[1].textContent = columna;
    for (const { a, v } of items) {
      const f = fmtVariacion(v);
      const enlace = document.createElement('a'); enlace.className = 'codigo'; enlace.textContent = a.codigo;
      enlace.href = hrefFicha(a.grupo === 'Cripto' ? 'cripto' : 'stock', a.codigo, a.grupo);
      const nombre = document.createElement('span'); nombre.className = 'nombre'; nombre.textContent = a.nombre;
      const t1 = document.createElement('td'); t1.append(enlace, document.createTextNode(' '), nombre);
      const t2 = document.createElement('td'); t2.className = 'precio'; t2.textContent = fmtPrecio(refs.get(a.id));
      const t3 = document.createElement('td'); t3.className = 'var ' + f.clase; t3.textContent = f.texto;
      const tr = document.createElement('tr'); tr.append(t1, t2, t3); tabla.appendChild(tr);
    }
    sec.appendChild(tabla); out.push(sec);
  }
  return out;
}
const tablasAbiertas = new Set(); // tablas desplegadas por el usuario: se conservan al repintar
function alAbrirTabla(det, clave) { // abrir arma la tabla (repinta una vez); cerrar la olvida
  if (det.open && !tablasAbiertas.has(clave)) { tablasAbiertas.add(clave); pintarBarras(); }
  else if (!det.open) tablasAbiertas.delete(clave);
}
// Barra adicional: variación de cada acción desde la apertura exacta (solo Empresas y Fondos; cripto no tiene apertura).
function pintarBarras() {
  if (!contenedor) return;
  const sec = $('mv-barras'), caja = $('mv-barras-caja');
  if (!sec || !caja) return;
  sec.style.display = diaHistorial ? 'none' : ''; // los días cerrados no tienen barras en vivo
  if (diaHistorial) return;
  const ahora = Date.now(), act = activosBarras();
  if (!act.length) return;
  const hora = new Date(ahora).toISOString().slice(11, 19);
  const nodos = VENTANAS.map((v) => {
    const filas = new Map();
    const pares = act.map((a) => {
      let ref = null;
      if (v.origen === 'base') ref = a.base;
      else if (v.origen === 'buffer') { const b = buferes.get(a.id); ref = b ? precioEn(b, ahora - v.ms) : null; }
      else ref = refsRest.get(a.id)?.[v.clave] ?? null;
      filas.set(a.id, ref);
      return [a.precio, ref];
    });
    const c = contar(pares);
    const periodo = v.origen === 'base' ? '00:00 → ahora' : 'hace ' + v.titulo.replace(/ horas?$/, ' h') + ' → ahora';
    // Mientras las referencias no están, la barra dice que carga: contar medio listado como «sin dato»
    // en los primeros segundos se leía como una avería (app/modulos/estado-vivo.mjs).
    const av = avisoBarra({ origen: v.origen, sembrado, referenciasListas: refsRestListas, sinDato: c.sinDato });
    let nota = av.nota;
    if (v.origen === 'rest' && (!refsRestListas || refsRestProgreso.fallos)) nota = resumenProgreso(refsRestProgreso, 'Referencias 24 h / 1 h') + (refsRestProgreso.fallos ? `; reintento en ${refsRestProgreso.siguiente}s` : '');
    if (v.origen === 'buffer' && !sembrado) nota = resumenProgreso(semillaProgreso, 'Buffer 15 / 5 / 1 min') + (semillaProgreso.fallos ? `; reintento en ${semillaProgreso.siguiente}s` : '');
    if (v.origen === 'buffer' && sembrado && fallosSemilla.size) nota = `${fallosSemilla.size} fallas al sembrar; ${semillaProgreso.ultimoError}; reintento en ${semillaProgreso.siguiente}s`;
    const sec = seccionBarra(document, { titulo: v.titulo, suben: c.suben, bajan: c.bajan, iguales: c.iguales, sinDato: av.sinDato, periodo, nota });
    const det = document.createElement('details'); det.className = 'barra-movil-tabla'; det.open = tablasAbiertas.has(v.titulo);
    const sm = document.createElement('summary'); sm.textContent = 'Ver tabla'; det.append(sm, ...(det.open ? tablasDeBarra(act, filas, periodo.replace(/ → ahora$/, '').replace(/^hace/, 'Hace')) : [])); // la tabla se arma solo si está abierta: con cientos de activos no se rehace cada 5 s
    det.addEventListener('toggle', () => alAbrirTabla(det, v.titulo));
    sec.append(det);
    return sec;
  });
  const fuente = document.createElement('div'); fuente.className = 'barra-movil-nota'; fuente.textContent = 'Actualizado ' + hora;
  caja.replaceChildren(...nodos, fuente);
}

function nuevaTabla(grupo, n) {
  const sec = document.createElement('section'), tabla = document.createElement('table');
  tabla.innerHTML = '<tr><th>Activo</th><th>Actual</th><th>Hoy</th></tr>';
  if (flujoGlobal || sinteticos) { // «Todos» y el maestro: cada grupo lleva su título
    const det = document.createElement('details'), sm = document.createElement('summary');
    det.open = true; det.className = 'grupo-tabla'; sm.textContent = grupo + ' · ' + n; det.append(sm, tabla); sec.appendChild(det);
  } else sec.appendChild(tabla);
  return { sec, tabla, mapa: new Map(), orden: [] };
}
function nuevaFila(a) {
  const tr = document.createElement('tr'), mercado = a.grupo === 'Cripto' ? 'cripto' : 'stock';
  const id = a.id || mercado + ':' + a.codigo;
  const enlace = document.createElement('a'); enlace.className = 'codigo'; enlace.href = a.href || hrefFicha(mercado, a.codigo, a.grupo); enlace.textContent = a.codigo;
  const nombre = document.createElement('span'); nombre.className = 'nombre'; nombre.textContent = a.nombre;
  const tdA = document.createElement('td'); tdA.append(enlace, document.createTextNode(' '), nombre);
  const tdP = document.createElement('td'); tdP.className = 'precio';
  const tdV = document.createElement('td');
  tr.append(tdA, tdP, tdV);
  if (seleccionar) { // la fila entera elige el activo en la página; el nombre con Ctrl/⌘ (o botón medio) sigue abriendo su ficha
    tr.classList.add('elegible'); tr.tabIndex = 0; tr.setAttribute('role', 'button');
    const alPulsar = (ev) => { if (ev.target.closest('a') && (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button === 1)) return; ev.preventDefault(); seleccionar(id); };
    tr.addEventListener('click', alPulsar);
    tr.addEventListener('keydown', (ev) => { if (ev.key !== 'Enter' && ev.key !== ' ') return; ev.preventDefault(); seleccionar(id); });
    if (id === elegidoMon) tr.classList.add('elegida');
  }
  return { tr, tdP, tdV, id, txtP: null, txtV: null, clase: null };
}
// «Todos»: fila que corona la tabla de cada grupo, el activo promedio de la lista. «Hoy» es el promedio de las variaciones de los activos con dato; «Actual» queda en raya (un promedio de porcentajes no tiene precio).
function filaTodos(t, grupo, filas) {
  if (!t.todos) {
    const f = nuevaFila({ grupo, codigo: CODIGO_TODOS, nombre: '' });
    f.tr.classList.add('fila-todos'); f.tdP.textContent = '—'; f.nombre = f.tr.querySelector('.nombre');
    t.todos = f; t.tabla.querySelector('tr').after(f.tr);
  }
  const vs = filas.map(a => (Number.isFinite(a.base) && Number.isFinite(a.precio) ? (a.precio / a.base - 1) * 100 : NaN)).filter(Number.isFinite);
  const nombre = 'promedio de ' + vs.length, v = vs.length ? vs.reduce((x, y) => x + y, 0) / vs.length : NaN, g = fmtVariacion(v), f = t.todos;
  if (f.nombre.textContent !== nombre) f.nombre.textContent = nombre;
  if (f.txtV !== g.texto || f.clase !== g.clase) { f.tdV.textContent = g.texto; f.tdV.className = 'var ' + g.clase; f.txtV = g.texto; f.clase = g.clase; }
}
// El maestro de «Todos»: una fila por activo sintético (7 por grupo). «Hoy» es el promedio de las variaciones en
// vivo de los miembros de su lista; «Actual» queda en raya (un promedio no tiene precio). La fila elige en la página.
function filaSintetica(t, s) {
  if (!t.sint) t.sint = new Map();
  let f = t.sint.get(s.id);
  if (!f) {
    f = nuevaFila({ grupo: s.grupo, codigo: CODIGO_TODOS, nombre: s.nombre, id: s.id, href: s.href });
    f.tr.classList.add('fila-todos'); f.tdP.textContent = '—'; f.txtP = '—';
    t.sint.set(s.id, f); t.tabla.appendChild(f.tr);
  }
  const vs = s.miembros.map((c) => estado.get((s.mercado || (s.grupo === 'Cripto' ? 'cripto' : 'stock')) + ':' + c)).filter((a) => a && Number.isFinite(a.base) && Number.isFinite(a.precio)).map((a) => (a.precio / a.base - 1) * 100);
  const v = vs.length ? vs.reduce((x, y) => x + y, 0) / vs.length : NaN, g = fmtVariacion(v);
  if (f.txtV !== g.texto || f.clase !== g.clase) { f.tdV.textContent = g.texto; f.tdV.className = 'var ' + g.clase; f.txtV = g.texto; f.clase = g.clase; }
}
// El rótulo de la cabecera con lo que hay: el dato del vivo si llegó, y si no la hora del registro
// que se está mostrando. Se repinta con los datos (pintar) y con el latido de 5 s (vigilante).
function pintarEstadoVivo() {
  let hayDatos = false;
  for (const a of estado.values()) if (Number.isFinite(a.precio)) { hayDatos = true; break; }
  const texto = textoUltimo({ desdeMensaje: ultimoMensaje, desdeRegistro: selloRegistro, ahora: Date.now(), hayDatos });
  const el = $('ultimo');
  if (el && el.textContent !== texto) el.textContent = texto;
}
function pintar() {
  pintarBarras();
  if (diaHistorial) return; // el historial no se pisa con el repintado en vivo
  const cont = $('grupos');
  if (!armado) { cont.innerHTML = ''; tablas = new Map(); armado = true; }
  for (const grupo of ['Empresas', 'Fondos', 'Cripto']) {
    if (grupoFiltro && grupo.toLowerCase() !== grupoFiltro) continue;
    if (sinteticos) { // el maestro: la tabla de cada grupo muestra sus 7 «Todos», no los miembros
      const sints = sinteticos.filter((x) => x.grupo === grupo);
      if (!sints.length) continue;
      let t = tablas.get(grupo);
      if (!t) { t = nuevaTabla(grupo, sints.length); tablas.set(grupo, t); cont.appendChild(t.sec); }
      for (const x of sints) filaSintetica(t, x);
      continue;
    }
    const filas = [...estado.values()].filter(a => a.grupo === grupo);
    if (!filas.length) continue;
    const variacion = (a) => (Number.isFinite(a.base) && Number.isFinite(a.precio) ? (a.precio / a.base - 1) : -Infinity);
    filas.sort((x, y) => variacion(y) - variacion(x));
    let t = tablas.get(grupo);
    if (!t) { t = nuevaTabla(grupo, filas.length); tablas.set(grupo, t); cont.appendChild(t.sec); }
    for (const a of filas) { // solo se tocan las celdas que cambiaron
      let f = t.mapa.get(a.id);
      if (!f) { f = nuevaFila(a); t.mapa.set(a.id, f); }
      const v = Number.isFinite(a.base) && Number.isFinite(a.precio) ? (a.precio / a.base - 1) * 100 : NaN, g = fmtVariacion(v), txtP = fmtPrecio(a.precio);
      if (f.txtP !== txtP) { f.tdP.textContent = txtP; f.txtP = txtP; }
      if (f.txtV !== g.texto || f.clase !== g.clase) { f.tdV.textContent = g.texto; f.tdV.className = 'var ' + g.clase; f.txtV = g.texto; f.clase = g.clase; }
    }
    filaTodos(t, grupo, filas);
    const orden = filas.map(a => a.id);
    if (orden.join('|') !== t.orden.join('|')) { for (const c of orden) t.tabla.appendChild(t.mapa.get(c).tr); t.orden = orden; }
  }
  pintarEstadoVivo();
  const ahora = new Date();
  $('reloj').textContent =
    fechaLegibleUTC(new Date(ahora - ahora.getTimezoneOffset() * 60000)) + ' · ' + ahora.toLocaleTimeString('es-VE').replace(/\s*([ap])\.\s*m\./i, ' $1.m.');
}

// Vigilante: un socket colgado no siempre avisa. Si no llega ningún dato en 90 s
// (hay 60 flujos abiertos; silencio total tan largo es conexión muerta, no mercado quieto),
// se cierra y la lógica de onclose reconecta. El estado se ve en la cabecera.
temporizar(() => {
  pintarEstadoVivo();
  if (ws && ultimoMensaje && Date.now() - ultimoMensaje > 90000) {
    $('conexion').textContent = 'sin datos; reconectando…';
    $('punto').className = 'punto caido';
    try { ws.close(); } catch (e) {}
  }
}, 5000);

// ---- Historial de días cerrados (registros/historial-monitor) ----
// Jornada D = lista núcleo calculada al cierre de D-1 + variación de la vela diaria de D (00:00 a 23:59:59 UTC).
// Cada lista guarda su propio historial: Campaña Líderes en registros/historial-monitor/<mercado>, las otras en registros/historial-monitor/<lista>/<mercado>.
const dirHist = (mercado) => 'registros/historial-monitor/' + (lista === 'campana-lideres' ? '' : lista + '/') + mercado;
let diaHistorial = null;
const cacheHist = new Map();
let catalogosHist = null;

async function mesHistorial(mercado, iso) {
  const mes = iso.slice(2, 4) + iso.slice(5, 7), k = mercado + mes;
  if (!cacheHist.has(k)) cacheHist.set(k, traerJSON(dirHist(mercado) + '/' + mes));
  try { return await cacheHist.get(k); } catch (e) { cacheHist.delete(k); throw e; }
}

// Dónde se abre el detalle de un activo: su página en la lista actual (mercado/<grupo>/<rama>/<modo>/<código>/), o la de «Todas»
// (mercado/<grupo>/todas/<código>/) en «Todas» y Posiciones, las listas generales sin ranking propio. El grupo ya dice si es stock o cripto.
function hrefFicha(mercado, codigo, grupo) {
  const g = (grupo || estado.get(mercado + ':' + codigo)?.grupo || (mercado === 'cripto' ? 'Cripto' : 'Empresas')).toLowerCase();
  return RAIZ + (fichaGeneral ? `mercado/${g}/todas/` : `mercado/${g}/${lista.replace('-', '/')}/`) + encodeURIComponent(codigo) + '/';
}
function enlaceFicha(mercado, codigo, texto) {
  const a = document.createElement('a');
  a.href = hrefFicha(mercado, codigo);
  a.textContent = texto;
  return a;
}

async function pintarJornadaConjunto(iso, caja) {
  // El día cerrado de un conjunto, de «Todas» o de Posiciones: los activos de la página con su vela diaria guardada
  // (velas-24h, la fuente de siempre del historial). Sin Av.: estos grupos no corren campañas. Sin vela ese día, la fila no sale.
  const mes = iso.slice(2, 4) + iso.slice(5, 7), d0 = Date.parse(iso + 'T00:00:00Z');
  const filas = [];
  await Promise.all([...estado.values()].map(async (a) => {
    const mercado = a.id.startsWith('cripto:') ? 'cripto' : 'stock';
    try {
      const velas = await traerJSON(`registros/velas-24h/${mercado}/${a.codigo}/${mes}_${a.codigo}`);
      const v = velas.find((x) => Number(x[0]) === d0);
      if (!v) return;
      const o = Number(v[1]), h = Number(v[2]), l = Number(v[3]), c = Number(v[4]);
      if (!(o > 0 && c > 0)) return;
      filas.push({ mercado, codigo: a.codigo, nombre: a.nombre, grupo: a.grupo, cierre: c, variacion: (c / o - 1) * 100, minimo: (l / o - 1) * 100, maximo: (h / o - 1) * 100 });
    } catch (e) { /* sin archivo de velas de ese mes */ }
  }));
  if (diaHistorial !== iso) return; // el usuario cambió de día mientras cargaba
  caja.textContent = '';
  if (!filas.length) { const d = document.createElement('div'); d.className = 'aviso'; d.textContent = 'Sin velas guardadas de este día para esta lista.'; caja.appendChild(d); return; }
  for (const g of ['Empresas', 'Fondos', 'Cripto']) {
    const gf = filas.filter((f) => f.grupo === g);
    if (!gf.length) continue;
    if (grupoFiltro && g.toLowerCase() !== grupoFiltro) continue;
    gf.sort((x, y) => y.variacion - x.variacion);
    const sec = document.createElement('section');
    const tabla = document.createElement('table');
    const cab = document.createElement('tr');
    for (const t of ['Activo', 'Mín', 'Máx', 'Cierre', 'Día']) { const th = document.createElement('th'); th.textContent = t; cab.appendChild(th); }
    tabla.appendChild(cab);
    for (const f of gf) {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td');
      const c = enlaceFicha(f.mercado, f.codigo, f.codigo); c.className = 'codigo';
      td1.appendChild(c);
      const nm = document.createElement('span'); nm.className = 'nombre'; nm.textContent = ' ' + f.nombre; td1.appendChild(nm);
      const vMn = fmtVariacion(f.minimo), vMx = fmtVariacion(f.maximo);
      const tdMn = document.createElement('td'); tdMn.className = 'var ' + vMn.clase; tdMn.textContent = vMn.texto;
      const tdMx = document.createElement('td'); tdMx.className = 'var ' + vMx.clase; tdMx.textContent = vMx.texto;
      const td3 = document.createElement('td'); td3.className = 'precio'; td3.textContent = fmtPrecio(f.cierre);
      const v = fmtVariacion(f.variacion);
      const td4 = document.createElement('td'); td4.className = 'var ' + v.clase; td4.textContent = v.texto;
      tr.append(td1, tdMn, tdMx, td3, td4); tabla.appendChild(tr);
    }
    sec.appendChild(tabla);
    caja.appendChild(sec);
  }
}

async function mostrarHistorial(iso) {
  const caja = $('historia');
  diaHistorial = iso;
  if (graficaHist) { graficaHist.desmontar(); graficaHist = null; }
  estadoEl().style.display = 'none'; // el estado de conexión es del modo en vivo
  $('grupos').style.display = 'none';
  $('mv-barras').style.display = 'none';
  $('mv-balance').style.display = 'none'; // el balance del mes es de hoy: no se muestra al consultar un día cerrado
  caja.style.display = '';
  caja.textContent = 'Cargando ' + fechaLegibleUTC(iso) + '…';
  try {
    if (lista === 'posiciones') { await pintarJornadaConjunto(iso, caja); return; } // conjuntos, «Todas» y Posiciones: sin jornadas de lista; el día se arma de las velas diarias
    const idx = await traerJSON(dirHist('stock') + '/indice');
    if (iso < idx.desde || iso > idx.hasta) throw new Error('Sin historial para ' + fechaLegibleUTC(iso) + ' (hay del ' + fechaLegibleUTC(idx.desde) + ' al ' + fechaLegibleUTC(idx.hasta) + ').');
    if (!catalogosHist) {
      const [cs, cc] = await Promise.all([traerJSON('registros/catalogo/stock'), traerJSON('registros/catalogo/cripto')]);
      catalogosHist = { stock: new Map(cs.activos.map(a => [a.codigo, a])), cripto: new Map(cc.activos.map(a => [a.codigo, a])) };
    }
    const datos = {};
    for (const m of ['stock', 'cripto']) datos[m] = (await mesHistorial(m, iso)).dias[iso];
    if (diaHistorial !== iso) return; // el usuario cambió de día mientras cargaba
    if (!datos.stock || !datos.cripto) throw new Error('No hay jornada guardada para ' + fechaLegibleUTC(iso) + '.');
    caja.textContent = '';
    const grupos = { Empresas: [], Fondos: [], Cripto: [] };
    for (const mercado of ['stock', 'cripto']) {
      for (const [codigo, ap, apertura, cierre, variacion, minimo, maximo] of datos[mercado].activos) {
        if (mercado === 'stock' && !soloFijos && CODIGOS_FUERA_DE_FONDOS.has(codigo)) continue; // igual que en la tabla en vivo
        const info = catalogosHist[mercado].get(codigo) || {};
        const g = mercado === 'cripto' ? 'Cripto' : soloFijos ? (grupoFijo || 'Empresas') : info.tipo === 'empresa' ? 'Empresas' : 'Fondos';
        grupos[g].push({ mercado, codigo, nombre: info.nombre || codigo, ap, cierre, variacion, minimo, maximo });
      }
    }
    const totalCamp = reglaDe(new Date(Date.parse(iso + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)).TOTAL;
    for (const g of ['Empresas', 'Fondos', 'Cripto']) {
      if (grupoFiltro && g.toLowerCase() !== grupoFiltro) continue;
      const filas = grupos[g];
      if (!filas.length) continue;
      filas.sort((x, y) => y.variacion - x.variacion);
      const mercado = g === 'Cripto' ? 'cripto' : 'stock';
      const sec = document.createElement('section');
      const tabla = document.createElement('table');
      const cab = document.createElement('tr');
      for (const t of ['Activo', 'Av.', 'Mín', 'Máx', 'Cierre', 'Día']) { const th = document.createElement('th'); th.textContent = t; cab.appendChild(th); }
      tabla.appendChild(cab);
      for (const f of filas) {
        const tr = document.createElement('tr');
        const td1 = document.createElement('td');
        const c = enlaceFicha(f.mercado, f.codigo, f.codigo); c.className = 'codigo';
        td1.appendChild(c);
        const nm = document.createElement('span'); nm.className = 'nombre'; nm.textContent = ' ' + f.nombre; td1.appendChild(nm);
        const td2 = document.createElement('td'); td2.textContent = f.ap >= totalCamp ? '1' : ('.' + String(Math.round(f.ap / totalCamp * 100)).padStart(2, '0')); // Av. = apariciones / campañas de la regla del cierre de esa lista
        const vMn = fmtVariacion(f.minimo), vMx = fmtVariacion(f.maximo); // mínimo y máximo del día, en % contra la apertura
        const tdMn = document.createElement('td'); tdMn.className = 'var ' + vMn.clase; tdMn.textContent = vMn.texto;
        const tdMx = document.createElement('td'); tdMx.className = 'var ' + vMx.clase; tdMx.textContent = vMx.texto;
        const td3 = document.createElement('td'); td3.className = 'precio'; td3.textContent = fmtPrecio(f.cierre);
        const v = fmtVariacion(f.variacion);
        const td4 = document.createElement('td'); td4.className = 'var ' + v.clase; td4.textContent = v.texto;
        tr.append(td1, td2, tdMn, tdMx, td3, td4); tabla.appendChild(tr);
      }
      sec.appendChild(tabla);
      caja.appendChild(sec);
    }
    if (relieveDia) { // el relieve del día consultado: los activos de la lista que participaron en él, no los del día siguiente
      const ids = new Set();
      for (const g of ['Empresas', 'Fondos', 'Cripto']) {
        if (grupoFiltro && g.toLowerCase() !== grupoFiltro) continue;
        for (const f of grupos[g]) ids.add(f.mercado + ':' + f.codigo);
      }
      const secR = document.createElement('section');
      const h2R = document.createElement('h2'); h2R.textContent = 'Relieve del día';
      const zona = document.createElement('div');
      secR.append(h2R, zona);
      caja.appendChild(secR);
      relieveDia(zona, iso, ids).then((g) => { if (g) { if (diaHistorial === iso) graficaHist = g; else g.desmontar(); } }).catch(() => {});
    }
    if (datos.stock.resumen.suben + datos.stock.resumen.bajan + datos.stock.resumen.iguales === 0 && datos.stock.activos.length === 0) {
      const d = document.createElement('div'); d.className = 'aviso'; d.textContent = 'Sin acciones ni fondos en la lista de ese día.'; caja.appendChild(d);
    }
  } catch (e) {
    caja.textContent = '';
    const d = document.createElement('div'); d.className = 'aviso'; d.textContent = e.message; caja.appendChild(d);
  }
}

function volverEnVivo() {
  diaHistorial = null;
  if (graficaHist) { graficaHist.desmontar(); graficaHist = null; }
  estadoEl().style.display = '';
  $('fecha').value = hoyUTC(); // el día de hoy, elegido, es el vivo
  $('historia').style.display = 'none';
  $('mv-balance').style.display = '';
  $('grupos').style.display = '';
  $('mv-barras').style.display = '';
  pintar();
}

(async function iniciarHistorial() {
  const diaInicial = opcionesDia;
  const campo = $('fecha');
  if (lista === 'posiciones') {
    campo.min = '2026-08-01'; // sin índice de jornadas: el día se arma de las velas diarias, guardadas desde el 1-ago-2026
  } else try {
    const idx = await traerJSON(dirHist('stock') + '/indice');
    campo.min = idx.desde;
  } catch (e) { campo.disabled = true; campo.title = 'Historial no disponible'; }
  campo.max = hoyUTC(); campo.value = hoyUTC(); // hoy elegido y en vivo; elegir otro día abre ese día guardado, volver a hoy vuelve al vivo
  campo.addEventListener('change', () => {
    if (!campo.value || campo.value >= hoyUTC()) { volverEnVivo(); alCambiarDia(null); } else { mostrarHistorial(campo.value); alCambiarDia(campo.value); }
  });
  if (diaInicial && diaInicial < hoyUTC()) { campo.value = diaInicial; mostrarHistorial(diaInicial); }
})();

(async function iniciar() {
  try {
    await cargarTodo();
  } catch (e) {
    const aviso = $('aviso');
    aviso.style.display = '';
    aviso.textContent = 'No pude cargar las listas del Observatorio: ' + e.message;
    return;
  }
  conectar();
  refrescarRefsRest();
  temporizar(refrescarRefsRest, 60000); // cada minuto revisa el vencimiento y permite los reintentos con backoff
  temporizar(sembrarBuferes, 15000); // retry failed seeds without restarting successful symbols
  temporizar(pintar, REVISION_MS);
  temporizar(recargar, RECARGA_MS);
  temporizar(() => {
    if (hoyUTC() !== diaUTC) { diaUTC = hoyUTC(); recargar(); const c = $('fecha'); c.max = diaUTC; if (!diaHistorial) c.value = diaUTC; }
  }, 60000);
  pintar();
})();


  liberar = () => { try { if (ws) { ws.onclose = null; ws.close(); } } catch (e) {} };
}

// Alto que ocupa el balance del mes ya dibujado (medido), para reservarlo antes de que cargue y no mover lo de abajo:
// en horizontal es fijo; en vertical (pantalla alta) crece con el ancho hasta un tope.
function altoBalance() {
  if (!matchMedia('(orientation: portrait)').matches) return 411;
  const P = [[360, 630], [420, 750], [600, 1080], [700, 1280], [744, 1414]], w = window.innerWidth;
  if (w <= P[0][0]) return Math.round(P[0][1] - (P[0][0] - w) * 2);
  for (let i = 1; i < P.length; i++) if (w <= P[i][0]) { const [x0, y0] = P[i - 1], [x1, y1] = P[i]; return Math.round(y0 + (y1 - y0) * (w - x0) / (x1 - x0)); }
  return 1414;
}
// Marca en la tabla el activo elegido en la página (y guarda la elección para las filas que se armen después). Fuera de montar(): la llama entrar (30-nov-2026).
function marcarActivo(id) {
  elegidoMon = id || null;
  for (const t of tablas.values()) {
    for (const f of t.mapa.values()) f.tr.classList.toggle('elegida', Boolean(elegidoMon) && f.id === elegidoMon);
    if (t.todos) t.todos.tr.classList.toggle('elegida', Boolean(elegidoMon) && t.todos.id === elegidoMon);
    if (t.sint) for (const [id2, f] of t.sint) f.tr.classList.toggle('elegida', Boolean(elegidoMon) && id2 === elegidoMon);
  }
}
export function entrar(cont, opciones = {}) {
  salir();
  contenedor = cont; RAIZ = opciones.RAIZ || '/'; grupoFiltro = opciones.grupo || null; lista = opciones.lista || 'campana-lideres'; activosFijos = opciones.activos || null; flujoGlobal = Boolean(opciones.todos); soloFijos = Boolean(opciones.soloFijos); grupoFijo = opciones.grupoFijo || null; /* los conjuntos fijos: un flujo global, pero solo sus activos */ sinteticos = opciones.sinteticos || null; armado = false; opcionesDia = opciones.dia || null;
  alCambiarDia = opciones.alCambiarDia || (() => {}); balanceMes = opciones.balanceMes || null; relieveDia = opciones.relieveDia || null; buferes = new Map(); refsRest = new Map(); sembrado = false; refsRestListas = false; selloRegistro = null; cerrado = false; selloRefs.clear(); semillaSellos.clear(); diagnosticoBarras = ''; refsRestEnCurso = false; semillaEnCurso = false; fallosRefs.clear(); fallosSemilla.clear(); refsRestProgreso = { total: 0, atendidos: 0, fallos: 0, ultimoError: '', siguiente: 0 }; semillaProgreso = { total: 0, atendidos: 0, fallos: 0, ultimoError: '', siguiente: 0 }; fichaGeneral = Boolean(opciones.fichaGeneral); seleccionar = opciones.alElegirActivo || null; elegidoMon = null;
  estilosMonitor();
  cont.classList.add('monitor-lista'); cont.innerHTML = HTML;
  if (opciones.sinTitulo) cont.querySelector('.mv-cab h1').hidden = true; // en la página de cada lista el título ya está arriba y en el botón elegido
  else if (opciones.titulo) cont.querySelector('.mv-cab h1').textContent = opciones.titulo; // p. ej. «Monitor de campaña · Líderes»
  controles = null; ticker = null;
  if (opciones.tickerEn) { // la tabla que se actualiza cada 5 s (Activo, Actual, Hoy) sube al principio de la página
    ticker = document.createElement('div'); ticker.className = 'monitor-lista mv-ticker';
    ticker.append(cont.querySelector('#grupos'));
    opciones.tickerEn.append(ticker);
  }
  if (opciones.controlesEn) { // estado en vivo, selector de día suben junto al reloj de la página
    controles = document.createElement('div'); controles.className = 'monitor-lista mv-controles';
    controles.append(cont.querySelector('.estado'), cont.querySelector('.barra-fecha'));
    opciones.controlesEn.append(controles);
  }
  if (balanceMes) cont.querySelector('#mv-balance').style.minHeight = (altoBalance() + 22) + 'px';
  if (balanceMes) balanceMes(cont.querySelector('#mv-balance'), grupoFiltro);
  montar();
  return { marcar: marcarActivo };
}
export function salir() {
  cerrado = true; liberar();
  if (graficaHist) { graficaHist.desmontar(); graficaHist = null; }
  for (const t of temporizadores) { clearInterval(t); clearTimeout(t); }
  temporizadores = [];
  if (contenedor) { contenedor.classList.remove('monitor-lista'); contenedor.replaceChildren(); contenedor = null; }
}
