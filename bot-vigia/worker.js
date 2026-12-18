// (16-dic-2026) El número de ciclo y la lista de cruces salen del registro único del repositorio:
// de él leen también la página y el Executor, y aquí ya no se anotan cruces propios.
// Vigía, paso 5 (9-dic-2026): corre solo en la nube (Cloudflare Worker, cron cada
// minuto) y mantiene UN mensaje en el canal que edita cada minuto con los datos
// vivos; al cambiar de color (verde o roja) suelta un mensaje nuevo que
// pasa a ser el que edita. Misma decisión que vigia.mjs. Las velas del método son
// de Binance (SOXLBUSDT y SOXSBUSDT, 1 minuto), la misma fuente del Monitor y del
// Executor, pero Binance bloquea a la nube: desde Cloudflare, data-api.binance.vision
// responde 403 y api.binance.com 451 (medido el 14-dic-2026), y ningún espejo público
// lo resuelve. Por eso esta versión lee la misma pareja en HTX, con precios
// equivalentes (hueco mediano 0,06 %, p90 0,15 %). Sin claves en
// el código: el token del bot vive como secreto de la nube (SLACK_TOKEN; el tubo
// /aviso firma con el suyo, EXECUTOR_TOKEN, para que el aviso salga con su cara) y el
// estado (estado, msg_ts, cuando) en un almacén de la nube (KV ESTADO). Visita
// manual: / devuelve el estado en JSON sin tocar Slack; /tick corre la misma
// revisión del cron.
// /aviso es un tubo para el Executor: recibe el bloque de texto ya armado (lo
// mismo que el Executor muestra en su pantalla) y una marca, "nuevo" o
// "refresco": publica un mensaje o edita el vivo. Aquí no se formatea nada. La
// llave se comprueba por su huella sha256 (secreto AVISO_HUELLA, una o varias
// separadas por comas, una por aparato), así que la llave misma no se guarda en
// ningún lado. Todo su mundo es esta carpeta: no lee
// ni toca nada del Observatorio.

const FUENTE = 'https://api.htx.com/market/history/kline';
const SIMBOLOS = { verde: 'soxlusdt', roja: 'soxsusdt' };
const CANAL = 'C0CQ2KEME2G';
const CANAL_EXECUTOR = 'C0CPUD7B8N9';   // canal del Executor (9-dic-2026): ahí van sus avisos
// Tabla de los últimos 30 cruces (11-dic-2026): la publica todos los días el
// trabajo "Tabla de cruces" del repositorio y aquí se guarda en KV. Con ella
// salen, pegadas a la PR, los dos puestos: cuántos de esos cruces cerraron en
// ese nivel o más y cuántos llegaron a ese nivel en su mejor momento. Se refresca una vez al día como mucho; si la descarga falla, queda
// la anterior y no se reintenta por una hora.
const TABLA_URL = 'https://osmancitov.github.io/hugo/mercado/fondos/monitor-sox/tabla-cruces.json';
const N = 900;        // 15 horas en minutos
// historia extra para ver el último cruce. Eran 90 minutos y no alcanzaban: la ventana empezaba dentro
// del ciclo anterior y el cruce que abrió el de ahora quedaba fuera, así que el color se quedaba en el
// guardado (15-dic-2026). Con 500 la ventana mira ocho horas atrás y el cruce entra.
const EXTRA = 500;
// Constantes del método, en un solo sitio (banda fija desde el 10-dic-2026, pedido del dueño):
//   FIJO = 0,04: la banda fija y el único disparo, a ±4 % del eje (8 % de borde a borde),
//   fijada directa por el dueño el 11-dic-2026.
// El ciclo queda abierto
// hasta que la razón cruza al otro lado, por estrecho que esté el rango.
const FIJO = 0.04;

async function precios(simbolo) {
  const r = await fetch(`${FUENTE}?symbol=${simbolo}&period=1min&size=${N + EXTRA}`);
  if (!r.ok) throw new Error(`la fuente respondió ${r.status} para ${simbolo}`);
  const k = await r.json();
  if (k.status !== 'ok' || !Array.isArray(k.data)) throw new Error(`la fuente no dio velas para ${simbolo}`);
  return new Map(k.data.map((v) => [v.id * 1000, { c: +v.close, v: +v.vol }]));
}

