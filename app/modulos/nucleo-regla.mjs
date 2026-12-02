import { CLAVES_CONJUNTO } from './conjuntos.mjs';
// Regla del núcleo por cierre. El criterio es la PROPORCIÓN (PORCENTAJE = 75 % de las campañas); el mínimo (35 de 46, 41 de 54) se deriva y no se escribe a mano en ningún otro sitio.
export const PORCENTAJE = 75;
// Reglas por cierre (ISO). La primera cuyo `desdeCierre` <= cierre es la que rige; la última es la de siempre (27-nov).
const crear = (desdeCierre, DESDE, HASTA) => { const TOTAL = HASTA - DESDE + 1; return { desdeCierre, DESDE, HASTA, TOTAL, MINIMO: Math.ceil((PORCENTAJE * TOTAL) / 100) }; };
export const REGLAS = [crear('2026-11-29', 15, 60), crear('0000-00-00', 7, 60)]; // 15-60: 46 campañas, mínimo 35; 7-60: 54, mínimo 41
export const reglaDe = (cierre) => { const iso = typeof cierre === 'number' ? new Date(cierre).toISOString().slice(0, 10) : cierre; return REGLAS.find((r) => iso >= r.desdeCierre); };
// lista de constancia (pestaña Constancia, 30-nov-2026): mismas campañas y mismo 75 % que el núcleo, pero un activo «aparece» en una campaña
// si su constancia (días al alza / días a la baja) está cerca de 1, por arriba o por abajo: |constancia - 1| <= DELTA. Es el único sitio de la banda.
export const CONSTANCIA_DELTA = 0.15; // confirmado por el dueño el 30-nov-2026
export const cercaDeUno = (c, delta = CONSTANCIA_DELTA) => Number.isFinite(c) && Math.abs(c - 1) <= delta + 1e-12;

