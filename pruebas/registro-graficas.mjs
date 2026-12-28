// Las tres gráficas del Registro tienen que dibujarse de verdad (26-dic-2026).
//
// El 25-dic se movieron las dos cuentas de la banda a curvas-banda.mjs y el dibujante se quedó pidiendo tres
// constantes que ya no existían (AIRE, ESCALA_VICTORIAS, ESCALA_CIERRES). La página no fallaba a la vista: se
// quedaba en blanco y parecía que no había datos, y así estuvo un día entero en los cuatro tokens.
//
// Esta prueba no mira que la página cargue: importa los módulos de verdad con un documento de mentira y un
// contexto de lienzo que cuenta lo que se dibuja, y exige que cada una de las tres gráficas pinte algo en cada
// token — la curva de cada ciclo, el déficit de la banda y el tamaño de los cierres. Si un módulo vuelve a pedir
// un nombre que no existe, aquí se ve.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MONITOR = path.join(RAIZ, 'mercado/fondos/monitor-sox');

// Un contexto de lienzo que no dibuja: cuenta las llamadas y guarda los textos.
function contextoContador(cuenta) {
  return new Proxy({}, {
    get(objeto, clave) {
      if (clave === 'measureText') return () => ({ width: 10 });
      if (clave in objeto) return objeto[clave];
      return (...args) => { cuenta.operaciones++; if (clave === 'fillText') cuenta.textos.push(String(args[0])); };
    },
    set(objeto, clave, valor) { objeto[clave] = valor; return true; },
  });
}

// El documento de mentira: los lienzos que pide la página y un hueco para cada rótulo.
function montarPagina(idsLienzo) {
  const lienzos = new Map();
  const textos = new Map();
  for (const id of idsLienzo) {
    const cuenta = { operaciones: 0, textos: [] };
    lienzos.set(id, {
      cuenta,
      elemento: {
        width: 0, height: 0, clientWidth: 1200, clientHeight: 440,
        getContext: () => contextoContador(cuenta),
        addEventListener() {}, removeEventListener() {}, setPointerCapture() {},
        classList: { add() {}, remove() {}, toggle() {} },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 440 }),
      },
    });
  }
  const documento = {
    getElementById(id) {
      if (lienzos.has(id)) return lienzos.get(id).elemento;
      if (!textos.has(id)) textos.set(id, { textContent: '' });
      return textos.get(id);
    },
    createElement: () => ({ append() {}, setAttribute() {}, classList: { add() {} }, style: {} }),
    querySelectorAll: () => [],
  };
  const ventana = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, devicePixelRatio: 1 };
  return { documento, ventana, lienzos, textos };
}

function leerJson(ruta) {
  return JSON.parse(fs.readFileSync(ruta, 'utf8'));
}

// El banco: pone el documento y la ventana, deja los módulos importarse y los quita al salir.
async function conPagina(idsLienzo, cuerpo) {
  const pagina = montarPagina(idsLienzo);
  const antes = { document: globalThis.document, window: globalThis.window, location: globalThis.location, fetch: globalThis.fetch, setTimeout: globalThis.setTimeout };
  globalThis.document = pagina.documento;
  globalThis.window = pagina.ventana;
  // Los módulos de la página usan setTimeout para reintentos y para la cola viva: aquí no hay reloj que esperar.
  globalThis.setTimeout = () => 0;
  try {
    await cuerpo(pagina);
  } finally {
    globalThis.document = antes.document;
    globalThis.window = antes.window;
    globalThis.location = antes.location;
    globalThis.fetch = antes.fetch;
    globalThis.setTimeout = antes.setTimeout;
  }
}

// El registro de un token, servido desde el repositorio como lo sirve el sitio.
function servirRegistro(token) {
  return async (url) => {
    const nombre = String(url).match(/registro-([A-Z]+)(-razon)?\.json/);
    if (!nombre) return { ok: false, status: 404, json: async () => null };
    const ruta = path.join(MONITOR, 'registro-' + nombre[1] + (nombre[2] || '') + '.json');
    if (!fs.existsSync(ruta)) return { ok: false, status: 404, json: async () => null };
    const datos = leerJson(ruta);
    return { ok: true, status: 200, json: async () => datos };
  };
}

