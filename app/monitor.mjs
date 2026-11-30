// Monitor de VIPs dentro del mismo shell que Mercado (sin recargar): entrar(contenedor, opciones) y salir().
// Fuentes y reglas son las de siempre (núcleo, catálogo, intradía, historial-monitor y Binance WS); no se duplican en otro lado.
import { fechaLegibleUTC } from './modulos/fechas-visor.mjs';
import { reglaDe } from './modulos/nucleo-regla.mjs';
import { referenciaPreApertura, horaUTC4 } from './modulos/bolsa-nyse.mjs';
import { VENTANAS, nuevoBuffer, anadirPunto, sembrar, precioEn, contar, seccionBarra } from './modulos/barras-vivas.mjs';
const CSS = `
  .monitor-vip {
    --fondo: #10141a;
    --panel: #181e27;
    --borde: #262f3b;
    --texto: #e8edf3;
    --tenue: #8b98a8;
    --verde: #2ecc71;
    --rojo: #e74c3c;
  }
  .monitor-vip, .monitor-vip * { box-sizing: border-box; }
  .monitor-vip {
    margin: 0;
    background: var(--fondo);
    color: var(--texto);
    font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    font-size: 15px;
  }
  .monitor-vip .mv-cab {
    padding: 14px 16px 10px;
    border-bottom: 1px solid var(--borde);
  }
  .monitor-vip h1 { font-size: 18px; margin: 0 0 4px; }
  .monitor-vip .estado { text-align: left; font-style: normal; color: var(--tenue); font-size: 13px; line-height: 1.5; }
  .monitor-vip .estado #reloj { display: block; min-height: 1.5em; }
  .monitor-vip .punto { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; background: var(--tenue); }
  .monitor-vip .punto.vivo { background: var(--verde); }
  .monitor-vip .punto.caido { background: var(--rojo); }
  .monitor-vip main { max-width: 720px; margin: 0 auto; padding: 8px 12px 40px; }
  .monitor-vip h2 {
    font-size: 13px; text-transform: uppercase; letter-spacing: .08em;
    color: var(--tenue); margin: 22px 4px 6px;
  }
  .monitor-vip table { width: 100%; border-collapse: collapse; background: var(--panel); border: 1px solid var(--borde); border-radius: 8px; overflow: hidden; }
  .monitor-vip #historia section { overflow-x: auto; } /* la tabla del día cerrado se desplaza horizontal en pantallas angostas: con Mín y Máx no caben las 6 columnas a 390 px */
  .monitor-vip td,.monitor-vip th { padding: 8px 10px; text-align: right; border-bottom: 1px solid var(--borde); }
  .monitor-vip th { font-size: 12px; color: var(--tenue); font-weight: 600; }
  .monitor-vip td:first-child,.monitor-vip th:first-child { text-align: left; }
  .monitor-vip tr:last-child td { border-bottom: none; }
  .monitor-vip .codigo { font-weight: 700; }
  .monitor-vip .nombre { color: var(--tenue); font-size: 12px; }
  .monitor-vip .sube { color: var(--verde); }
  .monitor-vip .baja { color: var(--rojo); }
  .monitor-vip .igual { color: var(--tenue); }
  .monitor-vip .var { font-variant-numeric: tabular-nums; font-weight: 600; }
  .monitor-vip .precio { font-variant-numeric: tabular-nums; }
  .monitor-vip #grupos { display: flow-root; }
  .monitor-vip .barra-movil-tabla td, .monitor-vip .barra-movil-tabla th { text-align: right; padding: 8px 10px; }
  .monitor-vip .barra-movil-tabla td:first-child, .monitor-vip .barra-movil-tabla th:first-child { text-align: left; }
  .monitor-vip .barra-movil-tabla table { width: 100%; }
  .monitor-vip #mv-balance { display: flow-root; }
  .monitor-vip .pie { color: var(--tenue); font-size: 12px; margin-top: 24px; line-height: 1.6; padding: 0 4px; }
  .monitor-vip a { color: #6ab0f3; text-decoration: none; }
  .monitor-vip .aviso { background: var(--panel); border: 1px solid var(--borde); border-radius: 8px; padding: 10px 12px; margin-top: 16px; color: var(--tenue); font-size: 13px; }
  .monitor-vip .barra-fecha { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 12px 4px 8px; font-size: 13px; color: var(--tenue); }
  .monitor-vip .barra-fecha input { background: var(--panel); color: var(--texto); border: 1px solid var(--borde); border-radius: 6px; padding: 6px 8px; font: inherit; color-scheme: dark; }
  .monitor-vip .barra-fecha button { background: var(--panel); color: var(--texto); border: 1px solid var(--borde); border-radius: 6px; padding: 6px 10px; font: inherit; cursor: pointer; }
  .monitor-vip .barra-fecha button[aria-pressed="true"] { border-color: #6ab0f3; color: #6ab0f3; }
  .monitor-vip .var { white-space: nowrap; }
  .monitor-vip td.apilado { line-height: 1.35; }
  .monitor-vip td.apilado div { text-align: right; }
  .monitor-vip .etiqueta { display: inline-block; border: 1px solid var(--borde); border-radius: 4px; padding: 0 6px; font-size: 12px; color: var(--texto); }
`;
// Los estilos del Monitor los comparte la vista Posiciones (posiciones.mjs): una sola hoja.
export function estilosMonitor() { if (!document.getElementById('monitor-vip-css')) { const st = document.createElement('style'); st.id = 'monitor-vip-css'; st.textContent = CSS; document.head.append(st); } }
const HTML = `<header class="mv-cab">
  <h1>Monitor de VIPs</h1>
  <div class="estado">
    <span id="estado-vivo"><span id="punto" class="punto"></span><span id="conexion">iniciando…</span> · <span id="ultimo">sin datos aún</span><br></span>
    <span id="reloj"></span>
  </div>
</header>
<main>
  <div id="aviso" class="aviso" style="display:none"></div>
  <section id="mv-balance"></section>
  <div class="barra-fecha">
    <label for="fecha">Día cerrado</label>
    <input id="fecha" type="date" min="2026-09-30" aria-label="Elegir un día cerrado del historial">
    <button id="en-vivo" type="button" aria-pressed="true">En vivo</button>
  </div>
  <div id="historia" style="display:none"></div>
  <section id="grupos"></section>
  <section id="mv-barras" class="mv-barras"><div class="barra-movil" id="mv-barras-caja"></div></section>
  <section id="mv-proy" class="mv-proy" style="display:none"></section>
</main>
`;
let balanceMes = null, buferes = new Map(), refsRest = new Map(), refsApertura = new Map(), sembrado = false, contenedor = null, RAIZ = '/', grupoFiltro = null, alCambiarDia = () => {};
let relieveDia = null, graficaHist = null; // relieve del día cerrado consultado (lo monta el shell, que tiene la superficie)
let temporizadores = [], cerrado = true, liberar = () => {}, opcionesDia = null;
const $ = (id) => contenedor.querySelector('#' + id);
const temporizar = (f, ms) => { const t = setInterval(f, ms); temporizadores.push(t); return t; };
const aplazar = (f, ms) => { if (cerrado) return 0;  const t = setTimeout(f, ms); temporizadores.push(t); return t; };


