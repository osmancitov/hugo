// Los flujos del vivo de Binance, decididos en un solo lugar.
//
// Por símbolo se piden dos flujos por activo (miniTicker y kline_1d). Binance corta el
// saludo cuando la dirección pasa de 16 KB: medido en el navegador el 11-dic-2026, 745
// flujos (16 327 caracteres) abren y 750 (16 437) no, y además documenta un tope de
// 1 024 flujos por conexión. El maestro «Todos» junta los miembros de sus 21 promedios
// —529 activos, 1 058 flujos, 20 KB de dirección— y por eso la conexión moría en el
// saludo: la página se quedaba en «reconectando…» con todos los valores en raya.
//
// Con una lista que no cabe se usa el flujo global «!miniTicker@arr», que trae todos los
// símbolos en una sola conexión (lo que ya hacían las páginas «Todas»).

export const TOPE_BYTES = 12288; // 12 KB: tres cuartos del límite medido de 16 KB, con aire para el host y los nombres
export const TOPE_FLUJOS = 1024; // tope documentado por Binance por conexión
export const FLUJO_GLOBAL = '!miniTicker@arr';
export const HOST_POR_DEFECTO = 'wss://data-stream.binance.vision/stream';

// Los flujos de una lista de símbolos: dos por activo, en minúsculas como los pide Binance.
export function flujosPorSimbolo(simbolos) {
  const flujos = [];
  for (const simbolo of simbolos) {
    const s = String(simbolo).toLowerCase();
    flujos.push(s + '@miniTicker', s + '@kline_1d');
  }
  return flujos;
}

export const urlDeFlujos = (host, flujos) => host + '?streams=' + flujos.join('/');

// ¿La lista cabe en una conexión por símbolo? Cuenta flujos y mide la dirección completa.
export function cabePorSimbolo(simbolos, host = HOST_POR_DEFECTO) {
  const flujos = flujosPorSimbolo(simbolos);
  return flujos.length <= TOPE_FLUJOS && urlDeFlujos(host, flujos).length <= TOPE_BYTES;
}

// La elección: el flujo global cuando lo piden o cuando la lista no cabe; si cabe, por símbolo.
export function elegirFlujo({ host = HOST_POR_DEFECTO, simbolos = [], global = false }) {
  if (global || !cabePorSimbolo(simbolos, host)) {
    const flujos = [FLUJO_GLOBAL];
    return { compacto: true, flujos, url: urlDeFlujos(host, flujos) };
  }
  const flujos = flujosPorSimbolo(simbolos);
  return { compacto: false, flujos, url: urlDeFlujos(host, flujos) };
}
