// Vigía, paso 3 (6-dic-2026): corre solo en la nube (Cloudflare Worker, cron cada
// minuto) y avisa por Slack solo cuando el estado cambia (verde, roja o dormido).
// Misma decisión que vigia.mjs. La fuente original de precios bloquea las IPs de
// la nube, así que la versión nube lee la misma pareja en otro espejo con los
// mismos precios (diferencia menor a 0,1 %). Sin claves en el código: la dirección
// del aviso vive como secreto de la nube (SLACK_WEBHOOK_URL) y el último estado
// en un almacén de la nube (KV ESTADO). Visita manual: / devuelve el estado en
// JSON sin avisar; /tick corre la misma revisión del cron (avisaría si cambiara).
// Todo su mundo es esta carpeta: no lee ni toca nada del Observatorio.

const FUENTE = 'https://api.htx.com/market/history/kline';
const SIMBOLOS = { verde: 'soxlusdt', roja: 'soxsusdt' };
const N = 900;        // 15 horas en minutos
const EXTRA = 90;     // historia extra para ver el último cruce
const F = 0.3625;     // 36,25 % del semirrango
const PISO = 0.03;    // debajo de este grosor, dormido
const TOPE = 0.04;    // encima, franja fija
const FIJO = 0.02;    // franja fija: ±2 % sobre el eje

async function precios(simbolo) {
  const r = await fetch(`${FUENTE}?symbol=${simbolo}&period=1min&size=1000`);
  if (!r.ok) throw new Error(`la fuente respondió ${r.status} para ${simbolo}`);
  const k = await r.json();
  if (k.status !== 'ok' || !Array.isArray(k.data)) throw new Error(`la fuente no dio velas para ${simbolo}`);
  return new Map(k.data.map((v) => [v.id * 1000, +v.close]));
}

async function decidir() {
  const [verde, roja] = await Promise.all([precios(SIMBOLOS.verde), precios(SIMBOLOS.roja)]);
  const minutos = [...verde.keys()].filter((t) => roja.has(t)).sort((a, b) => a - b);
  if (minutos.length < N + 8) {
    return { estado: 'sin datos', detalle: `solo ${minutos.length} minutos alineados` };
  }
  const lr = minutos.map((t) => Math.log(verde.get(t) / roja.get(t)));
  let pos = 1, desde = null, ultimo = null, salida = null;
  for (let i = N - 1; i < minutos.length; i++) {
    let mn = Infinity, mx = -Infinity;
    for (let j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j]; }
    const c = (mx + mn) / 2, h = (mx - mn) / 2;
    const grosor = (Math.exp(c + F * h) - Math.exp(c - F * h)) / Math.exp(c);
    let modo, sube = false, baja = false;
    if (grosor < PISO) modo = 'apagado';
    else if (grosor > TOPE) { modo = 'fija'; sube = lr[i] >= c + Math.log(1 + FIJO); baja = lr[i] <= c + Math.log(1 - FIJO); }
    else { modo = 'variable'; sube = h > 0 && (lr[i] - c) / h >= F; baja = h > 0 && (lr[i] - c) / h <= -F; }
    const antes = pos;
    if (sube) pos = 1; else if (baja) pos = -1;
    if (pos !== antes) { desde = minutos[i]; ultimo = pos; }
    if (i === minutos.length - 1) {
      const eje = Math.exp(c), razon = Math.exp(lr[i]);
      const estado = grosor < PISO ? 'dormido' : pos === 1 ? 'verde' : 'roja';
      salida = {
        estado,
        modo,
        razon: +razon.toFixed(4),
        eje: +eje.toFixed(4),
        grosor: +(grosor * 100).toFixed(2) + ' %',
        franjaAlta: +((modo === 'fija' ? eje * (1 + FIJO) : Math.exp(c + F * h))).toFixed(4),
        franjaBaja: +((modo === 'fija' ? eje * (1 - FIJO) : Math.exp(c - F * h))).toFixed(4),
        ultimoCruce: desde ? { a: new Date(desde).toISOString(), hacia: ultimo === 1 ? 'verde' : 'roja' } : null,
        minutosLeidos: minutos.length,
        ahora: new Date().toISOString(),
      };
    }
  }
  return salida;
}

const AVISO = {
  verde: 'Vigía: cambia a verde',
  roja: 'Vigía: cambia a roja',
  dormido: 'Vigía: se durmió',
};

async function revisar(env) {
  const d = await decidir();
  if (!d || d.estado === 'sin datos') return d;
  const antes = await env.ESTADO.get('estado');
  if (antes !== d.estado) {
    await env.ESTADO.put('estado', d.estado);
    await fetch(env.SLACK_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: AVISO[d.estado] }),
    });
  }
  return d;
}

export default {
  // Visita manual: responde el estado actual en JSON (no avisa ni guarda).
  async fetch(request, env) {
    try {
      if (new URL(request.url).pathname === '/tick') {
        const d = await revisar(env);
        return Response.json({ revisado: true, d });
      }
      const d = await decidir();
      return Response.json(d);
    } catch (e) {
      return Response.json({ estado: 'sin datos', detalle: String(e) }, { status: 502 });
    }
  },
  // Cada minuto: decide, y solo avisa y guarda cuando el estado cambia.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(revisar(env));
  },
};