const RAW = 'https://raw.githubusercontent.com/osmancitov/hugo/main/';
const HOSTS_WS = ['wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream'];
const REVISION_MS = 5000;
const RECARGA_MS = 15 * 60 * 1000;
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
  const [nucStock, nucCripto, catStock, catCripto] = await Promise.all([
    traerJSON('registros/nucleo/stock/actual_nucleo'),
    traerJSON('registros/nucleo/cripto/actual_nucleo'),
    traerJSON('registros/catalogo/stock'),
    traerJSON('registros/catalogo/cripto'),
  ]);
  const infoStock = new Map(catStock.activos.map(a => [a.codigo, a]));
  const infoCripto = new Map(catCripto.activos.map(a => [a.codigo, a]));

  estado.clear();
  for (const codigo of nucStock.nucleo) {
    const info = infoStock.get(codigo) || {};
    estado.set(codigo, {
      codigo,
      nombre: info.nombre || codigo,
      grupo: info.tipo === 'empresa' ? 'Empresas' : 'Fondos',
      simbolo: codigo + 'BUSDT',
      base: null, fuenteBase: null, precio: null, ultimoDato: null,
    });
  }
  for (const codigo of nucCripto.nucleo) {
    const info = infoCripto.get(codigo) || {};
    estado.set(codigo, {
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
  for (const mercado of ['stock', 'cripto']) {
    try {
      const intra = await traerJSON('registros/intradia/' + mercado + '/' + diaUTC + '.json');
      const primera = preciosDeLectura(intra.lecturas[0].texto);
      const ultima = preciosDeLectura(intra.lecturas[intra.lecturas.length - 1].texto);
      for (const a of estado.values()) {
        if ((mercado === 'stock') !== a.simbolo.endsWith('BUSDT')) continue;
        if (primera.has(a.codigo)) { a.base = primera.get(a.codigo); a.fuenteBase = 'observatorio'; }
        if (ultima.has(a.codigo)) a.precio = ultima.get(a.codigo);
      }
    } catch (e) {
      aviso.style.display = '';
      aviso.textContent = 'Aún no está la primera lectura de hoy (' + fechaLegibleUTC(diaUTC) + '); la base aparece en cuanto el Observatorio la guarde o llegue la vela del día por el vivo.';
    }
  }
  pintar();
  rellenarBasesPorVela();
}

// Para los activos sin base en el registro del Observatorio, intenta la vela diaria de
// Binance (apertura 00:00 UTC) por REST. Si el navegador no puede leer esa API (CORS o
// ubicación), no pasa nada: la misma vela llega por el vivo en cuanto haya una operación.
async function rellenarBasesPorVela() {
  const HOSTS_REST = ['https://api.binance.com', 'https://data-api.binance.vision'];
  for (const a of estado.values()) {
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
  }
  pintar();
}

function conectar() {
  if (cerrado) return;
  if (ws) { try { ws.close(); } catch (e) {} ws = null; }
  const flujos = [];
  for (const a of estado.values()) {
    const s = a.simbolo.toLowerCase();
    flujos.push(s + '@miniTicker', s + '@kline_1d');
  }
  const host = HOSTS_WS[indiceHost % HOSTS_WS.length];
  indiceHost++;
  const url = host + '?streams=' + flujos.join('/');
  const conexion = $('conexion');
  conexion.textContent = 'conectando…';
  ws = new WebSocket(url);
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
    const d = m.data;
    if (!d || !d.s) return;
    let a = null;
    for (const x of estado.values()) if (x.simbolo === d.s) { a = x; break; }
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

// Barras en vivo (24 h, inicio del día, 1 h, 15 min, 5 min, 1 min): ver app/modulos/barras-vivas.mjs.
const HOSTS_KLINES = ['https://data-api.binance.vision', 'https://api.binance.com'];
async function klines1s(simbolo, params) {
  for (const host of HOSTS_KLINES) {
    try {
      const r = await fetch(host + '/api/v3/klines?symbol=' + simbolo + '&interval=1s&' + params);
      if (r.ok) return await r.json();
    } catch (e) { /* prueba el siguiente host */ }
  }
  return null;
}
async function enLotes(items, n, f) { for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(f)); }
const activosBarras = () => [...estado.values()].filter(a => !grupoFiltro || a.grupo.toLowerCase() === grupoFiltro);
function registrarPunto(a) {
  let b = buferes.get(a.codigo);
  if (!b) { b = nuevoBuffer(); buferes.set(a.codigo, b); }
  anadirPunto(b, Date.now(), a.precio);
}
async function sembrarBuferes() { // al conectar y al reconectar: ~16 min de velas de 1 s por activo del grupo
  await enLotes(activosBarras(), 6, async (a) => {
    const k = await klines1s(a.simbolo, 'limit=1000');
    if (cerrado || !Array.isArray(k)) return;
    let b = buferes.get(a.codigo);
    if (!b) { b = nuevoBuffer(); buferes.set(a.codigo, b); }
    sembrar(b, k.map(v => [Number(v[0]), Number(v[1])]));
  });
  sembrado = true;
  pintarBarras();
}
// Barra «Desde la apertura»: precio de cada acción en la apertura exacta (9:30 de Nueva York; una vela de 1 s en ese instante; es fijo, se pide una vez por instante).
const esStock = (a) => a.grupo === 'Empresas' || a.grupo === 'Fondos';
async function refrescarRefApertura(ahora) {
  const r = referenciaPreApertura(ahora);
  if (!r || r.pendiente) return; // sin referencia de hoy no hay nada que pedir
  await enLotes(activosBarras().filter(esStock).filter(a => refsApertura.get(a.codigo)?.ref !== r.ref), 6, async (a) => {
    const k = await klines1s(a.simbolo, 'endTime=' + r.ref + '&limit=1');
    if (cerrado) return;
    const p = Array.isArray(k) && k.length ? Number(k[0][1]) : NaN;
    if (Number.isFinite(p) && p > 0) refsApertura.set(a.codigo, { ref: r.ref, precio: p });
  });
}
async function refrescarRefsRest() {
  const ahora = Date.now();
  await refrescarRefApertura(ahora);
  await enLotes(activosBarras(), 6, async (a) => {
    for (const v of VENTANAS.filter(w => w.origen === 'rest')) {
      const k = await klines1s(a.simbolo, 'endTime=' + (ahora - v.ms) + '&limit=1');
      if (cerrado) return;
      const p = Array.isArray(k) && k.length ? Number(k[0][1]) : NaN;
      const r = refsRest.get(a.codigo) || {};
      if (Number.isFinite(p) && p > 0) r[v.clave] = p;
      refsRest.set(a.codigo, r);
    }
  });
  pintarBarras();
}
// Tabla bajo cada barra: activo con enlace a su ficha, precio de referencia de esa barra (cabecera «Hace 1 h», etc.) y variación del precio actual contra esa referencia.
function tablasDeBarra(act, refs, columna) {
  const out = [];
  for (const grupo of ['Empresas', 'Fondos', 'Cripto']) {
    const items = act.filter(a => a.grupo === grupo).map(a => {
      const r = refs.get(a.codigo);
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
      enlace.href = RAIZ + 'mercado/' + (a.grupo === 'Cripto' ? 'cripto' : 'stock') + '/' + encodeURIComponent(a.codigo) + '/';
      const nombre = document.createElement('span'); nombre.className = 'nombre'; nombre.textContent = a.nombre;
      const t1 = document.createElement('td'); t1.append(enlace, document.createTextNode(' '), nombre);
      const t2 = document.createElement('td'); t2.className = 'precio'; t2.textContent = fmtPrecio(refs.get(a.codigo));
      const t3 = document.createElement('td'); t3.className = 'var ' + f.clase; t3.textContent = f.texto;
      const tr = document.createElement('tr'); tr.append(t1, t2, t3); tabla.appendChild(tr);
    }
    sec.appendChild(tabla); out.push(sec);
  }
  return out;
}
const tablasAbiertas = new Set(); // tablas desplegadas por el usuario: se conservan al repintar
// Barra adicional: variación de cada acción desde la apertura exacta (solo Empresas y Fondos; cripto no tiene apertura).
function seccionPreApertura(act, ahora) {
  const acc = act.filter(esStock), r = referenciaPreApertura(ahora);
  if (!acc.length || !r) return null;
  const filas = new Map();
  let sec, columna;
  if (r.pendiente) { // todavía no hay referencia de la jornada en curso: no se mezcla la anterior
    const cuando = horaUTC4(r.proxima.ref);
    acc.forEach((a) => filas.set(a.codigo, null));
    sec = seccionBarra(document, { titulo: 'Desde la apertura', suben: 0, bajan: 0, iguales: 0, periodo: '' });
    columna = cuando.replace(/^[^,]*, /, '');
  } else {
    const pares = acc.map((a) => {
      const g = refsApertura.get(a.codigo), ref = g && g.ref === r.ref ? g.precio : null;
      filas.set(a.codigo, ref);
      return [a.precio, ref];
    });
    const c = contar(pares);
    sec = seccionBarra(document, { titulo: 'Desde la apertura', suben: c.suben, bajan: c.bajan, iguales: c.iguales, sinDato: c.sinDato, periodo: 'desde ' + horaUTC4(r.ref) + ' (UTC-4) → ahora', nota: c.conDato ? '' : 'cargando referencias' });
    columna = 'Desde ' + horaUTC4(r.ref).replace(/^[^,]*, /, '');
  }
  const clave = 'Desde la apertura';
  const det = document.createElement('details'); det.className = 'barra-movil-tabla'; det.open = tablasAbiertas.has(clave);
  const sm = document.createElement('summary'); sm.textContent = 'Ver tabla';
  det.append(sm, ...tablasDeBarra(acc, filas, columna));
  det.addEventListener('toggle', () => { det.open ? tablasAbiertas.add(clave) : tablasAbiertas.delete(clave); });
  sec.append(det);
  return sec;
}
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
      else if (v.origen === 'buffer') { const b = buferes.get(a.codigo); ref = b ? precioEn(b, ahora - v.ms) : null; }
      else ref = refsRest.get(a.codigo)?.[v.clave] ?? null;
      filas.set(a.codigo, ref);
      return [a.precio, ref];
    });
    const c = contar(pares);
    const periodo = v.origen === 'base' ? '00:00 UTC → ahora' : 'hace ' + v.titulo.replace(/ horas?$/, ' h') + ' → ahora';
    const aviso = v.origen === 'buffer' && !sembrado && c.sinDato ? 'cargando referencias' : '';
    const sec = seccionBarra(document, { titulo: v.titulo, suben: c.suben, bajan: c.bajan, iguales: c.iguales, sinDato: c.sinDato, periodo, nota: aviso });
    const det = document.createElement('details'); det.className = 'barra-movil-tabla'; det.open = tablasAbiertas.has(v.titulo);
    const sm = document.createElement('summary'); sm.textContent = 'Ver tabla'; det.append(sm, ...tablasDeBarra(act, filas, periodo.replace(/ → ahora$/, '').replace(/^hace/, 'Hace')));
    det.addEventListener('toggle', () => { det.open ? tablasAbiertas.add(v.titulo) : tablasAbiertas.delete(v.titulo); });
    sec.append(det);
    return sec;
  });
  const apertura = seccionPreApertura(act, ahora);
  if (apertura) nodos.push(apertura);
  const fuente = document.createElement('div'); fuente.className = 'barra-movil-nota'; fuente.textContent = 'Actualizado ' + hora + ' UTC';
  caja.replaceChildren(...nodos, fuente);
}

