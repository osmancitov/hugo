// Posiciones: las compras del dueño en Binance Spot, seguidas en vivo contra su precio de compra, dentro de Cimiento (/cimiento/posiciones/).
// Las compras están en registros/posiciones/binance-spot (un archivo del repositorio, no depende de ningún equipo local). El precio llega por el
// WebSocket público de Binance (miniTicker) y se repinta cada 5 s, como el Monitor; si el WebSocket cae, se consulta el precio por REST.
// Cambio = precio actual / precio de compra - 1; ganancia = (actual - compra) x cantidad, en USDT y sin comisiones. Solo lectura.
import { estilosMonitor } from './monitor.mjs?v=15';
const RAW = 'https://raw.githubusercontent.com/osmancitov/hugo/main/';
const HOSTS_WS = ['wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream'];
const HOSTS_REST = ['https://data-api.binance.vision', 'https://api.binance.com'];
const REVISION_MS = 5000;
const HTML = `<header class="mv-cab">
  <h1>Posiciones</h1>
  <div class="estado"><span><span id="punto" class="punto"></span><span id="conexion">iniciando…</span> · <span id="ultimo">sin datos aún</span></span></div>
</header>
<main>
  <div id="aviso" class="aviso" style="display:none"></div>
  <section id="pos-tabla"></section>
  <section id="pos-relieve"></section>
</main>`;
const dos = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtPrecio = (n) => (Number.isFinite(n) ? (n >= 1000 ? dos(n) : n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 4 }) : n.toLocaleString('en-US', { maximumFractionDigits: 8 })) : '—');
export const cambio = (precio, compra) => (Number.isFinite(precio) && compra > 0 ? (precio / compra - 1) * 100 : NaN);
export const ganancia = (precio, compra, cantidad) => (Number.isFinite(precio) ? (precio - compra) * cantidad : NaN);
// Una fila con cantidad 0 sigue en la página como indicador: su precio_compra es el precio del último cierre y su hora (comprada) la del cierre; la curva y el cambio miden desde ahí.
export const enCero = (p) => !(p.cantidad > 0);
export const rotuloBase = (p) => (enCero(p) ? 'cierre' : 'compra');
function fmtVar(v) {
  if (!Number.isFinite(v)) return { texto: '—', clase: 'igual' };
  if (Math.abs(v) < 0.005) return { texto: '0.00 %', clase: 'igual' };
  return { texto: (v > 0 ? '▲ +' : '▼ ') + v.toFixed(2) + ' %', clase: v > 0 ? 'sube' : 'baja' };
}
function fmtUsdt(v) {
  if (!Number.isFinite(v)) return { texto: '—', clase: 'igual' };
  if (Math.abs(v) < 0.005) return { texto: '0.00', clase: 'igual' };
  return { texto: (v > 0 ? '+' : '-') + dos(Math.abs(v)), clase: v > 0 ? 'sube' : 'baja' };
}
// Relieve: el mismo de Mercado (montarSuperficie lo pone el shell), con lecturas armadas aquí. La primera lectura es la compra (precio de compra de
// cada activo), así que la altura de cada cresta es el cambio contra su precio de compra. Las siguientes salen de velas de 1 min de Binance y la última
// es el precio vivo; se rearma cada minuto. Texto en el formato de las lecturas guardadas (parsearBarraVisor), sin tocar el registro horario.
const MAX_BARRAS = 150, REFRESCO_RELIEVE_MS = 60000;
export function textoLectura(ms, precios, base) {
  const iso = (m) => new Date(m).toISOString(), n = Object.keys(precios).length;
  let suben = 0, bajan = 0;
  const lineas = [];
  for (const [cod, v] of Object.entries(precios)) { if (v >= base[cod]) suben++; else bajan++; lineas.push(cod + ' apertura: ' + base[cod], cod + ' ultimo: ' + v); }
  return ['generada: ' + iso(ms), 'inicio: ' + iso(ms), 'cierre_min: ' + iso(ms), 'fin: ' + iso(ms), 'consultados: ' + n, 'con_dato: ' + n, 'sin_dato: 0', 'suben: ' + suben, 'bajan: ' + bajan, ...lineas].join('\n');
}
export function armarLecturas(posiciones, velas, ahora, vivos) { // velas: {SIMBOLO: [[cierreMs, precio], ...]} ordenadas
  const t0 = Math.min(...posiciones.map((p) => Date.parse(p.comprada)));
  const base = Object.fromEntries(posiciones.map((p) => [p.codigo, p.precio_compra]));
  const marcas = [...new Set([...posiciones.flatMap((p) => (velas[p.simbolo] || []).map((v) => v[0])).filter((m) => m > t0 && m <= ahora)])].sort((a, b) => a - b);
  const paso = Math.max(1, Math.ceil(marcas.length / MAX_BARRAS));
  const elegidas = marcas.filter((_, i) => i % paso === 0);
  const ultimo = { ...base }, lecturas = [{ generada: new Date(t0).toISOString(), texto: textoLectura(t0, base, base) }];
  const todos = [...elegidas, ahora];
  for (const m of todos) {
    const precios = {};
    for (const p of posiciones) {
      const esVivo = m === ahora && Number.isFinite(vivos[p.simbolo]);
      const v = esVivo ? vivos[p.simbolo] : (velas[p.simbolo] || []).filter((x) => x[0] <= m).at(-1)?.[1];
      if (Number.isFinite(v)) ultimo[p.codigo] = v;
      precios[p.codigo] = ultimo[p.codigo];
    }
    if (m > t0) lecturas.push({ generada: new Date(m).toISOString(), texto: textoLectura(m, precios, base) });
  }
  return lecturas;
}
async function velasRest(p, desde) {
  for (const host of HOSTS_REST) {
    try {
      const r = await fetch(host + '/api/v3/klines?symbol=' + p.simbolo + '&interval=1m&limit=1000&startTime=' + desde);
      if (!r.ok) continue;
      return (await r.json()).map((k) => [Number(k[6]) + 1, Number(k[4])]).filter((x) => Number.isFinite(x[1]));
    } catch (e) { /* siguiente host */ }
  }
  return [];
}
let relieve = null, alRelieve = null;
async function pintarRelieve() {
  const zona = $('pos-relieve'); if (!zona || !alRelieve || !posiciones.length) return;
  const t0 = Math.min(...posiciones.map((p) => Date.parse(p.comprada)));
  const velas = {};
  await Promise.all(posiciones.map(async (p) => { velas[p.simbolo] = await velasRest(p, t0); }));
  if (cerrado || !zona.isConnected) return;
  const ahora = Date.now(), vivos = Object.fromEntries(posiciones.map((p) => [p.simbolo, precios.get(p.simbolo)]));
  const lecturas = armarLecturas(posiciones, velas, ahora, vivos);
  if (relieve) { try { relieve.desmontar(); } catch (e) {} relieve = null; }
  zona.replaceChildren();
  relieve = alRelieve(zona, lecturas);
}
let walletPartida = 0, cont = null, ws = null, cerrado = true, temporizadores = [], posiciones = [], precios = new Map(), ultimoDato = 0, hostWs = 0, espera = 2000, RAIZ = '/';
const $ = (id) => cont && cont.querySelector('#' + id);
const aplazar = (f, ms) => { if (cerrado) return 0; const t = setTimeout(f, ms); temporizadores.push(t); return t; };

