// Regla del núcleo por cierre. El criterio es la PROPORCIÓN (PORCENTAJE = 75 % de las campañas); el mínimo (35 de 46, 41 de 54) se deriva y no se escribe a mano en ningún otro sitio.
export const PORCENTAJE = 75;
// Reglas por cierre (ISO). La primera cuyo `desdeCierre` <= cierre es la que rige; la última es la de siempre (27-nov).
const crear = (desdeCierre, DESDE, HASTA) => { const TOTAL = HASTA - DESDE + 1; return { desdeCierre, DESDE, HASTA, TOTAL, MINIMO: Math.ceil((PORCENTAJE * TOTAL) / 100) }; };
export const REGLAS = [crear('2026-11-29', 15, 60), crear('0000-00-00', 7, 60)]; // 15-60: 46 campañas, mínimo 35; 7-60: 54, mínimo 41
export const reglaDe = (cierre) => { const iso = typeof cierre === 'number' ? new Date(cierre).toISOString().slice(0, 10) : cierre; return REGLAS.find((r) => iso >= r.desdeCierre); };
// lista de constancia (pestaña Constancia, 30-nov-2026): mismas campañas y mismo 75 % que el núcleo, pero un activo «aparece» en una campaña
// si su constancia (días al alza / días a la baja) está cerca de 1, por arriba o por abajo: |constancia - 1| <= DELTA. Es el único sitio de la banda.
export const CONSTANCIA_DELTA = 0.15; // confirmado por el dueño el 30-nov-2026 (Slack, mensaje 1796036558.661009)
export const cercaDeUno = (c, delta = CONSTANCIA_DELTA) => Number.isFinite(c) && Math.abs(c - 1) <= delta + 1e-12;

// Menú Mercado (30-nov-2026, decisión del dueño): tres ramas (Campaña, Potencia, Constancia) y, en cada una, dos listas: Líderes (los más altos, valor >= 1) y Medianos
// (los cercanos a 1, |valor - 1| <= CONSTANCIA_DELTA). Valor: Campaña = raíz((P² + C²) / 2), Potencia = P, Constancia = C. Prefijos: Campaña Líderes sigue en /mercado/… y Constancia Medianos en /constancia/…; el resto, en el suyo.
export const RAMAS = [['campana', 'Campaña'], ['potencia', 'Potencia'], ['constancia', 'Constancia']];
export const MODOS = [['lideres', 'Líderes'], ['medianos', 'Medianos']];
export const LISTAS = [
  { clave: 'campana-lideres', prefijo: 'mercado' }, { clave: 'campana-medianos', prefijo: 'campana-medianos' },
  { clave: 'potencia-lideres', prefijo: 'potencia' }, { clave: 'potencia-medianos', prefijo: 'potencia-medianos' },
  { clave: 'constancia-lideres', prefijo: 'constancia-lideres' }, { clave: 'constancia-medianos', prefijo: 'constancia' },
];
export const listaDeRuta = (ruta) => {
  const mon = String(ruta).match(/^monitor\/(campana|potencia|constancia)\/(lideres|medianos)(?:\/|$)/); // el Monitor de una lista: monitor/<rama>/<modo>/<grupo>/
  if (mon) return mon[1] + '-' + mon[2];
  const m = String(ruta).match(/^([a-z-]+)(?:\/|$)/); return (m && LISTAS.find((l) => l.prefijo === m[1])?.clave) || 'campana-lideres';
};
// Archivo con la lista vigente de un mercado: Campaña Líderes es el núcleo, Constancia Medianos su archivo de siempre y las otras cuatro viven en registros/listas/.
export const archivoActualLista = (clave, mercado) => (clave === 'campana-lideres' ? `registros/nucleo/${mercado}/actual_nucleo` : clave === 'constancia-medianos' ? `registros/constancia/${mercado}/actual_constancia` : `registros/listas/${clave}/${mercado}/actual`);
// Entrada de una lista (sus tres grupos): Campaña Líderes no puede usar /mercado/, que ofrece las ramas.
export const urlEntradaLista = (clave) => (clave === 'campana-lideres' ? 'mercado/campana/lideres/' : LISTAS.find((l) => l.clave === clave).prefijo + '/');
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
