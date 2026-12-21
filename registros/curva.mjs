import { alternarCruces } from '../mercado/fondos/monitor-sox/cruces-logicos.mjs';

// La curva de PR de todos los ciclos (15-dic-2026, pedido del dueño): cada ciclo arranca en su cruce, en −0,4,
// y no se encadena con el anterior. De lejos se ven los 161 de un golpe; la rueda acerca hasta el minuto y el
// arrastre mueve. Sin menús ni casillas: el zoom es la única herramienta.
const lienzo = document.getElementById('curva');
const nota = document.getElementById('curva-nota');
const ctx = lienzo.getContext('2d');

// La serie se pide con un reintento: si el archivo está a medio escribir (justo cuando se publica) la primera
// lectura falla y la segunda entra. Si las dos fallan, las cajitas dicen "sin dato" y la nota lo explica una vez,
// nunca un hueco vacío (15-dic-2026).
async function traeSerie() {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('../mercado/fondos/monitor-sox/curvas-todas.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('respuesta ' + r.status);
      const j = await r.json();
      if (!j || !Array.isArray(j.ciclos) || !j.ciclos.length) throw new Error('serie vacía');
      return j;
    } catch (e) {
      if (i === 1) return null;
      await new Promise((r) => setTimeout(r, 900));
    }
  }
}
const DATOS = await traeSerie();