// Actual encima y Compra debajo, como una fracción: una sola columna que cabe en el teléfono.
function fraccion(arriba, abajo) {
  const td = Object.assign(document.createElement('td'), { className: 'precio fraccion' });
  const a = Object.assign(document.createElement('div'), { className: 'fr-actual', textContent: arriba }), b = Object.assign(document.createElement('div'), { className: 'fr-compra', textContent: abajo });
  td.append(a, b); return td;
}
function pintar() {
  const caja = $('pos-tabla'); if (!caja) return;
  const tabla = document.createElement('table');
  tabla.innerHTML = '<tr><th>Activo</th><th>Actual / Compra</th><th>Cambio</th><th>USDT</th></tr>';
  let invertido = 0, valor = 0, completo = true;
  for (const p of posiciones) {
    const precio = precios.get(p.simbolo), v = cambio(precio, p.precio_compra), g = ganancia(precio, p.precio_compra, p.cantidad);
    invertido += p.precio_compra * p.cantidad; if (Number.isFinite(precio)) valor += precio * p.cantidad; else if (!enCero(p)) completo = false; // una fila en cero no pone dinero: no frena el total
    const tr = document.createElement('tr');
    const td0 = document.createElement('td');
    const a = Object.assign(document.createElement('a'), { className: 'codigo', href: RAIZ + 'mercado/' + (p.grupo || 'empresas') + '/todas/' + encodeURIComponent(p.codigo) + '/', textContent: p.codigo });
    td0.append(a, document.createTextNode(' '), Object.assign(document.createElement('span'), { className: 'nombre', textContent: p.nombre || '', hidden: window.innerWidth < 520 })); // en móvil solo el código, para que quepan las 4 columnas
    if (enCero(p)) td0.append(document.createTextNode(' '), Object.assign(document.createElement('span'), { className: 'nombre en-cero', textContent: 'en cero' }));
    const celda = (txt, cls) => Object.assign(document.createElement('td'), { textContent: txt, className: cls || '' });
    const fv = fmtVar(v), fg = fmtUsdt(g);
    tr.append(td0, fraccion(fmtPrecio(precio), fmtPrecio(p.precio_compra)), celda(fv.texto, 'var ' + fv.clase), celda(fg.texto, 'var ' + fg.clase));
    tr.title = p.referencia === 'estado_actual' ? p.cantidad + ' ' + p.codigo + ' · referencia ' + fmtPrecio(p.precio_compra) + ' · ' + p.comprada : enCero(p) ? 'En cero · cierre a ' + fmtPrecio(p.precio_compra) + ' · ' + p.comprada : p.cantidad + ' ' + p.simbolo + ' compradas a ' + fmtPrecio(p.precio_compra) + ' · ' + p.comprada;
    tabla.append(tr);
  }
  // Con wallet_partida el Total es el Wallet aproximado (cantidad x precio vivo) contra ese saldo de partida; sin él, contra lo invertido.
  const base = walletPartida > 0 ? walletPartida : invertido;
  if (completo && base > 0 && valor > 0) { // con todo en cero no hay Wallet aproximado que comparar
    const tot = document.createElement('tr'), fv = fmtVar((valor / base - 1) * 100), fg = fmtUsdt(valor - base);
    const c = (txt, cls) => Object.assign(document.createElement('td'), { textContent: txt, className: cls || '' });
    tot.append(c(walletPartida > 0 ? 'Wallet aprox.' : 'Total'), fraccion(dos(valor), dos(base)), c(fv.texto, 'var ' + fv.clase), c(fg.texto, 'var ' + fg.clase));
    tot.style.fontWeight = '700'; tabla.append(tot);
  }
  caja.replaceChildren(tabla);
  const u = $('ultimo'); if (u) u.textContent = ultimoDato ? 'último dato ' + new Date(ultimoDato).toLocaleTimeString('es-VE', { hour12: false }) : 'sin datos aún';
}
async function preciosRest() { // respaldo y semilla: precio de cada símbolo por REST
  const simbolos = posiciones.map((p) => p.simbolo);
  for (const host of HOSTS_REST) {
    try {
      const r = await fetch(host + '/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(simbolos)));
      if (!r.ok) continue;
      for (const x of await r.json()) { const n = Number(x.price); if (Number.isFinite(n)) { precios.set(x.symbol, n); ultimoDato = Date.now(); } }
      return true;
    } catch (e) { /* siguiente host */ }
  }
  return false;
}
function conectar() {
  if (cerrado) return;
  if (ws) { try { ws.close(); } catch (e) {} ws = null; }
  const url = HOSTS_WS[hostWs++ % HOSTS_WS.length] + '?streams=' + posiciones.map((p) => p.simbolo.toLowerCase() + '@miniTicker').join('/');
  $('conexion').textContent = 'conectando…';
  ws = new WebSocket(url);
  ws.onopen = () => { espera = 2000; $('conexion').textContent = 'en vivo'; $('punto').className = 'punto vivo'; };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    const d = m.data; if (!d || !d.s) return;
    const n = Number(d.c); if (!Number.isFinite(n)) return;
    precios.set(d.s, n); ultimoDato = Date.now();
  };
  ws.onclose = () => { if (cerrado) return; const p = $('punto'); if (p) p.className = 'punto caido'; const c = $('conexion'); if (c) c.textContent = 'reconectando…'; aplazar(conectar, espera); espera = Math.min(espera * 2, 30000); };
  ws.onerror = () => { try { ws.close(); } catch (e) {} };
}
async function traer(ruta) { const r = await fetch(RAW + ruta + '?v=' + Date.now()); if (!r.ok) throw new Error(ruta + ': HTTP ' + r.status); return r.json(); }
// Mercado y grupo de cada posición, según el catálogo: las posiciones pueden ser de cualquier mercado (empresas, fondos o cripto).
// Si el código no está en ningún catálogo, decide el sufijo del símbolo: los bStocks terminan en BUSDT; el resto son pares cripto contra USDT.
export function clasificar(p, catS, catC) {
  const eS = catS.activos.find((a) => a.codigo === p.codigo);
  if (eS) return { mercado: 'stock', grupo: eS.tipo === 'empresa' ? 'empresas' : 'fondos', nombre: eS.nombre || '' };
  const eC = catC.activos.find((a) => a.codigo === p.codigo);
  if (eC) return { mercado: 'cripto', grupo: 'cripto', nombre: eC.nombre || '' };
  const m = p.simbolo.endsWith('BUSDT') ? 'stock' : 'cripto';
  return { mercado: m, grupo: m === 'cripto' ? 'cripto' : 'empresas', nombre: '' };
}
const traerCatalogos = () => Promise.all([traer('registros/catalogo/stock'), traer('registros/catalogo/cripto')]);
async function cargar() {
  try {
    const [pos, [catS, catC]] = await Promise.all([traer('registros/posiciones/binance-spot'), traerCatalogos()]);
    walletPartida = Number(pos.wallet_partida) > 0 ? Number(pos.wallet_partida) : 0;
    posiciones = pos.posiciones.map((p) => ({ ...p, ...clasificar(p, catS, catC) }));
  } catch (e) { const av = $('aviso'); if (av) { av.style.display = ''; av.textContent = 'No se pudo leer el archivo de posiciones: ' + e.message; } return; }
  if (cerrado) return;
  pintar(); await preciosRest(); pintar(); conectar();
  pintarRelieve(); temporizadores.push(setInterval(pintarRelieve, REFRESCO_RELIEVE_MS));
  const t = setInterval(async () => { if (Date.now() - ultimoDato > 15000) await preciosRest(); pintar(); }, REVISION_MS); temporizadores.push(t);
}
// Códigos de las posiciones abiertas con su mercado (stock:/cripto:): el conjunto con que la página arma sus secciones de lista.
export async function codigosPosiciones() {
  const [pos, [catS, catC]] = await Promise.all([traer('registros/posiciones/binance-spot'), traerCatalogos()]);
  return pos.posiciones.map((p) => clasificar(p, catS, catC).mercado + ':' + p.codigo);
}
export function entrar(contenedor, opciones = {}) {
  salir(); cont = contenedor; RAIZ = opciones.RAIZ || '/'; cerrado = false; alRelieve = opciones.relieve || null; precios = new Map(); ultimoDato = 0;
  estilosMonitor(); cont.classList.add('monitor-lista'); cont.innerHTML = HTML; if (opciones.sinTitulo) cont.querySelector('.mv-cab').hidden = true; cargar(); // dentro de la página de lista, el título y el estado en vivo son los de la página
}
export function salir() {
  cerrado = true; if (relieve) { try { relieve.desmontar(); } catch (e) {} relieve = null; }
  for (const t of temporizadores) { clearInterval(t); clearTimeout(t); } temporizadores = [];
  if (ws) { try { ws.close(); } catch (e) {} ws = null; }
  if (cont) { cont.classList.remove('monitor-lista'); cont.replaceChildren(); cont = null; }
    }
