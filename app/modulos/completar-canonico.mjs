// Registro horario canónico del día cerrado (relanzamiento aprobado el 25-nov-2026, audios 21:03, 21:08, 21:11 y 21:15).
// Desde el 27-nov-2026 el universo es el núcleo (46 campañas, de 15 a 60 días); antes era la unión de las campañas 30, 60 y 90. Al cierre se reconstruye DESDE CERO el
// día cerrado de esos activos con velas de 1 h de Binance: 97 puntos (cada 15 min, de 00:00 a 24:00 UTC; 25 si ritmo = 60) (el 24:00 es propio de esta versión
// y no toca el 00:00 del día en curso). Precio = primer precio negociado de H:00:00 UTC; apertura de 24 h = vela de 24 h antes.
// Sin vela no hay dato (no se rellena). Escribe solo registros/intradia/<mercado>/canonico/<día>.json: nunca los archivos vivos.
import fs from 'node:fs';
import path from 'node:path';
import { leerBarra, formatearBarra } from './barra-movil.mjs';
import { universoListas } from './listas.mjs';
import { diaUTC } from './intradia-datos.mjs';
import { leerCanonico } from './canonico-lectura.mjs';
import { RITMO_MIN } from './ritmo-lectura.mjs';

export const H = 3600000, D = 24 * H;
export const MARGEN_TOMA_MS = 20 * 60000;
export const simbolo = (mercado, c) => `${c}${mercado === 'cripto' ? 'USDT' : 'BUSDT'}`;
const iso = (ms) => new Date(ms).toISOString();
const baseMercado = (mercado) => `intradia/${mercado}`;

// `raiz` es la carpeta registros/. Universo de lectura = unión de las seis listas (46 campañas, de 15 a 60 días; listas.mjs, decisión del
// dueño del 30-nov-2026; antes solo el núcleo), por mercado. Si el núcleo falta, no sirve o está atrasado, LANZA: no hay vuelta a la unión 30/60/90.
export function activosAdmitidos(raiz, ahora = Date.now()) {
  return { stock: universoListas(raiz, 'stock', { ahora }), cripto: universoListas(raiz, 'cripto', { ahora }) };
}