// La serie horneada del SOX y su registro de cruces.
function servirSox() {
  return async (url) => {
    const texto = String(url);
    if (texto.includes('curvas-todas.json')) return { ok: true, status: 200, json: async () => leerJson(path.join(MONITOR, 'curvas-todas.json')) };
    if (texto.includes('cruces.json')) return { ok: true, status: 200, json: async () => leerJson(path.join(MONITOR, 'cruces.json')) };
    return { ok: false, status: 404, json: async () => null };
  };
}

function exigirDibujo(pagina, id, que) {
  const cuenta = pagina.lienzos.get(id).cuenta;
  assert.ok(cuenta.operaciones > 20, que + ': la gráfica ' + id + ' no se dibujó (' + cuenta.operaciones + ' operaciones)');
  assert.ok(cuenta.textos.length > 0, que + ': la gráfica ' + id + ' se dibujó sin un solo rótulo');
}

function exigirNota(pagina, id, que) {
  const nota = pagina.textos.get(id);
  assert.ok(nota && String(nota.textContent).trim().length > 20, que + ': la nota de ' + id + ' quedó vacía');
}

// El SOX: la curva la deja curva.mjs en window.__curva y las dos gráficas de la banda las pinta el propio
// deficit-banda.mjs al cargarse, con esa misma lista de cierres.
test('SOX: la curva, el déficit de la banda y el tamaño de los cierres se dibujan', async () => {
  await conPagina(['curva', 'deficit', 'tamano'], async (pagina) => {
    globalThis.fetch = servirSox();
    globalThis.location = { search: '?token=SOX' };
    await import(pathToFileURL(path.join(RAIZ, 'registros/curva.mjs')).href + '?prueba=sox');
    assert.ok(globalThis.window.__curva && typeof globalThis.window.__curva.cierres === 'function', 'curva.mjs no dejó los cierres en window.__curva');
    assert.ok(globalThis.window.__curva.cierres().length > 30, 'la serie del SOX llegó vacía');
    await import(pathToFileURL(path.join(RAIZ, 'registros/deficit-banda.mjs')).href + '?prueba=sox');
    exigirDibujo(pagina, 'curva', 'SOX');
    exigirDibujo(pagina, 'deficit', 'SOX');
    exigirDibujo(pagina, 'tamano', 'SOX');
    exigirNota(pagina, 'deficit-nota', 'SOX');
    exigirNota(pagina, 'tamano-nota', 'SOX');
  });
});

// Los tokens sueltos: token.mjs pinta las tres con sus propios ciclos. Si el dibujante falla, la excepción se
// lleva por delante también la curva, que se dibuja al final. El SOXL lleva además la comparación con la razón
// (28-dic-2026): sus dos gráficas y la tabla tienen que salir dibujadas y con cifras, o el bloque se queda oculto
// y la página parece la de antes.
for (const token of ['EDEN', 'SOXL', 'SOXS']) {
  test(token + ': la curva, el déficit de la banda y el tamaño de los cierres se dibujan', async () => {
    const lienzos = ['curva-token', 'deficit-token', 'tamano-token'];
    // los dos del par llevan la comparación con la razón (28-dic-2026)
    if (token === 'SOXL' || token === 'SOXS') lienzos.push('deficit-razon', 'tamano-razon');
    await conPagina(lienzos, async (pagina) => {
      globalThis.fetch = servirRegistro(token);
      globalThis.location = { search: '?token=' + token };
      await import(pathToFileURL(path.join(RAIZ, 'registros/token.mjs')).href + '?prueba=' + token);
      exigirDibujo(pagina, 'curva-token', token);
      exigirDibujo(pagina, 'deficit-token', token);
      exigirDibujo(pagina, 'tamano-token', token);
      exigirNota(pagina, 'curva-token-nota', token);
      exigirNota(pagina, 'deficit-token-nota', token);
      exigirNota(pagina, 'tamano-token-nota', token);
      const cifras = pagina.textos.get('e-positivos');
      assert.ok(cifras && cifras.textContent !== '', token + ': las cifras del registro quedaron vacías');
      if (token === 'SOXL' || token === 'SOXS') {
        exigirDibujo(pagina, 'deficit-razon', token);
        exigirDibujo(pagina, 'tamano-razon', token);
        exigirNota(pagina, 'comparacion-nota', token);
        const tabla = pagina.textos.get('comparacion-tabla');
        assert.ok(tabla && String(tabla.innerHTML).includes('Razón'), token + ': la tabla de la comparación quedó vacía');
      }
    });
  });
}
