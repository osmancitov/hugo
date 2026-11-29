// Proyección experimental por VIP de la jornada D (pedido del usuario, 29-nov-2026): variación de cierre, mínimo y máximo
// de la vela diaria UTC de D, en % contra la apertura de esa misma vela (la misma medida de la gráfica de variación).
// Usa SOLO velas diarias con inicio anterior a D (nunca la vela de D ni datos parciales). No es un pronóstico demostrado.
// Método fijado el 29-nov-2026 con datos hasta el 13-nov (la evaluación fue después, y no se reajustó con el 29-nov):
//   jornada CON sesión: oscilación (media + 0,5 × (ajuste coseno/seno de periodo fijo, 5 sesiones, evaluado en hoy − media))
//     sobre las últimas 14 sesiones para cierre, máximo y mínimo (las sesiones, sin los días sin sesión). 14 por continuidad
//     (ya se usaba en dos de tres cifras), no porque se haya demostrado mejor que 30; la versión 1 usaba 30 para el máximo;
//   jornada SIN sesión: media de los últimos 14 días sin sesión (no hubo retroprueba de oscilación para esta clase).
// Referencia siempre incluida: media simple de la misma ventana. Coherencia declarada: la vela contiene su apertura, así que
// máximo >= 0, mínimo <= 0, máximo >= cierre >= mínimo; el ajuste se aplica a lo proyectado y queda anotado.
import fs from 'node:fs';
import path from 'node:path';
import { haySesion } from './bolsa-nyse.mjs';
import { aparicionesActivo, validarNucleo, nombreNucleo, dirNucleo, DIA } from './nucleo.mjs';

export const VERSION = 2; // 1: ventanas 14/30/14 (jornada 27-nov, retrospectiva, archivo conservado tal como se emitió); 2: una sola ventana de 14 sesiones
export const METODO = {
  sesion: { serie: 'sesiones', ventanas: { cierre: 14, maximo: 14, minimo: 14 }, periodo_sesiones: 5, factor: 0.5 },
  sin_sesion: { serie: 'dias sin sesion', ventana: 14, estimador: 'media' },
  piso: '2026-09-01', // sin velas guardadas antes; igual que en la retroprueba
};
// Error medio absoluto (puntos porcentuales) medido por retroprueba en jornadas con sesión del 14 al 27-nov (n=86, 9 jornadas),
// con periodo 5 y factor 0,5 elegidos antes del 14-nov y la ventana de 14 sesiones para las tres cifras (evaluada aparte el 29-nov). Se muestra junto a la proyección. No hay medida para días sin sesión.
export const PRECISION = {
  n: 86, jornadas: 9, desde: '2026-11-14', hasta: '2026-11-27',
  cierre: { oscilacion: 4.876, media: 4.738, cero: 4.702 },
  maximo: { oscilacion: 3.071, media: 3.043, cero: 4.751 },
  minimo: { oscilacion: 2.951, media: 2.849, cero: 4.574 },
};
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;

// Cálculo 3x3 por eliminación; null si es singular.
function resolver(A, b) {
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < 3; i++) {
    let p = i;
    for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    if (Math.abs(M[p][i]) < 1e-12) return null;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < 3; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c]; }
  }
  return [0, 1, 2].map((i) => M[i][3] / M[i][i]);
}
// y[k] en t = k - n (k = 0..n-1); valor del ajuste en t = 0.
export function oscilacion(y, periodo, factor) {
  const n = y.length, X = y.map((_, k) => { const t = k - n, a = 2 * Math.PI * t / periodo; return [1, Math.cos(a), Math.sin(a)]; });
  const A = [0, 1, 2].map((i) => [0, 1, 2].map((j) => X.reduce((s, x) => s + x[i] * x[j], 0)));
  const b = [0, 1, 2].map((i) => X.reduce((s, x, k) => s + x[i] * y[k], 0));
  const s = resolver(A, b);
  if (!s) return null;
  const m = media(y);
  return m + factor * (s[0] + s[1] - m);
}

// velas: Map(inicioDiaMs -> [apertura, cierre, máximo, mínimo]). D en ms (00:00 UTC). Devuelve null si faltan datos.
export function proyectarActivo(velas, D) {
  const sesionD = haySesion(iso(D));
  if (sesionD === null) return null; // sin calendario no se afirma la clase del día
  const n = (sesionD ? Math.max(...Object.values(METODO.sesion.ventanas)) : METODO.sin_sesion.ventana);
  const hist = [];
  for (let i = 1; i <= 160 && hist.length < n; i++) {
    const t = D - i * DIA, f = iso(t);
    if (f < METODO.piso) break;
    const s = haySesion(f);
    if (s === null) return null;
    const v = velas.get(t);
    if (!v) continue; // sin vela ese día: se salta, como en la retroprueba
    if (s !== sesionD) continue;
    const [o, c, h, l] = v;
    hist.push({ c: (c / o - 1) * 100, h: (h / o - 1) * 100, l: (l / o - 1) * 100 });
  }
  hist.reverse(); // cronológico
  const serie = (k, w) => hist.slice(-w).map((x) => x[k]);
  const campos = [['c', 'cierre'], ['h', 'maximo'], ['l', 'minimo']];
  const ref = {}, bruto = {};
  for (const [k, nombre] of campos) {
    const w = sesionD ? METODO.sesion.ventanas[nombre] : METODO.sin_sesion.ventana;
    if (hist.length < w) return null;
    const y = serie(k, w);
    ref[nombre] = media(y);
    if (sesionD) { const p = oscilacion(y, METODO.sesion.periodo_sesiones, METODO.sesion.factor); if (p === null) return null; bruto[nombre] = p; } else bruto[nombre] = ref[nombre];
  }
  const cierre = bruto.cierre, maximo = Math.max(bruto.maximo, 0, cierre), minimo = Math.min(bruto.minimo, 0, cierre);
  const r = (x) => Math.round(x * 1e4) / 1e4;
  return {
    cierre: r(cierre), maximo: r(maximo), minimo: r(minimo),
    posicion: maximo > minimo ? r((cierre - minimo) / (maximo - minimo)) : null, // 0 = en el mínimo, 1 = en el máximo
    ajustado: maximo !== bruto.maximo || minimo !== bruto.minimo,
    ref: { cierre: r(ref.cierre), maximo: r(ref.maximo), minimo: r(ref.minimo) },
  };
}

