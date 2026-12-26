// Estructura del sitio (docs/estructura-del-sitio.md, 3-dic-2026). Corre tras la generación
// en el flujo de publicación: si falla, el sitio no se publica. Vigila:
// menú sin duplicados y solo con las secciones, gráficas sin desbordar a 390px,
// cada página en su sección y la carpeta del repo coincidiendo con la URL.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { CONJUNTOS } from '../app/modulos/conjuntos.mjs';
import { partirIndice, reubicarImportaciones } from '../app/generar-rutas-mercado.mjs';

const raiz = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const existe = (r) => fs.existsSync(path.join(raiz, r));
const etiquetasNav = (html) => {
  const m = html.match(/<nav class="mercados"[^>]*>([\s\S]*?)<\/nav>/);
  if (!m) return [];
  return [...m[1].matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((x) => x[1].trim());
};
const cssDe = (html) => html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const PAGINAS = ['index.html', 'mercado/mareas/index.html', 'mercado/fondos/monitor-sox/index.html'];

test('el módulo extraído de la portada no tiene errores de sintaxis', () => { // un «//» que se traga una llave rompe el sitio entero y ninguna otra prueba lo ve (3-dic-2026)
  // app/observatorio.mjs se deriva de index.html en cada publicación (app/generar-rutas-mercado.mjs) y no se
  // versiona: en un checkout limpio no existe. Si está, se revisa el publicado; si falta, se deriva aquí mismo
  // en un temporal con las funciones del generador. Así la prueba no depende del orden y sigue mordiendo: si el
  // script de index.html no parsea, o si index.html pierde la forma esperada, falla igual.
  let archivo = path.join(raiz, 'app/observatorio.mjs'), origen = 'app/observatorio.mjs';
  if (!existe('app/observatorio.mjs')) {
    archivo = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'observatorio-')), 'observatorio.mjs');
    fs.writeFileSync(archivo, reubicarImportaciones(partirIndice(leer('index.html')).js));
    origen = 'el módulo derivado de index.html';
  }
  assert.doesNotThrow(() => execFileSync(process.execPath, ['--check', archivo], { stdio: 'pipe' }), `${origen} debe parsear completo`);
});

test('menú principal: las secciones en su orden (Mercado, Monitor, Registros y Exec), sin duplicados', () => {
  // El Monitor subió al menú de arriba el 19-dic-2026 (pedido del dueño): una sola página con selector de token,
  // al mismo nivel que Registros y Exec, y en ese orden.
  // El 20-dic-2026 el dueño fijó el comportamiento: al elegir una sección las demás desaparecen y queda sola la
  // elegida; debajo van las opciones de esa sección y nada más. La portada, sin elegir, enseña las cuatro.
  assert.deepEqual(etiquetasNav(leer('index.html')), ['Mercado', 'Monitor', 'Registros', 'Exec'], 'index.html: la portada enseña las cuatro secciones en su orden');
  const una = { 'mercado/mareas/index.html': 'Mercado', 'mercado/fondos/monitor-sox/index.html': 'Monitor', 'registros/index.html': 'Registros', 'exec/index.html': 'Exec' };
  for (const [f, seccion] of Object.entries(una)) {
    assert.deepEqual(etiquetasNav(leer(f)), [seccion], `${f}: elegida la sección, queda sola la elegida`);
  }
  for (const k of Object.keys(CONJUNTOS)) {
    assert.ok(!etiquetasNav(leer('index.html')).includes(CONJUNTOS[k].nombre),
      `«${CONJUNTOS[k].nombre}» vive en Mercado y no puede repetirse en el menú principal`);
  }
});

test('Entrar solo vive en la portada; el encabezado hace las veces de Entrar', () => {
  const h = leer('index.html');
  // el botón lleva su marca de menú en línea para que responda al primer toque, sin esperar al script del final (16-dic-2026)
  assert.ok(/id="entrar-enlace"[^>]*>Entrar<\/a>/.test(h), 'la portada ofrece el botón Entrar');
  assert.ok(h.includes("id=\"entrar-enlace\" onclick=\"sessionStorage.setItem('menu','1')\""), 'Entrar marca el menú desde el primer toque');
  assert.ok(h.includes("getElementById('nav-entrada').hidden=!(enPortada&&!menuEntrada)"), 'Entrar no es un nivel: solo aparece en la portada, con la imagen');
  assert.ok(h.includes('menuEntrada = false;'), 'el encabezado vuelve a la portada con su imagen');
  for (const f of ['mercado/mareas/index.html', 'mercado/fondos/monitor-sox/index.html', 'cimiento/historial/index.html']) {
    assert.ok(!leer(f).includes('>Entrar</a>'), `${f}: dentro del sitio no hay botón Entrar`);
    assert.ok(leer(f).includes("sessionStorage.setItem('menu'"), `${f}: los niveles encendidos marcan el regreso a la navegación`);
  }
  const cab = { 'mercado/mareas/index.html': '../../', 'mercado/fondos/monitor-sox/index.html': '../../../', 'cimiento/historial/index.html': '../../' };
  for (const [f, href] of Object.entries(cab))
    assert.ok(leer(f).includes(`<a class="tit-link" href="${href}">`), `${f}: el encabezado enlaza a la portada`);
});

