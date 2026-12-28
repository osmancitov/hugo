// El registro de un token suelto (19-dic-2026): la misma página de Ciclos SOX, con los ciclos que salen de sus
// velas de 1 minuto y la banda de su lista de parámetros. La serie llega horneada del repositorio, como la del
// SOX (20-dic-2026): antes se bajaban 90.000 velas en el navegador y en el teléfono el registro tardaba. La
// curva, las cajas y el zoom son los mismos del registro del SOX.
import { TOKENS, tokenElegido } from '../mercado/fondos/monitor-sox/tokens.mjs';
// Las mismas dos gráficas del registro del SOX, con los ciclos de este token (20-dic-2026): el déficit de la banda
// y el tamaño de los cierres. Todo token del Registro las lleva, con la misma lectura.
import { pintaDeficit, pintaTamano } from './deficit-banda.mjs?v=2';
// Las dos cuentas del déficit, las mismas de las gráficas: la comparación las usa para poner los dos conteos juntos.
import { cuentaVictorias, cuentaCierres, cierresDe } from './curvas-banda.mjs';

const clave = tokenElegido();
const T = TOKENS[clave];
const lienzo = document.getElementById('curva-token');
const nota = document.getElementById('curva-token-nota');
const ctx = lienzo.getContext('2d');
const pone = (id, valor) => { const e = document.getElementById(id); if (e) e.textContent = valor; };
const fecha = (ms) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms));
const num = (v) => ((v > 0 ? '+' : '') + v.toLocaleString('es-VE', { maximumFractionDigits: 0 })).replace('-', '\u2212');
const entero = (v) => v.toLocaleString('es-VE');

