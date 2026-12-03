// Estructura del sitio (docs/estructura-del-sitio.md, 3-dic-2026). Corre tras la generación
// en el flujo de publicación: si falla, el sitio no se publica. Vigila tres cosas:
// menú sin entradas duplicadas, gráficas con desplazamiento horizontal, cada página en su sección.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONJUNTOS } from '../app/modulos/conjuntos.mjs';
import { generar } from '../app/generar-rutas-mercado.mjs';

const raiz = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const leer = (r) => fs.readFileSync(path.join(raiz, r), 'utf8');
const etiquetasNav = (html) => {
  const m = html.match(/<nav class="mercados"[^>]*>([\s\S]*?)<\/nav>/);
  if (!m) return [];
  return [...m[1].matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map((x) => x[1].trim());
};
const cssDe = (html) => html.slice(html.indexOf('<style>'), html.indexOf('</style>'));

test('menú principal: sin entradas duplicadas', () => {
  for (const f of ['index.html', 'mareas/index.html']) {
    const et = etiquetasNav(leer(f));
    assert.deepEqual([...et].sort(), [...new Set(et)].sort(), `${f} repite una entrada del menú`);
  }
});

test('menú principal: nada de lo que vive dentro de Mercado', () => {
  const et = etiquetasNav(leer('index.html'));
  for (const k of Object.keys(CONJUNTOS)) {
    assert.ok(!et.includes(CONJUNTOS[k].nombre),
      `«${CONJUNTOS[k].nombre}» vive en Mercado y no puede repetirse en el menú principal`);
  }
});

test('cada página en su sección: la raíz solo lleva las secciones', () => {
  const secciones = ['cimiento', 'mareas', 'mercado']; // mercado/ lo emite el generador
  const recursos = ['app', 'identidad', 'registros', 'img', 'noticias', 'docs', 'pruebas', '.github', '.git']; // recursos compartidos, no páginas
  const permitidas = new Set([...secciones, ...recursos]);
  for (const e of fs.readdirSync(raiz, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    assert.ok(permitidas.has(e.name),
      `directorio fuera de sección: ${e.name}/ — cada página cuelga de Mercado, Cimiento o Mareas`);
  }
});

test('el Monitor del SOX vive solo dentro de su conjunto', () => {
  assert.ok(!fs.existsSync(path.join(raiz, 'sox')), 'queda una copia del Monitor en la raíz (sox/)');
  assert.ok(fs.existsSync(path.join(raiz, 'app/monitor-sox.mjs')), 'falta el módulo app/monitor-sox.mjs');
  const { paginas } = generar(raiz, { escribir: false });
  assert.ok(paginas.has('mercado/sox/monitor/'), 'el generador no emite mercado/sox/monitor/');
  const monitor = paginas.get('mercado/sox/monitor/');
  assert.match(monitor, /href="\/hugo\/app\/observatorio\.css"/);
  assert.match(monitor, /src="\/hugo\/app\/monitor-sox\.mjs/);
  const et = etiquetasNav(monitor);
  assert.deepEqual([...et].sort(), [...new Set(et)].sort(), 'el menú del Monitor repite una entrada');
  assert.ok(monitor.includes('href="/hugo/mercado/fondos/"') && monitor.includes('href="/hugo/mercado/sox/"'),
    'el Monitor no muestra su ubicación (Fondos → SOX)');
});

test('gráficas: sin desbordar a 390px, aplastadas al ancho de la pantalla', () => {
  const css = cssDe(leer('index.html'));
  assert.doesNotMatch(css, /\.camp-svg \{[^}]*min-width/, 'las gráficas de Campaña no llevan ancho mínimo');
  assert.match(css, /\.camp-svg \{[^}]*width: 100%/, 'las gráficas de Campaña van al ancho de su caja');
  assert.doesNotMatch(css, /\.lienzo-caja > svg \{[^}]*min-width/, 'los lienzos no llevan ancho mínimo');
  assert.match(css, /\.lienzo-caja > svg \{[^}]*width: 100%/, 'los lienzos van al ancho de su caja');
  for (const f of ['mareas/index.html']) {
    const p = leer(f);
    if (!p.includes('class="lienzo"')) continue;
    const c = cssDe(p);
    assert.doesNotMatch(c, /\.lienzo svg \{[^}]*min-width/, `${f}: las gráficas no llevan ancho mínimo`);
    assert.match(c, /\.lienzo svg \{[^}]*width: 100%/, `${f}: las gráficas van al ancho de su caja`);
  }
  const { paginas } = generar(raiz, { escribir: false });
  const monitor = paginas.get('mercado/sox/monitor/');
  assert.doesNotMatch(monitor, /\.lienzo svg \{[^}]*min-width/, 'Monitor: las gráficas no llevan ancho mínimo');
  assert.match(monitor, /\.lienzo svg \{[^}]*width: 100%/, 'Monitor: las gráficas van al ancho de su caja');
});
