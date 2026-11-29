import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
test('Variación diaria: el activo elegido lleva canal de máximo y mínimo de las mismas velas, con el eje ampliado y sin tocar las demás curvas', () => {
  assert.ok(html.includes('porDiaMax.set(d, (+r[2] / +r[1] - 1) * 100)'));
  assert.ok(html.includes('porDiaMin.set(d, (+r[3] / +r[1] - 1) * 100)'));
  assert.ok(html.includes('return { fechas, series, ext, puntos };'));
  assert.ok(html.includes("const canal = seleccion && ext && ext[seleccion] && series[seleccion] ? ext[seleccion] : null;"));
  assert.ok(html.includes('if (cand <= 3 * banda || cand <= m) m = Math.max(m, cand);'));
  assert.ok(html.includes("class: 'camp-canal-rel'") && html.includes("class: 'camp-canal-lin'"));
});
