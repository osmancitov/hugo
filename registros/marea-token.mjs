// La marea del token, en su página de registro (25-dic-2026, pedido del dueño). La marea es una sola por familia
// —la del subyacente, en mercado/mareas/marea.mjs— y cada token la monta con su precio: el SOX con la línea del
// índice, el SOXL con la suya, el SOXS al revés y el EDEN con la suya. No hay cálculos repetidos ni relatos que
// se contradigan: un mar y varias formas de montarlo.
//
// El estado y las franjas salen siempre del mar de la familia (MARES, en tokens.mjs), así que las tres páginas del
// SOX dicen lo mismo de la marea. Lo que cambia es el barco: la curva, la apertura y el cierre son del símbolo del
// token. Para el SOX el símbolo es el del SOXL —el índice no se negocia suelto— y la línea lo dice.
import { TOKENS, MARES, duenoDelSimbolo } from '../mercado/fondos/monitor-sox/tokens.mjs';
import { mareaDelMar, lecturaMarea, estadoAlReves, dibujaMarea, dibujaComparada } from '../mercado/mareas/marea.mjs';
import { cicloDelDia, tramoEn } from '../mercado/mareas/mareas.mjs';

// Los mismos decimales del Monitor: dos cuando el precio pasa de 1, cinco cuando no (EDEN ronda los seis centavos).
const precio = (v) => v.toLocaleString('es-VE', { minimumFractionDigits: v >= 1 ? 2 : 5, maximumFractionDigits: v >= 1 ? 2 : 5 });
const conSigno = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ',');
const pone = (id, texto) => { const e = document.getElementById(id); if (e) e.textContent = texto; };

export async function pintaMarea(clave) {
  const T = TOKENS[clave];
  const mar = MARES[T.familia];
  const ahora = Date.now();
  const ciclo = cicloDelDia(ahora);
  const simbolo = T.simbolos[0];
  const barco = duenoDelSimbolo(simbolo);
  pone('marea-titulo', 'La marea del ' + mar.nombre);

  const ola = await mareaDelMar({ simbolo: mar.simbolo, ahora });
  if (!ola) {
    pone('marea-estado', 'La marea, sin dato');
    pone('marea-linea', 'No se pudo leer el precio del ' + mar.instrumento + '. Recarga en un momento y vuelve a intentarlo.');
    return;
  }
  const lectura = lecturaMarea({ ...ola, instrumento: mar.instrumento });
  // El precio del token: el mismo del mar cuando el token es su barco (SOXL) y el suyo cuando va aparte (SOXS, EDEN).
  const suyo = simbolo === mar.simbolo ? ola : await mareaDelMar({ simbolo, ahora });

  const franja = ciclo.esHoy ? tramoEn(((ahora - 4 * 3600000) / 3600000) % 24).nombre : null;
  pone('marea-estado', 'La marea del ' + mar.nombre + ' ahora: ' + lectura.estado + (franja ? ' · franja ' + franja : ''));

  if (suyo) {
    const mov = (suyo.actual / suyo.apertura - 1) * 100;
    pone('marea-linea', barco + ' ' + precio(suyo.actual) + ' · ' + conSigno(mov) + ' % desde la apertura de hoy (' +
      precio(suyo.apertura) + ') · cierre de ayer ' + precio(suyo.cierreAyer) +
      (barco === T.nombre ? '' : ' · el ' + T.nombre + ' se lee por el ' + barco));
    dibujaMarea(document.getElementById('marea-lienzo'), { ciclo, k15: suyo.k15, inicioHoy: suyo.inicioHoy, rotulo: 'El precio del ' + barco });
    dibujaComparada(document.getElementById('marea-comparada'), { ciclo, k15: suyo.k15, inicioHoy: suyo.inicioHoy, ahora, cierreAyer: suyo.cierreAyer, rotulo: 'El precio del ' + barco });
  } else {
    pone('marea-linea', 'No se pudo leer el precio del ' + barco + '. La marea del ' + mar.nombre + ' es la de arriba.');
  }

  const caja = document.getElementById('marea-lectura');
  caja.textContent = '';
  for (const l of lectura.lineas) { const p = document.createElement('p'); p.textContent = l; caja.append(p); }
  if (T.inversa) {
    // La misma marea leída por el barco inverso: lo que para el índice es subida, aquí es bajada.
    const p = document.createElement('p');
    p.textContent = 'El ' + T.nombre + ' va al revés del ' + mar.nombre + ': su subida es la bajada del índice. Leída para el ' +
      T.nombre + ', la marea está en ' + estadoAlReves(lectura.estado) + '.';
    caja.append(p);
  }
}
