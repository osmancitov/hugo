// Relieve del día: la curva 3D del registro real, una cresta por activo. Proyección y dibujo locales, sin dependencias externas.
// Las tomas se leen directamente de GitHub; actualizar datos no requiere desplegar este módulo.
import { terrenoDia } from './app/modulos/intradia-datos.mjs';
import { COLORES_LECTURA, colorMovimiento } from './app/modulos/colores-lectura.mjs';
export { colorMovimiento } from './app/modulos/colores-lectura.mjs';
const { verde: VERDE, rojo: ROJO, gris: GRIS } = COLORES_LECTURA;
// Franja seleccionada: el mismo tono de cada color con la saturacion al tope (HLS), sin aclarar hacia el blanco.
// rojo #b73d40 -> #ff0a10 y verde #25855c -> #00c470 (mismo matiz, saturacion 100%); el gris solo sube un poco su luz.
const INTENSOS = { [COLORES_LECTURA.rojo]: '#ff0a10', [COLORES_LECTURA.verde]: '#00c470', [COLORES_LECTURA.gris]: '#a5abb5', transparent: 'transparent' };
const ORO = '#c2a15a';
// Escala de color de la altura: simétrica y relativa (26-nov-2026). El tope es el mayor valor absoluto del relieve (positivo o negativo) y marca el brillo máximo en ambos signos; sin dato, 15 % por defecto.
export const colorAltura = (a, tope = 15) => { const t = Math.min(1, Math.abs(a) / tope), v = a === 0 ? 0 : Math.round(56 + 199 * t), h = (n) => n.toString(16).padStart(2, '0'); return a < 0 ? `#${h(v)}0000` : `#00${h(v)}00`; }; // cero negro; desde ±0,5 % ya se ve color
// Tope de la escala: el mayor valor absoluto, sin piso (un día casi plano también alcanza el brillo máximo). Solo si todo es cero exacto se usa 1 para no dividir entre cero; el cero sigue negro.
export const topeAltura = (alturas) => { const m = Math.max(0, ...alturas.map(Math.abs)); return m > 0 ? m : 1; };
export const ESCALA_ALTURA = [[-15, '≤ -15'], [-10, '-10'], [-6, '-6'], [-2.5, '-2,5'], [-.5, '-0,5'], [0, '0'], [.5, '0,5'], [2.5, '2,5'], [6, '6'], [10, '10'], [15, '≥ 15']].map(([v, et]) => [v, colorAltura(v), et]);
// Degradé continuo: negro solo en 0 exacto; cualquier movimiento arranca en 56/255 (±0,5 % ya se distingue) y llega a (255,0,0)/(0,255,0) en ±15 %; la altura de la línea nunca se recorta.

export const horaSuperficie = (ms) => new Date(ms).toISOString().slice(11, 16);
export const porcentajeSuperficie = (n) => {
  if (n === null) return 'sin comparación';
  const visible = Math.abs(n) < .05 ? 0 : n;
  return `${visible > 0 ? '+' : ''}${new Intl.NumberFormat('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(visible)} %`;
};
const hora = horaSuperficie, pct = porcentajeSuperficie;

export function montarRelojObservatorio(contenedor, { ahora = Date.now, programar = setTimeout, cancelar = clearTimeout } = {}) {
  const caja = crear('div', 'superficie-reloj');
  const titulo = crear('p', 'superficie-reloj-titulo');
  const linea = crear('p', 'superficie-reloj-hora', 'UTC');
  const tiempo = crear('time');
  tiempo.title = 'Hora del dispositivo expresada en UTC, no una cotización en vivo';
  titulo.append(document.createTextNode('Reloj del observatorio: '), tiempo);
  caja.append(titulo, linea); contenedor.append(caja);
  let temporizador = null, vivo = true;
  const actualizar = () => {
    if (!vivo) return;
    const ms = ahora();
    tiempo.textContent = hora(ms); tiempo.dateTime = new Date(ms).toISOString();
    temporizador = programar(actualizar, 60000 - ((ms % 60000 + 60000) % 60000));
  };
  actualizar();
  return { desmontar() { vivo = false; cancelar(temporizador); } };
}
const crear = (tag, clase, texto) => Object.assign(document.createElement(tag), { className: clase || '', ...(texto === undefined ? {} : { textContent: texto }) });

