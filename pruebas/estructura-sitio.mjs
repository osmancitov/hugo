// Estructura del sitio (docs/estructura-del-sitio.md, 3-dic-2026). Corre tras la generación
// en el flujo de publicación: si falla, el sitio no se publica. Vigila:
// menú sin duplicados y solo con las secciones, gráficas sin desbordar a 390px,
// cada página en su sección y la carpeta del repo coincidiendo con la URL.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONJUNTOS } from '../app/modulos/conjuntos.mjs';

const raiz = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const existe = (r) => fs.existsSync(path.join(raiz, r));
const etiquetasNav = (html) => {
  const m = html.match(/<nav class="mercados"[^>]*>([\s\S]*?)<\/nav>/);
  if (!m) return [];
  return [...m[1].matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((x) => x[1].trim());
};
const cssDe = (html) => html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const PAGINAS = ['index.html', 'mercado/mareas/index.html', 'mercado/sox/monitor/index.html'];

test('menú principal: solo las secciones (Mercado y Cimiento), sin duplicados', () => {
  for (const f of PAGINAS) {
    const et = etiquetasNav(leer(f));
    assert.deepEqual(et, ['Mercado', 'Cimiento'], `${f}: el menú principal lleva solo las secciones`);
  }
  for (const k of Object.keys(CONJUNTOS)) {
    assert.ok(!etiquetasNav(leer('index.html')).includes(CONJUNTOS[k].nombre),
      `«${CONJUNTOS[k].nombre}» vive en Mercado y no puede repetirse en el menú principal`);
  }
});

test('cada página en su sección: la raíz solo lleva las secciones y los recursos', () => {
  const permitidas = new Set(['cimiento', 'mercado', // secciones (mercado/ mezcla rutas generadas y páginas reales)
    'app', 'identidad', 'registros', 'img', 'docs', 'pruebas', '.github', '.git']); // recursos compartidos, no páginas
  for (const e of fs.readdirSync(raiz, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    assert.ok(permitidas.has(e.name),
      `directorio fuera de sección: ${e.name}/ — cada página cuelga de Mercado o Cimiento`);
  }
});

test('la carpeta del repo coincide con la URL', () => {
  for (const r of ['mercado/mareas/index.html', 'mercado/mareas/mareas.mjs',
    'mercado/sox/monitor/index.html', 'mercado/sox/monitor/monitor-sox.mjs',
    'mercado/noticias/GME.html']) {
    assert.ok(existe(r), `falta ${r}: la página vive en su carpeta real, no solo en enlaces`);
  }
  for (const r of ['mareas', 'sox', 'noticias']) {
    assert.ok(!existe(r), `queda una copia de ${r}/ en la raíz`);
  }
  const monitor = leer('mercado/sox/monitor/index.html');
  assert.ok(monitor.includes('href="../../fondos/"') && monitor.includes('href="../">SOX</a>'),
    'el Monitor no muestra su ubicación (Fondos → SOX)');
  assert.match(monitor, /src="\.\/monitor-sox\.mjs/, 'el Monitor carga su módulo de la misma carpeta');
  const mareas = leer('mercado/mareas/index.html');
  assert.match(mareas, /src="mareas\.mjs/, 'Mareas carga su módulo de la misma carpeta');
});

test('gráficas: sin desbordar a 390px, aplastadas al ancho de la pantalla', () => {
  const css = cssDe(leer('index.html'));
  assert.doesNotMatch(css, /\.camp-svg \{[^}]*min-width/, 'las gráficas de Campaña no llevan ancho mínimo');
  assert.match(css, /\.camp-svg \{[^}]*width: 100%/, 'las gráficas de Campaña van al ancho de su caja');
  assert.doesNotMatch(css, /\.lienzo-caja > svg \{[^}]*min-width/, 'los lienzos no llevan ancho mínimo');
  assert.match(css, /\.lienzo-caja > svg \{[^}]*width: 100%/, 'los lienzos van al ancho de su caja');
  for (const f of ['mercado/mareas/index.html', 'mercado/sox/monitor/index.html']) {
    const p = leer(f);
    if (!p.includes('class="lienzo"')) continue;
    const c = cssDe(p);
    assert.doesNotMatch(c, /\.lienzo svg \{[^}]*min-width/, `${f}: las gráficas no llevan ancho mínimo`);
    assert.match(c, /\.lienzo svg \{[^}]*width: 100%/, `${f}: las gráficas van al ancho de su caja`);
  }
});
