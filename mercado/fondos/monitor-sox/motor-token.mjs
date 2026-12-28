// Motor del Monitor para un token solo (19-dic-2026): velas de 1 minuto de Binance, ciclos de la banda y las
// cuentas que la página dibuja. El SOX tiene su propio motor porque es una pareja (SOXL/SOXS, la razón y sus
// dos fichas); este sirve para cualquier token suelto: el ciclo está dentro o fuera, y la fricción se paga al salir.
//
// La banda es la del estudio de ciclos del 19-dic-2026: eje = (máximo + mínimo) / 2 de la ventana, rango = máximo −
// mínimo, borde de arriba = eje + k × rango, borde de abajo = eje − k × rango. Se entra cuando el cierre cruza el
// borde de arriba y se sale cuando cruza el de abajo. La ventana y la k de cada token están en tokens.mjs.
export const ANFITRIONES = ['https://data-api.binance.vision', 'https://api.binance.com'];
const ESPERA_MAX = 12000;
const relojDe = (ms) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); return { signal: c.signal, fin: () => clearTimeout(t) }; };

async function trae(simbolo, limite, endTime) {
  const ruta = '/api/v3/klines?symbol=' + simbolo + '&interval=1m&limit=' + limite + (endTime ? '&endTime=' + endTime : '');
  for (const h of ANFITRIONES) {
    const reloj = relojDe(ESPERA_MAX);
    try {
      const r = await fetch(h + ruta, { cache: 'no-cache', signal: reloj.signal });
      if (r.ok) return await r.json();
    } catch { /* sigue el siguiente espejo */ } finally { reloj.fin(); }
  }
  return null;
}

// Velas de 1 minuto hacia atrás, en tandas de 1000 pedidas de a seis: la primera tanda sola (es la que deja pintar
// enseguida) y después las demás en paralelo. `alProgresar` recibe lo que va llegando para dibujar sin esperar.
export async function velas1m(simbolo, n, { alProgresar = null, maxParalelo = 6 } = {}) {
  const primera = await trae(simbolo, Math.min(1000, n), null);
  if (!primera || !primera.length) return [];
  const porT = new Map();
  for (const k of primera) porT.set(k[0], k);
  let end = primera[0][0] - 1;
  let vueltas = 0;
  if (alProgresar) alProgresar(porT);
  while (porT.size < n && end > 0 && vueltas++ < 200) {
    const tanda = [];
    let e = end;
    for (let i = 0; i < maxParalelo && porT.size + i * 1000 < n; i++) { tanda.push(trae(simbolo, 1000, e)); e -= 1000 * 60000; }
    const res = await Promise.all(tanda);
    let vacias = 0;
    for (const r of res) {
      if (!r || !r.length) { vacias++; continue; }
      for (const k of r) porT.set(k[0], k);
    }
    if (vacias === tanda.length) break;
    const tiempos = [...porT.keys()];
    end = Math.min(...tiempos) - 1;
    if (alProgresar) alProgresar(porT);
  }
  const velas = [...porT.values()].sort((a, b) => a[0] - b[0]).slice(-n);
  return velas.map((k) => ({ t: k[0], a: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], q: +k[7] }));
}

// Solo las velas cerradas: la del minuto en curso no entra, como en el método del SOX.
export function cerradas(velas, ahora = Date.now()) {
  return (velas || []).filter((p) => p.t + 60000 <= ahora);
}

