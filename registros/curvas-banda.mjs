// Las dos cuentas del Registro, en un solo sitio (25-dic-2026). Antes vivían dentro de deficit-banda.mjs y solo las
// usaba el navegador; ahora las usan también los programas de Actions, que con ellas deciden si un token entra en
// observación. Una sola cuenta para los dos, o el estado diría una cosa y la gráfica otra.
//
//   «El déficit de la banda» cuenta victorias: cada ciclo gana si cierra por encima de cero, ya restada la fricción.
//   «El tamaño de los cierres» mide el resultado: cada ciclo vale su cierre en por ciento.
//
// Las dos devuelven la misma forma: la referencia (el promedio de toda la serie), la ventana de 30, la de 7 y la
// acumulada. El criterio del dueño (25-dic-2026): la de 7 AVISA, la de 30 CONFIRMA, la acumulada queda de contexto.
// Contra-intuitivamente, por debajo del promedio es cuando el token se vuelve atractivo y hay que mirarlo.
export const VENTANA = 30;
export const VENTANA_CORTA = 7;

function victorias(cierres) {
  const n = cierres.length;
  const gana = cierres.map((v) => (v > 0 ? 1 : 0));
  const total = gana.reduce((s, v) => s + v, 0);
  const referencia = (100 * total) / n;
  const ventana = [], acumulada = [], ventana7 = [];
  let enVentana = 0, enCorta = 0, suma = 0;
  for (let i = 0; i < n; i++) {
    enVentana += gana[i];
    if (i >= VENTANA) enVentana -= gana[i - VENTANA];
    enCorta += gana[i];
    if (i >= VENTANA_CORTA) enCorta -= gana[i - VENTANA_CORTA];
    suma += gana[i];
    if (i + 1 >= VENTANA) {
      ventana.push({ ciclo: i + 1, pct: (100 * enVentana) / VENTANA });
      acumulada.push({ ciclo: i + 1, pct: (100 * suma) / (i + 1) });
    }
    if (i + 1 >= VENTANA_CORTA) ventana7.push({ ciclo: i + 1, pct: (100 * enCorta) / VENTANA_CORTA });
  }
  return { n, victorias: total, referencia, ventana, acumulada, ventana7 };
}

function tamanos(cierres) {
  const n = cierres.length;
  const referencia = cierres.reduce((s, v) => s + v, 0) / n;
  const ventana = [], acumulada = [], ventana7 = [];
  let enVentana = 0, enCorta = 0, suma = 0;
  for (let i = 0; i < n; i++) {
    enVentana += cierres[i];
    if (i >= VENTANA) enVentana -= cierres[i - VENTANA];
    enCorta += cierres[i];
    if (i >= VENTANA_CORTA) enCorta -= cierres[i - VENTANA_CORTA];
    suma += cierres[i];
    if (i + 1 >= VENTANA) {
      ventana.push({ ciclo: i + 1, pct: enVentana / VENTANA });
      acumulada.push({ ciclo: i + 1, pct: suma / (i + 1) });
    }
    if (i + 1 >= VENTANA_CORTA) ventana7.push({ ciclo: i + 1, pct: enCorta / VENTANA_CORTA });
  }
  return { n, referencia, ventana, acumulada, ventana7 };
}

export const cuentaVictorias = (cierres) => victorias(cierres);
export const cuentaCierres = (cierres) => tamanos(cierres);

// Los cierres de una serie de ciclos horneada, que es lo que guarda registro-<TOKEN>.json.
export const cierresDe = (serie) => (Array.isArray(serie) ? serie : []).filter((c) => !c.abierto).map((c) => c.pr[c.pr.length - 1]);

// El estado de observación de un token. `cierres` son los recientes (la pasada corta) y `referencia` la de la serie
// larga ya horneada: la raya con la que se compara no se mueve porque el tramo que se mide sea corto.
//   aviso       la ventana de 7 cruzó por debajo de su referencia en cualquiera de las dos métricas.
//   confirmado  además la de 30 también está por debajo: no acaba de caer, lleva tiempo abajo.
export function estadoDeObservacion(cierres, referencia = null) {
  if (!Array.isArray(cierres) || cierres.length < VENTANA_CORTA) return null;
  const d = victorias(cierres), t = tamanos(cierres);
  const ref = referencia && Number.isFinite(referencia.deficit) && Number.isFinite(referencia.tamano)
    ? referencia : { deficit: d.referencia, tamano: t.referencia };
  const ultimo = (s) => (s.length ? s[s.length - 1].pct : null);
  const deficit7 = ultimo(d.ventana7), tamano7 = ultimo(t.ventana7);
  const deficit30 = ultimo(d.ventana), tamano30 = ultimo(t.ventana);
  const abajo7 = (deficit7 !== null && deficit7 < ref.deficit) || (tamano7 !== null && tamano7 < ref.tamano);
  const abajo30 = (deficit30 !== null && deficit30 < ref.deficit) || (tamano30 !== null && tamano30 < ref.tamano);
  return { aviso: abajo7, confirmado: abajo7 && abajo30, deficit7, tamano7, deficit30, tamano30, referencia: ref, ciclos: cierres.length };
}