function pintar() {
  pintarBarras();
  if (diaHistorial) return; // el historial no se pisa con el repintado en vivo
  const cont = $('grupos');
  cont.innerHTML = '';
  for (const grupo of ['Empresas', 'Fondos', 'Cripto']) {
    if (grupoFiltro && grupo.toLowerCase() !== grupoFiltro) continue;
    const filas = [...estado.values()].filter(a => a.grupo === grupo);
    if (!filas.length) continue;
    filas.sort((x, y) => {
      const vx = Number.isFinite(x.base) && Number.isFinite(x.precio) ? (x.precio / x.base - 1) : -Infinity;
      const vy = Number.isFinite(y.base) && Number.isFinite(y.precio) ? (y.precio / y.base - 1) : -Infinity;
      return vy - vx;
    });
    const sec = document.createElement('section');
    const tabla = document.createElement('table');
    tabla.innerHTML = '<tr><th>Activo</th><th>Actual</th><th>Hoy</th></tr>';
    for (const a of filas) {
      const v = Number.isFinite(a.base) && Number.isFinite(a.precio) ? (a.precio / a.base - 1) * 100 : NaN;
      const f = fmtVariacion(v);
      const tr = document.createElement('tr');
      const mercado = a.grupo === 'Cripto' ? 'cripto' : 'stock';
      const destino = mercado === 'cripto'
        ? RAIZ + 'mercado/cripto/' + encodeURIComponent(a.codigo) + '/'
        : RAIZ + 'mercado/stock/' + encodeURIComponent(a.codigo) + '/';
      const enlaceActivo = document.createElement('a');
      enlaceActivo.className = 'codigo';
      enlaceActivo.href = destino;
      enlaceActivo.textContent = a.codigo;
      const celdaActivo = document.createElement('td');
      celdaActivo.append(enlaceActivo, document.createTextNode(' '));
      const nombreActivo = document.createElement('span');
      nombreActivo.className = 'nombre';
      nombreActivo.textContent = a.nombre;
      celdaActivo.appendChild(nombreActivo);
      tr.appendChild(celdaActivo);
      const celdaPrecio = document.createElement('td');
      celdaPrecio.className = 'precio';
      celdaPrecio.textContent = fmtPrecio(a.precio);
      const celdaVariacion = document.createElement('td');
      celdaVariacion.className = 'var ' + f.clase;
      celdaVariacion.textContent = f.texto;
      tr.append(celdaPrecio, celdaVariacion);
      tabla.appendChild(tr);
    }
    sec.appendChild(tabla);
    cont.appendChild(sec);
  }
  const ahora = new Date();
  $('reloj').textContent =
    fechaLegibleUTC(new Date(ahora - ahora.getTimezoneOffset() * 60000)) + ' · ' + ahora.toLocaleTimeString('es-VE').replace(/\s*([ap])\.\s*m\./i, ' $1.m.');
}