// Los ciclos de la banda, vela a vela. Cada ciclo lleva su PR minuto a minuto desde la entrada (arranca en −0,4:
// la fricción de una vuelta completa), el precio de entrada y el de salida. El que corre va con `abierto: true`.
export function ciclosDePuntos(puntos, { ventana, k }) {
  const N = Math.max(2, Math.floor(ventana));
  const ciclos = [];
  if (!puntos || puntos.length <= N) return { ciclos, estado: { dentro: false, p0: null, t0: null } };
  const max = new Array(puntos.length), min = new Array(puntos.length);
  const colaMax = [], colaMin = [];
  for (let i = 0; i < puntos.length; i++) {
    const c = puntos[i].c;
    while (colaMax.length && puntos[colaMax[colaMax.length - 1]].c <= c) colaMax.pop();
    colaMax.push(i);
    while (colaMin.length && puntos[colaMin[colaMin.length - 1]].c >= c) colaMin.pop();
    colaMin.push(i);
    if (colaMax[0] <= i - N) colaMax.shift();
    if (colaMin[0] <= i - N) colaMin.shift();
    max[i] = puntos[colaMax[0]].c; min[i] = puntos[colaMin[0]].c;
  }
  let dentro = false, p0 = null, t0 = null, pr = null;
  for (let i = N - 1; i < puntos.length; i++) {
    const p = puntos[i], mx = max[i], mn = min[i], rango = mx - mn, eje = (mx + mn) / 2;
    const arriba = eje + k * rango, abajo = eje - k * rango;
    if (!dentro && p.c > arriba) { dentro = true; p0 = p.c; t0 = p.t; pr = [[p.t, -0.4]]; ciclos.push({ t0, entrada: p0, pts: pr, abierto: true, i0: i }); }
    else if (dentro && p.c < abajo) {
      const c = ciclos[ciclos.length - 1];
      c.abierto = false; c.t1 = p.t; c.salida = p.c; c.i1 = i; c.cierre = +((p.c / p0 - 1) * 100 - 0.4).toFixed(4);
      dentro = false;
    } else if (dentro) {
      ciclos[ciclos.length - 1].pts.push([p.t, +((p.c / p0 - 1) * 100 - 0.4).toFixed(4)]);
    }
  }
  if (dentro && ciclos.length) { const c = ciclos[ciclos.length - 1]; c.t1 = puntos[puntos.length - 1].t; c.i1 = puntos.length - 1; c.cierre = c.pts[c.pts.length - 1][1]; }
  return { ciclos, estado: { dentro, p0, t0 } };
}

// El eje y la banda de cada vela de la ventana, para dibujar el cauce.
export function ejeYBanda(puntos, { ventana, k }) {
  const N = Math.max(2, Math.floor(ventana));
  const salida = [];
  if (!puntos || puntos.length < N) return salida;
  const colaMax = [], colaMin = [];
  for (let i = 0; i < puntos.length; i++) {
    const c = puntos[i].c;
    while (colaMax.length && puntos[colaMax[colaMax.length - 1]].c <= c) colaMax.pop();
    colaMax.push(i);
    while (colaMin.length && puntos[colaMin[colaMin.length - 1]].c >= c) colaMin.pop();
    colaMin.push(i);
    if (colaMax[0] <= i - N) colaMax.shift();
    if (colaMin[0] <= i - N) colaMin.shift();
    if (i < N - 1) continue;
    const mx = puntos[colaMax[0]].c, mn = puntos[colaMin[0]].c, rango = mx - mn, eje = (mx + mn) / 2;
    salida.push({ t: puntos[i].t, c: puntos[i].c, eje, arriba: eje + k * rango, abajo: eje - k * rango, rango });
  }
  return salida;
}

// Movimiento: amplitud del rango en cada bloque de 60 velas, en por ciento (la misma medida que el Monitor SOX).
export function movimiento1h(puntos, ahora) {
  const minuto = 60000, fin = Math.floor(ahora / minuto) * minuto, inicio = fin - 72 * 60 * minuto;
  const datos = puntos.filter((p) => p.t >= inicio - 60 * minuto && p.t + minuto <= fin);
  const salida = [];
  for (let i = 59; i < datos.length; i++) {
    const t = datos[i].t + minuto;
    if (t < inicio || datos[i].t - datos[i - 59].t !== 59 * minuto) continue;
    let mx = -Infinity, mn = Infinity;
    for (let j = i - 59; j <= i; j++) { if (datos[j].c > mx) mx = datos[j].c; if (datos[j].c < mn) mn = datos[j].c; }
    if (mn > 0) salida.push({ t, v: ((mx - mn) / mn) * 100 });
  }
  return salida;
}

// Volatilidad por minuto en centésimas de por ciento (0,05 % se escribe 5), sobre las últimas 900 velas cerradas.
export function volatilidad1m(puntos, ahora, ventana = 900) {
  const minuto = 60000, fin = Math.floor(ahora / minuto) * minuto, inicio = fin - ventana * minuto;
  const datos = (puntos || []).filter((p) => p.t >= inicio - minuto && p.t + minuto <= fin);
  const salida = [];
  for (let i = 1; i < datos.length; i++) {
    if (datos[i].t - datos[i - 1].t !== minuto) continue;
    const a = datos[i - 1].c, b = datos[i].c;
    if (!(a > 0 && b > 0)) continue;
    salida.push({ t: datos[i].t + minuto, v: Math.abs(b / a - 1) * 10000 });
  }
  return salida.slice(-ventana);
}