async function maxHastaCruce(simbolo, desdeMs) { let to = Math.floor(Date.now() / 1000); let mx = null; for (let pag = 0; pag < 4; pag++) { const r = await fetch(`${FUENTE}?symbol=${simbolo}&period=1min&size=2000&to=${to}`); if (!r.ok) break; const k = await r.json(); if (k.status !== 'ok' || !Array.isArray(k.data) || !k.data.length) break; let viejo = Infinity; for (const v of k.data) { const t = v.id * 1000; if (t >= desdeMs && (mx === null || +v.close > mx)) mx = +v.close; if (v.id < viejo) viejo = v.id; } if (viejo * 1000 <= desdeMs) break; to = viejo - 60; } return mx; } export async function decidir(desdeMs = null) { // maxHastaCruce: el maximo del ciclo cuando el cruce queda mas atras que la ventana (17-dic-2026)
  const [verde, roja] = await Promise.all([precios(SIMBOLOS.verde), precios(SIMBOLOS.roja)]);
  const minutos = [...verde.keys()].filter((t) => roja.has(t)).sort((a, b) => a - b);
  if (minutos.length < N + 8) {
    return { estado: 'sin datos', detalle: `solo ${minutos.length} minutos alineados` };
  }
  const lr = minutos.map((t) => Math.log(verde.get(t).c / roja.get(t).c));
  // Monto h y Mov. 1 h (9-dic-2026, la misma cuenta del Executor): lo
  // negociado por las dos monedas en los últimos 60 minutos y el ancho del rango
  // de esa hora relativo al eje, (máximo − mínimo) × 100 en logaritmo, la misma
  // medida del rango de 15 h. Sale de las velas que ya se bajan, sin otra consulta.
  let mn1 = Infinity, mx1 = -Infinity, monto = 0;
  for (let j = minutos.length - 60; j < minutos.length; j++) {
    if (lr[j] < mn1) mn1 = lr[j];
    if (lr[j] > mx1) mx1 = lr[j];
    monto += verde.get(minutos[j]).v + roja.get(minutos[j]).v;
  }
  const movHora = +((mx1 - mn1) * 100).toFixed(2);
  let pos = null, desde = null, ultimo = null, razonCruce = null, precioCruce = null, salida = null;
  // El cruce se busca como paso del borde de una vela a la siguiente, no como un estado que se
  // arrastra desde verde: si la ventana empieza en mitad de un ciclo rojo, el cruce de vuelta a
  // verde no cambiaba nada y el Vigía se quedaba con el color guardado para siempre (15-dic-2026).
  const ARRIBA = Math.log(1 + FIJO), ABAJO = Math.log(1 - FIJO);
  let cAntes = null;
  for (let i = N - 1; i < minutos.length; i++) {
    let mn = Infinity, mx = -Infinity;
    for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
    const c = (mx + mn) / 2, h = (mx - mn) / 2;
    const franja15 = 2 * h;
    if (cAntes !== null) {
      const deAntes = lr[i - 1] - cAntes, deAhora = lr[i] - c;
      // solo cuenta cuando cambia la ficha: volver a cruzar el mismo borde no es un ciclo nuevo
      const lado = deAntes < ARRIBA && deAhora >= ARRIBA ? 1
        : deAntes > ABAJO && deAhora <= ABAJO ? -1 : null;
      if (lado !== null && lado !== pos) {
        pos = lado; desde = minutos[i]; ultimo = lado; razonCruce = Math.exp(lr[i]);
        precioCruce = lado === 1 ? verde.get(minutos[i]).c : roja.get(minutos[i]).c;
      }
    }
    cAntes = c;
    if (i === minutos.length - 1) {
      const eje = Math.exp(c), razon = Math.exp(lr[i]); const deA = lr[i] - c; if (deA >= ARRIBA) pos = 1; else if (deA <= ABAJO) pos = -1; if (pos === null) pos = deA >= 0 ? 1 : -1; // lado por nivel, como el Executor (17-dic-2026)
      const estado = pos === 1 ? 'verde' : 'roja';
      const bandaAlta = eje * (1 + FIJO);
      const bandaBaja = eje * (1 - FIJO);
      const borde = pos === 1 ? bandaBaja : bandaAlta;
      const distancias = {
        verde: +((razon / bandaBaja - 1) * 100).toFixed(2),
        roja: +((1 - razon / bandaAlta) * 100).toFixed(2),
      };
      // El piso en PR (16-dic-2026, pedido del dueño): los puntos de PR que se mueve la ficha que se
      // tiene si la razón toca su borde, repartiendo igual entre las dos. Con f = borde / razón, cada
      // ficha se mueve (f - 1) / (f + 1); para la ficha que se tiene, el signo lo pone el lado.
      // Va siempre en negativo (16-dic-2026, pedido del dueño): el ciclo nunca cierra a favor, porque la
      // banda del otro lado siempre está contra la ficha que se tiene. Por encima del eje cierra cayendo; por
      // debajo cierra subiendo y la que pierde es la roja. En los dos lados el PR baja.
      const fPiso = (pos === 1 ? bandaBaja : bandaAlta) / razon;
      const piso = -Math.abs(+(((fPiso - 1) / (fPiso + 1)) * 100).toFixed(1));
      let maxDesde = null; if (desdeMs) { const desdeMax = Math.max(+desdeMs, minutos[0]); let mv = null, mr = null; for (let j = 0; j < minutos.length; j++) { if (minutos[j] < desdeMax) continue; const cv = verde.get(minutos[j]).c, cr = roja.get(minutos[j]).c; if (mv === null || cv > mv) mv = cv; if (mr === null || cr > mr) mr = cr; } maxDesde = { verde: mv, roja: mr, completo: +desdeMs >= minutos[0] }; } salida = {
        estado,
        distancia: distancias[pos === 1 ? 'verde' : 'roja'],
        distancias,
        piso, maxDesde,
        pVerde: verde.get(minutos[minutos.length - 1]).c,
        pRoja: roja.get(minutos[minutos.length - 1]).c,
        razon: +razon.toFixed(4),
        eje: +eje.toFixed(4),
        // el porcentaje que la razón lleva sobre el eje, con el mismo criterio
        // de la banda (un borde a eje × 1,04 se lee 4). Pedido del dueño,
        // 11-dic-2026: salió como tercer término del renglón R/E/P hasta que el
        // dueño lo quitó esa misma tarde; queda en el JSON, ya no en el bloque.
        porcentaje: +((razon / eje - 1) * 100).toFixed(1),
        franja15: +(franja15 * 100).toFixed(2) + ' %',
        bandaAlta: +bandaAlta.toFixed(4),
        bandaBaja: +bandaBaja.toFixed(4),
        borde,
        ultimoCruce: desde ? { a: new Date(desde).toISOString(), hacia: ultimo === 1 ? 'verde' : 'roja' } : null,
        // la razón en la vela del cruce (null si el cruce quedó más atrás que
        // la historia que se bajó): con ella sale la distancia recorrida
        razonCruce: razonCruce === null ? null : +razonCruce.toFixed(6),
        // el precio de la ficha que se tiene en la vela del cruce (null si el
        // cruce quedó más atrás que la historia que se bajó)
        precioCruce: precioCruce === null ? null : +precioCruce.toFixed(6),
        minutosLeidos: minutos.length,
        minutosVentana: minutos.length - (N - 1),
        movHora,
        montoHora: Math.round(monto),
        ahora: new Date().toISOString(),
        vela: new Date(minutos[minutos.length - 1]).toISOString(),
      };
    }
  }
  return salida;
}

