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
// (19-dic-2026) Una sola versión: este archivo es lo que corre. Hasta aquí había dos Vigías, el del
// panel de Cloudflare y este, y cada uno tenía cosas que al otro le faltaban. Se juntaron. De lo que
// corría quedan la alternancia de la ficha y el turno de la tabla y del registro en memoria, sin
// escribir KV en cada vuelta; del repositorio queda el parte del 18-dic con sus avisos de nivel. El
// despliegue sale de este archivo: lo que se edite en el panel no cuenta hasta que esté aquí.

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
  // (17-dic-2026, regla del dueño) Estando en verde el borde que cuenta es el rojo, y estando en rojo
  // el borde que cuenta es el verde. La ficha en curso arranca por nivel y solo cambia al cruzar el
  // borde contrario, así que rozar el borde del propio lado ya no cuenta como ciclo nuevo. Es la misma
  // alternancia que aplica el generador del registro, y evita el falso cruce de las 19:08 de hoy.
  let ficha = null;
  let cAntes = null;
  for (let i = N - 1; i < minutos.length; i++) {
    let mn = Infinity, mx = -Infinity;
    for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
    const c = (mx + mn) / 2, h = (mx - mn) / 2;
    const franja15 = 2 * h;
    if (cAntes !== null) {
      const deAntes = lr[i - 1] - cAntes, deAhora = lr[i] - c;
      if (ficha === null) ficha = deAntes >= ARRIBA ? 1 : deAntes <= ABAJO ? -1 : deAntes >= 0 ? 1 : -1;
      const lado = ficha === 1
        ? (deAntes > ABAJO && deAhora <= ABAJO ? -1 : null)
        : (deAntes < ARRIBA && deAhora >= ARRIBA ? 1 : null);
      if (lado !== null) {
        ficha = lado;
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
// la palabra que se lee en los mensajes: el ciclo es verde o rojo (18-dic-2026, pedido del dueño);
// el valor interno sigue siendo verde/roja, que es lo que comparan las reglas.
const PALABRA = { verde: 'verde', roja: 'rojo' };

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

// La V del parte (27-dic-2026, pedido del dueño): el rango de la hora contra dos normas, las que publica la tabla
// de cruces. La del conjunto (la mediana de todas las horas de los últimos 14 días) dice si el mercado está muerto;
// la de su clase (esa misma hora y ese mismo tipo de día en esos 14 días), si esta hora es normal para su clase.
// En el renglón va primero el conjunto y después la clase. Sin tabla devuelve null y el renglón no sale; sin una
// de las dos normas, esa mitad sale null y se escribe un guion. Misma cuenta que el Executor.
export function cocienteVolatilidad(tablaTxt, velaIso, movHora) {
  if (!Number.isFinite(+movHora) || +movHora <= 0) return null;
  let t;
  try { t = JSON.parse(tablaTxt); } catch { return null; }
  if (!t) return null;
  const clase = t.volatilidadClase && t.volatilidadClase.horas;
  const conj = t.volatilidadConjunto ? +t.volatilidadConjunto.mediana : NaN;
  if (!clase && !Number.isFinite(conj)) return null;
  const ms = Date.parse(velaIso);
  let deClase = null;
  if (clase && Number.isFinite(ms)) {
    const local = new Date(ms - 4 * 3600000);   // hora de Caracas (UTC-4), la del bloque
    const dia = local.getUTCDay();
    const n = (clase[dia === 0 || dia === 6 ? 'finde' : 'semana'] || [])[local.getUTCHours()];
    if (Number.isFinite(+n) && +n > 0) deClase = +(+movHora / +n).toFixed(1);
  }
  const deConj = Number.isFinite(conj) && conj > 0 ? +(+movHora / conj).toFixed(1) : null;
  return { clase: deClase, conjunto: deConj };
}

// la tabla guardada en KV; si está vieja se baja (una vez al día como mucho y
// sin reintentar antes de una hora). Nunca rompe la vuelta: si falla, sigue la
// que había.
let tablaMemo = { at: 0 };
async function tablaVigente(env) {
  const guardada = await env.ESTADO.get('tabla');
  const generado = (() => { try { return Date.parse(JSON.parse(guardada).generado); } catch { return 0; } })();
  // la tabla se hornea una vez al día, pero el número de ciclo y los puestos tienen que ir al día:
  // se refresca cada media hora (15-dic-2026)
  if (guardada && Date.now() - generado < 30 * 60000) return guardada;
  // (17-dic-2026) Sin la clave de intento: el turno se lleva en memoria y a KV
  // solo se escribe cuando la tabla nueva es distinta de la guardada.
  if (Date.now() - tablaMemo.at < 3600000) return guardada;
  tablaMemo.at = Date.now();
  try {
    const r = await fetch(TABLA_URL);
    if (!r.ok) return guardada;
    const t = await r.text();
    JSON.parse(t);
    if (t !== guardada) await env.ESTADO.put('tabla', t);
    return t;
  } catch {
    return guardada;
  }
}

// El registro único de cruces (16-dic-2026, pedido del dueño): lo escribe cada pocos minutos un
// trabajo del repositorio con velas de Binance, la misma casa donde opera el Executor. De él leen
// la página, este aviso y el Executor, así que aquí ya no se anotan cruces propios: se leen los
// suyos. Se retiene en memoria para no bajarlo en cada vuelta; si la descarga falla sigue el guardado.
const REGISTRO_URL = 'https://osmancitov.github.io/hugo/mercado/fondos/monitor-sox/cruces.json';
// (17-dic-2026) El registro ya no se guarda en KV: se lee del repositorio y se
// retiene dos minutos en memoria. Antes se reescribía en KV casi en cada vuelta
// (dos put cada dos minutos) y eso solo ya pasaba de las 1.000 escrituras al día
// del plan gratis. En memoria no cuesta nada, y como el repositorio lo rehace
// cada pocos minutos, dos minutos de caché no atrasan nada.
let registroMemo = { txt: '', at: 0 };
async function registroVigente() {
  if (registroMemo.txt && Date.now() - registroMemo.at < 2 * 60000) return registroMemo.txt;
  try {
    const r = await fetch(REGISTRO_URL);
    if (!r.ok) return registroMemo.txt;
    const t = await r.text();
    JSON.parse(t);
    registroMemo = { txt: t, at: Date.now() };
    return t;
  } catch {
    return registroMemo.txt;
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

// El bloque del parte (19-dic-2026): el mismo del Executor, renglón por renglón y en el mismo orden.
// Arriba el emoji, la hora de la última vela leída, el ciclo y G; debajo, separado por una línea en
// blanco, PR/max, S/C, M/Q, Rank y T; después L/S. Lo único que no va es el saldo, que el Vigía no
// consulta. S es la salida (4 % del precio máximo llevado a puntos de PR) y C es el PR si la razón
// toca su borde, la misma cuenta del aviso de cercanía. Con `cambio` el bloque sale igual de entero
// y al final, tras la divisoria, el ciclo que empieza: el mensaje del cruce queda como el del Executor.
export function textoAviso(d, cambio) {
  const t = TITULO[d.estado];
  const raya = '\u2014';
  const menos = (v) => coma1(v).replace('-', '\u2212');
  const hay = (v) => v !== null && v !== undefined && Number.isFinite(+v);
  const pr = hay(d.pr) ? +d.pr : null;
  const prMax = hay(d.prMax) ? +d.prMax : null;
  const piso = hay(d.piso) ? +d.piso : null;
  const L = [t.emoji, '', fechaVela(d.vela)];
  // el ciclo no se repite en el mensaje del cruce: ahí va al final, con el ciclo que empieza
  if (Number.isFinite(d.ciclo) && !cambio) L.push(`Ciclo: ${d.ciclo}`);
  if (d.probs && d.probs.length >= 4) L.push(`G: ${d.probs[3]}/${d.probs[2]}`);
  L.push('');
  L.push(`PR/max: ${pr === null ? raya : pct(pr).replace('+', '')} / ${prMax === null ? raya : pct(prMax).replace('+', '')}`);
  // S: la salida, 4 % del precio máximo llevado a puntos de PR (18-dic-2026, la cuenta del Executor).
  const suelo = prMax === null ? null : +(prMax - 0.04 * (100 + prMax)).toFixed(1);
  // C: el PR en el piso, la misma cuenta del aviso de cercanía.
  const enPiso = pr === null || piso === null ? null : +(pr + (100 + pr + 0.4) * piso / 100).toFixed(1);
  L.push(`S/C: ${suelo === null ? raya : menos(suelo)} / ${enPiso === null ? raya : menos(enPiso)}`);
  L.push(`M/Q: ${hay(d.movHora) ? `${coma1(d.movHora)} %` : raya} / ${hay(d.montoHora) ? montoTxt(d.montoHora) : raya}`);
  // V (27-dic-2026): el movimiento de la hora contra su clase y contra el conjunto. Sin tabla no hay renglón;
  // sin una de las dos normas, esa mitad va con guion.
  if (d.vol) {
    const coc = (v) => (hay(v) ? `${coma1(v)}\u00d7` : raya);
    L.push(`V: ${coc(d.vol.conjunto)} \u00b7 ${coc(d.vol.clase)}`);
  }
  if (d.probs && d.probs.length >= 3) L.push(`Rank: ${puestoDe(d.probs[0], d.probs[2])} / ${puestoDe(d.probs[1], d.probs[2])}`);
  if (d.enZona) L.push(d.enZona);
  L.push('', `L/S: ${hay(d.pVerde) ? coma2(d.pVerde) : raya} / ${hay(d.pRoja) ? coma2(d.pRoja) : raya}`);
  if (cambio) L.push('', '---', '', `Inicio ciclo${Number.isFinite(d.ciclo) ? ' ' + d.ciclo : ''} ${PALABRA[d.estado]}`);
  return L.join('\n');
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

// Avisos de nivel de PR (18-dic-2026, pedido del dueño): cuando el ciclo alcanza 5, 10 y 15 puntos
// de PR, con un emoji propio y creciente para leer la escala de un golpe. Uno por nivel y por ciclo:
// el estado guarda el nivel mas alto ya avisado y solo sube, asi que oscilar alrededor del nivel no
// lo repite; al cambiar de color se rearma. Si el PR salta de golpe a un nivel alto, se anuncia el
// mas alto alcanzado y no los tres de golpe.
export const NIVELES_PR = [{ nivel: 15, emoji: '\u{1F7E3}' }, { nivel: 10, emoji: '\u{1F535}' }, { nivel: 5, emoji: '\u{1F7E1}' }];
export function avisoNivelPR(pr, previo) {
  const ya = Number.isFinite(+previo) ? +previo : 0;
  if (pr === null || pr === undefined || !Number.isFinite(+pr)) return { nivel: ya, avisar: 0 };
  const p = +pr;
  for (const { nivel } of NIVELES_PR) if (p >= nivel && nivel > ya) return { nivel, avisar: nivel };
  return { nivel: ya, avisar: 0 };
}

export function textoNivelPR(d, nivel, emoji) {
  const zona = d.estado === 'verde' ? 'Verde' : 'Rojo';
  const ciclo = Number.isFinite(d.ciclo) ? ` \u00b7 Ciclo ${d.ciclo}` : '';
  return [emoji, '', `${horaVela(d.vela)} \u00b7 ${zona}${ciclo}`, `PR: ${pct(d.pr)}`].join('\n');
}

export function textoCercania(d) {
  // (17-dic-2026, formato aprobado por el dueño) Cuatro líneas, sin nada más: el emoji naranja solo, la
  // fecha y la hora como en los reportes, el cambio que se aproxima con la flecha y, debajo, el PR de
  // ahora, el PR en el piso (la misma cuenta del S/C) y la distancia en por ciento.
  const zona = d.estado === 'verde' ? 'Verde' : 'Rojo';
  const hacia = d.estado === 'verde' ? 'Rojo' : 'Verde';
  const pr = d.pr === null || d.pr === undefined || !Number.isFinite(d.pr) ? null : d.pr;
  const piso = Number.isFinite(d.piso) ? d.piso : null;
  const enPiso = pr === null || piso === null ? null : pr + (100 + pr + 0.4) * piso / 100;
  const raya = '\u2014';
  const menos = (v) => coma1(v).replace('-', '\u2212');
  return [
    ':large_orange_circle:',
    fechaVela(d.vela),
    `${zona} \u2192 ${hacia}`,
    `PR: ${pr === null ? raya : menos(pr)} / ${enPiso === null ? raya : menos(enPiso)} / ${piso === null ? raya : coma1(Math.abs(piso))} %`,
  ].join(String.fromCharCode(10));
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
    // el rótulo es "T" (19-dic-2026, el mismo del Executor), sin decir el color:
    // el color ya lo dice el emoji de arriba
    d.enZona = min === null ? `T: más de ${horas(d.minutosVentana)}` : `T: ${horas(min)}`;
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
    // V: el rango de la hora contra su clase y contra el conjunto, de la misma tabla
    d.vol = cocienteVolatilidad(tablaTxt, d.vela, d.movHora);
    // Número de ciclo: el del registro único, el mismo que leen el Executor y la página.
    d.ciclo = cicloDe(await registroVigente(), d.ultimoCruce ? Date.parse(d.ultimoCruce.a) : null);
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
  // Aviso de nivel de PR: 5, 10 y 15, uno por nivel y por ciclo (al cambiar de color se rearma).
  const prNivelTxt = await env.ESTADO.get('aviso_pr');
  const prNivelPrev = cambio ? 0 : (prNivelTxt === null ? 0 : +prNivelTxt);
  const avisoPR = avisoNivelPR(cambio ? null : d.pr, prNivelPrev);
  if (avisoPR.nivel !== (prNivelTxt === null ? 0 : +prNivelTxt)) await env.ESTADO.put('aviso_pr', String(avisoPR.nivel));
  if (avisoPR.avisar) {
    const nivelPR = NIVELES_PR.find((x) => x.nivel === avisoPR.avisar);
    const rp = await slack(env, 'chat.postMessage', { channel: CANAL, text: textoNivelPR(d, avisoPR.avisar, nivelPR.emoji) });
    if (!rp.ok) return { ...d, slack: 'aviso de nivel fallo: ' + rp.error };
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
        const registroTxt = await registroVigente();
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
