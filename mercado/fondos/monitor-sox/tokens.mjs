// Los parámetros de cada token del Monitor, en un solo sitio (19-dic-2026, pedido del dueño): agregar un token es
// una línea de esta lista y nada más. La página y el registro leen de aquí la ventana, la banda y el símbolo.
//
//   ventana  velas de 1 minuto cerradas de la ventana del eje (900 = 15 h, 1200 = 20 h).
//   banda    'fijo'  → el tanto por ciento del eje (el método 900/4 del SOX, congelado el 11-dic-2026 y compartido
//                      con el Executor y el Vigía: no se toca desde la página).
//            'rango' → k × el rango de la ventana, la banda del estudio de ciclos del 19-dic-2026.
//   fichas   las dos del par (SOX) o una sola (un token suelto).
//   modulo   el motor que dibuja la página de ese token.
//   familia  el mar al que pertenece (MARES): de ahí sale la marea que el token hereda.
//   activo   si el token se mantiene vivo. El generador de las series hornea solo los activos y el selector
//            muestra solo los activos; un token dormido conserva su historia publicada y no gasta tiempo ni peso.
//            Despertarlo es ponerlo en true: la pasada siguiente lo trae con su serie completa (25-dic-2026).
//   inversa  si el token va al revés de su mar: la subida del índice es su bajada. Manda en la lectura de la
//            marea y en el Bull and bear, que se leen al revés.
//
// Las dos gráficas del Registro son de todos los tokens, no de uno (20-dic-2026, norma del dueño), y viven en
// registros/deficit-banda.mjs: «El déficit de la banda», con las dos curvas en por ciento de victorias, y «El tamaño
// de los cierres», con las mismas curvas en el promedio de los cierres y la raya en su referencia. Cada una lleva una
// sola escala, y las dos se ajustan siempre a los datos del token (21-dic-2026): sin escala fija, sin recortar las
// puntas, con un poco de aire arriba y abajo y un recorrido mínimo para que una serie casi plana no se amplíe. Las
// piden las dos vistas del registro, así que un token nuevo nace con las dos en cuanto llega a treinta ciclos: no hay
// que pedirlas ni configurarlas.

// El mar de cada familia (25-dic-2026, pedido del dueño). SOX, SOXL y SOXS son el mismo mar: SOXL es el índice
// apalancado 3x y SOXS el inverso, así que la marea —el estado y las franjas del día— se mide UNA vez sobre el
// subyacente y cada token la hereda; lo que cambia es el barco. EDEN tiene el suyo, con su símbolo y sus parámetros.
//   simbolo      el par del que se leen las velas de la marea.
//   instrumento  el nombre con que la lectura habla de ese precio («El SOXL abrió hoy en…»).
// Heredar la marea es declarar la familia; traer la propia es que el mar de la familia sea el símbolo del token,
// como EDEN. No hay un tercer caso que configurar.
export const MARES = {
  SOX: { nombre: 'SOX', simbolo: 'SOXLBUSDT', instrumento: 'SOXL' },
  EDEN: { nombre: 'EDEN', simbolo: 'EDENUSDT', instrumento: 'EDEN' },
};

export const TOKENS = {
  SOX: {
    nombre: 'SOX', titulo: 'Monitor SOX', modulo: './monitor-sox.mjs',
    fichas: ['SOXL', 'SOXS'], simbolos: ['SOXLBUSDT', 'SOXSBUSDT'],
    ventana: 900, banda: { modo: 'fijo', valor: 0.04 }, k: 0.22,
    familia: 'SOX', activo: true, inversa: false,
    descripcion: 'SOXL, SOXS y los activos virtuales que los relacionan: la suma y el cociente, a 15 horas y 1 día.',
  },
  SOXL: {
    nombre: 'SOXL', titulo: 'Monitor SOXL', modulo: './monitor-token.mjs',
    fichas: ['SOXL'], simbolos: ['SOXLBUSDT'],
    ventana: 900, banda: { modo: 'rango', valor: 0.22 }, k: 0.22,
    familia: 'SOX', activo: true, inversa: false,
    descripcion: 'SOXL contra su banda de 15 horas: el ciclo, su precio real y la fricción.',
  },
  SOXS: {
    nombre: 'SOXS', titulo: 'Monitor SOXS', modulo: './monitor-token.mjs',
    fichas: ['SOXS'], simbolos: ['SOXSBUSDT'],
    ventana: 900, banda: { modo: 'rango', valor: 0.22 }, k: 0.22,
    familia: 'SOX', activo: true, inversa: true,
    descripcion: 'SOXS contra su banda de 15 horas: el ciclo, su precio real y la fricción.',
  },
  EDEN: {
    nombre: 'EDEN', titulo: 'Monitor EDEN', modulo: './monitor-token.mjs',
    fichas: ['EDEN'], simbolos: ['EDENUSDT'],
    ventana: 1200, banda: { modo: 'rango', valor: 0.4 }, k: 0.4,
    familia: 'EDEN', activo: true, inversa: false,
    descripcion: 'EDEN contra su banda de 20 horas: el ciclo, su precio real y la fricción.',
  },
};