// Misma navegación para activos y lecturas, con repetición y ciclo opcionales.
export function montarPasos(selector, nombre, mover, { repetir = false, ciclar = false, programar = setTimeout, cancelar = clearTimeout, simbolos = ['←', '→'], clase = '', ocultarSelector = false, vertical = false } = {}) {
  const grupo = crear('span', 'superficie-pasos' + (clase ? ' ' + clase : ''));
  const anterior = crear('button', 'superficie-flecha');
  const siguiente = crear('button', 'superficie-flecha');
  // vertical: el mismo símbolo girado 90°, para que el eje del tiempo se distinga del eje del activo. Sentido del tiempo pedido por el dueño (26-nov-2026): la flecha de arriba avanza en el tiempo y la de abajo recorre el sentido contrario, y el ciclo recorre solo lecturas: desde la última vuelve directamente a la primera y desde la primera a la última, sin pasar por «Elegir»; la vista completa queda como vista inicial y fuera del ciclo de las flechas.
  for (const [b, s] of [[anterior, simbolos[0]], [siguiente, simbolos[1]]]) { if (vertical) b.append(crear('span', 'flecha-girada', s)); else b.textContent = s; }
  const movimientos = vertical ? [[anterior, 1, 'siguiente'], [siguiente, -1, 'anterior']] : [[anterior, -1, 'anterior'], [siguiente, 1, 'siguiente']];
  if (ocultarSelector) selector.hidden = true;
  for (const [boton, , direccion] of movimientos) {
    boton.type = 'button';
    boton.setAttribute('aria-label', `${nombre} ${direccion}`);
    boton.title = `${nombre} ${direccion}`;
  }
  let temporizador = null, pulsado = null, vivo = true;
  const detener = () => { cancelar(temporizador); temporizador = null; pulsado = null; };
  const actualizar = () => {
    const n = selector.options.length;
    for (const [boton, delta] of movimientos) boton.disabled = n < 2 || (!ciclar && (delta < 0 ? selector.selectedIndex <= 0 : selector.selectedIndex >= n - 1));
    if (pulsado?.disabled) detener();
  };
  const primero = vertical ? 1 : 0; // piso del ciclo: en vertical la opción 0 («Elegir», vista completa) no participa
  const paso = (delta) => {
    const n = selector.options.length;
    if (n < 2) return;
    if (selector.selectedIndex < 0) { mover(delta > 0 ? primero : n - 1); return; }
    let indice = selector.selectedIndex + delta;
    if (ciclar) { if (indice > n - 1) indice = primero; else if (indice < primero) indice = n - 1; }
    if (indice >= 0 && indice < selector.options.length) mover(indice);
  };
  for (const [boton, delta] of movimientos) {
    boton.onclick = (e) => { if (vivo && (!repetir || !e?.detail)) paso(delta); };
    if (!repetir) continue;
    boton.style && (boton.style.touchAction = 'none');
    boton.title += ' · Mantén pulsado para recorrer 10 pasos por segundo';
    boton.onpointerdown = (e) => {
      if (!vivo || boton.disabled || (e.button !== undefined && e.button !== 0) || e.isPrimary === false) return;
      detener(); pulsado = boton;
      boton.setPointerCapture?.(e.pointerId);
      const avanzar = () => {
        if (!vivo || pulsado !== boton || boton.disabled) { detener(); return; }
        paso(delta);
        if (pulsado === boton && !boton.disabled) temporizador = programar(avanzar, 100);
      };
      avanzar();
    };
    boton.onpointerup = boton.onpointercancel = boton.onlostpointercapture = detener;
    boton.oncontextmenu = (e) => e.preventDefault();
  }
  const alOcultar = () => { if (globalThis.document?.hidden) detener(); };
  if (repetir) {
    globalThis.window?.addEventListener?.('blur', detener);
    globalThis.document?.addEventListener?.('visibilitychange', alOcultar);
  }
  grupo.append(anterior, selector, siguiente);
  actualizar();
  return { grupo, actualizar, desmontar() {
    vivo = false; detener();
    globalThis.window?.removeEventListener?.('blur', detener);
    globalThis.document?.removeEventListener?.('visibilitychange', alOcultar);
    for (const b of [anterior, siguiente]) b.onclick = b.onpointerdown = b.onpointerup = b.onpointercancel = b.onlostpointercapture = b.oncontextmenu = null;
  } };
}