if (!DATOS) {
  for (const id of ['primero', 'actual', 'verde', 'rojo', 'positivos', 'negativos', 'suma-positivos',
    'suma-negativos', 'compuesta-positivos', 'compuesta-negativos', 'suma-todos', 'producto-todos']) {
    const e = document.getElementById(id);
    if (e) e.textContent = 'sin dato';
  }
  const f = document.getElementById('factor-todos');
  if (f) f.textContent = 'sin dato';
  if (nota) nota.textContent = 'No se pudo leer la serie de los ciclos. Recarga en un momento y vuelve a intentarlo.';
} else {
  const ciclos = DATOS.ciclos.filter((c) => Array.isArray(c.pr) && c.pr.length > 1);
  // el eje X es el tiempo acumulado de la serie: cada ciclo ocupa sus minutos, uno detrás de otro
  let total = 0;
  function asignaEjes() {
    let acum = 0;
    for (const c of ciclos) { c.ini = acum; c.dur = c.pr.length; acum += c.dur; }
    total = acum;
  }
  asignaEjes();

  // Las cajitas, sobre la MISMA lista que dibuja la curva: los 161 ciclos, el abierto incluido, sin filtrar nada
  // (15-dic-2026, pedido del dueño: un caso aparte es lo que luego falla). Si el cierre del ciclo en curso cambia,
  // las cajitas cambian con él. Positivo es cierre mayor que cero; negativo, menor o igual. La compuesta multiplica
  // los factores (1 + cierre/100), no suma.
  const num = (v) => ((v > 0 ? '+' : '') + v.toLocaleString('es-VE', { maximumFractionDigits: 0 })).replace('-', '\u2212');
  const entero = (v) => v.toLocaleString('es-VE');
  const pone = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };
  function pintaCajitas() {
    const cierreDe = (c) => c.pr[c.pr.length - 1];
    const cierres = ciclos.map(cierreDe);
    const pos = cierres.filter((v) => v > 0);
    const neg = cierres.filter((v) => v <= 0);
    const suma = (a) => a.reduce((s, v) => s + v, 0);
    const compuesta = (a) => (a.reduce((p, v) => p * (1 + v / 100), 1) - 1) * 100;
    pone('verde', entero(ciclos.filter((c) => c.zona === 'verde').length));
    pone('rojo', entero(ciclos.filter((c) => c.zona === 'roja').length));
    pone('positivos', entero(pos.length));
    pone('negativos', entero(neg.length));
    pone('suma-positivos', num(suma(pos)) + ' %');
    pone('suma-negativos', num(suma(neg)) + ' %');
    pone('compuesta-positivos', num(compuesta(pos)) + ' %');
    pone('compuesta-negativos', num(compuesta(neg)) + ' %');
    pone('suma-todos', num(suma(cierres)) + ' %');
    pone('cuenta-todos', 'los ' + entero(ciclos.length) + ' ciclos dibujados, sumados');
    pone('producto-todos', num(compuesta(cierres)) + ' %');
    const factorTodos = cierres.reduce((p, v) => p * (1 + v / 100), 1);
    pone('factor-todos', 'factor ' + factorTodos.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · multiplicando los factores, en orden');
  }
  pintaCajitas();
  let vista = { x0: 0, x1: total };
  let arrastre = null;

  const ancho = () => lienzo.clientWidth || 1200;
  const alto = () => lienzo.clientHeight || 440;

  function escala() {
    // el rango vertical se ajusta a lo que se ve: de lejos los 161 ciclos, de cerca el detalle de uno
    let mn = Infinity, mx = -Infinity;
    for (const c of ciclos) {
      if (c.ini + c.dur < vista.x0 || c.ini > vista.x1) continue;
      for (const v of c.pr) { if (v < mn) mn = v; if (v > mx) mx = v; }
    }
    if (!Number.isFinite(mn)) { mn = -5; mx = 5; }
    const m = Math.max(0.6, (mx - mn) * 0.08);
    return { mn: mn - m, mx: mx + m };
  }

  function dibuja() {
    const W = ancho(), H = alto();
    const dpr = window.devicePixelRatio || 1;
    if (lienzo.width !== Math.round(W * dpr) || lienzo.height !== Math.round(H * dpr)) {
      lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const ML = 44, MR = 12, MT = 12, MB = 26;
    const { mn, mx } = escala();
    const X = (m) => ML + ((m - vista.x0) / (vista.x1 - vista.x0)) * (W - ML - MR);
    const Y = (v) => MT + (1 - (v - mn) / (mx - mn)) * (H - MT - MB);

    // rejilla y escala del eje vertical
    const paso = [0.5, 1, 2, 5, 10, 20, 50, 100].find((p) => (mx - mn) / p <= 8) || 200;
    ctx.font = '11px Lora, Georgia, serif';
    ctx.textBaseline = 'middle';
    for (let v = Math.ceil(mn / paso) * paso; v <= mx; v += paso) {
      const y = Y(v);
      ctx.strokeStyle = v === 0 ? '#9aa0ac' : '#323b52';
      ctx.lineWidth = v === 0 ? 1.3 : 1;
      ctx.beginPath(); ctx.moveTo(ML, y); ctx.lineTo(W - MR, y); ctx.stroke();
      ctx.fillStyle = '#b4bac6';
      ctx.textAlign = 'right';
      ctx.fillText((v > 0 ? '+' : '') + v.toFixed(paso < 1 ? 1 : 0), ML - 6, y);
    }

    // el fondo de cada ciclo, con el color de su ficha (verde SOXL, roja SOXS), como las bandas de la gráfica de
    // PR del monitor; el ciclo en curso va en dorado tenue (15-dic-2026, pedido del dueño)
    for (const c of ciclos) {
      if (c.ini + c.dur < vista.x0 || c.ini > vista.x1) continue;
      const a = X(c.ini), b = X(c.ini + c.dur);
      ctx.fillStyle = c.abierto ? 'rgba(194,161,90,0.20)' : (c.zona === 'verde' ? 'rgba(127,176,105,0.16)' : 'rgba(196,106,90,0.16)');
      ctx.fillRect(a, MT, Math.max(0.6, b - a), H - MT - MB);
      if (c.abierto) { ctx.strokeStyle = 'rgba(194,161,90,0.9)'; ctx.lineWidth = 1.4; ctx.strokeRect(a, MT, Math.max(0.6, b - a), H - MT - MB); }
    }

    // los ciclos: una polilínea por ciclo, con su separación
    const porPixel = (vista.x1 - vista.x0) / Math.max(1, W - ML - MR);
    ctx.save();
    ctx.beginPath(); ctx.rect(ML, MT, W - ML - MR, H - MT - MB); ctx.clip();
    for (const c of ciclos) {
      if (c.ini + c.dur < vista.x0 || c.ini > vista.x1) continue;
      // separador del ciclo
      const xs = X(c.ini);
      ctx.strokeStyle = '#2a3140'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xs, MT); ctx.lineTo(xs, H - MB); ctx.stroke();
      // la curva, muestreada a lo que cabe en pantalla
      const salto = Math.max(1, Math.floor(porPixel));
      ctx.beginPath();
      let primero = true;
      for (let i = 0; i < c.pr.length; i += salto) {
        const x = X(c.ini + i), y = Y(c.pr[i]);
        if (primero) { ctx.moveTo(x, y); primero = false; } else ctx.lineTo(x, y);
      }
      const xf = X(c.ini + c.pr.length - 1), yf = Y(c.pr[c.pr.length - 1]);
      ctx.lineTo(xf, yf);
      ctx.strokeStyle = c.abierto ? '#e0c07a' : '#7fb2e5';
      ctx.lineWidth = porPixel > 3 ? 1.6 : 1.1;
      ctx.stroke();
      // el punto donde muere el ciclo: verde puro si cerró por encima del cero, rojo puro si cerró por debajo
      const ultimo = c.pr[c.pr.length - 1];
      ctx.beginPath(); ctx.arc(xf, yf, 3, 0, Math.PI * 2);
      ctx.fillStyle = ultimo >= 0 ? '#00ff00' : '#ff0000';
      ctx.fill();
      ctx.strokeStyle = '#131722'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();

    // el número del ciclo cuando hay sitio para ponerlo
    const anchoCiclo = (c) => (c.dur / (vista.x1 - vista.x0)) * (W - ML - MR);
    ctx.fillStyle = '#9aa0ac'; ctx.textAlign = 'center';
    for (const [i, c] of ciclos.entries()) {
      if (c.ini + c.dur < vista.x0 || c.ini > vista.x1) continue;
      if (anchoCiclo(c) < 20) continue;
      ctx.fillText(String(i + 1), X(c.ini + c.dur / 2), H - MB + 13);
    }

  }

  function acerca(factor, xPixel) {
    const W = ancho(), ML = 44, MR = 12;
    const anchoVista = vista.x1 - vista.x0;
    const nuevo = Math.min(total, Math.max(20, anchoVista * factor));
    if (nuevo === anchoVista) return;
    const f = Math.min(1, Math.max(0, (xPixel - ML) / (W - ML - MR)));
    const centro = vista.x0 + anchoVista * f;
    let x0 = centro - nuevo * f;
    x0 = Math.max(0, Math.min(total - nuevo, x0));
    vista = { x0, x1: x0 + nuevo };
    dibuja();
  }

  lienzo.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = lienzo.getBoundingClientRect();
    acerca(e.deltaY > 0 ? 1.25 : 0.8, e.clientX - r.left);
  }, { passive: false });

  // Dos dedos: el pellizco acerca y aleja, y el punto que se pellizca se queda debajo de los dedos
  // (16-dic-2026, pedido del dueño: en el teléfono no hay rueda). Un dedo sigue arrastrando y con el ratón
  // todo queda como estaba: un puntero arrastra, la rueda acerca.
  const punteros = new Map();
  let pellizco = null;
  lienzo.addEventListener('pointerdown', (e) => {
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { lienzo.setPointerCapture(e.pointerId); } catch { /* un puntero sintético no se puede capturar */ }
    if (punteros.size === 2) {
      const [a, b] = [...punteros.values()];
      pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, medio: (a.x + b.x) / 2, vista: { ...vista } };
      arrastre = null;
      lienzo.classList.add('arrastrando');
      return;
    }
    if (punteros.size === 1) {
      arrastre = { x: e.clientX, vista: { ...vista } };
      lienzo.classList.add('arrastrando');
    }
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!punteros.has(e.pointerId)) return;
    punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const W = ancho(), ML = 44, MR = 12, util = Math.max(1, W - ML - MR);
    if (pellizco && punteros.size >= 2) {
      const [a, b] = [...punteros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const medio = (a.x + b.x) / 2;
      const anchoIni = pellizco.vista.x1 - pellizco.vista.x0;
      // separar los dedos encoge la ventana: se acerca; juntarlos la abre
      const nuevo = Math.max(0.5, Math.min(total, anchoIni * (pellizco.d / d)));
      const r = lienzo.getBoundingClientRect();
      const enVista = (x) => Math.min(1, Math.max(0, (x - r.left - ML) / util));
      const ancla = pellizco.vista.x0 + anchoIni * enVista(pellizco.medio);
      const x0 = Math.max(0, Math.min(total - nuevo, ancla - nuevo * enVista(medio)));
      vista = { x0, x1: x0 + nuevo };
      dibuja();
      return;
    }
    if (!arrastre) return;
    const porPixel = (arrastre.vista.x1 - arrastre.vista.x0) / util;
    const d = (e.clientX - arrastre.x) * porPixel;
    const anchoVista = arrastre.vista.x1 - arrastre.vista.x0;
    let x0 = Math.max(0, Math.min(total - anchoVista, arrastre.vista.x0 - d));
    vista = { x0, x1: x0 + anchoVista };
    dibuja();
  });
  const suelta = (e) => {
    if (e && e.pointerId !== undefined) punteros.delete(e.pointerId);
    if (punteros.size < 2) pellizco = null;
    if (punteros.size === 1) {
      // queda un dedo: sigue arrastrando desde donde está, sin saltar
      const [p] = [...punteros.values()];
      arrastre = { x: p.x, vista: { ...vista } };
    } else if (!punteros.size) {
      arrastre = null;
      lienzo.classList.remove('arrastrando');
    }
  };
  lienzo.addEventListener('pointerup', suelta);
  lienzo.addEventListener('pointercancel', suelta);
  lienzo.addEventListener('dblclick', () => { vista = { x0: 0, x1: total }; dibuja(); });
  window.addEventListener('resize', dibuja);
  dibuja();
  // Los cierres quedan a la vista del déficit de la banda, que cuenta victorias sobre esta misma lista y no vuelve
  // a bajar la serie (20-dic-2026). La cola viva avisa cuando añade un ciclo o mueve el que corre.
  window.__curva = { get ciclos() { return ciclos.length; }, get minutos() { return total; }, get vista() { return { ...vista }; },
    cierres: () => ciclos.map((c) => c.pr[c.pr.length - 1]), friccion: DATOS.friccion };

  // La cola viva (16-dic-2026, pedido del dueño): la serie se hornea una vez al día y el ciclo que corre se
  // quedaba congelado en el minuto del horneado. Aquí se estira con las velas de un minuto de Binance desde el
  // cruce del registro único —el mismo cruce que hornea la tabla— y se repinta pegado al minuto. Un cruce del
  // registro posterior al horneado cierra el tramo y abre el suyo, igual que en el monitor.
  const SIMBOLOS = { verde: 'SOXLBUSDT', roja: 'SOXSBUSDT' };
  async function velasDesde(t0) {
    const trae = async (sym) => {
      const out = [];
      let inicio = t0;
      while (out.length < 5000) {
        const r = await fetch('https://data-api.binance.vision/api/v3/klines?symbol=' + sym + '&interval=1m&startTime=' + inicio + '&limit=1000');
        if (!r.ok) break;
        const j = await r.json();
        if (!Array.isArray(j) || !j.length) break;
        out.push(...j);
        if (j.length < 1000) break;
        inicio = j[j.length - 1][0] + 60000;
      }
      return out;
    };
    const [l, s] = await Promise.all([trae(SIMBOLOS.verde), trae(SIMBOLOS.roja)]);
    const porT = new Map(l.map((v) => [v[0], +v[4]]));
    const salida = [];
    for (const v of s) if (porT.has(v[0])) salida.push({ t: v[0], l: porT.get(v[0]), s: +v[4] });
    // la vela del minuto en curso no entra
    return salida.sort((a, b) => a.t - b.t).filter((v) => v.t + 60000 <= Date.now());
  }
  const prDe = (v, zona, p0) => +((((zona === 'verde' ? v.l : v.s) / p0) - 1) * 100 - 0.4).toFixed(2);

  async function colaViva() {
    const abierto = ciclos.find((c) => c.abierto);
    if (!abierto || !Number.isFinite(abierto.t) || !(abierto.p0 > 0)) return;
    const registro = await fetch('../mercado/fondos/monitor-sox/cruces.json', { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const velas = await velasDesde(abierto.t);
    if (velas.length < 2) return;
    const nuevos = alternarCruces((registro?.cruces || []).filter(c => c.vela > abierto.t), abierto.zona)
      .map(c => ({t:c.vela,zona:c.a}));
    if (Number.isSafeInteger(registro?.ciclo)) {
      const e = document.getElementById('actual'); if (e) e.textContent = registro.ciclo.toLocaleString('es-VE');
      const f = document.getElementById('actual-fecha');
      const fecha = new Intl.DateTimeFormat('es-VE', {timeZone:'America/Caracas',day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
      if (f) f.textContent = 'abrió el ' + fecha.format(new Date(nuevos.at(-1)?.t ?? abierto.t));
    }
    const tramos = [{ t: abierto.t, zona: abierto.zona, p0: abierto.p0, ciclo: abierto },
      ...nuevos.map((c) => ({ t: c.t, zona: c.zona, p0: null, ciclo: null }))];
    for (const tr of tramos) {
      if (!(tr.p0 > 0)) {
        const v = velas.find((x) => x.t === tr.t);
        tr.p0 = v ? (tr.zona === 'verde' ? v.l : v.s) : null;
      }
    }
    for (let k = 0; k < tramos.length; k++) {
      const tr = tramos[k];
      if (!(tr.p0 > 0)) continue;
      const hasta = k + 1 < tramos.length ? tramos[k + 1].t : Infinity;
      const serie = velas.filter((v) => v.t >= tr.t && v.t <= hasta).map((v) => prDe(v, tr.zona, tr.p0));
      if (serie.length < 2) continue;
      const ciclo = tr.ciclo || { t: tr.t, zona: tr.zona, p0: tr.p0 };
      ciclo.pr = serie;
      ciclo.abierto = k === tramos.length - 1;
      if (!tr.ciclo) ciclos.push(ciclo);
    }
    const antes = total;
    asignaEjes();
    // si la vista no estaba acercada, sigue el final de la serie; si estaba acercada, se queda donde él la dejó
    if (Math.abs(vista.x1 - antes) < 1) vista = { x0: Math.max(0, total - (antes - vista.x0)), x1: total };
    pintaCajitas();
    dibuja();
    window.dispatchEvent(new Event('ciclos-cambiados'));
  }
  try { await colaViva(); } catch { /* sin cola queda lo horneado, que ya está dibujado */ }
  const alMinuto = () => {
    const falta = 60000 - (Date.now() % 60000) + 3000;
    setTimeout(async () => {
      try { await colaViva(); } catch { /* la vuelta siguiente reintenta */ }
      alMinuto();
    }, falta > 1000 ? falta : 1000);
  };
  alMinuto();
}