// Monto negociado en la hora que cierra en cada punto (dólares de las últimas 60 velas), en la ventana de 3 días.
export function volumen1h(puntos, ahora) {
  const minuto = 60000, fin = Math.floor(ahora / minuto) * minuto, inicio = fin - 72 * 60 * minuto;
  const datos = puntos.filter((p) => p.t >= inicio - 60 * minuto && p.t + minuto <= fin);
  if (datos.length < 61) return [];
  const acum = [0];
  for (const p of datos) acum.push(acum[acum.length - 1] + (Number.isFinite(p.q) ? p.q : 0));
  const salida = [];
  for (let i = 60; i < datos.length; i++) {
    const t = datos[i].t + minuto;
    if (t < inicio || datos[i].t - datos[i - 60].t !== 60 * minuto) continue;
    salida.push({ t, v: +(acum[i + 1] - acum[i - 59]).toFixed(2) });
  }
  return salida;
}

// La erosión de sostener: para cada hora sostenida (1 a 72), la mediana y la franja 25-75 % de lo que dejó entrar
// en cualquier minuto de la historia y aguantar esas horas, con la fricción pagada. Es el mismo dibujo del SOX,
// calculado con la historia que la página tiene de este token.
export function erosionDeSostener(puntos, horas = 72, pasoMuestreo = 15) {
  const salida = [];
  const n = puntos.length;
  if (n < 24 * 60) return salida;
  for (let h = 1; h <= horas; h++) {
    const vals = [];
    for (let i = 0; i + h * 60 < n; i += pasoMuestreo) {
      const a = puntos[i].c, b = puntos[i + h * 60].c;
      if (a > 0 && b > 0) vals.push((b / a - 1) * 100 - 0.4);
    }
    if (vals.length < 8) break;
    vals.sort((x, y) => x - y);
    const q = (f) => vals[Math.min(vals.length - 1, Math.max(0, Math.round(f * (vals.length - 1))))];
    salida.push({ h, mediana: q(0.5), abajo: q(0.25), arriba: q(0.75) });
  }
  return salida;
}

// Los dos métodos de banda del Registro (28-dic-2026, pedido del dueño). El de arriba mide la banda sobre el rango
// de la ventana (k × rango); estos dos la miden sobre el eje, con un tanto por ciento fijo y sin rango:
//
//   precio  el método de `docs/metodo-sox.md`: eje = raíz de (máximo × mínimo) de la ventana —el punto medio en
//           logaritmo— y las dos rayas al 2 % del eje. Es el del registro del SOXL.
//   razón   el mismo, con la razón SOXL/SOXS y la banda del 4 %: es la medida vieja de esa misma raya, porque la
//           razón se mueve cerca del doble que el precio de una moneda. Lo usan los programas que corren, y el
//           registro del SOXL lo hornea al lado para poder comparar los dos conteos.
//
// La salida entra en la serie del ciclo: el cierre de un ciclo es el PR de la vela que lo cierra, no el de la
// anterior (en la banda por rango el último punto se quedaba una vela corto).

// La ventana deslizante de máximos y mínimos sobre los cierres.
function extremosDe(puntos, N) {
  const max = new Array(puntos.length), min = new Array(puntos.length);
  const colaMax = [], colaMin = [];
  for (let i = 0; i < puntos.length; i++) {
    const c = puntos[i].c;
    while (colaMax.length && puntos[colaMax[colaMax.length - 1]].c <= c) colaMax.pop();
    colaMax.push(i);
    while (colaMin.length && puntos[colaMin[colaMin.length - 1]].c >= c) colaMin.pop();
    colaMin.push(i);
    if (colaMax[0] <= i - N) colaMax.shift();
    if (colaMin[0] <= i - N) colaMin.shift();
    max[i] = puntos[colaMax[0]].c; min[i] = puntos[colaMin[0]].c;
  }
  return { max, min };
}

