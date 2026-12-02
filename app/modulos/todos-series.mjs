import { CODIGOS_FUERA_DE_FONDOS } from './conjuntos.mjs';
// Series diarias de los 21 «Todos» (megareto del 30-nov-2026, módulo 1): 7 por grupo (empresas, fondos, cripto):
// las seis listas del menú Mercado y «todas», el catálogo entero del grupo. La variación de cada día es el
// promedio simple de las variaciones de los miembros vigentes de la lista que tienen vela ese día: la misma
// regla con la que el visor arma a «Todos» en el navegador (todos-promedio.mjs), calculada en el cierre para
// que el ranking, los horizontes y la variación no la recalculen. Un archivo por grupo y lista:
// registros/todos/<grupo>/<clave>.json. Lo corre .github/todos-diaria.mjs tras las Listas; idempotente por
// cierre: con el archivo del cierre ya escrito (y válido) no se reescribe.
import fs from 'node:fs';
import path from 'node:path';
import { leerNucleo, retornos, DIA } from './nucleo.mjs';
import { leerConstancia } from './constancia.mjs';
import { leerLista } from './listas.mjs';
import { CLAVES_TODOS_MAESTRO } from './nucleo-regla.mjs';

export const GRUPOS_TODOS = ['empresas', 'fondos', 'cripto'];
export const CLAVES_TODOS = CLAVES_TODOS_MAESTRO; // una sola fuente (nucleo-regla.mjs): las seis listas y «todas»
export const DIAS_SERIE_TODOS = 120; // cubre con margen las ventanas del visor (30, 60 y 90 días); el piso del registro es 2026-08
export const dirTodos = (raiz, grupo) => path.join(raiz, 'todos', grupo);
const mercadoDeGrupo = (grupo) => (grupo === 'cripto' ? 'cripto' : 'stock');
// El mismo reparto del visor (grupoMercadoDe): «empresa» es empresas; cualquier otro tipo de stock es fondos,
// salvo el activo de un conjunto que no vive dentro de Fondos (UVXY es de Fear).
const esDeGrupo = (a, grupo) => (grupo === 'empresas' ? a.tipo === 'empresa' : grupo === 'fondos' ? a.tipo !== 'empresa' && !CODIGOS_FUERA_DE_FONDOS.has(a.codigo) : true);

export function catalogoGrupo(raiz, grupo) {
  const j = JSON.parse(fs.readFileSync(path.join(raiz, 'catalogo', mercadoDeGrupo(grupo)), 'utf8'));
  return j.activos.filter((a) => a && esDeGrupo(a, grupo));
}

// Miembros vigentes del «Todos» de un grupo y una lista: la lista del mercado filtrada al grupo; en «todas», el catálogo del grupo.
export function miembrosTodos({ raiz, grupo, clave, ahora = Date.now() }) {
  const mercado = mercadoDeGrupo(grupo);
  const cat = catalogoGrupo(raiz, grupo);
  if (clave === 'todas') return cat;
  const lista = clave === 'campana-lideres' ? leerNucleo(raiz, mercado, { ahora })
    : clave === 'constancia-medianos' ? leerConstancia(raiz, mercado, { ahora })
      : leerLista(raiz, clave, mercado, { ahora });
  const enLista = new Set(lista.nucleo);
  return cat.filter((a) => enLista.has(a.codigo));
}

// Serie diaria del «Todos»: los últimos `dias` días hasta el cierre (inclusive) y, por día, el promedio de las
// variaciones de los miembros con vela ese día (null si ninguno); conteo = cuántos entraron en cada promedio.
// `cache` (opcional) guarda los retornos por activo para no releerlos entre listas del mismo mercado.
export function serieTodos({ raiz, grupo, clave, cierre, dias = DIAS_SERIE_TODOS, ahora, cache = new Map() }) {
  const mercado = mercadoDeGrupo(grupo);
  const miembros = miembrosTodos({ raiz, grupo, clave, ahora });
  const fechasMs = [];
  for (let i = dias - 1; i >= 0; i--) fechasMs.push(cierre - i * DIA);
  const valores = new Array(dias).fill(null), conteo = new Array(dias).fill(0);
  for (const a of miembros) {
    const k = mercado + ':' + a.codigo;
    let rets = cache.get(k);
    if (!rets) { rets = retornos(raiz, mercado, a); cache.set(k, rets); }
    for (let i = 0; i < dias; i++) {
      const v = rets.get(fechasMs[i]);
      if (v === undefined || !Number.isFinite(v)) continue;
      valores[i] = (valores[i] ?? 0) + v;
      conteo[i]++;
    }
  }
  for (let i = 0; i < dias; i++) if (conteo[i]) valores[i] /= conteo[i];
  return { fechas: fechasMs.map((t) => new Date(t).toISOString().slice(0, 10)), valores, conteo, miembros: miembros.length };
}

export function archivoTodos({ raiz, grupo, clave, cierre, generado = new Date().toISOString(), dias = DIAS_SERIE_TODOS, ahora, cache }) {
  const s = serieTodos({ raiz, grupo, clave, cierre, dias, ahora, cache });
  return {
    version: 1, todos: clave, grupo, mercado: mercadoDeGrupo(grupo),
    cierre: new Date(cierre).toISOString().slice(0, 10), generado, dias,
    miembros: s.miembros, fechas: s.fechas, valores: s.valores, conteo: s.conteo,
  };
}

export function validarTodos(j, grupo, clave) {
  if (!j || j.version !== 1 || j.grupo !== grupo || j.todos !== clave || j.mercado !== mercadoDeGrupo(grupo) || !/^\d{4}-\d\d-\d\d$/.test(j.cierre || '')) throw Error(`Serie de Todos ${clave} de ${grupo} ilegible o de otra lista.`);
  if (!Array.isArray(j.fechas) || !Array.isArray(j.valores) || !Array.isArray(j.conteo) || !j.fechas.length || j.fechas.length !== j.valores.length || j.fechas.length !== j.conteo.length) throw Error(`Serie de Todos ${clave} de ${grupo} con fechas, valores y conteo disparejos.`);
  if (j.valores.some((v) => v !== null && !Number.isFinite(v))) throw Error(`Serie de Todos ${clave} de ${grupo} con valores fuera de rango.`);
  return j;
}

// Escribe registros/todos/<grupo>/<clave>.json. Si el archivo ya cubre el cierre y vale, no se reescribe.
export function escribirTodos({ raiz, grupo, clave, cierre, generado, dias = DIAS_SERIE_TODOS, ahora, cache }) {
  const dir = dirTodos(raiz, grupo), f = path.join(dir, clave + '.json');
  const cierreIso = new Date(cierre).toISOString().slice(0, 10);
  if (fs.existsSync(f)) {
    const previo = validarTodos(JSON.parse(fs.readFileSync(f, 'utf8')), grupo, clave);
    if (previo.cierre >= cierreIso) return { j: previo, escrito: false };
  }
  const j = validarTodos(archivoTodos({ raiz, grupo, clave, cierre, generado, dias, ahora, cache }), grupo, clave);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(f, JSON.stringify(j) + '\n');
  return { j, escrito: true };
}
