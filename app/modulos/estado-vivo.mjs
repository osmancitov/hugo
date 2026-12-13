// El estado del vivo: el rótulo de la cabecera y el aviso de las barras, decididos en un solo lugar.
//
// La cabecera del Monitor decía «en vivo · sin datos aún» con la tabla ya llena de precios del
// registro del día: el rótulo miraba solo los mensajes del WebSocket, y su valor inicial era una
// cadena fija en el HTML que nadie tocaba hasta el primer latido de 5 s. En los primeros segundos
// de cada visita —y justo después del cierre UTC, cuando llega la revisión diaria— la página se
// anunciaba vacía con los datos puestos. Por eso el arreglo del socket del 11-dic-2026 no pudo
// callar el aviso: las palabras no salían de la conexión. El rótulo dice lo que hay: el dato del
// vivo si llegó, y si no, la hora del registro que se está mostrando (13-dic-2026).
//
// Las barras, mientras traían sus referencias, contaban medio listado como «sin dato»: ese
// «sin dato: 529» de los primeros segundos también se leía como una avería. Mientras carga no se
// cuentan los que faltan; se dice que está cargando.

export const SIN_DATOS = 'leyendo los registros…'; // antes de tener nada: se está leyendo, no «sin datos»

// «00:30 UTC» del sello ISO de una lectura del registro; null si no es legible.
export function horaUTC(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  const hh = String(d.getUTCHours()).padStart(2, '0'), mm = String(d.getUTCMinutes()).padStart(2, '0');
  return hh + ':' + mm + ' UTC';
}

// El rótulo de «último». desdeMensaje: ms del último mensaje del vivo (0 si no hubo ninguno).
// desdeRegistro: sello ISO de la última lectura del registro usada como semilla.
// hayDatos: la tabla ya tiene algún precio, venga del vivo o del registro.
export function textoUltimo({ desdeMensaje = 0, desdeRegistro = null, ahora = Date.now(), hayDatos = false } = {}) {
  if (Number.isFinite(desdeMensaje) && desdeMensaje > 0) {
    const segundos = Math.max(0, Math.floor((ahora - desdeMensaje) / 1000));
    return segundos < 5 ? 'último dato ahora' : 'último dato hace ' + segundos + ' s';
  }
  if (!hayDatos) return SIN_DATOS;
  const hora = horaUTC(desdeRegistro);
  return hora ? 'registro de las ' + hora : 'datos del registro del día';
}

// Aviso de una barra: mientras sus referencias no están, dice que carga y no cuenta los que
// faltan como si fueran huecos del mercado. origen: 'rest' (24 h, 1 h), 'buffer' (15, 5 y 1 min)
// o 'base' (apertura del día).
export function avisoBarra({ origen, sembrado = false, referenciasListas = false, sinDato = 0 } = {}) {
  const cargando = origen === 'rest' ? !referenciasListas : origen === 'buffer' ? !sembrado : false;
  return cargando && sinDato > 0 ? { nota: 'cargando referencias', sinDato: 0 } : { nota: '', sinDato };
}