// Vigilante: un socket colgado no siempre avisa. Si no llega ningún dato en 90 s
// (hay 60 flujos abiertos; silencio total tan largo es conexión muerta, no mercado quieto),
// se cierra y la lógica de onclose reconecta. El estado se ve en la cabecera.
temporizar(() => {
  const ahora = new Date();
  const segundos = ultimoMensaje ? Math.floor((Date.now() - ultimoMensaje) / 1000) : null;
  $('ultimo').textContent =
    segundos === null ? 'sin datos aún' : segundos < 5 ? 'último dato ahora' : 'último dato hace ' + segundos + ' s';
  if (ws && Date.now() - ultimoMensaje > 90000) {
    $('conexion').textContent = 'sin datos; reconectando…';
    $('punto').className = 'punto caido';
    try { ws.close(); } catch (e) {}
  }
}, 5000);

// ---- Historial de días cerrados (registros/historial-monitor) ----
// Jornada D = lista VIP núcleo calculada al cierre de D-1 + variación de la vela diaria de D (00:00 a 23:59:59 UTC).
let diaHistorial = null;
const cacheHist = new Map();
let catalogosHist = null;

async function mesHistorial(mercado, iso) {
  const mes = iso.slice(2, 4) + iso.slice(5, 7), k = mercado + mes;
  if (!cacheHist.has(k)) cacheHist.set(k, traerJSON('registros/historial-monitor/' + mercado + '/' + mes));
  try { return await cacheHist.get(k); } catch (e) { cacheHist.delete(k); throw e; }
}