// Menú Mercado (30-nov-2026, decisión del dueño): una cadena de botones encendidos — Mercado → grupo (Empresas, Fondos, Cripto) → análisis
// (Campaña, Potencia, Constancia o Todas) → modo (Líderes: los más altos, valor >= 1; Medianos: los cercanos a 1, |valor - 1| <= CONSTANCIA_DELTA).
// «Todas» es el último eslabón: todo el catálogo del grupo, sin ranking. Valor: Campaña = raíz((P² + C²) / 2), Potencia = P, Constancia = C.
export const RAMAS = [['campana', 'Campaña'], ['potencia', 'Potencia'], ['constancia', 'Constancia']];
export const MODOS = [['lideres', 'Líderes'], ['medianos', 'Medianos']];
export const LISTAS = [{ clave: 'campana-lideres' }, { clave: 'campana-medianos' }, { clave: 'potencia-lideres' }, { clave: 'potencia-medianos' }, { clave: 'constancia-lideres' }, { clave: 'constancia-medianos' }];
// Nombres visibles en el orden del menu (correccion del dueno, 1-dic-2026): analisis antes que modo («Potencia · Lideres»,
// no «Lideres de potencia»), y con el grupo delante queda el nombre completo («Cripto · Potencia · Lideres»): lo importante
// va primero y en pantallas angostas el truncado sigue diciendo de que se trata. Una sola fuente: de aqui salen los nombres
// de la pagina, los titulos de las rutas generadas y la documentacion.
export const NOMBRES_RAMA = Object.fromEntries(RAMAS);
export const NOMBRES_MODO = Object.fromEntries(MODOS);
export const nombreRamaModo = (rama, modo) => NOMBRES_RAMA[rama] + ' · ' + NOMBRES_MODO[modo]; // «Potencia · Líderes»
export const nombreClaveTodos = (grupo, clave) => (clave === 'todas' ? nombreTodas(grupo) : nombreRamaModo(...clave.split('-'))); // la entrada del maestro
// Botón maestro «Todos» (megareto del 30-nov-2026, módulo 2): junto a Empresas, Fondos y Cripto en el menú Mercado.
// Su página junta los 21 «Todos»: los de las seis listas y el de «todas», por grupo. Dirección: mercado/todos/
// y la de cada uno: mercado/todos/<grupo>/<clave>/. Una sola fuente para las 7 claves (todos-series.mjs la reusa).
export const CLAVES_TODOS_MAESTRO = [...LISTAS.map((l) => l.clave), 'todas'];
// La página del botón maestro es una LISTA de 21 activos sintéticos (corrección del dueño, 30-nov-2026, mensaje
// de las 20:57): no un índice de enlaces. Cada activo es el «Todos» de una lista de un grupo; su identidad es
// todos:<grupo>:<clave>, una sola fuente para la página, el monitor, el relieve y las pruebas.
export const GRUPOS_TODOS_MAESTRO = ['empresas', 'fondos', 'cripto'];
export const idTodosMaestro = (grupo, clave) => 'todos:' + grupo + ':' + clave;
export const IDS_TODOS_MAESTRO = GRUPOS_TODOS_MAESTRO.flatMap((g) => CLAVES_TODOS_MAESTRO.map((c) => idTodosMaestro(g, c)));
export const esTodosMaestro = (id) => typeof id === 'string' && id.startsWith('todos:') && IDS_TODOS_MAESTRO.includes(id);
export const partesTodosMaestro = (id) => { const p = String(id).split(':'); return p.length === 3 && p[0] === 'todos' ? { grupo: p[1], clave: p[2], mercado: p[1] === 'cripto' ? 'cripto' : 'stock' } : null; };
// La dirección de cada página de Mercado, un solo esquema: mercado/<grupo>/<rama>/<modo>/[<código>/] y mercado/<grupo>/todas/[<código>/].
// rutaMercado la lee (null si no es de Mercado); urlLista y urlTodas la escriben. Nadie más arma ni desarma estas direcciones.
export const rutaMercado = (ruta) => {
  const s = String(ruta);
  if (/^mercado\/?$/.test(s)) return { nivel: 'mercado' };
  let m = s.match(/^mercado\/todos(?:\/(empresas|fondos|cripto)\/([a-z-]+))?\/?$/); // el botón maestro «Todos» y la página de cada uno de los 21
  if (m && (!m[1] || CLAVES_TODOS_MAESTRO.includes(m[2]))) return { nivel: 'maestro', grupo: m[1] || null, clave: m[2] || null };
  m = s.match(new RegExp('^mercado/(' + CLAVES_CONJUNTO.join('|') + ')(?:/([^/]+))?/?$')); // grupos de conjunto fijo (SOXS, QQQ): una sola página, sin ramas ni modos
  if (m) return { nivel: 'conjunto', grupo: m[1], codigo: m[2] ? decodeURIComponent(m[2]) : null };
  m = s.match(/^mercado\/tecnologia(?:\/(soxx|tqqq))?\/?$/); // las tres medidas del sector (SOX 15, SOXX, TQQQ): cada una con su módulo completo
  if (m) return { nivel: 'tecnologia', medida: m[1] || null };
  m = s.match(/^mercado\/(empresas|fondos|cripto)\/?$/);
  if (m) return { nivel: 'grupo', grupo: m[1] };
  m = s.match(/^mercado\/(empresas|fondos|cripto)\/todas(?:\/([^\/]+))?\/?$/);
  if (m) return { nivel: 'todas', grupo: m[1], codigo: m[2] ? decodeURIComponent(m[2]) : null };
  m = s.match(/^mercado\/(empresas|fondos|cripto)\/(campana|potencia|constancia)\/?$/);
  if (m) return { nivel: 'rama', grupo: m[1], rama: m[2] };
  m = s.match(/^mercado\/(empresas|fondos|cripto)\/(campana|potencia|constancia)\/(lideres|medianos)(?:\/([^\/]+))?\/?$/);
  if (m) return { nivel: 'lista', grupo: m[1], rama: m[2], modo: m[3], clave: m[2] + '-' + m[3], codigo: m[4] ? decodeURIComponent(m[4]) : null };
  return null;
};
export const urlLista = (grupo, clave, codigo = null) => `mercado/${grupo}/${clave.replace('-', '/')}/${codigo ? encodeURIComponent(codigo) + '/' : ''}`;
export const URL_TECNOLOGIA = 'mercado/tecnologia/';
export const MEDIDAS_TECNOLOGIA = ['soxx', 'tqqq']; // SOX 15 es la página base; SOXX y TQQQ cuelgan de ella
export const urlTecnologia = (medida = null) => URL_TECNOLOGIA + (medida ? medida + '/' : '');
export const urlConjunto = (clave, codigo = null) => `mercado/${clave}/${codigo ? encodeURIComponent(codigo) + '/' : ''}`;
export const urlTodas = (grupo, codigo = null) => `mercado/${grupo}/todas/${codigo ? encodeURIComponent(codigo) + '/' : ''}`;
export const urlMaestro = (grupo = null, clave = null) => `mercado/todos/${grupo ? grupo + '/' + clave + '/' : ''}`; // la página del botón maestro y la de cada uno de los 21
// El nombre visible del eslabón final sigue al grupo: «Todas» las empresas, «Todos» los fondos y los cripto (dueño, 30-nov-2026).
export const nombreTodas = (grupo) => (grupo === 'empresas' ? 'Todas' : 'Todos');
// La lista de la dirección actual; en páginas sin lista (elección, Cimiento, portada) queda la de siempre.
export const listaDeRuta = (ruta) => { const rm = rutaMercado(ruta); return rm && rm.nivel !== 'maestro' && rm.clave ? rm.clave : 'campana-lideres'; }; // la clave del maestro no es una lista: en la página de los 21 el valor es Campaña
// Archivo con la lista vigente de un mercado: Campaña Líderes es el núcleo, Constancia Medianos su archivo de siempre y las otras cuatro viven en registros/listas/.
export const archivoActualLista = (clave, mercado) => (clave === 'campana-lideres' ? `registros/nucleo/${mercado}/actual_nucleo` : clave === 'constancia-medianos' ? `registros/constancia/${mercado}/actual_constancia` : `registros/listas/${clave}/${mercado}/actual`);
// Valor de una ventana según la lista (clave de LISTAS) y si entra: Líderes, valor >= 1 (sin bajas y con alzas no tiene límite y cuenta, como en el núcleo); Medianos, cerca de 1.
// null si la ventana es indefinida (todo plano, 0/0). pos/neg: sumas de variaciones positivas y negativas; dp/dn: días al alza y a la baja.
export const valorVentana = (valor, { pos, neg, dp, dn }) => {
  if (!dn) return dp ? Infinity : null;
  const P = pos / Math.abs(neg), C = dp / dn;
  return valor === 'potencia' ? P : valor === 'constancia' ? C : Math.sqrt((P * P + C * C) / 2);
};
export const entraEnLista = (clave, ventana, delta = CONSTANCIA_DELTA) => {
  const [valor, modo] = clave.split('-'), v = valorVentana(valor, ventana);
  if (v === null) return null;
  return modo === 'lideres' ? v >= 1 : cercaDeUno(v, delta);
};
