// Grupos de conjunto fijo: cada uno lleva a UNA página (sin Campaña, Potencia ni Constancia) con los activos ya elegidos aquí.
// SOX y QQQ (menu: 'fondos') son botones dentro de la opción Fondos del menú Mercado y llevan el nombre del índice cuyo par
// largo/corto (SOXL/SOXS, TQQQ/SQQQ) opera en Binance; el catálogo son los bStocks con par USDT: solo entran las empresas del índice que tienen bStock.
// Simples, Alcistas apalancados e Inversos (menu: 'fondos') reparten los fondos del catálogo según su tipo: sin apalancamiento,
// apalancados al alza (2× y 3×) e inversos. Sus activos siguen siendo del grupo Fondos: salen en sus páginas y en su «Todos».
// Fear (menu: 'mercado') es botón propio del menú Mercado, con un solo activo: UVXY, el fondo que sube cuando sube el miedo.
// Los códigos se escriben aquí, en orden de peso en el índice, y viajan siempre como «stock:CÓDIGO» (nunca el código solo), así que no chocan
// con un cripto del mismo código (regresión de BB, 1-dic-2026). La media de cada grupo es la de siempre: «Todos», promedio simple (pesos iguales).
export const CONJUNTOS = {
  sox: {
    nombre: 'SOX',
    menu: 'fondos',
    grupo: 'Empresas', // los activos del conjunto se rotulan así en las tablas del módulo
    descripcion: 'Empresas del índice de semiconductores (SOX) con bStock en Binance',
    codigos: ['AMD', 'AVGO', 'MU', 'NVDA', 'INTC', 'QCOM', 'AMAT', 'MRVL', 'TSM', 'SKHY', 'ALAB', 'ASML', 'CRDO', 'CBRS', 'ARM', 'SOXX'],
  },
  qqq: {
    nombre: 'QQQ',
    menu: 'fondos',
    grupo: 'Empresas', // los activos del conjunto se rotulan así en las tablas del módulo
    descripcion: 'Empresas del Nasdaq-100 (TQQQ/SQQQ) con bStock en Binance',
    codigos: ['AAPL', 'NVDA', 'MSFT', 'GOOGL', 'AMZN', 'TSLA', 'MU', 'AMD', 'META', 'SPCX', 'AVGO', 'PLTR', 'INTC', 'AMAT', 'NFLX', 'CRWD', 'QCOM', 'MRVL', 'STX', 'APP', 'ASML', 'WDC', 'SNDK', 'MRNA', 'ADBE', 'MELI', 'ARM', 'PDD', 'PYPL', 'LITE', 'TTWO', 'ALAB', 'RKLB', 'MSTR', 'NBIS', 'CRWV'],
  },
  simples: {
    nombre: 'Simples',
    menu: 'fondos',
    grupo: 'Fondos', // los activos del conjunto se rotulan así en las tablas del módulo
    descripcion: 'Fondos sin apalancamiento: replican su índice uno a uno',
    codigos: ['SPY', 'DRAM', 'EWY', 'KSTR', 'SMH', 'QQQ', 'EWJ', 'EWT', 'EWZ', 'EWZS', 'IWM', 'SOXX'],
  },
  tematicos: {
    nombre: 'Temáticos',
    menu: 'fondos',
    grupo: 'Fondos', // los activos del conjunto se rotulan así en las tablas del módulo
    descripcion: 'Fondos de un tema: inteligencia artificial, bitcoin y software',
    codigos: ['ARTY', 'IBIT', 'IGV'],
  },
  alcistas: {
    nombre: 'Alcistas apalancados',
    menu: 'fondos',
    grupo: 'Fondos', // los activos del conjunto se rotulan así en las tablas del módulo
    descripcion: 'Fondos apalancados al alza: multiplican por dos o por tres la variación de su índice',
    codigos: ['SOXL', 'KORU', 'TQQQ', 'SNXX', 'INTW', 'MUU', 'MVLL', 'TMF', 'SKUU'],
  },
  inversos: {
    nombre: 'Inversos',
    menu: 'fondos',
    grupo: 'Fondos', // los activos del conjunto se rotulan así en las tablas del módulo
    descripcion: 'Fondos inversos: suben cuando su índice baja',
    codigos: ['SOXS', 'SQQQ', 'SKDD'],
  },
  fear: {
    nombre: 'Fear',
    menu: 'mercado',
    grupo: 'Fondos', // los activos del conjunto se rotulan así en las tablas del módulo
    descripcion: 'UVXY, el fondo que sube cuando sube el miedo del mercado',
    codigos: ['UVXY'],
    // Los índices del miedo junto a UVXY en la página (pedido del usuario, 2-dic-2026): el VIX y
    // los dos Fear and greed (bolsa y cripto), como enlaces a sus fichas de indicador.
    indices: ['vix', 'feargreedchart-bolsa', 'alternative-fear-greed'],
  },
};
export const CLAVES_CONJUNTO = Object.keys(CONJUNTOS);
export const CLAVES_CONJUNTO_FONDOS = CLAVES_CONJUNTO.filter((k) => CONJUNTOS[k].menu === 'fondos'); // los botones de conjunto dentro de Fondos
// Un activo de un conjunto que no vive dentro de Fondos no es del grupo Fondos: no sale en sus páginas ni en su «Todos».
export const CODIGOS_FUERA_DE_FONDOS = new Set(CLAVES_CONJUNTO.filter((k) => CONJUNTOS[k].menu !== 'fondos').flatMap((k) => CONJUNTOS[k].codigos));
export const idsConjunto = (clave) => CONJUNTOS[clave].codigos.map((c) => 'stock:' + c);
export const conjuntoDeCodigo = (codigo) => CLAVES_CONJUNTO.find((k) => CONJUNTOS[k].codigos.includes(codigo)) || null;
