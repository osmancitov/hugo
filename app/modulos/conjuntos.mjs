// Grupos de conjunto fijo: dos botones dentro de la opción Fondos del menú Mercado; cada uno lleva a UNA página
// (sin Campaña, Potencia ni Constancia) con las empresas del catálogo que pertenecen a un índice cuyo par largo/corto
// (SOXL/SOXS, TQQQ/SQQQ) opera en Binance. El grupo lleva el nombre del índice: SOX y QQQ. El catálogo son los bStocks con par USDT: solo entran las empresas del índice que tienen bStock.
// Los códigos se escriben aquí, en orden de peso en el índice, y viajan siempre como «stock:CÓDIGO» (nunca el código solo), así que no chocan
// con un cripto del mismo código (regresión de BB, 1-dic-2026). La media de cada grupo es la de siempre: «Todos», promedio simple (pesos iguales).
export const CONJUNTOS = {
  sox: {
    nombre: 'SOX',
    descripcion: 'Empresas del índice de semiconductores (SOX) con bStock en Binance',
    codigos: ['AMD', 'AVGO', 'MU', 'NVDA', 'INTC', 'QCOM', 'AMAT', 'MRVL', 'TSM', 'SKHY', 'ALAB', 'ASML', 'CRDO', 'CBRS', 'ARM'],
  },
  qqq: {
    nombre: 'QQQ',
    descripcion: 'Empresas del Nasdaq-100 (TQQQ/SQQQ) con bStock en Binance',
    codigos: ['AAPL', 'NVDA', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'MU', 'AMD', 'META', 'SPCX', 'AVGO', 'PLTR', 'INTC', 'AMAT', 'NFLX', 'CRWD', 'QCOM', 'MRVL', 'STX', 'APP', 'ASML', 'WDC', 'SNDK', 'MRNA', 'ADBE', 'MELI', 'ARM', 'PDD', 'PYPL', 'LITE', 'TTWO', 'ALAB', 'RKLB', 'MSTR', 'NBIS', 'CRWV'],
  },
};
export const CLAVES_CONJUNTO = Object.keys(CONJUNTOS);
export const idsConjunto = (clave) => CONJUNTOS[clave].codigos.map((c) => 'stock:' + c);