// La serie se pide con un reintento: si el archivo está a medio escribir (justo cuando se publica) la primera
// lectura falla y la segunda entra. Si las dos fallan, las cajitas dicen «sin dato» y la nota lo explica una
// vez, nunca un hueco vacío (la misma regla del registro del SOX, 15-dic-2026).
async function traeSerie() {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch('../mercado/fondos/monitor-sox/registro-' + clave + '.json', { cache: 'no-store' });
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
  for (const id of ['e-primero', 'e-actual', 'e-positivos', 'e-negativos', 'e-suma-positivos', 'e-suma-negativos',
    'e-compuesta-positivos', 'e-compuesta-negativos', 'e-suma-todos', 'e-producto-todos']) {
    const e = document.getElementById(id);
    if (e) e.textContent = 'sin dato';
  }
  const f = document.getElementById('e-factor-todos');
  if (f) f.textContent = 'sin dato';
  nota.textContent = 'No se pudo leer la serie de los ciclos de ' + T.nombre + '. Recarga en un momento y vuelve a intentarlo.';
} else {
  const conCurva = DATOS.ciclos.filter((c) => Array.isArray(c.pr) && c.pr.length > 1);
  // el eje X es el tiempo acumulado de la serie: cada ciclo ocupa sus minutos, uno detrás de otro
  let acum = 0;
  for (const c of conCurva) { c.ini = acum; c.dur = c.pr.length; acum += c.dur; }
  const total = acum;
  // La banda se cuenta por lo que mide, no por la k de la lista (28-dic-2026): el SOXL pasó al método de precio.
  const banda = DATOS.banda || T.banda;
  const metodo = banda.modo === 'fijo'
    ? 'eje en el punto medio del rango en logaritmo, raya fija al ' + String(+(banda.valor * 100).toFixed(2)).replace('.', ',') + ' % del precio'
    : 'banda k ' + String(banda.valor).replace('.', ',') + ' × rango';
  const descripcion = 'banda de ' + Math.round(T.ventana / 60) + ' h (' + entero(T.ventana) + ' velas), ' + metodo +
    ' · fricción ' + String(DATOS.friccion ?? 0.4).replace('.', ',') + ' %';
  nota.textContent = conCurva.length + ' ciclos dibujados · ' + entero(DATOS.velas) + ' velas de 1 minuto · ventana de ' +
    Math.round(T.ventana / 60) + ' h, ' + (banda.modo === 'fijo' ? 'banda fija del ' + String(+(banda.valor * 100).toFixed(2)).replace('.', ',') + ' % del precio' : 'banda k ' + String(banda.valor).replace('.', ',') + ' × rango');

  const cierres = conCurva.filter((c) => !c.abierto).map((c) => c.pr[c.pr.length - 1]);
  const pos = cierres.filter((v) => v > 0), neg = cierres.filter((v) => v <= 0);
  const suma = (a) => a.reduce((s, v) => s + v, 0);
  const compuesta = (a) => (a.reduce((p, v) => p * (1 + v / 100), 1) - 1) * 100;
  pone('e-primero', '1');
  pone('e-primero-fecha', 'abrió el ' + fecha(conCurva[0].t0));
  const abierto = conCurva.find((c) => c.abierto);
  pone('e-actual', entero(conCurva.length));
  pone('e-actual-fecha', abierto ? 'abrió el ' + fecha(abierto.t0) : 'fuera de la banda: el último cerró el ' + fecha(conCurva[conCurva.length - 1].t1));
  pone('e-positivos', entero(pos.length));
  pone('e-negativos', entero(neg.length));
  pone('e-suma-positivos', num(suma(pos)) + ' %');
  pone('e-suma-negativos', num(suma(neg)) + ' %');
  pone('e-compuesta-positivos', num(compuesta(pos)) + ' %');
  pone('e-compuesta-negativos', num(compuesta(neg)) + ' %');
  pone('e-suma-todos', num(suma(cierres)) + ' %');
  pone('e-cuenta-todos', 'los ' + entero(conCurva.length) + ' ciclos dibujados, sumados');
  const factor = cierres.reduce((p, v) => p * (1 + v / 100), 1);
  pone('e-producto-todos', num(compuesta(cierres)) + ' %');
  pone('e-factor-todos', 'factor ' + factor.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' · multiplicando los factores, en orden');
  const datosGrafica = {
    cierres,
    token: clave,
    friccion: DATOS.friccion,
    ventana: DATOS.ventana,
    k: DATOS.k,
  };
  pintaDeficit({ ...datosGrafica, descripcion, lienzo: document.getElementById('deficit-token'), nota: document.getElementById('deficit-token-nota') });
  pintaTamano({ ...datosGrafica, descripcion, lienzo: document.getElementById('tamano-token'), nota: document.getElementById('tamano-token-nota') });

  // La comparación con la razón (28-dic-2026): la llevan los tokens que declaran su banda de registro, que son los
  // dos del par; la serie de la razón es una sola por familia y la leen las dos páginas.
  if (T.registro) {
    const otra = await traeRazon();
    if (otra) pintaComparacion(otra, cierres, conCurva);
  }

  let vista = { x0: 0, x1: total };
  let arrastre = null;
  const ancho = () => lienzo.clientWidth || 1200;
  const alto = () => lienzo.clientHeight || 440;
  function escala() {
    let mn = Infinity, mx = -Infinity;
    for (const c of conCurva) {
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
    if (lienzo.width !== Math.round(W * dpr) || lienzo.height !== Math.round(H * dpr)) { lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const ML = 44, MR = 12, MT = 12, MB = 26;
    const { mn, mx } = escala();
    const X = (m) => ML + ((m - vista.x0) / (vista.x1 - vista.x0)) * (W - ML - MR);
    const Y = (v) => MT + (1 - (v - mn) / (mx - mn)) * (H - MT - MB);
    const paso = [0.5, 1, 2, 5, 10, 20, 50, 100].find((p) => (mx - mn) / p <= 8) || 200;
    ctx.font = '11px Lora, Georgia, serif';
    ctx.textBaseline = 'middle';
    for (let v = Math.ceil(mn / paso) * paso; v <= mx; v += paso) {
      const y = Y(v);
      ctx.strokeStyle = v === 0 ? '#9aa0ac' : '#323b52';
      ctx.lineWidth = v === 0 ? 1.3 : 1;
      ctx.beginPath(); ctx.moveTo(ML, y); ctx.lineTo(W - MR, y); ctx.stroke();
      ctx.fillStyle = '#b4bac6'; ctx.textAlign = 'right';
      ctx.fillText((v > 0 ? '+' : '') + v.toFixed(paso < 1 ? 1 : 0), ML - 6, y);
    }
    for (const c of conCurva) {
      if (c.ini + c.dur < vista.x0 || c.ini > vista.x1) continue;
      const a = X(c.ini), b = X(c.ini + c.dur);
      ctx.fillStyle = c.abierto ? 'rgba(194,161,90,0.20)' : 'rgba(59,74,99,0.28)';
      ctx.fillRect(a, MT, Math.max(0.6, b - a), H - MT - MB);
      if (c.abierto) { ctx.strokeStyle = 'rgba(194,161,90,0.9)'; ctx.lineWidth = 1.4; ctx.strokeRect(a, MT, Math.max(0.6, b - a), H - MT - MB); }
    }
    const porPixel = (vista.x1 - vista.x0) / Math.max(1, W - ML - MR);
    ctx.save();
    ctx.beginPath(); ctx.rect(ML, MT, W - ML - MR, H - MT - MB); ctx.clip();
    for (const c of conCurva) {
      if (c.ini + c.dur < vista.x0 || c.ini > vista.x1) continue;
      const xs = X(c.ini);
      ctx.strokeStyle = '#2a3140'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xs, MT); ctx.lineTo(xs, H - MB); ctx.stroke();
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
      const ultimo = c.pr[c.pr.length - 1];
      ctx.beginPath(); ctx.arc(xf, yf, 3, 0, Math.PI * 2);
      ctx.fillStyle = ultimo >= 0 ? '#00ff00' : '#ff0000';
      ctx.fill();
      ctx.strokeStyle = '#131722'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
    const anchoCiclo = (c) => (c.dur / (vista.x1 - vista.x0)) * (W - ML - MR);
    ctx.fillStyle = '#9aa0ac'; ctx.textAlign = 'center';
    for (const [i, c] of conCurva.entries()) {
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
  lienzo.addEventListener('pointerdown', (e) => {
    arrastre = { x: e.clientX, vista: { ...vista } };
    try { lienzo.setPointerCapture(e.pointerId); } catch { /* un puntero sintético no se puede capturar */ }
    lienzo.classList.add('arrastrando');
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (!arrastre) return;
    const W = ancho(), ML = 44, MR = 12, util = Math.max(1, W - ML - MR);
    const porPixel = (arrastre.vista.x1 - arrastre.vista.x0) / util;
    const d = (e.clientX - arrastre.x) * porPixel;
    const anchoVista = arrastre.vista.x1 - arrastre.vista.x0;
    const x0 = Math.max(0, Math.min(total - anchoVista, arrastre.vista.x0 - d));
    vista = { x0, x1: x0 + anchoVista };
    dibuja();
  });
  const suelta = () => { arrastre = null; lienzo.classList.remove('arrastrando'); };
  lienzo.addEventListener('pointerup', suelta);
  lienzo.addEventListener('pointercancel', suelta);
  lienzo.addEventListener('dblclick', () => { vista = { x0: 0, x1: total }; dibuja(); });
  window.addEventListener('resize', dibuja);
  dibuja();
}

// La serie de la razón (28-dic-2026): el mismo recorrido medido sobre SOXL/SOXS con la banda del 4 %, que es la
// medida vieja de la raya de precio. La hornea el mismo programa que la serie del token, una sola por familia, y va
// al lado de ella. Cada ciclo trae la ficha que se tenía, para que cada página compare con los suyos.
async function traeRazon() {
  try {
    const r = await fetch('../mercado/fondos/monitor-sox/registro-' + T.familia + '-razon.json', { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    return j && Array.isArray(j.ciclos) && j.ciclos.length > 1 ? j : null;
  } catch { return null; }
}

// Los dos conteos, uno al lado del otro: los ciclos, los cierres y las dos curvas del déficit, con el método de
// precio —el de la página— y con el de la razón que usan los programas. Donde los dos abren en la misma vela, el de
// precio replica al mixto; donde se separan, ahí está lo que el espejo no tiene de perfecto.
function pintaComparacion(serie, cierresPrecio, ciclosPrecio) {
  const seccion = document.getElementById('comparacion');
  if (!seccion) return;
  // La página del verde se compara con los ciclos verdes de la razón y la del rojo con los rojos: es la parte de la
  // cuenta del mixto que le toca a esta ficha. El total del par va en la nota, para que se vea el otro lado.
  const ficha = T.inversa ? 'SOXS' : 'SOXL';
  const todos = serie.ciclos.filter((c) => Array.isArray(c.pr) && c.pr.length > 1);
  const suyos = todos.filter((c) => c.ficha === ficha);
  const ciclosRazon = suyos.length > 1 ? suyos : todos;
  const cierresRazon = cierresDe(ciclosRazon);
  if (cierresRazon.length < 2) return;

  const cifras = (cierres, ciclos) => {
    const pos = cierres.filter((v) => v > 0), neg = cierres.filter((v) => v <= 0);
    const d = cuentaVictorias(cierres), t = cuentaCierres(cierres);
    const ultimo = (s) => (s.length ? s[s.length - 1].pct : null);
    const suma = (a) => a.reduce((s, v) => s + v, 0);
    const compuesta = (a) => (a.reduce((p, v) => p * (1 + v / 100), 1) - 1) * 100;
    const orden = cierres.slice().sort((a, b) => a - b);
    return {
      ciclos: ciclos.filter((c) => Array.isArray(c.pr) && c.pr.length > 1).length,
      abiertos: ciclos.filter((c) => c.abierto).length,
      positivos: pos.length, negativos: neg.length,
      victorias: d.referencia, v7: ultimo(d.ventana7), v30: ultimo(d.ventana),
      suma: suma(cierres), compuesta: compuesta(cierres),
      mediana: orden[Math.floor(orden.length / 2)],
      peor: orden[0], mejor: orden[orden.length - 1],
      tamano: t.referencia, tam7: ultimo(t.ventana7), tam30: ultimo(t.ventana),
    };
  };

  const P = cifras(cierresPrecio, ciclosPrecio);
  const R = cifras(cierresRazon, ciclosRazon);
  const pct = (v, dec = 2) => (v === null || v === undefined ? '—'
    : (v > 0 ? '+' : '') + v.toLocaleString('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace('-', '\u2212') + ' %');
  const cuenta = (v) => entero(v);
  const filas = [
    ['Ciclos dibujados', cuenta(P.ciclos), cuenta(R.ciclos)],
    ['En curso al cerrar la serie', cuenta(P.abiertos), cuenta(R.abiertos)],
    ['Positivos', cuenta(P.positivos), cuenta(R.positivos)],
    ['Negativos', cuenta(P.negativos), cuenta(R.negativos)],
    ['Victorias (la referencia)', pct(P.victorias, 1), pct(R.victorias, 1)],
    ['Ventana de 7 (victorias)', pct(P.v7, 1), pct(R.v7, 1)],
    ['Ventana de 30 (victorias)', pct(P.v30, 1), pct(R.v30, 1)],
    ['Suma de los cierres', pct(P.suma), pct(R.suma)],
    ['Compuesta de los cierres', pct(P.compuesta), pct(R.compuesta)],
    ['Cierre mediano', pct(P.mediana), pct(R.mediana)],
    ['Peor cierre', pct(P.peor), pct(R.peor)],
    ['Mejor cierre', pct(P.mejor), pct(R.mejor)],
    ['Tamaño medio del cierre', pct(P.tamano), pct(R.tamano)],
    ['Ventana de 7 (tamaño)', pct(P.tam7), pct(R.tam7)],
    ['Ventana de 30 (tamaño)', pct(P.tam30), pct(R.tam30)],
  ];
  const tabla = document.getElementById('comparacion-tabla');
  if (tabla) {
    tabla.innerHTML = '<table><thead><tr><th></th><th>Precio · 2 %</th><th>Razón · 4 %</th></tr></thead><tbody>'
      + filas.map(([rotulo, a, b]) => '<tr><th scope="row">' + rotulo + '</th><td>' + a + '</td><td>' + b + '</td></tr>').join('')
      + '</tbody></table>';
  }

  // Dónde se pegan y dónde se separan: la apertura de cada ciclo de precio contra el cruce más cercano de la razón.
  const cruces = ciclosRazon.map((c) => c.t0);
  const misma = ciclosPrecio.filter((c) => cruces.includes(c.t0)).length;
  const en = (min) => ciclosPrecio.filter((c) => cruces.some((t) => Math.abs(t - c.t0) <= min * 60000)).length;
  const notaCmp = document.getElementById('comparacion-nota');
  if (notaCmp) {
    const otro = ficha === 'SOXL' ? 'SOXS' : 'SOXL';
    notaCmp.textContent = 'El método de precio abre ' + cuenta(P.ciclos) + ' ciclos sobre ' + T.nombre + ' y la razón '
      + cuenta(R.ciclos) + ' con esta misma ficha (' + cuenta(todos.length) + ' en todo el par, los otros '
      + cuenta(todos.length - R.ciclos) + ' con la ' + otro + '): ' + (misma === 1 ? '1 abre' : cuenta(misma) + ' abren') + ' en la misma vela, '
      + cuenta(en(5)) + ' en los cinco minutos y ' + cuenta(en(60)) + ' dentro de la hora. El de precio se queda fuera'
      + ' entre la venta y la compra siguiente; la razón nunca sale del mercado, porque en cada cruce cambia de ficha.';
  }

  pintaDeficit({
    cierres: cierresRazon, token: clave, friccion: serie.friccion, ventana: serie.ventana,
    descripcion: 'la razón ' + (serie.par || 'SOXL / SOXS') + ' con la ficha ' + ficha + ' a ' + Math.round((serie.ventana || 900) / 60)
      + ' h (' + entero(serie.ventana || 900) + ' velas), eje en el punto medio del rango en logaritmo y raya fija al 4 % del eje · fricción 0,4 %',
    lienzo: document.getElementById('deficit-razon'), nota: document.getElementById('deficit-razon-nota'),
  });
  pintaTamano({
    cierres: cierresRazon, token: clave, friccion: serie.friccion, ventana: serie.ventana,
    descripcion: 'la razón ' + (serie.par || 'SOXL / SOXS') + ' con la ficha ' + ficha + ' a ' + Math.round((serie.ventana || 900) / 60)
      + ' h (' + entero(serie.ventana || 900) + ' velas), eje en el punto medio del rango en logaritmo y raya fija al 4 % del eje · fricción 0,4 %',
    lienzo: document.getElementById('tamano-razon'), nota: document.getElementById('tamano-razon-nota'),
  });
  seccion.hidden = false;
}
