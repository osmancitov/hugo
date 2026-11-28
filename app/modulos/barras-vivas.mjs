// Barras de Monitor en vivo: cada activo se compara con su precio de referencia (de hace N o desde el inicio del día UTC).
// Precio actual: el de Binance por WebSocket, cada 5 s. Referencias de 1, 5 y 15 min: buffer de precios por activo, sembrado
// con velas de 1 segundo al conectar (apertura de la vela que contiene el instante) y alimentado por el WebSocket.
// Referencias de 1 h y 24 h: una vela de 1 segundo pedida en el instante exacto. Inicio del día: la primera lectura del día
// que guarda el Observatorio (a.base), contra el precio actual. Nada de esto toca los cálculos de Mercado.
import { cifrasConteos } from './colores-lectura.mjs';

export const RETENCION_MS = 20 * 60 * 1000; // el buffer conserva al menos 15 min de historia, con margen

export const VENTANAS = [
  { clave: '24h', titulo: '24 horas', ms: 24 * 3600000, origen: 'rest' },
  { clave: 'dia', titulo: 'Desde el inicio del día', ms: null, origen: 'base' },
  { clave: '1h', titulo: '1 hora', ms: 3600000, origen: 'rest' },
  { clave: '15m', titulo: '15 min', ms: 15 * 60000, origen: 'buffer' },
  { clave: '5m', titulo: '5 min', ms: 5 * 60000, origen: 'buffer' },
  { clave: '1m', titulo: '1 min', ms: 60000, origen: 'buffer' },
];

// Buffer de precios ordenado por tiempo, sin duplicados.
export function nuevoBuffer() { return { pts: [] }; }
export function anadirPunto(buf, t, precio) {
  if (!Number.isFinite(t) || !Number.isFinite(precio) || precio <= 0) return false;
  const p = buf.pts, ult = p.length ? p[p.length - 1][0] : -Infinity;
  if (t < ult) return false; // llegada desordenada: se descarta, el buffer sigue ordenado
  if (t === ult) p[p.length - 1][1] = precio; else p.push([t, precio]);
  podar(buf, t);
  return true;
}
function podar(buf, ahora) {
  const corte = ahora - RETENCION_MS, p = buf.pts;
  let i = 0;
  while (i + 1 < p.length && p[i + 1][0] <= corte) i++; // conserva el último punto en o antes del corte
  if (i > 0) p.splice(0, i);
}
// Siembra con velas históricas [[t, precio], ...]; mezcla sin duplicar ni desordenar con lo que ya hay.
export function sembrar(buf, velas) {
  const m = new Map();
  for (const [t, p] of velas) if (Number.isFinite(t) && Number.isFinite(p) && p > 0) m.set(t, p);
  for (const [t, p] of buf.pts) m.set(t, p); // lo ya recibido en vivo manda
  buf.pts = [...m.entries()].sort((a, b) => a[0] - b[0]);
  if (buf.pts.length) podar(buf, buf.pts[buf.pts.length - 1][0]);
}
// Último precio conocido en o antes del instante t; null si el buffer empieza después.
export function precioEn(buf, t) {
  const p = buf.pts;
  if (!p.length || p[0][0] > t) return null;
  let lo = 0, hi = p.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (p[mid][0] <= t) lo = mid; else hi = mid - 1; }
  return p[lo][1];
}
export function cubreDesde(buf) { return buf.pts.length ? buf.pts[0][0] : null; }

export function contar(pares) { // pares: [[precio, referencia], ...]
  let verdes = 0, rojos = 0, iguales = 0, sinDato = 0;
  for (const [p, r] of pares) {
    if (!Number.isFinite(p) || !Number.isFinite(r) || !(r > 0)) { sinDato++; continue; }
    if (p > r) verdes++; else if (p < r) rojos++; else iguales++;
  }
  return { suben: verdes + iguales, bajan: rojos, iguales, sinDato, conDato: verdes + rojos + iguales };
}

export function resultado(precio, ref) {
  if (!Number.isFinite(precio) || !Number.isFinite(ref) || !(ref > 0)) return 'Sin dato';
  return precio > ref ? 'Verde' : precio < ref ? 'Rojo' : 'Igual';
}
const ORDEN = { Verde: 0, Igual: 1, Rojo: 2, 'Sin dato': 3 };
const fmt = (x) => Number.isFinite(x) ? String(Number(x.toPrecision(7))) : '—';
// Tabla en vivo de una barra: cada activo con su referencia, su precio actual y su resultado (verdes primero).
export function tablaBarra(doc, filas, abierta = false) {
  const d = doc.createElement('details'); d.className = 'barra-movil-tabla'; d.open = abierta;
  const sm = doc.createElement('summary'); sm.textContent = 'Ver tabla'; d.append(sm);
  const t = doc.createElement('table');
  const cab = doc.createElement('tr');
  for (const h of ['Activo', 'Referencia', 'Actual', 'Resultado']) { const th = doc.createElement('th'); th.textContent = h; cab.append(th); }
  t.append(cab);
  const orden = [...filas].map((f) => ({ ...f, res: resultado(f.precio, f.ref) })).sort((a, b) => ORDEN[a.res] - ORDEN[b.res] || a.codigo.localeCompare(b.codigo));
  for (const f of orden) {
    const tr = doc.createElement('tr');
    const celdas = [f.codigo, fmt(f.ref), fmt(f.precio), f.res];
    celdas.forEach((x, i) => { const td = doc.createElement('td'); td.textContent = x; if (i === 3) td.className = 'res-' + f.res.toLowerCase().replace(' ', '-'); tr.append(td); });
    t.append(tr);
  }
  d.append(t);
  return d;
}

export function seccionBarra(doc, { titulo, suben, bajan, iguales, sinDato = 0, periodo = '', nota = '', filas = null, abierta = false }) {
  const sec = doc.createElement('div'); sec.className = 'barra-movil-sec';
  const t = doc.createElement('div'); t.className = 'barra-movil-titulo'; t.textContent = titulo;
  const g = doc.createElement('div'); g.className = 'barra-movil-graf';
  const total = Math.max(1, suben + bajan);
  const cifras = cifrasConteos(suben, bajan, iguales);
  cifras.forEach(({ valor, fondo }) => { const s = doc.createElement('span'); s.style.background = fondo; s.style.width = (valor / total * 100) + '%'; g.append(s); });
  const nums = doc.createElement('div'); nums.className = 'barra-movil-nums';
  cifras.forEach(({ valor, color, nombre }, i) => {
    if (i) nums.append(doc.createTextNode(' · '));
    const c = doc.createElement('span'); c.textContent = valor; c.style.color = color; c.setAttribute('aria-label', `${nombre}: ${valor}`); nums.append(c);
  });
  const per = doc.createElement('div'); per.className = 'barra-movil-periodo'; per.textContent = periodo;
  sec.append(t, g, nums, per);
  const txt = [nota, sinDato ? `sin dato: ${sinDato}` : ''].filter(Boolean).join(' · ');
  if (txt) { const n = doc.createElement('div'); n.className = 'barra-movil-nota'; n.textContent = txt; sec.append(n); }
  if (filas) sec.append(tablaBarra(doc, filas, abierta));
  return sec;
}