// Un ciclo por banda fija del eje: entra al cerrar por encima de la raya de arriba y sale al cerrar por debajo de
// la de abajo. Entre las dos no hay posición.
export function ciclosDePrecio(puntos, { ventana, pct }) {
  const N = Math.max(2, Math.floor(ventana));
  const ciclos = [];
  if (!puntos || puntos.length <= N) return { ciclos, estado: { dentro: false, p0: null, t0: null } };
  const { max, min } = extremosDe(puntos, N);
  let dentro = false, p0 = null, t0 = null;
  for (let i = N - 1; i < puntos.length; i++) {
    const p = puntos[i], eje = Math.sqrt(max[i] * min[i]);
    const arriba = eje * (1 + pct), abajo = eje * (1 - pct);
    if (!dentro && p.c > arriba) {
      dentro = true; p0 = p.c; t0 = p.t;
      ciclos.push({ t0, entrada: p0, pts: [[p.t, -0.4]], abierto: true, i0: i });
    } else if (dentro && p.c < abajo) {
      const c = ciclos[ciclos.length - 1];
      c.abierto = false; c.t1 = p.t; c.salida = p.c; c.i1 = i;
      c.cierre = +((p.c / p0 - 1) * 100 - 0.4).toFixed(4);
      c.pts.push([p.t, c.cierre]);
      dentro = false;
    } else if (dentro) {
      ciclos[ciclos.length - 1].pts.push([p.t, +((p.c / p0 - 1) * 100 - 0.4).toFixed(4)]);
    }
  }
  if (dentro && ciclos.length) { const c = ciclos[ciclos.length - 1]; c.t1 = puntos[puntos.length - 1].t; c.i1 = puntos.length - 1; c.cierre = c.pts[c.pts.length - 1][1]; }
  return { ciclos, estado: { dentro, p0, t0 } };
}

// El mismo ciclo, medido sobre la razón de las dos fichas: al cruzar la raya de arriba se tiene la primera y al
// cruzar la de abajo la segunda, así que el PR de cada ciclo es el cambio de la ficha que se tiene. `a` y `b` son
// las velas de las dos fichas, ya emparejadas por el minuto.
export function ciclosDeRazon(a, b, { ventana, pct }) {
  const N = Math.max(2, Math.floor(ventana));
  const ciclos = [];
  if (!a || !b || a.length <= N || a.length !== b.length) return { ciclos, estado: { dentro: false, ficha: null, t0: null } };
  const puntos = a.map((p, i) => ({ t: p.t, c: p.c / b[i].c, a: p.c, b: b[i].c }));
  const { max, min } = extremosDe(puntos, N);
  let dentro = false, ficha = null, p0 = null, t0 = null;
  const precio = (p, f) => (f === 'SOXL' ? p.a : p.b);
  for (let i = N - 1; i < puntos.length; i++) {
    const p = puntos[i], eje = Math.sqrt(max[i] * min[i]);
    const arriba = eje * (1 + pct), abajo = eje * (1 - pct);
    const sale = dentro && ((ficha === 'SOXL' && p.c < abajo) || (ficha === 'SOXS' && p.c > arriba));
    if (!dentro && (p.c > arriba || p.c < abajo)) {
      dentro = true; ficha = p.c > arriba ? 'SOXL' : 'SOXS'; p0 = precio(p, ficha); t0 = p.t;
      ciclos.push({ t0, ficha, entrada: p0, pts: [[p.t, -0.4]], abierto: true, i0: i });
    } else if (sale) {
      const c = ciclos[ciclos.length - 1];
      c.abierto = false; c.t1 = p.t; c.salida = precio(p, ficha); c.i1 = i;
      c.cierre = +((precio(p, ficha) / p0 - 1) * 100 - 0.4).toFixed(4);
      c.pts.push([p.t, c.cierre]);
      dentro = false;
    } else if (dentro) {
      ciclos[ciclos.length - 1].pts.push([p.t, +((precio(p, ficha) / p0 - 1) * 100 - 0.4).toFixed(4)]);
    }
  }
  if (dentro && ciclos.length) { const c = ciclos[ciclos.length - 1]; c.t1 = puntos[puntos.length - 1].t; c.i1 = puntos.length - 1; c.cierre = c.pts[c.pts.length - 1][1]; }
  return { ciclos, estado: { dentro, ficha, t0 } };
}