export const ORDEN = ['SOX', 'SOXL', 'SOXS', 'EDEN'];

// El token de la dirección (?token=EDEN); sin parámetro manda el primero de la lista.
export function tokenElegido() {
  let codigo = null;
  try { codigo = new URLSearchParams(location.search).get('token'); } catch { codigo = null; }
  const clave = String(codigo || '').toUpperCase();
  return TOKENS[clave] ? clave : ORDEN[0];
}

// Las horas de la ventana, para los rótulos («15 horas», «20 horas»).
export function horasDe(token) { return Math.round(token.ventana / 60); }

// El token dueño de un símbolo: el que lo lleva como símbolo principal. SOXLBUSDT es del SOXL aunque el SOX lo
// use para leer el índice, así que el precio se rotula con el nombre del dueño y no con el del par.
export function duenoDelSimbolo(simbolo) {
  // El dueño es el token que se define por ese par solo (SOXL es SOXLBUSDT); el SOX, que lleva dos, no lo es.
  const propio = ORDEN.find((k) => TOKENS[k].simbolos.length === 1 && TOKENS[k].simbolos[0] === simbolo);
  if (propio) return TOKENS[propio].nombre;
  const otro = ORDEN.find((k) => TOKENS[k].simbolos.includes(simbolo));
  return otro ? TOKENS[otro].nombre : simbolo;
}

// Los tokens vivos, en el orden de la lista: los únicos que el selector muestra y el generador hornea.
export function activos() { return ORDEN.filter((k) => TOKENS[k].activo); }

// Las familias en el orden de la lista, cada una con sus tokens activos. La cabeza es el token que lleva el
// nombre de la familia (SOX); los demás van debajo (25-dic-2026, pedido del dueño).
export function familias() {
  const salida = [];
  for (const k of activos()) {
    const T = TOKENS[k];
    let f = salida.find((x) => x.familia === T.familia);
    if (!f) { f = { familia: T.familia, mar: MARES[T.familia], tokens: [] }; salida.push(f); }
    f.tokens.push(k);
  }
  return salida;
}

// El menú de tokens, agrupado por familias: la cabeza de la familia y sus tokens debajo, una familia al lado de
// la otra. Sale de la lista, no del html: agregar un token es una línea de tokens.mjs y nada más.
export function menuTokens(nav, clave) {
  const enlace = (k, clase) => '<a href="?token=' + k + '" data-token="' + k + '"' + (clase ? ' class="' + clase + '"' : '') + '>' + TOKENS[k].nombre + '</a>';
  nav.innerHTML = familias().map((f) => {
    const cabeza = f.tokens.find((k) => TOKENS[k].nombre === f.familia) || f.tokens[0];
    const debajo = f.tokens.filter((k) => k !== cabeza);
    return '<span class="grupo">' + enlace(cabeza, 'familia') + debajo.map((k) => enlace(k, 'hijo')).join('') + '</span>';
  }).join('');
  for (const a of nav.querySelectorAll('a')) a.addEventListener('click', () => sessionStorage.removeItem('menu'));
  for (const a of nav.querySelectorAll('a')) {
    const suyo = a.dataset.token === clave;
    a.classList.toggle('actual', suyo);
    if (suyo) a.setAttribute('aria-current', 'page');
  }
}