const TITULO = {
  verde: { emoji: ':large_green_circle:' },
  roja: { emoji: ':red_circle:' },
};

// los dos puestos en el ranking de la tabla para una PR dada: [cierre, máximo,
// de cuántos]; null si no hay tabla o no hay PR. El puesto es cuántos cruces
// cerraron (o llegaron en su máximo) a ese nivel o más, más uno: el 1º es el
// mejor, y los que empatan comparten puesto. Misma cuenta que el Executor.
function probs(tablaTxt, pr) {
  if (!tablaTxt || pr === null || pr === undefined) return null;
  let t;
  try { t = JSON.parse(tablaTxt); } catch { return null; }
  if (!t || !Array.isArray(t.cruces) || !t.cruces.length) return null;
  const n = t.cruces.length;
  const cierre = t.cruces.filter((x) => +x.fin >= pr).length + 1;
  const max = t.cruces.filter((x) => +x.max >= pr).length + 1;
  // cuántos de esos ciclos cerraron en positivo (15-dic-2026, pedido del dueño):
  // el puesto solo dice algo si se sabe de cuántos ciclos buenos sale
  const positivos = t.cruces.filter((x) => +x.fin > 0).length;
  return [cierre, max, n, positivos];
}

// la tabla guardada en KV; si está vieja se baja (una vez al día como mucho y
// sin reintentar antes de una hora). Nunca rompe la vuelta: si falla, sigue la
// que había.
async function tablaVigente(env) {
  const guardada = await env.ESTADO.get('tabla');
  const generado = (() => { try { return Date.parse(JSON.parse(guardada).generado); } catch { return 0; } })();
  // la tabla se hornea una vez al día, pero el número de ciclo y los puestos tienen que ir al día:
  // se refresca cada media hora (15-dic-2026)
  if (guardada && Date.now() - generado < 30 * 60000) return guardada;
  const intento = +(await env.ESTADO.get('tabla_intento')) || 0;
  if (Date.now() - intento < 3600000) return guardada;
  await env.ESTADO.put('tabla_intento', String(Date.now()));
  try {
    const r = await fetch(TABLA_URL);
    if (!r.ok) return guardada;
    const t = await r.text();
    JSON.parse(t);
    await env.ESTADO.put('tabla', t);
    return t;
  } catch {
    return guardada;
  }
}

// El registro único de cruces (16-dic-2026, pedido del dueño): lo escribe cada pocos minutos un
// trabajo del repositorio con velas de Binance, la misma casa donde opera el Executor. De él leen
// la página, este aviso y el Executor, así que aquí ya no se anotan cruces propios: se leen los
// suyos. Se guarda en KV para no bajarlo en cada vuelta; si la descarga falla sigue el guardado.
const REGISTRO_URL = 'https://osmancitov.github.io/hugo/mercado/fondos/monitor-sox/cruces.json';
async function registroVigente(env) {
  const guardado = await env.ESTADO.get('registro');
  const generado = (() => { try { return Date.parse(JSON.parse(guardado).generado); } catch { return 0; } })();
  if (guardado && Date.now() - generado < 2 * 60000) return guardado;
  const intento = +(await env.ESTADO.get('registro_intento')) || 0;
  if (Date.now() - intento < 60000) return guardado;
  await env.ESTADO.put('registro_intento', String(Date.now()));
  try {
    const r = await fetch(REGISTRO_URL);
    if (!r.ok) return guardado;
    const t = await r.text();
    JSON.parse(t);
    await env.ESTADO.put('registro', t);
    return t;
  } catch {
    return guardado;
  }
}