// Velas de un activo hasta el día anterior a D (inclusive).
export function leerVelasHasta(raiz, mercado, codigo, D) {
  const out = new Map();
  const meses = new Set();
  for (let t = D - 170 * DIA; t < D; t += 20 * DIA) meses.add(iso(t).slice(2, 4) + iso(t).slice(5, 7));
  meses.add(iso(D - DIA).slice(2, 4) + iso(D - DIA).slice(5, 7));
  for (const mes of meses) {
    const p = path.join(raiz, 'velas-24h', mercado, codigo, `${mes}_${codigo}`);
    if (!fs.existsSync(p)) continue;
    for (const v of JSON.parse(fs.readFileSync(p, 'utf8'))) {
      if (v[0] >= D) continue; // nada de la vela de D ni posteriores
      const o = Number(v[1]), c = Number(v[4]), h = Number(v[2]), l = Number(v[3]);
      if (o > 0 && c > 0 && h > 0 && l > 0) out.set(v[0], [o, c, h, l]);
    }
  }
  return out;
}

export const dirProyecciones = (raiz, mercado) => path.join(raiz, 'proyecciones', mercado);

// Calcula la proyección de la jornada `dia` (ISO). Lista VIP = núcleo guardado con cierre D-1. `prospectiva` solo si se emite
// antes de que exista alguna vela de D (si no, se anota `emitida_tras_inicio_de_vela`).
export function calcularProyeccion({ raiz, mercado, dia, ahora = Date.now(), retrospectiva = false }) {
  const D = Date.parse(`${dia}T00:00:00Z`);
  const f = path.join(dirNucleo(raiz, mercado), nombreNucleo(D - DIA));
  if (!fs.existsSync(f)) throw Error(`Falta el núcleo de ${mercado} con cierre ${iso(D - DIA)}; no proyecto ${dia}.`);
  const nuc = validarNucleo(JSON.parse(fs.readFileSync(f, 'utf8')), mercado);
  if (nuc.cierre !== iso(D - DIA)) throw Error(`El núcleo ${nombreNucleo(D - DIA)} trae cierre ${nuc.cierre}, no ${iso(D - DIA)}; no proyecto ${dia}.`);
  const activos = {}, sin = [];
  for (const c of nuc.nucleo) {
    const velas = leerVelasHasta(raiz, mercado, c, D);
    const p = velas.has(D - DIA) ? proyectarActivo(velas, D) : null; // sin la vela de D-1 los datos están atrasados: no se proyecta
    if (p) activos[c] = p; else sin.push(c);
  }
  if (!Object.keys(activos).length) throw Error(`Sin ningún VIP proyectable para ${dia} (núcleo de ${nuc.nucleo.length}, velas atrasadas o lista vacía); no escribo.`);
  const sesion = haySesion(dia);
  return {
    version: VERSION, mercado, dia, experimental: true,
    clase: sesion ? 'con sesion' : 'sin sesion',
    origen: retrospectiva ? 'retrospectiva' : 'diaria',
    emitida_utc: new Date(ahora).toISOString(),
    emitida_utc4: new Date(ahora - 4 * 3600000).toISOString().replace('Z', '-04:00'),
    emitida_tras_inicio_de_vela: ahora >= D,
    corte_datos: `velas diarias con inicio anterior a ${dia}T00:00:00Z (ultima: ${iso(D - DIA)})`,
    lista: { nucleo_cierre: nuc.cierre, n: nuc.nucleo.length },
    metodo: sesion ? METODO.sesion : METODO.sin_sesion,
    precision: sesion ? PRECISION : null,
    medida: '% contra la apertura de la vela diaria UTC de ese dia',
    sin_proyeccion: sin,
    activos,
  };
}

// Escribe `<dia>` sin sobrescribir nunca. Devuelve {escrito, proyeccion}.
export function escribirProyeccion(opts) {
  const dir = dirProyecciones(opts.raiz, opts.mercado), f = path.join(dir, opts.dia);
  if (fs.existsSync(f)) return { escrito: false, proyeccion: JSON.parse(fs.readFileSync(f, 'utf8')) };
  const p = calcularProyeccion(opts);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(p) + '\n', { flag: 'wx', mode: 0o644 });
  return { escrito: true, proyeccion: p };
}