export function montarSuperficie(contenedor, lecturas, parsear, { alSeleccionar = () => {}, alElegirActivo = null, tituloArriba = false, crestas = false, ids = false, nombreId = null, zoomInicial = null, rotulosCurvas = false, vista = null } = {}) {
  const codigoId = (c) => String(c).split(':')[1]?.replace(/POS(\d+)$/, '') || String(c);
  const numeroCompra = (c) => String(c).match(/POS(\d+)$/)?.[1];
  const etq = (c) => (ids ? codigoId(c) : c), nom = (c) => { if (!ids || !nombreId) return etq(c); const id = String(c).split(':')[0] + ':' + codigoId(c); const n = numeroCompra(c); return nombreId(id) + (n ? ' · Compra ' + n : ''); }; // Mercado: códigos de posición desambiguados para mantener una curva por compra
  const horaVista=(ms)=>ms>=Date.parse(new Date(parsear(lecturas[0].texto).generada).toISOString().slice(0,10))+86400000&&hora(ms)==='00:00'?'24:00':hora(ms);
  const datos = terrenoDia(lecturas, parsear, { refPropia: ids }), { codigos, barras, puntos } = datos;
  let giro = vista?.giro ?? -0.7854, inclinacion = vista?.inclinacion ?? 0.5774, amplitud = vista?.amplitud ?? 1, zoom = vista?.zoom ?? zoomInicial ?? (crestas ? 2 : 1), ultima = barras.length - 1, todas = true, activo = -1, arrastre = null, proyecciones = [], viva = true;
  const valores = puntos.flat().filter(Boolean).map((p) => Math.abs(p.altura));
  const maximo = Math.max(0.1, ...valores);
  // Mercado (crestas): el eje vertical va desde el mínimo hasta el máximo de los datos (con el cero incluido y un margen), sin simetría forzada ni el cero al centro.
  const alturas = puntos.flat().filter(Boolean).map((p) => p.altura);
  const topeColor = topeAltura(alturas); // extremo absoluto del relieve: se recalcula con cada lectura nueva
  let vLo = -maximo, vHi = maximo;
  if (crestas && alturas.length) { const lo = Math.min(0, ...alturas), hi = Math.max(0, ...alturas), m = Math.max(0.3, (hi - lo) * 0.06); vLo = lo - m; vHi = hi + m; }
  const zc = (v) => (v - (vHi + vLo) / 2) / ((vHi - vLo) / 2), z0 = zc(0); // altura en % a coordenada vertical [-1, 1]; z0 = plano cero
  const caja = crear('div', 'superficie-caja');
  const controles = crear('div', 'superficie-controles');
  const etiquetaLectura = crear('label', '', crestas ? '' : 'Franja '), elegirLectura = crear('select'); elegirLectura.setAttribute('aria-label', 'Lectura');
  // «Elegir» no fija franja: resalta todas a la vez (decisión del usuario, 22-nov-2026).
  const elegirTodas = crear('option', '', 'Elegir'); elegirTodas.value = -1; elegirLectura.append(elegirTodas);
  barras.forEach((b, i) => { const o = crear('option', '', `${horaVista(b.generada)} UTC`); o.value = i; elegirLectura.append(o); });
  elegirLectura.selectedIndex = 0;
  const pasosLectura = montarPasos(elegirLectura, 'Lectura', (i) => seleccionar(i - 1, activo), { repetir: true, ciclar: true, ...(crestas ? { simbolos: ['‹', '›'], clase: 'pasos-tiempo', ocultarSelector: true, vertical: true } : {}) });
  etiquetaLectura.append(pasosLectura.grupo);
  const etiquetaActivo = crear('label', '', crestas ? '' : 'Activo '), elegirActivo = crear('select'); elegirActivo.setAttribute('aria-label', 'Activo');
  const elegirVacio = crear('option', '', 'Elegir'); elegirVacio.value = -1; elegirActivo.append(elegirVacio);
  // Mercado (ids): en la lista, empresas y fondos primero y cripto después (pedido del usuario, 25-nov-2026); el valor sigue siendo el índice original, así que el terreno y la elección no cambian.
  const ordenLista = codigos.map((c, i) => i); if (ids) ordenLista.sort((a, b) => (String(codigos[a]).startsWith('cripto:') ? 1 : 0) - (String(codigos[b]).startsWith('cripto:') ? 1 : 0) || a - b);
  ordenLista.forEach((i) => { const o = crear('option', '', crestas ? etq(codigos[i]) : nom(codigos[i])); o.value = i; elegirActivo.append(o); });
  elegirActivo.selectedIndex = 0;
  const pasosActivo = montarPasos(elegirActivo, 'Activo', (p) => seleccionar(ultima, p < 1 ? -1 : ordenLista[p - 1]), { repetir: true, ciclar: true, ...(crestas ? { clase: 'pasos-activo', simbolos: ['‹', '›'], ocultarSelector: true } : {}) }); // Mercado: el selector del activo tampoco se ve (26-nov-2026); quedan dos pares de flechas iguales
  etiquetaActivo.append(pasosActivo.grupo);
  const etiquetaAltura = crear('label', '', 'Relieve '), relieve = crear('input');
  relieve.type = 'range'; relieve.min = '0.35'; relieve.max = '2'; relieve.step = '.05'; relieve.value = '1'; relieve.setAttribute('aria-label', 'Ampliación visual del relieve');
  etiquetaAltura.append(relieve);
  const etiquetaZoom = crear('label', '', 'Zoom '), acercar = crear('input');
  acercar.type = 'range'; acercar.min = '0.6'; acercar.max = '2'; acercar.step = '.05'; acercar.value = crestas ? '2' : '1'; acercar.setAttribute('aria-label', 'Acercar o alejar la superficie');
  acercar.oninput = () => { zoom = Number(acercar.value); dibujar(); };
  etiquetaZoom.append(acercar);
  // Tres vistas con nombre: la inicial oblicua, afinada isometrica a pedido del usuario (22-nov-2026), y las dos perspectivas que pidio (cascada y telar intactas).
  const vistas = [['Oblicua', -0.7854, 0.5774], ['Cascada', 0, 0.9], ['Telar', -1.5708, 1.55]];
  const botonesVista = vistas.map(([nombre, g, inc]) => {
    const b = crear('button', '', nombre);
    b.type = 'button';
    b.setAttribute('aria-label', `Vista ${nombre.toLowerCase()} de la superficie`);
    b.onclick = () => { giro = g; inclinacion = inc; amplitud = 1; zoom = 1; relieve.value = '1'; acercar.value = '1'; dibujar(); };
    return b;
  });
  if (crestas) controles.classList.add('superficie-compacta');
  controles.append(...(crestas ? [etiquetaActivo, etiquetaLectura] : [etiquetaActivo, etiquetaLectura, etiquetaAltura, etiquetaZoom, ...botonesVista])); // Mercado: sin Relieve, Oblicua, Cascada ni Telar; el giro libre llega al ras exacto
  const canvas = crear('canvas', 'superficie-canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Superficie de variación contra la primera lectura real del día. Los selectores permiten leer cada punto. Arrastra para girar sin tope de giro; Zoom acerca y los botones Oblicua, Cascada y Telar llevan a vistas fijas.');
  const detalle = crear('p', 'superficie-detalle'); detalle.setAttribute('aria-live', 'polite');
  // Mercado (26-nov-2026): sin título del activo junto a la superficie; el punto elegido se identifica dentro de la gráfica
  caja.append(...(tituloArriba ? [controles, canvas] : [controles, canvas, detalle]));
  contenedor.append(caja);
  function describir() {
    if (tituloArriba) return; // Mercado: no hay elemento de título que actualizar (26-nov-2026)
    detalle.hidden = activo < 0;
    if (activo < 0) { detalle.textContent = ''; return; }
    const p = puntos[ultima]?.[activo];
    const fecha = barras[ultima] ? `${horaVista(barras[ultima].generada)}` : 'sin lectura';
    const codigo = codigos[activo] || 'Sin activos';
    // El nombre del activo enlaza a su ficha (decisión del usuario, 22-nov-2026).
    const enlace = crear('a', 'barra-activo-enlace', nom(codigo));
    enlace.href = ids ? '#/a/' + codigo.split(':')[0] + '/' + encodeURIComponent(codigoId(codigo)) : '#/a/stock/' + encodeURIComponent(codigo);
    detalle.textContent = '';
    if (crestas && p) detalle.append(enlace); // sin fecha/Total/Parcial/Actual/Inicio bajo el relieve; el título del activo queda y los datos van dentro de la gráfica
    else detalle.append(enlace, document.createTextNode(p ? ` · ${fecha} · altura ${pct(p.altura)} · entre lecturas ${pct(p.movimiento)} · precio ${p.precio} · referencia ${p.referencia}` : ` · ${fecha} · sin cierre diario o sin precio comparable`));
  }
  function dibujar() {
    if (!viva) return;
    if (vista) Object.assign(vista, { giro, inclinacion, amplitud, zoom }); // la vista (giro, inclinación, altura y zoom) sobrevive al rearmado periódico
    const ancho = Math.max(280, caja.clientWidth), alto = crestas ? (ancho < 600 ? Math.round(ancho * .84) : 560) : (ancho < 600 ? 560 : 640), dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = ancho * dpr; canvas.height = alto * dpr;
    canvas.style.height = `${alto}px`;
    const c = canvas.getContext('2d'); c.scale(dpr, dpr);
    c.fillStyle = '#080604'; c.fillRect(0, 0, ancho, alto);
    const cos = Math.cos(giro), sin = Math.sin(giro);
    const crudo = (x, y, z) => ({ u: x * cos - y * sin, v: (x * sin + y * cos) * inclinacion - z * (crestas ? .7 : .61) * amplitud }) // Mercado: la altura total (1,4) iguala la extensión del tiempo (1,4) y es menor que la de los activos (2,08): volumen cercano a un cubo (idea del usuario);
    const esquinas = [-1.04, 1.04].flatMap((x) => [-.7, .7].flatMap((y) => [-1, 1].map((z) => crudo(x, y, z))));
    const minX = Math.min(...esquinas.map((p) => p.u)), maxX = Math.max(...esquinas.map((p) => p.u));
    const minY = Math.min(...esquinas.map((p) => p.v)), maxY = Math.max(...esquinas.map((p) => p.v));
    const izq = ancho < 600 ? 54 : 82, der = ancho < 600 ? 26 : 95, arriba = crestas && ancho < 600 ? 30 : 38, abajo = crestas && ancho < 600 ? 50 : 67;
    const escalaX0 = (ancho - izq - der) / (maxX - minX), escalaY0 = (alto - arriba - abajo) / (maxY - minY), uni = crestas ? Math.min(escalaX0, escalaY0) : null; // Mercado: misma escala en horizontal y vertical, sin estirar
    const escalaX = zoom * (uni ?? escalaX0), escalaY = zoom * (uni ?? escalaY0);
    const centroX = izq + (ancho - izq - der) / 2, centroY = arriba + (alto - arriba - abajo) / 2;
    const proyectar = (x, y, z) => {
      const p = crudo(x, y, z);
      return { x: centroX + (p.u - (minX + maxX) / 2) * escalaX,
        y: centroY + (p.v - (minY + maxY) / 2) * escalaY, profundidad: x * sin + y * cos };
    };
    const t0 = barras[0]?.generada || 0, dt = Math.max(1, (barras.at(-1)?.generada || 0) - t0);
    const px = (i) => codigos.length < 2 ? 0 : i / (codigos.length - 1) * 2 - 1;
    const py = (j) => barras.length < 2 ? 0 : ((barras[j].generada - t0) / dt * 1.4 - .7);
    const linea = (a, b, color, grosor = 1) => { c.strokeStyle = color; c.lineWidth = grosor; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); };
    const texto = (p, s, color = '#9aa0ac', align = 'left') => { c.font = '11px Georgia'; c.fillStyle = color; c.textAlign = align; c.fillText(s, p.x, p.y); };
    // Plano cero y ejes. Los límites porcentuales son simétricos y no se recortan picos.
    // Mercado (26-nov-2026): sin planos de referencia; las curvas flotan y la medida se infiere eligiendo puntos.
    if (!crestas) {
    for (const y of [-.7, -.35, 0, .35, .7]) linea(proyectar(-1, y, 0), proyectar(1, y, 0), '#2a2922');
    for (const x of [-1, -.5, 0, .5, 1]) linea(proyectar(x, -.7, 0), proyectar(x, .7, 0), '#2a2922');
    }
    if (!crestas) {
    linea(proyectar(-1, -.7, -1), proyectar(-1, -.7, 1), '#786b4c');
    for (const z of [-1, -.5, 0, .5, 1]) {
      const p = proyectar(-1.03, -.7, z);
      texto(p, pct(z * maximo), z === 0 ? ORO : '#9aa0ac', 'right');
    }
    }
    const malla = puntos.map((fila, j) => fila.map((p, i) => p ? { ...proyectar(px(i), py(j), crestas ? zc(p.altura) : p.altura / maximo), p, i, j } : null));
    proyecciones = malla.flat().filter(Boolean);
    if (crestas) {
      // Crestas (25-nov-2026, prototipo): una línea por activo, altura = recorrido desde la partida del día.
      // El color de cada tramo es sube/baja contra la lectura anterior;
      // gris si no hay cambio, es la primera lectura o hay un hueco de más de 1,5 h entre lecturas.
      // Sin planos de referencia ni regla de medir (26-nov-2026): la gráfica flota en el espacio; la medida se infiere eligiendo puntos.
      // Telas entre cada curva y el cero: antes 0,09 por tela; ahora 0,03 y, con muchos activos, se reparte (1/n) para que la suma no tape el fondo al mirar de lado.
      const alfaTela = Math.min(.03, 1 / Math.max(1, codigos.length)).toFixed(4);
      const orden = codigos.map((_, i) => i).sort((i, k) => px(i) * sin - px(k) * sin);
      for (const i of orden) {
        const resaltado = i === activo;
        for (let j = 1; j < malla.length; j++) {
          const a = malla[j - 1][i], b = malla[j][i];
          if (!a || !b) continue; // sin dato deja un hueco, nunca altura cero
          const a0 = proyectar(px(i), py(j - 1), z0), b0 = proyectar(px(i), py(j), z0);
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(b0.x, b0.y); c.lineTo(a0.x, a0.y); c.closePath();
          c.fillStyle = resaltado ? 'rgba(180,190,215,.2)' : `rgba(124,138,165,${alfaTela})`; c.fill();
          const hueco = barras[j].generada - barras[j - 1].generada > 5400000;
          linea(a, b, resaltado ? (hueco ? GRIS : (colorMovimiento(b.p.movimiento) ?? GRIS)) : colorAltura(b.p.altura, topeColor), resaltado ? 3.2 : 1.7);
        }
      }
      if (rotulosCurvas) { // Posiciones (30-nov-2026, pedido del dueño): el nombre de cada curva al inicio de ella
        for (const i of orden) {
          const j0 = malla.findIndex((f) => f[i]), p0 = j0 >= 0 ? malla[j0][i] : null;
          if (p0) texto({ x: p0.x - 7, y: p0.y - 7 }, etq(codigos[i]), i === activo ? '#fff1cb' : '#d9cfae', 'right');
        }
      }
    } else {
    const caras = [];
    for (let j = 1; j < malla.length; j++) for (let i = 1; i < codigos.length; i++) {
      const vertices = [malla[j - 1][i - 1], malla[j - 1][i], malla[j][i], malla[j][i - 1]];
      if (vertices.some((p) => !p)) continue; // sin dato deja un hueco, nunca altura cero
      const nuevos = [puntos[j][i - 1], puntos[j][i]];
      caras.push({ vertices, colores: [nuevos[0].movimiento, nuevos[1].movimiento].map((m) => colorMovimiento(m) ?? 'transparent'), fondo: vertices.reduce((s, p) => s + p.profundidad, 0) / 4, j });
    }
    caras.sort((a, b) => a.fondo - b.fondo);
    for (const cara of caras) {
      c.beginPath(); cara.vertices.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath();
      const a = cara.vertices[3], b = cara.vertices[2];
      const gradiente = c.createLinearGradient(a.x, a.y, b.x === a.x && b.y === a.y ? b.x + 1 : b.x, b.y);
      const marcada = cara.j > 0 && (todas || cara.j === ultima); // la franja que termina en la lectura elegida (o todas con «Elegir»), con sus colores intensos
      gradiente.addColorStop(0, marcada ? INTENSOS[cara.colores[0]] ?? cara.colores[0] : cara.colores[0]);
      gradiente.addColorStop(1, marcada ? INTENSOS[cara.colores[1]] ?? cara.colores[1] : cara.colores[1]);
      c.fillStyle = gradiente; c.globalAlpha = marcada ? 1 : .66; c.fill();
      c.globalAlpha = marcada ? .9 : .46; c.strokeStyle = marcada ? '#e8e8ea' : '#c6bc9b'; c.lineWidth = marcada ? 1 : .45; c.stroke(); c.globalAlpha = 1;
    }
    }
    // Los carriles de cada activo unen únicamente sus lecturas. Una foto sola no crea terreno.
    if (!crestas) for (let i = 0; i < codigos.length; i++) for (let j = 1; j < malla.length; j++) {
      const a = malla[j - 1][i], b = malla[j][i];
      if (a && b && b.p.movimiento !== null) linea(a, b, colorMovimiento(b.p.movimiento), .8);
    }
    const fila = malla[ultima] || [];
    if (!crestas) for (let i = 1; i < fila.length; i++) if (fila[i - 1] && fila[i]) linea(fila[i - 1], fila[i], barras.length === 1 ? GRIS : '#ded0a4', 1.2);
    if (barras.length === 1) for (const p of fila.filter(Boolean)) { c.fillStyle = GRIS; c.fillRect(p.x - 1, p.y - 1, 2, 2); }
    if (crestas && barras.length) {
      // Una sola etiqueta de hora: la de la lectura elegida, en la zona del eje del tiempo, separada del punto (26-nov-2026)
      linea(proyectar(1, py(ultima), -1), proyectar(1.03, py(ultima), -1), '#786b4c');
      texto(proyectar(1.04, py(ultima), -1), horaVista(barras[ultima].generada), '#d9cfae');
    } else if (ancho < 600 && barras.length) {
      texto({ x: ancho - 10, y: 43 }, `${horaVista(barras[0].generada)} → ${horaVista(barras.at(-1).generada)}`, '#bbb39e', 'right');
    } else for (const j of [...new Set([0, Math.floor((barras.length - 1) / 2), barras.length - 1])]) {
      if (!barras[j]) continue;
      const p = proyectar(1.04, py(j), 0); texto(p, `${horaVista(barras[j].generada)}`);
    }
    const elegido = malla[ultima]?.[activo];
    if (elegido) {
      if (crestas) { const base = proyectar(px(activo), py(ultima), z0); linea(elegido, base, '#fff1cb', 1); c.beginPath(); c.arc(base.x, base.y, 2.5, 0, Math.PI * 2); c.fillStyle = ORO; c.fill(); }
      c.beginPath(); c.arc(elegido.x, elegido.y, 4, 0, Math.PI * 2); c.fillStyle = '#fff1cb'; c.fill(); c.strokeStyle = '#080604'; c.lineWidth = 1.4; c.stroke();
      texto({ x: elegido.x + 8, y: elegido.y - 9 }, `${etq(elegido.p.codigo)} ${pct(elegido.p.altura)}`, '#fff1cb');
    }
    describir();
  }
  let silencioso = false;
  const seleccionar = (j, i) => {
    if (j < -1 || j >= barras.length || i < -1 || i >= codigos.length) return;
    const x = window.scrollX, y = window.scrollY;
    todas = j < 0;
    if (j >= 0) ultima = j;
    activo = i;
    elegirLectura.value = j;
    if (i < 0) elegirActivo.selectedIndex = 0; else elegirActivo.value = i;
    pasosLectura.actualizar(); pasosActivo.actualizar();
    // Se conservan los mismos controles y el mismo terreno: no se reinicia su ángulo,
    // relieve, foco o posición al avanzar o usar un desplegable.
    dibujar(); alSeleccionar(ultima);
    if (alElegirActivo && !silencioso) alElegirActivo(i >= 0 ? codigos[i] : null);
    if (window.scrollX !== x || window.scrollY !== y) window.scrollTo({ left: x, top: y, behavior: 'instant' });
  };
  elegirLectura.onchange = () => seleccionar(Number(elegirLectura.value), activo);
  elegirActivo.onchange = () => seleccionar(ultima, Number(elegirActivo.value));
  relieve.oninput = () => { amplitud = Number(relieve.value); dibujar(); };
  // Zoom (Mercado, 25-nov-2026): pellizco con dos dedos y rueda sobre la gráfica, sincronizados con el slider; solo actúan dentro del lienzo.
  const dedos = new Map(); let pellizco = null;
  const fijarZoom = (z) => { zoom = Math.max(.6, Math.min(2, z)); acercar.value = String(Math.round(zoom * 20) / 20); dibujar(); };
  if (crestas) canvas.addEventListener('wheel', (e) => { e.preventDefault(); fijarZoom(zoom * Math.exp(-e.deltaY / 500)); }, { passive: false });
  const distDedos = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.onpointerdown = (e) => {
    if (crestas) { dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (dedos.size === 2) { pellizco = { d: distDedos() || 1, zoom }; arrastre = null; canvas.setPointerCapture(e.pointerId); return; } }
    arrastre = { x: e.clientX, y: e.clientY, giro, inclinacion, movido: false }; canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (crestas && dedos.has(e.pointerId)) dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pellizco && dedos.size === 2) { fijarZoom(pellizco.zoom * distDedos() / pellizco.d); return; }
    if (!arrastre) return;
    if (Math.abs(e.clientX - arrastre.x) + Math.abs(e.clientY - arrastre.y) > 4) arrastre.movido = true;
    giro = arrastre.giro + (e.clientX - arrastre.x) / 170;
    inclinacion = Math.max(crestas ? 0 : .05, Math.min(1.7, arrastre.inclinacion + (e.clientY - arrastre.y) / 210));
    if (crestas) { // Mercado (25-nov-2026): imán hacia el ras exacto y hacia los giros de frente o de canto, para superponer curvas sin inclinación residual con el dedo
      if (inclinacion < .09) inclinacion = 0;
      const m = Math.round(giro / (Math.PI / 2)) * (Math.PI / 2); if (Math.abs(giro - m) < .07) giro = m;
    }
    dibujar();
  };
  canvas.onpointerup = (e) => {
    dedos.delete(e.pointerId); if (pellizco) { if (dedos.size < 2) pellizco = null; arrastre = null; return; }
    if (arrastre && !arrastre.movido) {
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const cercano = proyecciones.reduce((a, p) => Math.hypot(p.x - x, p.y - y) < Math.hypot(a.x - x, a.y - y) ? p : a, { x: 1e6, y: 1e6 });
      if (Math.hypot(cercano.x - x, cercano.y - y) < 35) seleccionar(cercano.j, cercano.i);
      else if (crestas && activo >= 0) seleccionar(ultima, -1); // Mercado: un clic fuera de todo punto suelta la selección, igual que «Elegir» (25-nov-2026)
    }
    arrastre = null;
  };
  canvas.onpointercancel = (e) => { dedos.delete(e.pointerId); pellizco = null; arrastre = null; };
  const observador = new ResizeObserver(dibujar); observador.observe(caja);
  acercar.value = String(Math.round(zoom * 20) / 20); relieve.value = String(amplitud);
  dibujar(); alSeleccionar(ultima);
  // Elegir el activo desde fuera (otra vista de la página de Mercado), sin avisar de vuelta.
  const elegirDesdeFuera = (codigo) => { silencioso = true; try { seleccionar(ultima, codigo ? codigos.indexOf(codigo) : -1); } finally { silencioso = false; } };
  return { datos, elegirActivo: elegirDesdeFuera, desmontar() { viva = false; pasosActivo.desmontar(); pasosLectura.desmontar(); observador.disconnect(); canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null; } };
}