// El número del ciclo en curso (16-dic-2026): el del registro único, más uno cuando el Vigía ya vio el
// cruce y el registro todavía no lo publicó. El aviso sale en el minuto del cruce y el registro se escribe
// cada quince minutos, así que entre los dos hace falta este puente, sin listas guardadas: manda la hora
// del cruce que el Vigía acaba de ver, solo si es más nueva que la última del registro y tiene menos de
// media hora, que es de sobra lo que tarda la lectura en publicarlo.
const PUENTE_MS = 30 * 60000;
function cicloDe(registroTxt, ultimoCruceVivo) {
  let j;
  try { j = JSON.parse(registroTxt); } catch { return null; }
  if (!j || !Number.isFinite(+j.ciclo)) return null;
  const velas = (j.cruces || []).map((c) => +c.vela).filter(Number.isFinite);
  const ultimo = velas.length ? Math.max(...velas) : 0;
  const vivo = Number.isFinite(+ultimoCruceVivo) ? +ultimoCruceVivo : null;
  const fresco = vivo !== null && vivo > ultimo && Date.now() - vivo < PUENTE_MS;
  return +j.ciclo + (fresco ? 1 : 0);
}

const coma1 = (x) => (+x).toFixed(1).replace('.', ',');
const coma2 = (x) => x.toFixed(2).replace('.', ',');
// el puesto en un ranking de n ciclos, sin pasarse nunca de n: cuando el valor
// queda por debajo de todos no hay puesto que dar y se dice "fuera" (15-dic-2026;
// antes salía 31º sobre una ventana de 30)
const puestoDe = (p, n) => (p > n ? 'fuera' : `${p}º`);
// el porcentaje de la razón sobre el eje: signo explícito en los dos sentidos
// (+ encima del eje, - debajo) y un decimal
const pct = (p) => {
  const s = Math.abs(p).toFixed(1).replace('.', ',');
  return (p < 0 && s !== '0,0' ? '-' : '+') + s;
};
// horas con un decimal, sin el ,0 cuando la cuenta da justa ("2 h", "2,5 h")
const horas = (min) => {
  const s = (min / 60).toFixed(1);
  return (s.endsWith('.0') ? s.slice(0, -2) : s).replace('.', ',') + ' h';
};
// lo negociado en la hora, como lo escribe el Executor: "$402 mil" o "$1,2 M"
const montoTxt = (m) => (m >= 1000000
  ? `$${(m / 1000000).toFixed(1).replace('.', ',')} M`
  : `$${Math.round(m / 1000)} mil`);

