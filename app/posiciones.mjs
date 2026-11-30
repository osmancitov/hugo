// Posiciones: las compras del dueño en Binance Spot, seguidas en vivo contra su precio de compra, dentro del Monitor (/monitor/posiciones/).
// Las compras están en registros/posiciones/binance-spot (un archivo del repositorio, no depende de ningún equipo local). El precio llega por el
// WebSocket público de Binance (miniTicker) y se repinta cada 5 s, como el Monitor de VIPs; si el WebSocket cae, se consulta el precio por REST.
// Cambio = precio actual / precio de compra - 1; ganancia = (actual - compra) x cantidad, en USDT y sin comisiones. Solo lectura.
import { estilosMonitor } from './monitor.mjs?v=2';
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
  <p class="pie" id="pos-pie"></p>
</main>`;
const dos = (n, d = 2) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtPrecio = (n) => (Number.isFinite(n) ? (n >= 1000 ? dos(n) : n >= 1 ? n.toLocaleString('en-US', { maximumFractionDigits: 4 }) : n.toLocaleString('en-US', { maximumFractionDigits: 8 })) : '—');
export const cambio = (precio, compra) => (Number.isFinite(precio) && compra > 0 ? (precio / compra - 1) * 100 : NaN);
export const ganancia = (precio, compra, cantidad) => (Number.isFinite(precio) ? (precio - compra) * cantidad : NaN);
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
let cont = null, ws = null, cerrado = true, temporizadores = [], posiciones = [], precios = new Map(), ultimoDato = 0, hostWs = 0, espera = 2000, RAIZ = '/';
const $ = (id) => cont && cont.querySelector('#' + id);
const aplazar = (f, ms) => { if (cerrado) return 0; const t = setTimeout(f, ms); temporizadores.push(t); return t; };

function pintar() {
  const caja = $('pos-tabla'); if (!caja) return;
  const tabla = document.createElement('table');
  tabla.innerHTML = '<tr><th>Activo</th><th>Compra</th><th>Actual</th><th>Cambio</th><th>USDT</th></tr>';
  let invertido = 0, valor = 0, completo = true;
  for (const p of posiciones) {
    const precio = precios.get(p.simbolo), v = cambio(precio, p.precio_compra), g = ganancia(precio, p.precio_compra, p.cantidad);
    invertido += p.precio_compra * p.cantidad; if (Number.isFinite(precio)) valor += precio * p.cantidad; else completo = false;
    const tr = document.createElement('tr');
    const td0 = document.createElement('td');
    const a = Object.assign(document.createElement('a'), { className: 'codigo', href: RAIZ + 'mercado/stock/' + encodeURIComponent(p.codigo) + '/', textContent: p.codigo });
    td0.append(a, document.createTextNode(' '), Object.assign(document.createElement('span'), { className: 'nombre', textContent: p.nombre || '', hidden: window.innerWidth < 520 })); // en móvil solo el código, para que quepan las 5 columnas
    const celda = (txt, cls) => Object.assign(document.createElement('td'), { textContent: txt, className: cls || '' });
    const fv = fmtVar(v), fg = fmtUsdt(g);
    tr.append(td0, celda(fmtPrecio(p.precio_compra), 'precio'), celda(fmtPrecio(precio), 'precio'), celda(fv.texto, 'var ' + fv.clase), celda(fg.texto, 'var ' + fg.clase));
    tr.title = p.cantidad + ' ' + p.simbolo + ' compradas a ' + fmtPrecio(p.precio_compra) + ' · ' + p.comprada;
    tabla.append(tr);
  }
  if (completo && invertido > 0) {
    const tot = document.createElement('tr'), fv = fmtVar((valor / invertido - 1) * 100), fg = fmtUsdt(valor - invertido);
    const c = (txt, cls) => Object.assign(document.createElement('td'), { textContent: txt, className: cls || '' });
    tot.append(c('Total'), c(dos(invertido), 'precio'), c(dos(valor), 'precio'), c(fv.texto, 'var ' + fv.clase), c(fg.texto, 'var ' + fg.clase));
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
async function cargar() {
  try {
    const [pos, cat] = await Promise.all([traer('registros/posiciones/binance-spot'), traer('registros/catalogo/stock')]);
    const nombres = new Map(cat.activos.map((a) => [a.codigo, a.nombre]));
    posiciones = pos.posiciones.map((p) => ({ ...p, nombre: nombres.get(p.codigo) || '' }));
    const pie = $('pos-pie'); if (pie) pie.textContent = pos.plataforma + ' · ' + pos.moneda + ' · cambio contra el precio de compra, sin comisiones. Toca un activo para ver su ficha.';
  } catch (e) { const av = $('aviso'); if (av) { av.style.display = ''; av.textContent = 'No se pudo leer el archivo de posiciones: ' + e.message; } return; }
  if (cerrado) return;
  pintar(); await preciosRest(); pintar(); conectar();
  const t = setInterval(async () => { if (Date.now() - ultimoDato > 15000) await preciosRest(); pintar(); }, REVISION_MS); temporizadores.push(t);
}
export function entrar(contenedor, opciones = {}) {
  salir(); cont = contenedor; RAIZ = opciones.RAIZ || '/'; cerrado = false; precios = new Map(); ultimoDato = 0;
  estilosMonitor(); cont.classList.add('monitor-vip'); cont.innerHTML = HTML; cargar();
}
export function salir() {
  cerrado = true; for (const t of temporizadores) { clearInterval(t); clearTimeout(t); } temporizadores = [];
  if (ws) { try { ws.close(); } catch (e) {} ws = null; }
  if (cont) { cont.classList.remove('monitor-vip'); cont.replaceChildren(); cont = null; }
}
