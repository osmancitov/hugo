// lista de constancia (pestaña Constancia, 30-nov-2026). Calculado con las mismas campañas que el núcleo (nucleo-regla.mjs: duraciones, total y 75 %),
// pero el criterio de cada campaña es la cercanía de la constancia a 1 (cercaDeUno), por arriba o por abajo: se buscan los constantes y callados,
// no los extremos. Archivo propio, registros/constancia/<mercado>/<cierre>_constancia y actual_constancia, con la misma forma que el núcleo
// (nucleo, activos[{codigo, apariciones}], regla) para que el visor lea ambos con el mismo código. No toca registros/nucleo ni nada emitido.
// Constancia = días al alza / días a la baja de la ventana que termina en el cierre; sin días a la baja no hay constancia finita y no cuenta.
// Un cierre ya guardado no se reescribe.
import fs from 'node:fs';
import path from 'node:path';
import { vigentes } from './vigencia.mjs';
import { PORCENTAJE, CONSTANCIA_DELTA, cercaDeUno, reglaDe } from './nucleo-regla.mjs';
import { retornos, nombreNucleo, DIA, MAX_ATRASO_DIAS } from './nucleo.mjs';

export const nombreConstancia = (cierreMs) => nombreNucleo(cierreMs).replace(/_nucleo$/, '_constancia');
export const dirConstancia = (raiz, mercado) => path.join(raiz, 'constancia', mercado);

// rets: Map(inicioDiaMs -> variación %). Cuenta en cuántas campañas evaluables la constancia queda cerca de 1, y su desvío medio |C - 1|.
export function aparicionesConstancia(rets, cierre, regla = reglaDe(cierre), delta = CONSTANCIA_DELTA) {
  const { DESDE, HASTA } = regla;
  let dp = 0, dn = 0, apariciones = 0, evaluables = 0, suma = 0, medidas = 0;
  for (let n = 1; n <= HASTA; n++) {
    const t = cierre - (n - 1) * DIA;
    if (!rets.has(t)) break;
    const x = rets.get(t);
    if (x > 0) dp++; else if (x < 0) dn++;
    if (n < DESDE) continue;
    evaluables++;
    if (!dn) continue; // sin bajas: constancia sin límite finito
    const c = dp / dn;
    suma += Math.abs(c - 1); medidas++;
    if (cercaDeUno(c, delta)) apariciones++;
  }
  return { apariciones, evaluables, desvio: medidas ? +(suma / medidas).toFixed(4) : null };
}

export function calcularConstancia({ raiz, mercado, cierre, generado = new Date().toISOString(), regla = reglaDe(cierre), delta = CONSTANCIA_DELTA }) {
  const vig = vigentes(path.join(raiz, 'velas-24h'), mercado);
  const cat = JSON.parse(fs.readFileSync(path.join(raiz, 'catalogo', mercado), 'utf8'));
  const activos = [];
  for (const a of cat.activos) {
    if (!vig.has(a.codigo)) continue;
    const r = aparicionesConstancia(retornos(raiz, mercado, a), cierre, regla, delta);
    if (r.apariciones) activos.push({ codigo: a.codigo, ...r });
  }
  const dv = (a) => (a.desvio == null ? Infinity : a.desvio);
  activos.sort((x, y) => y.apariciones - x.apariciones || dv(x) - dv(y) || (x.codigo < y.codigo ? -1 : x.codigo > y.codigo ? 1 : 0));
  const nucleo = activos.filter((a) => a.apariciones >= regla.MINIMO).map((a) => a.codigo);
  return {
    version: 1, mercado, cierre: new Date(cierre).toISOString().slice(0, 10), generado,
    regla: { duraciones: [regla.DESDE, regla.HASTA], total: regla.TOTAL, umbral_pct: PORCENTAJE, minimo: regla.MINIMO, denominador: `fijo (${regla.TOTAL})`, suavizado: 'ninguno', constancia: `|días al alza / días a la baja - 1| <= ${delta}`, delta },
    nucleo, activos,
  };
}

export function validarConstancia(j, mercado) {
  if (!j || j.version !== 1 || j.mercado !== mercado || !/^\d{4}-\d\d-\d\d$/.test(j.cierre || '') || !Array.isArray(j.nucleo) || !Array.isArray(j.activos)) throw Error(`lista de constancia de ${mercado} ilegible o de otro mercado.`);
  const rg = reglaDe(j.cierre);
  if (j.regla?.minimo !== rg.MINIMO || j.regla?.total !== rg.TOTAL || (j.regla?.duraciones && (j.regla.duraciones[0] !== rg.DESDE || j.regla.duraciones[1] !== rg.HASTA))) throw Error(`lista de constancia de ${mercado} con regla distinta de la que rige para su cierre ${j.cierre}.`);
  const ap = new Map(j.activos.map((a) => [a.codigo, a.apariciones]));
  for (const c of j.nucleo) if (!(ap.get(c) >= rg.MINIMO)) throw Error(`lista de constancia de ${mercado}: ${c} no alcanza ${rg.MINIMO} apariciones.`);
  return j;
}

export function escribirConstancia({ raiz, mercado, cierre, generado }) {
  const dir = dirConstancia(raiz, mercado), f = path.join(dir, nombreConstancia(cierre));
  fs.mkdirSync(dir, { recursive: true });
  let j;
  if (fs.existsSync(f)) j = validarConstancia(JSON.parse(fs.readFileSync(f, 'utf8')), mercado);
  else { j = validarConstancia(calcularConstancia({ raiz, mercado, cierre, generado }), mercado); fs.writeFileSync(f, JSON.stringify(j) + '\n'); }
  const act = path.join(dir, 'actual_constancia');
  let previo = null;
  try { previo = JSON.parse(fs.readFileSync(act, 'utf8')); } catch { /* sin actual */ }
  if (!previo || previo.cierre <= j.cierre) fs.writeFileSync(act, JSON.stringify(j) + '\n');
  return j;
}

export function leerConstancia(raiz, mercado, { ahora = Date.now(), maxAtraso = MAX_ATRASO_DIAS } = {}) {
  const f = path.join(dirConstancia(raiz, mercado), 'actual_constancia');
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { throw Error(`No hay lista de constancia de ${mercado} (${e.code === 'ENOENT' ? 'ausente' : 'ilegible'}).`); }
  validarConstancia(j, mercado);
  const esperado = Math.floor(ahora / DIA) * DIA - DIA;
  const atraso = Math.round((esperado - Date.parse(j.cierre)) / DIA);
  if (atraso > maxAtraso - 1) throw Error(`El lista de constancia de ${mercado} es del cierre ${j.cierre}, atrasado ${atraso} día(s); no lo uso en silencio.`);
  if (!j.nucleo.length) throw Error(`El lista de constancia de ${mercado} del cierre ${j.cierre} está vacío.`);
  return j;
}
