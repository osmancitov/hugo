// Listas del menú Mercado (30-nov-2026). Cuatro de las seis listas (Campaña Líderes es el núcleo y Constancia Medianos
// es constancia.mjs): Campaña Medianos, Potencia Líderes, Potencia Medianos y Constancia Líderes. Mismas campañas que el núcleo (nucleo-regla.mjs: duraciones, total y 75 %);
// cambia solo el criterio de cada campaña (entraEnLista). Archivo propio: registros/listas/<clave>/<mercado>/<cierre> y actual, con la forma del núcleo. No toca registros/nucleo.
import fs from 'node:fs';
import path from 'node:path';
import { vigentes } from './vigencia.mjs';
import { PORCENTAJE, CONSTANCIA_DELTA, entraEnLista, reglaDe } from './nucleo-regla.mjs';
import { retornos, nombreNucleo, leerNucleo, DIA, MAX_ATRASO_DIAS } from './nucleo.mjs';
import { leerConstancia } from './constancia.mjs';
import { CONJUNTOS } from './conjuntos.mjs';

export const CLAVES_NUEVAS = ['campana-medianos', 'potencia-lideres', 'potencia-medianos', 'constancia-lideres'];
export const nombreLista = (cierreMs) => nombreNucleo(cierreMs).replace(/_nucleo$/, '');
export const dirLista = (raiz, clave, mercado) => path.join(raiz, 'listas', clave, mercado);

export function aparicionesLista(clave, rets, cierre, regla = reglaDe(cierre), delta = CONSTANCIA_DELTA) {
  const { DESDE, HASTA } = regla;
  let pos = 0, neg = 0, dp = 0, dn = 0, apariciones = 0, evaluables = 0;
  for (let n = 1; n <= HASTA; n++) {
    const t = cierre - (n - 1) * DIA;
    if (!rets.has(t)) break;
    const x = rets.get(t);
    if (x > 0) { pos += x; dp++; } else if (x < 0) { neg += x; dn++; }
    if (n < DESDE) continue;
    evaluables++;
    if (entraEnLista(clave, { pos, neg, dp, dn }, delta)) apariciones++;
  }
  return { apariciones, evaluables };
}

export function calcularLista({ raiz, clave, mercado, cierre, generado = new Date().toISOString(), regla = reglaDe(cierre) }) {
  const vig = vigentes(path.join(raiz, 'velas-24h'), mercado);
  const cat = JSON.parse(fs.readFileSync(path.join(raiz, 'catalogo', mercado), 'utf8'));
  const activos = [];
  for (const a of cat.activos) {
    if (!vig.has(a.codigo)) continue;
    const r = aparicionesLista(clave, retornos(raiz, mercado, a), cierre, regla);
    if (r.apariciones) activos.push({ codigo: a.codigo, ...r });
  }
  activos.sort((x, y) => y.apariciones - x.apariciones || (x.codigo < y.codigo ? -1 : x.codigo > y.codigo ? 1 : 0));
  const nucleo = activos.filter((a) => a.apariciones >= regla.MINIMO).map((a) => a.codigo);
  const [valor, modo] = clave.split('-');
  return {
    version: 1, lista: clave, mercado, cierre: new Date(cierre).toISOString().slice(0, 10), generado,
    regla: { duraciones: [regla.DESDE, regla.HASTA], total: regla.TOTAL, umbral_pct: PORCENTAJE, minimo: regla.MINIMO, denominador: `fijo (${regla.TOTAL})`, suavizado: 'ninguno', valor, criterio: modo === 'lideres' ? 'valor >= 1' : `|valor - 1| <= ${CONSTANCIA_DELTA}` },
    nucleo, activos,
  };
}

export function validarLista(j, clave, mercado) {
  if (!j || j.version !== 1 || j.lista !== clave || j.mercado !== mercado || !/^\d{4}-\d\d-\d\d$/.test(j.cierre || '') || !Array.isArray(j.nucleo) || !Array.isArray(j.activos)) throw Error(`Lista ${clave} de ${mercado} ilegible o de otra lista.`);
  const rg = reglaDe(j.cierre);
  if (j.regla?.minimo !== rg.MINIMO || j.regla?.total !== rg.TOTAL) throw Error(`Lista ${clave} de ${mercado} con regla distinta de la que rige para su cierre.`);
  const ap = new Map(j.activos.map((a) => [a.codigo, a.apariciones]));
  for (const c of j.nucleo) if (!(ap.get(c) >= rg.MINIMO)) throw Error(`Lista ${clave} de ${mercado}: ${c} no alcanza ${rg.MINIMO} apariciones.`);
  return j;
}

export function escribirLista({ raiz, clave, mercado, cierre, generado }) {
  const dir = dirLista(raiz, clave, mercado), f = path.join(dir, nombreLista(cierre));
  fs.mkdirSync(dir, { recursive: true });
  let j;
  if (fs.existsSync(f)) j = validarLista(JSON.parse(fs.readFileSync(f, 'utf8')), clave, mercado);
  else { j = validarLista(calcularLista({ raiz, clave, mercado, cierre, generado }), clave, mercado); fs.writeFileSync(f, JSON.stringify(j) + '\n'); }
  const act = path.join(dir, 'actual');
  let previo = null;
  try { previo = JSON.parse(fs.readFileSync(act, 'utf8')); } catch { /* sin actual */ }
  if (!previo || previo.cierre <= j.cierre) fs.writeFileSync(act, JSON.stringify(j) + '\n');
  return j;
}

// Lee la lista vigente de una de las cuatro claves nuevas. Lanza si falta, no sirve o está atrasada (sin atajos, como el núcleo); vacía es válido (p. ej. Potencia Medianos).
export function leerLista(raiz, clave, mercado, { ahora = Date.now(), maxAtraso = MAX_ATRASO_DIAS } = {}) {
  const f = path.join(dirLista(raiz, clave, mercado), 'actual');
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw Error(`No hay lista ${clave} de ${mercado} (${e.code === 'ENOENT' ? 'ausente' : 'ilegible'}).`); }
  validarLista(j, clave, mercado);
  const atraso = Math.round((Math.floor(ahora / DIA) * DIA - DIA - Date.parse(j.cierre)) / DIA);
  if (atraso > maxAtraso - 1) throw Error(`La lista ${clave} de ${mercado} es del cierre ${j.cierre}, atrasada ${atraso} día(s); no la uso en silencio.`);
  return j;
}

// Universo de la lectura horaria: la unión de las seis listas (Campaña, Potencia y Constancia, Líderes y Medianos) de un mercado, ordenada. Lanza si alguna falta o está atrasada.
export function universoListas(raiz, mercado, { ahora = Date.now() } = {}) {
  const u = new Set([...leerNucleo(raiz, mercado, { ahora }).nucleo, ...leerConstancia(raiz, mercado, { ahora }).nucleo]);
  for (const clave of CLAVES_NUEVAS) for (const c of leerLista(raiz, clave, mercado, { ahora }).nucleo) u.add(c);
  if (mercado === 'stock') for (const cj of Object.values(CONJUNTOS)) for (const c of cj.codigos) u.add(c); // todo activo visible en una vista de conjunto necesita su lectura (SNXX sin dato, 3-dic-2026)
  return [...u].sort();
}