async function velasK(mercado, c, desde, hasta, fetchImpl, host, ritmo) {
  const r = await fetchImpl(`${host}/api/v3/klines?symbol=${encodeURIComponent(simbolo(mercado, c))}&interval=${ritmo === 15 ? '15m' : '1h'}&startTime=${desde}&endTime=${hasta}&limit=1000`, { headers: { 'User-Agent': 'hugo' }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw Error(`Binance ${c}: ${r.status}`);
  const d = await r.json();
  if (!Array.isArray(d)) throw Error(`Binance ${c}: respuesta sin lista de velas.`);
  return new Map(d.map((k) => [k[0], String(k[1])]));
}

// Cierre de la vela diaria del día anterior (misma fuente que las lecturas vivas), o null.
export function cierreDiaAnterior(raiz, mercado, c, dia) {
  const ref = Date.parse(dia) - D;
  const aamm = iso(ref).slice(2, 7).replace('-', '');
  try {
    const a = JSON.parse(fs.readFileSync(path.join(raiz, 'velas-24h', mercado, c, `${aamm}_${c}`), 'utf8'));
    const f = a.find((r) => r[0] === ref);
    return f ? String(f[4]) : null;
  } catch { return null; }
}

// Lectura nueva de una hora que falta, con todos los activos dados.
export function crearTexto(mercado, dia, hora, activos, base, nota) {
  const act = activos.map((n) => ({ codigo: n.codigo, ultimoTexto: n.ultimo, aperturaTexto: n.apertura, cierre: hora, diaCierreTexto: n.diaCierre ?? undefined }));
  let suben = 0, bajan = 0, ds = 0, db = 0, di = 0, sd = 0;
  for (const a of act) {
    if (Number(a.ultimoTexto) >= Number(a.aperturaTexto)) suben++; else bajan++;
    const r = base?.get(a.codigo);
    if (!(r > 0)) { if (base) sd++; else ds++; continue; }
    const p = Number(a.ultimoTexto); if (p >= r) { ds++; if (p === r) di++; } else db++;
  }
  const barra = { inicio: hora - D, cierreMin: hora, fin: hora, dispersionMs: null, consultados: act.length, conDato: act.length, sinDato: 0, suben, bajan, activos: act,
    dia: { ref: diaUTC(Date.parse(dia) - D), base: base ? base.generada : hora, suben: ds, bajan: db, iguales: base ? di : act.length, sinDato: sd } };
  const texto = formatearBarra(barra, hora).replace(/^# Barra movil.*\n# Foto real.*\n/, `# Origen tecnico: ${nota}\n`);
  leerBarra(texto);
  return texto;
}


const leerOpc = (r) => { try { return fs.readFileSync(r, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
export const rutaCanonico = (raiz, mercado, dia) => path.join(raiz, baseMercado(mercado), 'canonico', `${dia}.json`);

export { leerCanonico };

// Construye el día cerrado de `codigos` desde cero. No lee ni modifica los archivos vivos. Idempotente:
// si el canónico ya existe y es válido no lo reescribe (devuelve estado "existe").
export async function construirCanonico({ raiz, mercado, dia, codigos, ahora = Date.now(), fetchImpl = fetch, host = 'https://data-api.binance.vision', escribir = true, rehacer = false, ritmo = RITMO_MIN }) {
  const t0 = Date.parse(dia), fin = t0 + D, paso = ritmo * 60000, n = D / paso;
  if (!(fin + MARGEN_TOMA_MS <= ahora)) throw Error(`El día ${dia} aún no está cerrado.`);
  const ruta = rutaCanonico(raiz, mercado, dia);
  const previo = leerOpc(ruta);
  if (previo !== null && !rehacer) { leerCanonico(previo, dia); return { dia, mercado, estado: 'existe', activos: 0, sinVela: [] }; }
  if (!codigos.length) throw Error('No hay activos: no construyo un canónico vacío.');
  const velas = new Map();
  for (const c of codigos) velas.set(c, await velasK(mercado, c, t0 - D, fin, fetchImpl, host, ritmo));
  const nota = `registro canonico del dia cerrado, reconstruido desde cero con Binance klines ${ritmo === 15 ? '15m' : '1h'} (primer precio negociado del inicio de cada vela UTC; apertura de 24 h = vela de 24 h antes), el ${iso(ahora).slice(0, 19)}Z.`;
  const lecturas = [];
  const sinVela = [];
  let base = null;
  for (let k = 0; k <= n; k++) {
    const t = t0 + k * paso;
    const dd = k === n ? iso(fin).slice(0, 10) : dia; // el punto 24:00 tiene la forma de la primera lectura del día siguiente
    const act = [];
    for (const c of codigos) {
      const m = velas.get(c), u = m.get(t), ap = m.get(t - D);
      if (u === undefined || ap === undefined) { sinVela.push(`${c}@${iso(t).slice(11, 16)}`); continue; }
      act.push({ codigo: c, ultimo: u, apertura: ap, diaCierre: cierreDiaAnterior(raiz, mercado, c, dd) });
    }
    if (!act.length) continue;
    const texto = crearTexto(mercado, dd, t, act, k === n ? null : base, nota);
    lecturas.push({ generada: iso(t), texto });
    if (k === 0) { const b = leerBarra(texto); base = new Map([...b.activos].map(([c, a]) => [c, a.ultimo])); base.generada = b.generada; }
  }
  const salida = JSON.stringify({ version: 1, dia, canonico: true, mercado, ritmo_min: ritmo, ...(lecturas.length === n + 1 ? {} : { incompleto: true }), lecturas }) + '\n';
  leerCanonico(salida, dia);
  for (const l of lecturas) leerBarra(l.texto);
  if (escribir) { fs.mkdirSync(path.dirname(ruta), { recursive: true }); fs.writeFileSync(ruta, salida); }
  return { dia, mercado, estado: previo === null ? 'creado' : 'rehecho', activos: codigos.length, puntos: lecturas.length, sinVela };
}