test('cada página en su sección: la raíz solo lleva las secciones y los recursos', () => {
  const permitidas = new Set(['exec', 'mercado', // secciones (mercado/ mezcla rutas generadas y páginas reales)
    'cimiento', // proyecto cerrado: queda publicado como páginas estáticas, sin entrada en el menú
    'app', 'identidad', 'registros', 'img', 'docs', 'pruebas', '.github', '.git']); // recursos compartidos, no páginas
  for (const e of fs.readdirSync(raiz, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    if (e.name.startsWith('bot-')) continue; // los bots viven aislados en su propia carpeta bot-* (regla de Osman)
    assert.ok(permitidas.has(e.name),
      `directorio fuera de sección: ${e.name}/ — cada página cuelga de Mercado o Exec`);
  }
});

test('la carpeta del repo coincide con la URL', () => {
  for (const r of ['mercado/mareas/index.html', 'mercado/mareas/mareas.mjs',
    'mercado/fondos/monitor-sox/index.html', 'mercado/fondos/monitor-sox/monitor-sox.mjs']) {
    assert.ok(existe(r), `falta ${r}: la página vive en su carpeta real, no solo en enlaces`);
  }
  for (const r of ['mareas', 'sox']) {
    assert.ok(!existe(r), `queda una copia de ${r}/ en la raíz`);
  }
  const monitor = leer('mercado/fondos/monitor-sox/index.html');
  assert.ok(!monitor.includes('Monitor SOX</a>') && !monitor.includes('Fondos</a>') && !monitor.includes('Cimiento</a>'),
    'el Monitor no repite su nombre en una segunda barra: arriba queda «Monitor» y debajo, los tokens (20-dic-2026)');
  assert.match(monitor, /from '\.\/tokens\.mjs'/, 'el Monitor lee la lista de tokens de su carpeta');
  const tokens = leer('mercado/fondos/monitor-sox/tokens.mjs');
  assert.ok(tokens.includes("modulo: './monitor-sox.mjs'") && tokens.includes("modulo: './monitor-token.mjs'"),
    'cada token de la lista trae su motor, y el del SOX sigue siendo el de la misma carpeta');
  const mareas = leer('mercado/mareas/index.html');
  assert.match(mareas, /src="mareas\.mjs/, 'Mareas carga su módulo de la misma carpeta');
});

test('las imágenes del encabezado existen: nada de logos rotos', () => {
  for (const f of PAGINAS) {
    const html = leer(f);
    for (const x of html.matchAll(/<img [^>]*src="([^"]+)"/g)) {
      const src = x[1];
      if (/^(https?:|data:|\/)/.test(src)) continue;
      assert.ok(existe(path.join(path.dirname(f), src)), `${f}: imagen rota ${src}`);
    }
    for (const x of html.matchAll(/<link [^>]*rel="icon"[^>]*href="([^"]+)"/g)) {
      const src = x[1];
      if (/^(https?:|data:|\/)/.test(src)) continue;
      assert.ok(existe(path.join(path.dirname(f), src)), `${f}: favicon roto ${src}`);
    }
  }
});

test('gráficas: un solo contenedor (.lienzo), sin desbordar a 390px, al ancho de la pantalla', () => {
  const indice = leer('index.html');
  const css = cssDe(indice);
  assert.match(css, /\.lienzo \{[^}]*overflow-x: auto/, 'el contenedor único está definido en la hoja compartida');
  assert.match(css, /\.lienzo svg \{[^}]*width: 100%/, 'la gráfica va al ancho de su caja');
  assert.doesNotMatch(css, /\.lienzo[^{]*\{[^}]*min-width/, 'sin ancho mínimo: nada desborda a 390px');
  for (const viejo of ['camp-caja', 'camp-svg', 'lienzo-caja']) {
    assert.ok(!indice.includes(viejo), `queda un resto del contenedor viejo ${viejo}: el sitio usa solo .lienzo`);
  }
  for (const f of ['mercado/mareas/index.html', 'mercado/fondos/monitor-sox/index.html']) {
    const c = cssDe(leer(f));
    assert.doesNotMatch(c, /\.lienzo/, `${f}: no redefine .lienzo; hereda el contenedor único de la hoja compartida`);
  }
});