function enlaceFicha(mercado, codigo, texto) {
  const a = document.createElement('a');
  a.href = RAIZ + 'mercado/' + mercado + '/' + encodeURIComponent(codigo) + '/';
  a.textContent = texto;
  return a;
}

async function mostrarHistorial(iso) {
  const caja = $('historia');
  const barraVivo = $('en-vivo');
  diaHistorial = iso;
  if (graficaHist) { graficaHist.desmontar(); graficaHist = null; }
  contenedor.querySelector('.estado').style.display = 'none'; // el estado de conexión es del modo en vivo
  barraVivo.setAttribute('aria-pressed', 'false');
  $('grupos').style.display = 'none';
  $('mv-barras').style.display = 'none';
  $('mv-balance').style.display = 'none'; // el balance del mes es de hoy: no se muestra al consultar un día cerrado
  caja.style.display = '';
  caja.textContent = 'Cargando ' + fechaLegibleUTC(iso) + '…';
  pintarProyeccion();
  try {
    const idx = await traerJSON('registros/historial-monitor/stock/indice');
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
        const info = catalogosHist[mercado].get(codigo) || {};
        const g = mercado === 'cripto' ? 'Cripto' : info.tipo === 'empresa' ? 'Empresas' : 'Fondos';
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
    if (relieveDia) { // el relieve del día consultado: los VIP que participaron en él, no los del día siguiente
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

// ---- Proyección experimental de los VIP (registros/proyecciones, proyeccion-vip.mjs) ----
// Del día en vivo (hoy UTC) o del día cerrado elegido. Si el día ya cerró, se pone al lado lo que pasó (historial-monitor).
let tokenProy = 0;
const PRIMER_DIA_CONTINUAS = '2026-11-30'; // primera jornada con proyecciones 2 y 3 guardadas
// Retroprueba de las proyecciones 1, 2 y 3 en las jornadas del 14 al 29-nov (todas, con y sin sesión), con la lista VIP de cada día; error medio absoluto en puntos (cierre / máx / mín) y dirección acertada.
const PRECISION_CONTINUA = { desde: '2026-11-14', hasta: '2026-11-29', n: 152,
  p1: '3,30 / 2,12 / 2,10 (48 %)', p2: '3,50 / 3,11 / 2,73 (49 %)', p3: '3,49 / 3,14 / 2,94 (30 %)', cero: '3,22 / 3,25 / 3,20' };
const pct = (x) => (x > 0 ? '+' : '') + x.toFixed(2) + ' %';
async function pintarProyeccion() {
  const caja = $('mv-proy');
  if (!caja) return;
  const token = ++tokenProy;
  const iso = diaHistorial || new Date().toISOString().slice(0, 10);
  let p = null, real = null;
  try { p = await traerJSON('registros/proyecciones/stock/' + iso); } catch (e) { p = null; }
  if (p && diaHistorial) {
    try { const d = (await mesHistorial('stock', iso)).dias[iso]; if (d) real = new Map(d.activos.map(a => [a[0], { cierre: a[4], minimo: a[5], maximo: a[6] }])); } catch (e) { real = null; }
  }
  let tipos = null;
  if (p) { try { tipos = new Map((await traerJSON('registros/catalogo/stock')).activos.map(a => [a.codigo, a.tipo])); } catch (e) { tipos = null; } }
  if (token !== tokenProy) return;
  caja.textContent = '';
  if (grupoFiltro === 'cripto') { caja.style.display = 'none'; return; }
  if (!p) {
    caja.style.display = '';
    const d = document.createElement('div'); d.className = 'aviso';
    d.textContent = 'Sin proyección guardada para ' + fechaLegibleUTC(iso) + (diaHistorial ? '.' : ' (todavía no se generó o falló el paso diario).');
    caja.appendChild(d); return;
  }
  caja.style.display = '';
  const t = document.createElement('div'); t.className = 'aviso'; t.textContent = 'Proyección'; caja.appendChild(t);
  const tabla = document.createElement('table');
  const cab = document.createElement('tr');
  for (const x of ['Activo', 'Máx / Cierre / Mín', '% de su signo'].concat(real ? ['Real máx / cierre / mín'] : [])) { const th = document.createElement('th'); th.textContent = x; cab.appendChild(th); }
  tabla.appendChild(cab);
  const filas = Object.entries(p.activos).filter(([cod]) => !grupoFiltro || !tipos || ((tipos.get(cod) === 'empresa') === (grupoFiltro === 'empresas'))).sort((a, b) => b[1].cierre - a[1].cierre);
  // Participación por signo: cada cierre proyectado positivo entre la suma de los positivos de las filas mostradas, y cada
  // negativo (valor absoluto) entre la suma de los valores absolutos de los negativos. Dos bases separadas, sin redondeos
  // intermedios (se redondea solo al mostrar). Un signo sin valores no divide: no hay base. El cero no entra en ninguna.
  const sumaAlza = filas.reduce((x, [, f]) => (f.cierre > 0 ? x + f.cierre : x), 0);
  const sumaBaja = filas.reduce((x, [, f]) => (f.cierre < 0 ? x + Math.abs(f.cierre) : x), 0);
  const apilado = (td, vals) => {
    td.className = 'apilado';
    for (const v of vals) { const f = fmtVariacion(v); const d = document.createElement('div'); d.className = 'var ' + f.clase; d.textContent = f.texto; td.appendChild(d); }
  };
  for (const [cod, a] of filas) {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td'); const c = enlaceFicha('stock', cod, cod); c.className = 'codigo'; td1.appendChild(c); tr.appendChild(td1);
    const td2 = document.createElement('td'); apilado(td2, [a.maximo, a.cierre, a.minimo]); tr.appendChild(td2);
    const td3 = document.createElement('td'); td3.className = 'precio';
    if (a.cierre > 0 && sumaAlza > 0) { td3.textContent = (a.cierre / sumaAlza * 100).toFixed(1) + ' %'; td3.classList.add('var', 'sube'); }
    else if (a.cierre < 0 && sumaBaja > 0) { td3.textContent = (Math.abs(a.cierre) / sumaBaja * 100).toFixed(1) + ' %'; td3.classList.add('var', 'baja'); }
    else td3.textContent = '—';
    tr.appendChild(td3);
    if (real) {
      const r = real.get(cod);
      const td4 = document.createElement('td');
      if (r && [r.maximo, r.cierre, r.minimo].every(Number.isFinite)) apilado(td4, [r.maximo, r.cierre, r.minimo]); else td4.textContent = '—';
      tr.appendChild(td4);
    }
    tabla.appendChild(tr);
  }
  caja.appendChild(tabla);
  const pie = document.createElement('div'); pie.className = 'aviso';
  const pr = p.precision;
  pie.textContent = pr
    ? 'Retroprueba ' + pr.desde.slice(5) + ' a ' + pr.hasta.slice(5) + ' (n=' + pr.n + ' VIP-día, ' + pr.jornadas + ' jornadas con sesión), error medio absoluto en puntos: cierre ' + pr.cierre.oscilacion.toFixed(1) + ' (media simple ' + pr.cierre.media.toFixed(1) + ', cero ' + pr.cierre.cero.toFixed(1) + '), máx ' + pr.maximo.oscilacion.toFixed(1) + ' (' + pr.maximo.media.toFixed(1) + ', ' + pr.maximo.cero.toFixed(1) + '), mín ' + pr.minimo.oscilacion.toFixed(1) + ' (' + pr.minimo.media.toFixed(1) + ', ' + pr.minimo.cero.toFixed(1) + '). El cierre no mejora a cero ni a la media.'
    : 'Día sin sesión: media de los últimos 14 días sin sesión.';
  caja.appendChild(pie);
  await pintarContinuas(caja, { iso, p1: p, real, tipos, token });
}

// ---- Proyecciones 2 (continua, cada VIP) y 3 (promedio de los VIP), proyeccion-continua.mjs, y su comparación con lo real ----
const claseDir = (d) => (d === 'sube' ? 'var sube' : d === 'baja' ? 'var baja' : 'var');
const textoDir = (d) => (d === 'sube' ? 'Sube' : d === 'baja' ? 'Baja' : 'Igual');
const mediaN = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const claveProm = () => (grupoFiltro === 'empresas' ? 'empresas' : grupoFiltro === 'fondos' ? 'fondos' : 'todos');
const enGrupo = (tipos, cod) => !grupoFiltro || !tipos || ((tipos.get(cod) === 'empresa') === (grupoFiltro === 'empresas'));
async function traerOpcional(ruta) { try { return await traerJSON(ruta); } catch (e) { return null; } }
async function realDelDia(iso) {
  try { const d = (await mesHistorial('stock', iso)).dias[iso]; return d ? new Map(d.activos.map(a => [a[0], { cierre: a[4], minimo: a[5], maximo: a[6] }])) : null; } catch (e) { return null; }
}
const celda = (tr, texto, clase) => { const td = document.createElement('td'); if (clase) td.className = clase; td.textContent = texto; tr.appendChild(td); return td; };
function apilar(tr, vals) {
  const td = document.createElement('td'); td.className = 'apilado';
  for (const v of vals) { const f = fmtVariacion(v); const d = document.createElement('div'); d.className = 'var ' + f.clase; d.textContent = f.texto; td.appendChild(d); }
  tr.appendChild(td);
}
function armarTabla(titulo, cabeceras) {
  const t = document.createElement('div'); t.className = 'aviso'; t.textContent = titulo;
  const tabla = document.createElement('table'); const cab = document.createElement('tr');
  for (const x of cabeceras) { const th = document.createElement('th'); th.textContent = x; cab.appendChild(th); }
  tabla.appendChild(cab);
  return { t, tabla };
}
// Error absoluto medio (puntos) y aciertos de dirección de las tres proyecciones en un día, sobre los VIP del grupo que tienen las tres y lo real.
// La 3 se aplica a cada VIP (la misma cifra del promedio del grupo contra lo que hizo cada uno), para que las tres midan lo mismo.
function medirDia(p1, p2, real, tipos) {
  const out = { p1: nuevaMed(), p2: nuevaMed(), p3: nuevaMed() };
  const prom = p2.promedio[claveProm()];
  if (!prom) return null;
  for (const [cod, a1] of Object.entries(p1.activos)) {
    if (!enGrupo(tipos, cod)) continue;
    const a2 = p2.continua[cod], r = real.get(cod);
    if (!a2 || !r || ![r.cierre, r.minimo, r.maximo].every(Number.isFinite)) continue;
    sumarMed(out.p1, a1, r); sumarMed(out.p2, a2, r); sumarMed(out.p3, prom, r);
  }
  return out.p1.n ? out : null;
}
const nuevaMed = () => ({ n: 0, c: 0, h: 0, l: 0, dir: 0 });
function sumarMed(m, p, r) { m.n++; m.c += Math.abs(p.cierre - r.cierre); m.h += Math.abs(p.maximo - r.maximo); m.l += Math.abs(p.minimo - r.minimo); if ((p.cierre > 0) === (r.cierre > 0) && (p.cierre < 0) === (r.cierre < 0)) m.dir++; }
function tablaComparacion(titulo, med) {
  const { t, tabla } = armarTabla(titulo, ['', 'Error cierre', 'Error máx', 'Error mín', 'Dirección acertada']);
  for (const [nombre, m] of [['Proyección', med.p1], ['Proyección 2', med.p2], ['Proyección 3', med.p3]]) {
    const tr = document.createElement('tr');
    celda(tr, nombre); celda(tr, (m.c / m.n).toFixed(2), 'precio'); celda(tr, (m.h / m.n).toFixed(2), 'precio'); celda(tr, (m.l / m.n).toFixed(2), 'precio');
    celda(tr, m.dir + ' de ' + m.n, 'precio'); tabla.appendChild(tr);
  }
  return [t, tabla];
}
async function pintarContinuas(caja, { iso, p1, real, tipos, token }) {
  const p2 = await traerOpcional('registros/proyecciones/stock-continua/' + iso);
  if (token !== tokenProy) return;
  if (!p2) return; // días anteriores a las proyecciones 2 y 3: no existen y no se reconstruyen
  const hayReal = !!real;
  // Proyección 2: cada VIP con su serie de días corridos.
  {
    const { t, tabla } = armarTabla('Proyección 2', ['Activo', 'Dirección', 'Máx / Cierre / Mín', 'Franja'].concat(hayReal ? ['Real máx / cierre / mín'] : []));
    const filas = Object.entries(p2.continua).filter(([cod]) => enGrupo(tipos, cod)).sort((a, b) => b[1].cierre - a[1].cierre);
    for (const [cod, a] of filas) {
      const tr = document.createElement('tr');
      const td1 = document.createElement('td'); const c = enlaceFicha('stock', cod, cod); c.className = 'codigo'; td1.appendChild(c); tr.appendChild(td1);
      celda(tr, textoDir(a.direccion), claseDir(a.direccion)); apilar(tr, [a.maximo, a.cierre, a.minimo]); celda(tr, a.franja.toFixed(2), 'precio');
      if (hayReal) { const r = real.get(cod); if (r && [r.maximo, r.cierre, r.minimo].every(Number.isFinite)) apilar(tr, [r.maximo, r.cierre, r.minimo]); else celda(tr, '—'); }
      tabla.appendChild(tr);
    }
    caja.appendChild(t); caja.appendChild(tabla);
  }
  // Proyección 3: una proyección con el promedio de los VIP (el grupo visto y, si es distinto, todos).
  {
    const { t, tabla } = armarTabla('Proyección 3', ['Promedio de los VIP', 'Dirección', 'Máx / Cierre / Mín', 'Franja'].concat(hayReal ? ['Real máx / cierre / mín'] : []));
    const claves = [claveProm()].concat(claveProm() === 'todos' ? [] : ['todos']);
    for (const k of claves) {
      const a = p2.promedio[k]; if (!a) continue;
      const tr = document.createElement('tr');
      celda(tr, (k === 'empresas' ? 'Empresas' : k === 'fondos' ? 'Fondos' : 'Todos los VIP') + ' (' + a.n + ')');
      celda(tr, textoDir(a.direccion), claseDir(a.direccion)); apilar(tr, [a.maximo, a.cierre, a.minimo]); celda(tr, a.franja.toFixed(2), 'precio');
      if (hayReal) {
        const rs = a.miembros.map(c => real.get(c)).filter(r => r && [r.maximo, r.cierre, r.minimo].every(Number.isFinite));
        if (rs.length === a.miembros.length) apilar(tr, [mediaN(rs.map(r => r.maximo)), mediaN(rs.map(r => r.cierre)), mediaN(rs.map(r => r.minimo))]); else celda(tr, '—');
      }
      tabla.appendChild(tr);
    }
    caja.appendChild(t); caja.appendChild(tabla);
  }
  const pie = document.createElement('div'); pie.className = 'aviso';
  const pr = PRECISION_CONTINUA;
  pie.textContent = 'Mismo ajuste que la proyección (14 valores, periodo 5, factor 0,5) sobre días corridos, con y sin sesión. Retroprueba ' + pr.desde.slice(5) + ' a ' + pr.hasta.slice(5) + ' (n=' + pr.n + ' VIP-día), error medio absoluto en puntos (cierre, máx, mín; entre paréntesis, dirección acertada): proyección ' + pr.p1 + '; proyección 2 ' + pr.p2 + '; proyección 3 ' + pr.p3 + '; «cero» ' + pr.cero + '. Ninguna mejora a «cero» en el cierre.';
  caja.appendChild(pie);
  // Comparación con lo real: del día (si ya cerró) y acumulada de los días cerrados que tienen las tres.
  if (hayReal) {
    const med = medirDia(p1, p2, real, tipos);
    if (med) { const [t, tabla] = tablaComparacion('¿Cuál se acercó más? ' + fechaLegibleUTC(iso), med); caja.appendChild(t); caja.appendChild(tabla); }
  }
  const acum = await acumularComparacion(tipos);
  if (token !== tokenProy) return;
  if (acum && acum.dias > (hayReal ? 1 : 0)) { const [t, tabla] = tablaComparacion('Acumulado de ' + acum.dias + ' días cerrados', acum.med); caja.appendChild(t); caja.appendChild(tabla); }
}
const cacheAcum = new Map();
async function acumularComparacion(tipos) {
  const idx = await traerOpcional('registros/historial-monitor/stock/indice');
  if (!idx) return null;
  const total = { p1: nuevaMed(), p2: nuevaMed(), p3: nuevaMed() };
  let dias = 0;
  for (let t = Date.parse(PRIMER_DIA_CONTINUAS + 'T00:00:00Z'); new Date(t).toISOString().slice(0, 10) <= idx.hasta; t += 86400000) {
    const d = new Date(t).toISOString().slice(0, 10), k = d + '|' + claveProm();
    if (!cacheAcum.has(k)) {
      const p2 = await traerOpcional('registros/proyecciones/stock-continua/' + d), p1 = p2 && await traerOpcional('registros/proyecciones/stock/' + d), real = p1 && await realDelDia(d);
      cacheAcum.set(k, p2 && p1 && real ? medirDia(p1, p2, real, tipos) : null);
    }
    const m = cacheAcum.get(k);
    if (!m) continue;
    dias++;
    for (const q of ['p1', 'p2', 'p3']) for (const f of ['n', 'c', 'h', 'l', 'dir']) total[q][f] += m[q][f];
  }
  return dias ? { dias, med: total } : null;
}

function volverEnVivo() {
  diaHistorial = null;
  if (graficaHist) { graficaHist.desmontar(); graficaHist = null; }
  contenedor.querySelector('.estado').style.display = '';
  $('en-vivo').setAttribute('aria-pressed', 'true');
  $('fecha').value = '';
  $('historia').style.display = 'none';
  $('mv-balance').style.display = '';
  $('grupos').style.display = '';
  $('mv-barras').style.display = '';
  pintar();
  pintarProyeccion();
}

(async function iniciarHistorial() {
  const diaInicial = opcionesDia;
  const campo = $('fecha');
  try {
    const idx = await traerJSON('registros/historial-monitor/stock/indice');
    campo.min = idx.desde; campo.max = idx.hasta;
  } catch (e) { campo.disabled = true; campo.title = 'Historial no disponible'; }
  campo.addEventListener('change', () => { if (campo.value) mostrarHistorial(campo.value); else volverEnVivo(); alCambiarDia(campo.value || null); });
  $('en-vivo').addEventListener('click', () => { volverEnVivo(); alCambiarDia(null); });
  if (diaInicial) { campo.value = diaInicial; mostrarHistorial(diaInicial); } else pintarProyeccion();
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
  temporizar(() => refrescarRefApertura(Date.now()), 15000); // la referencia de apertura sale en cuanto exista la vela de ese segundo (solo pide las que faltan)
  temporizar(refrescarRefsRest, 60000); // 24 h y 1 h: una vela de 1 s por activo y ventana cada 60 s
  temporizar(pintar, REVISION_MS);
  temporizar(recargar, RECARGA_MS);
  temporizar(() => {
    if (hoyUTC() !== diaUTC) { diaUTC = hoyUTC(); recargar(); }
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
export function entrar(cont, opciones = {}) {
  salir();
  contenedor = cont; RAIZ = opciones.RAIZ || '/'; grupoFiltro = opciones.grupo || null; opcionesDia = opciones.dia || null;
  alCambiarDia = opciones.alCambiarDia || (() => {}); balanceMes = opciones.balanceMes || null; relieveDia = opciones.relieveDia || null; buferes = new Map(); refsRest = new Map(); sembrado = false; cerrado = false;
  estilosMonitor();
  cont.classList.add('monitor-vip'); cont.innerHTML = HTML;
  if (balanceMes) cont.querySelector('#mv-balance').style.minHeight = (altoBalance() + 22) + 'px';
  if (balanceMes) balanceMes(cont.querySelector('#mv-balance'), grupoFiltro);
  montar();
}
export function salir() {
  cerrado = true; liberar();
  if (graficaHist) { graficaHist.desmontar(); graficaHist = null; }
  for (const t of temporizadores) { clearInterval(t); clearTimeout(t); }
  temporizadores = [];
  if (contenedor) { contenedor.classList.remove('monitor-vip'); contenedor.replaceChildren(); contenedor = null; }
}
