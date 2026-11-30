// Proyecciones experimentales 2 y 3 de los VIP (pedido del usuario, 30-nov-2026), junto a la 1 (proyeccion-vip.mjs, que no cambia).
// Misma medida (% contra la apertura de la vela diaria UTC de D) y mismo ajuste (oscilación + media, periodo 5, factor 0,5, ventana 14)
// que la 1; lo único que cambia es la serie, para que la comparación entre las tres mida solo eso:
//   proyección 2 («continua»): cada VIP con SU serie de los últimos 14 días corridos, con y sin sesión juntos (sin distinguir la clase del día);
//   proyección 3 («promedio»): la serie es el promedio de todos los VIP elegidos (la lista del núcleo con cierre D-1) en cada día corrido;
//     una sola proyección para el conjunto, y también para Empresas y Fondos por separado (como en el Monitor).
// Usa SOLO velas con inicio anterior a D. Cada día se guarda una vez y nunca se sobrescribe; se compara después con lo real.
import fs from 'node:fs';
import path from 'node:path';
import { oscilacion, leerVelasHasta } from './proyeccion-vip.mjs';
import { validarNucleo, nombreNucleo, dirNucleo, DIA } from './nucleo.mjs';

export const VERSION = 1;
export const METODO = { serie: 'dias corridos (con y sin sesion)', ventana: 14, periodo_dias: 5, factor: 0.5, piso: '2026-09-01' };
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const media = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

// Últimos `n` días corridos anteriores a D en que todos los activos de `velasLista` tienen vela, en orden cronológico: [{c,h,l}] (media entre activos).
export function serieCorrida(velasLista, D, n = METODO.ventana) {
  const hist = [];
  for (let i = 1; i <= 160 && hist.length < n; i++) {
    const t = D - i * DIA;
    if (iso(t) < METODO.piso) break;
    const vs = velasLista.map((m) => m.get(t));
    if (vs.some((v) => !v)) continue; // sin vela de alguno ese día: se salta (igual que en la proyección 1)
    hist.push({
      c: media(vs.map(([o, c]) => (c / o - 1) * 100)),
      h: media(vs.map(([o, , h]) => (h / o - 1) * 100)),
      l: media(vs.map(([o, , , l]) => (l / o - 1) * 100)),
    });
  }
  return hist.reverse();
}

// Proyecta una serie [{c,h,l}]; null si faltan datos. Misma coherencia que la 1: máx >= 0 y >= cierre, mín <= 0 y <= cierre.
export function proyectarSerie(hist) {
  const w = METODO.ventana;
  if (hist.length < w) return null;
  const bruto = {}, ref = {};
  for (const [k, nombre] of [['c', 'cierre'], ['h', 'maximo'], ['l', 'minimo']]) {
    const y = hist.slice(-w).map((x) => x[k]);
    ref[nombre] = media(y);
    const p = oscilacion(y, METODO.periodo_dias, METODO.factor);
    if (p === null) return null;
    bruto[nombre] = p;
  }
  const cierre = bruto.cierre, maximo = Math.max(bruto.maximo, 0, cierre), minimo = Math.min(bruto.minimo, 0, cierre);
  return {
    cierre: r4(cierre), maximo: r4(maximo), minimo: r4(minimo),
    direccion: cierre > 0 ? 'sube' : cierre < 0 ? 'baja' : 'igual',
    franja: r4(maximo - minimo),
    ajustado: maximo !== bruto.maximo || minimo !== bruto.minimo,
    ref: { cierre: r4(ref.cierre), maximo: r4(ref.maximo), minimo: r4(ref.minimo) },
  };
}

// Núcleo de las dos proyecciones. velas: Map(código -> velas hasta D-1). tipos: Map(código -> tipo del catálogo).
export function proyectarContinuas(velas, D, tipos) {
  const lista = [...velas.keys()];
  const continua = {};
  const sin = [];
  for (const c of lista) { const p = velas.get(c).has(D - DIA) ? proyectarSerie(serieCorrida([velas.get(c)], D)) : null; if (p) continua[c] = p; else sin.push(c); }
  const conjuntos = {
    todos: lista,
    empresas: lista.filter((c) => tipos.get(c) === 'empresa'),
    fondos: lista.filter((c) => tipos.get(c) !== 'empresa'),
  };
  const promedio = {};
  for (const [nombre, miembros] of Object.entries(conjuntos)) {
    const ok = miembros.filter((c) => velas.get(c).has(D - DIA));
    const p = ok.length && ok.length === miembros.length ? proyectarSerie(serieCorrida(ok.map((c) => velas.get(c)), D)) : null;
    if (p) promedio[nombre] = { ...p, n: ok.length, miembros: ok };
  }
  return { continua, promedio, sin_proyeccion: sin };
}

export const dirContinua = (raiz) => path.join(raiz, 'proyecciones', 'stock-continua');
export function leerTipos(raiz) {
  const f = path.join(raiz, 'catalogo', 'stock');
  return new Map(JSON.parse(fs.readFileSync(f, 'utf8')).activos.map((a) => [a.codigo, a.tipo]));
}

// Calcula las proyecciones 2 y 3 de la jornada `dia`. `lista` solo se da en la retroprueba; si no, es el núcleo guardado con cierre D-1.
export function calcularContinuas({ raiz, dia, ahora = Date.now(), origen = 'diaria', lista = null }) {
  const D = Date.parse(`${dia}T00:00:00Z`);
  let codigos = lista, cierreLista = iso(D - DIA);
  if (!codigos) {
    const f = path.join(dirNucleo(raiz, 'stock'), nombreNucleo(D - DIA));
    if (!fs.existsSync(f)) throw Error(`Falta el núcleo de stock con cierre ${iso(D - DIA)}; no proyecto ${dia}.`);
    const nuc = validarNucleo(JSON.parse(fs.readFileSync(f, 'utf8')), 'stock');
    if (nuc.cierre !== iso(D - DIA)) throw Error(`El núcleo trae cierre ${nuc.cierre}, no ${iso(D - DIA)}; no proyecto ${dia}.`);
    codigos = nuc.nucleo;
  }
  const velas = new Map(codigos.map((c) => [c, leerVelasHasta(raiz, 'stock', c, D)]));
  const { continua, promedio, sin_proyeccion } = proyectarContinuas(velas, D, leerTipos(raiz));
  if (!Object.keys(continua).length) throw Error(`Sin ningún VIP proyectable (continua) para ${dia}; no escribo.`);
  return {
    version: VERSION, mercado: 'stock', dia, experimental: true, origen,
    emitida_utc: new Date(ahora).toISOString(),
    emitida_utc4: new Date(ahora - 4 * 3600000).toISOString().replace('Z', '-04:00'),
    emitida_tras_inicio_de_vela: ahora >= D,
    corte_datos: `velas diarias con inicio anterior a ${dia}T00:00:00Z (ultima: ${iso(D - DIA)})`,
    lista: { nucleo_cierre: cierreLista, n: codigos.length },
    metodo: METODO,
    medida: '% contra la apertura de la vela diaria UTC de ese dia',
    sin_proyeccion, continua, promedio,
  };
}

// Escribe `<dia>` sin sobrescribir nunca. Devuelve {escrito, proyeccion}.
export function escribirContinuas(opts) {
  const dir = dirContinua(opts.raiz), f = path.join(dir, opts.dia);
  if (fs.existsSync(f)) return { escrito: false, proyeccion: JSON.parse(fs.readFileSync(f, 'utf8')) };
  const p = calcularContinuas(opts);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(p) + '\n', { flag: 'wx', mode: 0o644 });
  return { escrito: true, proyeccion: p };
}
