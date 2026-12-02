// Página «Tecnología» de Mercado (2-dic-2026, pedido del dueño): tres medidas del sector en una tablita que se refresca cada 5 s,
// arriba de la página de conjunto de SOXS (ranking, balance del mes, barras y tabla en vivo, relieve, ficha y Campaña).
//  1. SOX 15: el «Todos» de SOXS, promedio simple de la variación de hoy de las 15 empresas del índice con bStock en Binance.
//  2. SOXX: el token del índice completo de semiconductores (iShares SOXX).
//  3. TQQQ: el token del Nasdaq-100 ×3 (ProShares TQQQ).
// Orden fijo (pedido del dueño, 2-dic-2026): SOXX debajo de SOX 15, «para que estén junticas»; sin la B del token de Binance, «está de más».
// «Hoy» es la misma medida del Monitor: precio ahora frente a la base del día UTC (primera lectura del Observatorio; si falta, apertura de la vela diaria).
import { CONJUNTOS } from './modulos/conjuntos.mjs';
const RAW = 'https://raw.githubusercontent.com/osmancitov/hugo/main/';
const HOSTS = ['https://data-api.binance.vision', 'https://api.binance.com'];
export const REFRESCO_MS = 5000;
export const MIEMBROS = CONJUNTOS.soxs.codigos; // los 15 del SOXS
export const ETFS = [
  { codigo: 'SOXX', simbolo: 'SOXXBUSDT', nombre: 'SOXX', detalle: 'Índice completo de semiconductores (iShares SOXX)' },
  { codigo: 'TQQQ', simbolo: 'TQQQBUSDT', nombre: 'TQQQ', detalle: 'Nasdaq-100 por 3 (ProShares TQQQ)' },
];
const simboloDe = (c) => c + 'BUSDT';
const CSS = `
.tec { max-width: 720px; width: 100%; margin: 0; text-align: left; align-self: stretch; padding: 8px 4px 24px; font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; --verde: #2ecc71; --rojo: #e74c3c; }
.tec h2 { font-family: inherit; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: .08em; color: var(--tenue); margin: 12px 4px 6px; }
.tec .estado { text-align: left; font-style: normal; color: var(--tenue); font-size: 13px; margin: 0 4px 10px; line-height: 1.5; }
.tec .punto { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; background: var(--tenue); }
.tec .punto.vivo { background: var(--verde); } .tec .punto.caido { background: var(--rojo); }
.tec table { width: 100%; border-collapse: collapse; background: var(--panel); border: 1px solid var(--borde); border-radius: 8px; overflow: hidden; }
.tec td, .tec th { padding: 10px; text-align: right; border-bottom: 1px solid var(--borde); }
.tec tr:last-child td { border-bottom: none; }
.tec th { font-size: 12px; color: var(--tenue); font-weight: 600; }
.tec td:nth-child(2), .tec th:nth-child(2) { text-align: left; }
.tec .puesto { color: var(--tenue); width: 1.8em; text-align: left; }
.tec .codigo { font-weight: 700; display: block; } .tec .detalle { color: var(--tenue); font-size: 12px; }
.tec .var { font-variant-numeric: tabular-nums; font-weight: 600; white-space: nowrap; }
.tec .precio { font-variant-numeric: tabular-nums; }
.tec .sube { color: var(--verde); } .tec .baja { color: var(--rojo); } .tec .igual { color: var(--tenue); }
.tec tr.enlace { cursor: pointer; } .tec tr.enlace:hover { background: rgba(127,127,127,.12); } .tec tr.elegida { background: rgba(127,127,127,.2); box-shadow: inset 3px 0 0 var(--verde); }
.tec .pie { color: var(--tenue); font-size: 12px; margin: 14px 4px 0; line-height: 1.6; }
`;
export function fmtVar(v) {
  if (!Number.isFinite(v)) return { texto: '—', clase: 'igual' };
  if (Math.abs(v) < 0.005) return { texto: '0.00 %', clase: 'igual' };
  return { texto: (v > 0 ? '▲ +' : '▼ ') + v.toFixed(2) + ' %', clase: v > 0 ? 'sube' : 'baja' };
}
const fmtPrecio = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: n >= 1 ? 2 : 6 }) : '—');
// Las tres medidas en orden fijo: SOX 15, SOXX y TQQQ (2-dic-2026, pedido del dueño: las dos del SOX juntas; ya no se ordenan por variación).
export function medidas(precios, bases) {
  const v = (c) => (Number.isFinite(precios.get(c)) && Number.isFinite(bases.get(c)) ? (precios.get(c) / bases.get(c) - 1) * 100 : NaN);
  const vm = MIEMBROS.map(v).filter(Number.isFinite);
  return [
    { id: 'sox15', codigo: 'SOX 15', detalle: 'Promedio de las ' + MIEMBROS.length + ' de SOXS con token en Binance' + (vm.length < MIEMBROS.length ? ' · con dato ' + vm.length : ''), precio: NaN, variacion: vm.length ? vm.reduce((a, b) => a + b, 0) / vm.length : NaN },
    ...ETFS.map((e) => ({ id: e.codigo, codigo: e.nombre, detalle: e.detalle, precio: precios.get(e.codigo), variacion: v(e.codigo) })),
  ];
}
async function pedir(ruta) {
  for (const h of HOSTS) {
    try { const r = await fetch(h + ruta); if (r.ok) return await r.json(); } catch (e) { /* siguiente host */ }
  }
  throw new Error('sin datos de Binance');
}
const codigos = () => [...MIEMBROS, ...ETFS.map((e) => e.codigo)];
export async function leerPrecios() {
  const simbolos = JSON.stringify(codigos().map(simboloDe));
  const lista = await pedir('/api/v3/ticker/price?symbols=' + encodeURIComponent(simbolos));
  const m = new Map();
  for (const x of lista) m.set(x.symbol.replace(/BUSDT$/, ''), Number(x.price));
  return m;
}
export async function leerBases() {
  const bases = new Map();
  const dia = new Date().toISOString().slice(0, 10);
  try {
    const r = await fetch(RAW + 'registros/intradia/stock/' + dia + '.json?v=' + Date.now());
    const intra = await r.json();
    for (const l of intra.lecturas[0].texto.split('\n')) { const x = /^([A-Z0-9]+) ultimo: ([0-9.]+)$/.exec(l.trim()); if (x) bases.set(x[1], Number(x[2])); }
  } catch (e) { /* sin primera lectura: la vela diaria lo cubre */ }
  await Promise.all(codigos().filter((c) => !bases.has(c)).map(async (c) => {
    try { const k = await pedir('/api/v3/klines?symbol=' + simboloDe(c) + '&interval=1d&limit=1'); const o = Number(k?.[0]?.[1]); if (o > 0) bases.set(c, o); } catch (e) { /* queda en raya */ }
  }));
  return bases;
}
export function entrar(cont, { RAIZ = '/', elegida = 'sox15' } = {}) {
  if (!document.getElementById('tec-css')) { const st = document.createElement('style'); st.id = 'tec-css'; st.textContent = CSS; document.head.append(st); }
  cont.innerHTML = `<section class="tec"><h2>Tecnología · tres medidas</h2>
    <div class="estado"><span id="tec-punto" class="punto"></span><span id="tec-conexion">iniciando…</span> · <span id="tec-ultimo">sin datos aún</span><br><span id="tec-reloj"></span></div>
    <table><thead><tr><th>#</th><th>Medida</th><th>Actual</th><th>Hoy</th></tr></thead><tbody id="tec-filas"></tbody></table>
    <p class="pie">Se refresca cada 5 s. «Hoy» es la variación desde las 00:00 UTC, como en el Monitor. SOX 15 es el «Todos» de <a href="../soxs/TODOS/">SOXS</a>: promedio simple de las 15 empresas del índice con token en Binance (no de todo el índice). SOXX es el token del índice completo y TQQQ el del Nasdaq-100 por 3. Toca una fila para ver su módulo completo abajo: ranking, balance del mes, barras y tabla en vivo.</p></section>`;
  const q = (id) => cont.querySelector('#' + id);
  let cerrado = false, bases = new Map(), precios = new Map(), ultimo = 0, orden = '';
  const filas = new Map();
  const pintar = () => {
    const tb = q('tec-filas'); if (!tb) return;
    const lista = medidas(precios, bases);
    lista.forEach((m, i) => {
      let f = filas.get(m.id);
      if (!f) { const tr = document.createElement('tr'); tr.innerHTML = '<td class="puesto"></td><td><span class="codigo"></span><span class="detalle"></span></td><td class="precio"></td><td class="var"></td>'; f = { tr, c: [...tr.children] }; filas.set(m.id, f); }
      const g = fmtVar(m.variacion);
      const dir = RAIZ + (m.id === 'sox15' ? 'mercado/tecnologia/' : 'mercado/tecnologia/' + m.id.toLowerCase() + '/');
      f.tr.className = 'enlace' + (m.id === elegida ? ' elegida' : ''); f.tr.onclick = () => { if (m.id !== elegida) location.href = dir; };
      f.c[0].textContent = String(i + 1); f.c[1].children[0].textContent = m.codigo; f.c[1].children[1].textContent = m.detalle;
      f.c[2].textContent = Number.isFinite(m.precio) ? fmtPrecio(m.precio) : '—'; f.c[3].textContent = g.texto; f.c[3].className = 'var ' + g.clase;
    });
    const nuevo = lista.map((m) => m.id).join('|');
    if (nuevo !== orden) { for (const m of lista) tb.appendChild(filas.get(m.id).tr); orden = nuevo; }
    const ahora = new Date();
    q('tec-reloj').textContent = ahora.toLocaleTimeString('es-VE');
  };
  const refrescar = async () => {
    try {
      precios = await leerPrecios(); ultimo = Date.now();
      if (cerrado) return;
      q('tec-conexion').textContent = 'en vivo'; q('tec-punto').className = 'punto vivo';
    } catch (e) { if (!cerrado) { q('tec-conexion').textContent = 'reconectando…'; q('tec-punto').className = 'punto caido'; } }
    if (!cerrado) pintar();
  };
  const reloj = setInterval(() => { if (!cerrado) { const s = Math.floor((Date.now() - ultimo) / 1000); q('tec-ultimo').textContent = ultimo ? (s < 5 ? 'último dato ahora' : 'último dato hace ' + s + ' s') : 'sin datos aún'; } }, 1000);
  (async () => { bases = await leerBases(); if (!cerrado) await refrescar(); })();
  const t = setInterval(() => { if (bases.size) refrescar(); }, REFRESCO_MS);
  return () => { cerrado = true; clearInterval(t); clearInterval(reloj); };
}
