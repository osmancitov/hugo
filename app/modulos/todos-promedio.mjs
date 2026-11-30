// «Todos»: el activo promedio de una lista (decisión del dueño, 30-nov-2026). Es un activo sintético cuya variación de cada día
// es el promedio simple de las variaciones de los activos de la lista que tienen vela ese día (los demás se suman cuando aparecen).
// Equivale a una cartera de pesos iguales rebalanceada cada día. Funciones puras, sin red: las usan el visor y las pruebas.
export const CODIGO_TODOS = 'TODOS';
export const idTodos = (mercado) => mercado + ':' + CODIGO_TODOS;
export const esTodos = (id) => typeof id === 'string' && id.split(':')[1] === CODIGO_TODOS;

// series: { id: [variación % por día | null] }; ids: los activos de la lista. Devuelve [promedio | null] por día y cuántos activos entraron.
export function promediarSeries(series, ids, dias) {
  const valores = [], n = [];
  for (let i = 0; i < dias; i++) {
    let suma = 0, c = 0;
    for (const id of ids) { const v = series[id]?.[i]; if (v === null || v === undefined || !Number.isFinite(v)) continue; suma += v; c++; }
    valores.push(c ? suma / c : null); n.push(c);
  }
  return { valores, n };
}

// Potencia y constancia de la ventana de las últimas `ventana` jornadas de una serie (como nucleo.mjs): P = suma de las alzas / |suma de las bajas|,
// C = días al alza / días a la baja. Sin vela en la ventana: indefinida (null). Sin bajas: infinito (campaña sin límite) si hay alzas.
export function potenciaConstancia(serie, ventana) {
  const N = serie.length;
  if (ventana > N) return null;
  let pos = 0, neg = 0, dp = 0, dn = 0;
  for (let k = 1; k <= ventana; k++) {
    const x = serie[N - k];
    if (x === null || x === undefined) return null;
    if (x > 0) { pos += x; dp++; } else if (x < 0) { neg += x; dn++; }
  }
  if (!dn) return dp ? { potencia: Infinity, constancia: Infinity } : null;
  return { potencia: pos / Math.abs(neg), constancia: dp / dn };
}

export const campanaDe = ({ potencia, constancia }) => Math.sqrt((potencia ** 2 + constancia ** 2) / 2);
// El reparto de grupos es el de siempre: grupoDe(potencia, constancia) de campana-carrera.mjs (no se duplica aquí).