function horaLocal(ms, conSegundos) {
  const t = new Date(ms - 4 * 3600000); // hora de Caracas (UTC-4)
  let h = t.getUTCHours();
  const m = String(t.getUTCMinutes()).padStart(2, '0');
  const s = String(t.getUTCSeconds()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${h}:${m}${conSegundos ? ':' + s : ''} ${ampm}`;
}

// la hora de la última vela leída, la que decide: la hora sola, sin nada
// delante, y "atrasada" si esa vela no es la del minuto en curso (la vela
// sale del dato que ya se baja, sin pedir nada nuevo)
const MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']; function fechaVela(iso) { const ms = Date.parse(iso); const t = new Date((Number.isFinite(ms) ? ms : Date.now()) - 4 * 3600000); return `${MESES[t.getUTCMonth()]} ${t.getUTCDate()} \u00b7 ${horaVela(iso)}`; } function horaVela(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return horaLocal(Date.now(), false);
  const atras = Math.floor(ms / 60000) !== Math.floor(Date.now() / 60000);
  return horaLocal(ms, false) + (atras ? ' atrasada' : '');
}

// El bloque del mensaje vivo del Executor (9-dic-2026), todo menos el saldo:
// bloques separados por una línea en blanco, la hora de la última vela leída,
// el tiempo en la zona, precio y corte de cada color en la misma línea, lo
// negociado y el recorrido de la razón en la hora, y "Prox. cambio" en vez de
// "Cambio color". Con `cambio` el renglón del tiempo en la zona lleva el aviso
// del cruce.
function textoAviso(d, cambio) {
  const t = TITULO[d.estado];
  const lineas = [t.emoji, '', horaVela(d.vela)];
  // el número de ciclo, el mismo que llevan el Executor y la página (15-dic-2026, pedido del dueño)
  // al cambiar de color el mensaje anuncia el ciclo que empieza, con su número (18-dic-2026, pedido del dueño)
  if (cambio) lineas.push(`Inicio del ciclo${Number.isFinite(d.ciclo) ? ' ' + d.ciclo : ''} ${d.estado}`);
  else if (Number.isFinite(d.ciclo)) lineas.push(`Ciclo ${d.ciclo}`, ''); // el blanco separa la hora y el ciclo del bloque del PR (17-dic-2026)
  if (!cambio && d.enZona) {
    // precio real (11-dic-2026, pedido del dueño): va solo en su renglón, justo
    // debajo de la hora y encima del tiempo en la zona. Detrás van los dos
    // puestos de la tabla de cruces: el de cierre y el de máximo. Sin
    // precio de cruce guardado, un guion; sin tabla, solo la PR.
    const prTxt = d.pr === null || d.pr === undefined ? '—' : pct(d.pr);
    // los dos puestos sin el "de 30" (11-dic-2026, pedido del dueño: el total se
    // memoriza y estorba en la pantalla del teléfono). El puesto no puede pasarse
    // de la ventana: con la PR por debajo de todos, la cuenta daba 31º sobre 30
    // ciclos y el parte parecía hablar de dos conjuntos distintos (15-dic-2026).
    const pb = d.probs && d.probs.length >= 3
      ? ` · ${puestoDe(d.probs[0], d.probs[2])} / ${puestoDe(d.probs[1], d.probs[2])}` : '';
    lineas.push(`PR: ${prTxt}${pb}`); if (d.prMax !== null && d.prMax !== undefined) lineas.push(`PRmax: ${pct(d.prMax)}`);
    // de los ciclos de la ventana, cuántos cerraron en positivo (15-dic-2026, pedido
    // del dueño): la línea dice "Positivos: top 9" y nada más.
    if (d.probs && d.probs.length >= 4 && d.probs[3] > 0) lineas.push(`Positivos: top ${d.probs[3]}`);
    lineas.push(d.enZona);
  }
  lineas.push(
    '',
    // los dos precios en una sola línea con el rótulo "L/S" (11-dic-2026,
    // pedido del dueño: largo y corto), solo los precios: el corte aproximado al
    // próximo cruce se fue esa misma tarde. El porcentaje de la razón sobre el
    // eje va como tercer número desde el 13-dic-2026
    `L/S: ${coma2(d.pVerde)} / ${coma2(d.pRoja)} / ${pct(d.porcentaje)} %`,
    // la razón sola, debajo de los precios (11-dic-2026, pedido del dueño: el eje
    // no se escribe); el porcentaje ya no tiene renglón propio
    `Razón: ${coma2(d.razon)}`,
    '',
    // Movimiento y Monto (13-dic-2026, pedido del dueño): el rótulo ya no dice
    // que son de una hora
    `Mov: ${coma1(d.movHora)} %`,
    `Q: ${montoTxt(d.montoHora)}`,
  );
  // El piso en PR, siempre en negativo y con el rótulo "Piso:" como los demás (16-dic-2026, pedido del dueño)
  if (Number.isFinite(d.piso)) lineas.push(`Piso: ${coma1(d.piso).replace('-', '\u2212')} %`);
  return (() => { const L = [t.emoji, '', fechaVela(d.vela)]; if (cambio) L.push(`Inicio del ciclo${Number.isFinite(d.ciclo) ? ' ' + d.ciclo : ''} ${d.estado}`); else { if (Number.isFinite(d.ciclo)) L.push(`Ciclo: ${d.ciclo}`); if (d.probs && d.probs.length >= 4) L.push(`G: ${d.probs[3]}/${d.probs[2]}`); L.push(''); L.push(`PR: ${d.pr === null || d.pr === undefined ? '\u2014' : pct(d.pr).replace('+', '')} / ${d.prMax === null || d.prMax === undefined ? '\u2014' : pct(d.prMax).replace('+', '')}`); if (d.probs && d.probs.length >= 3) L.push(`Ranking: ${puestoDe(d.probs[0], d.probs[2])} / ${puestoDe(d.probs[1], d.probs[2])}`); if (d.enZona) L.push(d.enZona); } L.push('', `L/S: ${coma2(d.pVerde)} / ${coma2(d.pRoja)}`, '', `Mov: ${coma1(d.movHora)} %`, `Q: ${montoTxt(d.montoHora)}`); if (Number.isFinite(d.piso)) L.push(`Piso: ${coma1(d.piso).replace('-', '\u2212')} %`); return L.join('\n'); })();
}

// Aviso de cercania al cambio de color: mensaje NUEVO cuando el piso baja de 2
// puntos de PR y otro cuando baja de 1 (18-dic-2026: se fue el nivel de 3, que
// avisaba en cada oscilacion). Se rearma cuando la distancia vuelve a pasar de 3
// puntos. nivel guardado en KV: 0 = armado, 2 = ya aviso 2, 1 = ya aviso 1.
// Texto (10-dic-2026, pedido del dueño): el emoji solo en su línea, una línea en
// blanco, la hora de la última vela leída (la misma de los reportes) y debajo una
// sola línea con la distancia, abreviada como en el bloque vivo.
export function nivelAviso(piso, nivelPrev) {
  // Avisos de cercania (16-dic-2026; dos niveles desde el 18-dic-2026): en puntos de PR, los mismos
  // del piso, y dos niveles: 2 y 1. Se mira la magnitud, porque el piso siempre va en negativo. Cada
  // nivel se avisa una vez, al pasar de lejos a cerca; el 3 se queda solo como rearme, que es el
  // margen que evita el aviso repetido cuando el piso oscila.
  if (piso === null || piso === undefined || !Number.isFinite(+piso)) return { nivel: 0, avisar: 0 };
  const d = Math.abs(+piso);
  const previo = Number.isFinite(+nivelPrev) ? +nivelPrev : 0;
  if (d > 3) return { nivel: 0, avisar: 0 };
  const toca = d < 1 ? 1 : d < 2 ? 2 : 0;
  if (!toca) return { nivel: previo, avisar: 0 };
  if (previo === 0 || toca < previo) return { nivel: toca, avisar: toca };
  return { nivel: previo, avisar: 0 };
}

export function textoCercania(d) {
  // la zona va en el aviso (15-dic-2026, pedido del dueño): sin ella había que buscar el último
  // parte completo para saber dónde está. Zona, lo que falta para cambiar y la hora, nada más.
  const zona = d.estado === 'verde' ? 'Verde' : 'Roja';
  return [':warning:', '', `${horaVela(d.vela)} · ${zona}`, `Piso: ${coma1(d.piso).replace('-', '\u2212')} %`].join('\n');
}

async function slack(env, metodo, cuerpo, token) {
  const r = await fetch(`https://slack.com/api/${metodo}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token || env.SLACK_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  return r.json();
}

// huella sha256 en hexadecimal: de la llave que manda el Executor se guarda
// solo esto, nunca la llave
async function huella(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// comparación que no se corta en el primer carácter distinto
function iguales(a, b) {
  const x = String(a), y = String(b || '').toLowerCase();
  if (!x || x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
}

// AVISO_HUELLA puede traer varias huellas separadas por comas (una por
// aparato que corre el Executor); basta con que una coincida. Sin ninguna
// huella válida la ruta queda sin configurar.
function huellasDe(lista) {
  return String(lista || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
}

function huellaAceptada(h, lista) {
  const buscada = String(h || '').toLowerCase();
  if (!buscada) return false;
  return huellasDe(lista).some((x) => iguales(buscada, x));
}

// /aviso: tubo para el Executor. Recibe el bloque ya armado (lo mismo que el
// Executor muestra en su pantalla) y una marca: "corte" publica el texto como
// mensaje propio y suelta el vivo, "nuevo" publica un mensaje y se queda con
// él, "refresco" edita el vivo. Aquí no se formatea ni se decide nada. La llave se
// comprueba por su huella (AVISO_HUELLA, una o varias separadas por comas); sin
// huella configurada responde 503.
async function publicarAviso(request, env) {
  if (!huellasDe(env.AVISO_HUELLA).length) return Response.json({ ok: false, error: 'aviso sin configurar' }, { status: 503 });
  if (request.method !== 'POST') return Response.json({ ok: false, error: 'solo POST' }, { status: 405 });
  const clave = request.headers.get('x-aviso-clave') || '';
  if (!huellaAceptada(await huella(clave), env.AVISO_HUELLA)) {
    return Response.json({ ok: false, error: 'clave' }, { status: 401 });
  }
  let cuerpo;
  try { cuerpo = await request.json(); }
  catch { return Response.json({ ok: false, error: 'cuerpo' }, { status: 400 }); }
  const texto = String((cuerpo && cuerpo.texto) || '').slice(0, 3500);
  if (!texto.trim()) return Response.json({ ok: false, error: 'vacio' }, { status: 400 });
  const marca = cuerpo.marca === 'corte' ? 'corte' : cuerpo.marca === 'nuevo' ? 'nuevo' : 'refresco';
  const token = env.EXECUTOR_TOKEN || env.SLACK_TOKEN;
  if (marca === 'corte') {
    // el aviso de corte: el texto se publica como mensaje propio y el mensaje
    // vivo se suelta, para que el refresco siguiente abra uno nuevo
    const rc = await slack(env, 'chat.postMessage', { channel: CANAL_EXECUTOR, text: texto }, token);
    if (!rc.ok) return Response.json({ ok: false, error: rc.error }, { status: 502 });
    await env.ESTADO.delete('aviso_ts');
    return Response.json({ ok: true, accion: 'corte', ts: rc.ts });
  }
  const ts = await env.ESTADO.get('aviso_ts');
  if (marca === 'nuevo' || !ts) {
    const r = await slack(env, 'chat.postMessage', { channel: CANAL_EXECUTOR, text: texto }, token);
    if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: 502 });
    await env.ESTADO.put('aviso_ts', r.ts);
    return Response.json({ ok: true, accion: 'nuevo', ts: r.ts });
  }
  const r = await slack(env, 'chat.update', { channel: CANAL_EXECUTOR, ts, text: texto }, token);
  if (r.ok) return Response.json({ ok: true, accion: 'editado', ts });
  if (r.error === 'message_not_found' || r.error === 'channel_not_found') {
    const r2 = await slack(env, 'chat.postMessage', { channel: CANAL_EXECUTOR, text: texto }, token);
    if (!r2.ok) return Response.json({ ok: false, error: r2.error }, { status: 502 });
    await env.ESTADO.put('aviso_ts', r2.ts);
    return Response.json({ ok: true, accion: 'repuesto', ts: r2.ts });
  }
  return Response.json({ ok: false, error: r.error }, { status: 502 });
}

async function revisar(env) {
  const cuandoPrev = await env.ESTADO.get('cuando'); const d = await decidir(cuandoPrev ? +cuandoPrev : null);
  if (!d || d.estado === 'sin datos') return d;
  const [antes, msgTs, cuandoTxt, nivelTxt, cruceTxt, crucePrecioTxt] = await Promise.all([
    env.ESTADO.get('estado'), env.ESTADO.get('msg_ts'), env.ESTADO.get('cuando'),
    env.ESTADO.get('aviso_nivel'), env.ESTADO.get('cruce_razon'),
    env.ESTADO.get('cruce_precio'),
  ]);

  // El rango sigue filtrando cruces, pero dormir no es una zona del reporte.
  // Sin cruce en la ventana corta, manda el último color guardado, no el verde inicial del cálculo.
  const legado = antes !== 'verde' && antes !== 'roja';
  const anterior = legado ? await env.ESTADO.get('ultimo_color') : antes;
  const inicioAnterior = legado ? await env.ESTADO.get('ultimo_color_desde') : cuandoTxt;
  const color = d.ultimoCruce?.hacia || anterior;
  if (color !== 'verde' && color !== 'roja') return d;
  d.estado = color;
  const cambio = anterior != null && anterior !== color;
  d.distancia = d.distancias[color];
  // Tiempo en la zona, como lo cuenta el Executor: minutos seguidos con el mismo
  // estado, contados hacia atrás sobre las velas que ya se bajan. Esas velas
  // alcanzan para unos 100 minutos; si el cruce quedó más atrás, se usa la hora
  // del último cambio que el Vigía guarda al cambiar de zona, y si tampoco hay se
  // dice "más de" lo que alcanza la historia. Nunca se pide otra consulta.
  {
    const nombre = d.estado === 'verde' ? 'verde' : 'rojo';
    // La hora del último cambio que el Vigía guardó manda sobre la que sale de
    // las velas: la cuenta de velas solo mira los últimos ~100 minutos y arranca
    // en verde, así que inventa un cambio al principio de su ventana (14-dic-2026:
    // decía "Tiempo: 1,4 h" con la posición abierta desde las 9:46 pm de ayer).
    // Las velas quedan para cuando no hay nada guardado.
    let desde = anterior === color && inicioAnterior ? +inicioAnterior
      : (d.ultimoCruce && d.ultimoCruce.hacia === d.estado ? Date.parse(d.ultimoCruce.a) : null);
    const min = desde ? Math.max(0, Math.round((Date.now() - desde) / 60000)) : null;
    // el rótulo es "Tiempo" (11-dic-2026, pedido del dueño), sin decir el color:
    // el color ya lo dice el emoji de arriba
    d.enZona = min === null ? `t: más de ${horas(d.minutosVentana)}` : `t: ${horas(min)}`;
  }
  // Distancia recorrida desde el cruce (11-dic-2026, pedido del dueño): el cambio
  // de la razón desde el valor que tenía al cruzar, (razón de ahora / razón en el
  // cruce − 1) × 100, con signo y un decimal. No lleva fricción: es el movimiento
  // de la razón, no el resultado neto. El valor del cruce se guarda en KV al
  // cambiar de zona y se rearma de las velas cuando el cruce sigue en la historia
  // que ya se bajó; sin valor todavía, el bloque muestra un guion.
  {
    const guardado = cruceTxt && +cruceTxt > 0 ? +cruceTxt : null;
    const nuevo = d.razonCruce > 0 ? d.razonCruce : null;
    const base = cambio ? nuevo : (guardado !== null ? guardado : nuevo);
    d.desdeCruce = base === null ? null : +(((d.razon / base) - 1) * 100).toFixed(1);
    if (cambio) {
      // al cambiar de zona manda el cruce nuevo; si no se alcanza a ver, se
      // borra el valor viejo para no leerlo contra la zona equivocada
      if (nuevo !== null) await env.ESTADO.put('cruce_razon', String(nuevo));
      else await env.ESTADO.delete('cruce_razon');
    } else if (guardado === null && nuevo !== null) {
      await env.ESTADO.put('cruce_razon', String(nuevo));
    }
    // Precio real (11-dic-2026, pedido del dueño): el cambio del precio de la
    // ficha que se tiene (SOXL en verde, SOXS en roja) desde el cierre de la
    // vela del cruce, menos los 0,4 de fricción de la entrada. Sin voltear el
    // signo: la ficha que se tiene sube cuando va bien, sea verde o roja. Es el
    // número de la curva violeta del monitor sin el eje, y arranca en -0,4 en
    // el cruce. El precio del cruce se guarda en KV igual que la razón; sin
    // precio guardado ni alcanzable, el bloque muestra un guion.
    const guardadoP = crucePrecioTxt && +crucePrecioTxt > 0 ? +crucePrecioTxt : null;
    const nuevoP = d.precioCruce > 0 ? d.precioCruce : null;
    const baseP = cambio ? nuevoP : (guardadoP !== null ? guardadoP : nuevoP);
    const precioAhora = d.estado === 'verde' ? d.pVerde : d.pRoja;
    d.pr = baseP === null || !precioAhora ? null : +(((precioAhora / baseP) - 1) * 100 - 0.4).toFixed(1); { const ladoM = d.estado === 'verde' ? 'verde' : 'roja'; let mxM = d.maxDesde ? d.maxDesde[ladoM] : null; if (d.maxDesde && !d.maxDesde.completo) { const extra = await maxHastaCruce(d.estado === 'verde' ? SIMBOLOS.verde : SIMBOLOS.roja, cuandoPrev ? +cuandoPrev : 0); if (extra !== null && (mxM === null || extra > mxM)) mxM = extra; } if (cambio) mxM = precioAhora; d.prMax = baseP !== null && mxM > 0 ? +(((mxM / baseP) - 1) * 100 - 0.4).toFixed(1) : null; }
    if (cambio) {
      if (nuevoP !== null) await env.ESTADO.put('cruce_precio', String(nuevoP));
      else await env.ESTADO.delete('cruce_precio');
    } else if (guardadoP === null && nuevoP !== null) {
      await env.ESTADO.put('cruce_precio', String(nuevoP));
    }
    // los dos porcentajes de la tabla de cruces, con la PR del momento
    const tablaTxt = await tablaVigente(env);
    d.probs = probs(tablaTxt, d.pr);
    // Número de ciclo: el del registro único, el mismo que leen el Executor y la página.
    d.ciclo = cicloDe(await registroVigente(env), d.ultimoCruce ? Date.parse(d.ultimoCruce.a) : null);
  }
  // Aviso de cercania: se evalua en cada pasada (al cambiar de color se rearma).
  const nivelPrev = cambio ? 0 : (nivelTxt === null ? 0 : +nivelTxt);
  const aviso = nivelAviso(cambio ? null : d.piso, nivelPrev);
  if (aviso.nivel !== (nivelTxt === null ? 0 : +nivelTxt)) {
    await env.ESTADO.put('aviso_nivel', String(aviso.nivel));
  }
  if (aviso.avisar) {
    const ra = await slack(env, 'chat.postMessage', { channel: CANAL, text: textoCercania(d) });
    if (!ra.ok) return { ...d, slack: 'aviso de cercania fallo: ' + ra.error };
  }
  const cuando = cambio && d.ultimoCruce ? Date.parse(d.ultimoCruce.a)
    : inicioAnterior ? +inicioAnterior : (d.ultimoCruce ? Date.parse(d.ultimoCruce.a) : Date.now());
  const fijo = textoAviso(d, true);    // el del cruce: nace y nunca se edita
  const vivo = textoAviso(d, false);   // el que se edita cada minuto
  if (cambio) {
    await slack(env, 'chat.postMessage', { channel: CANAL, text: fijo });
    const r = await slack(env, 'chat.postMessage', { channel: CANAL, text: vivo });
    if (r.ok) {
      await Promise.all([
        env.ESTADO.put('estado', d.estado),
        env.ESTADO.put('msg_ts', r.ts),
        env.ESTADO.put('cuando', String(cuando)),
      ]);
    }
    return { ...d, slack: r.ok ? 'aviso nuevo + acompanante' : r.error };
  }
  if (!msgTs) {
    const r = await slack(env, 'chat.postMessage', { channel: CANAL, text: vivo });
    if (r.ok) {
      await Promise.all([
        env.ESTADO.put('estado', d.estado),
        env.ESTADO.put('msg_ts', r.ts),
        env.ESTADO.put('cuando', String(cuando)),
      ]);
    }
    return { ...d, slack: r.ok ? 'acompanante inicial' : r.error };
  }
  const r = await slack(env, 'chat.update', { channel: CANAL, ts: msgTs, text: vivo });
  if (r.ok && legado) await Promise.all([env.ESTADO.put('cuando', String(cuando)), env.ESTADO.put('estado', color)]);
  if (!r.ok && (r.error === 'message_not_found' || r.error === 'channel_not_found')) {
    const r2 = await slack(env, 'chat.postMessage', { channel: CANAL, text: vivo });
    if (r2.ok) await Promise.all([env.ESTADO.put('estado', color), env.ESTADO.put('cuando', String(cuando)), env.ESTADO.put('msg_ts', r2.ts)]);
    return { ...d, slack: r2.ok ? 'acompanante repuesto' : r2.error };
  }
  return { ...d, slack: r.ok ? 'editado' : r.error };
}

export default {
  // Visita manual: responde el estado actual en JSON (no toca Slack ni KV).
  async fetch(request, env) {
    try {
      const ruta = new URL(request.url).pathname;
      if (ruta === '/cruces') {
        // El registro único: los mismos cruces que leen la página y el Executor.
        const registroTxt = await registroVigente(env);
        let reg = null;
        try { reg = JSON.parse(registroTxt); } catch {}
        const cruces = reg && Array.isArray(reg.cruces) ? reg.cruces : [];
        const vivo = await decidir();
        const ciclo = cicloDe(registroTxt, vivo && vivo.ultimoCruce ? Date.parse(vivo.ultimoCruce.a) : null);
        return new Response(JSON.stringify({ ciclo, cruces }), {
          headers: {
            'content-type': 'application/json; charset=utf-8',
            'access-control-allow-origin': '*',
            'cache-control': 'no-store',
          },
        });
      }
      if (ruta === '/aviso') return await publicarAviso(request, env);
      if (ruta === '/tick') {
        const d = await revisar(env);
        return Response.json({ revisado: true, d });
      }
      const d = await decidir();
      return Response.json(d);
    } catch (e) {
      return Response.json({ estado: 'sin datos', detalle: String(e) }, { status: 502 });
    }
  },
  // Cada minuto: decide, edita el mensaje vivo o suelta uno nuevo si cambió.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(revisar(env));
  },
};

