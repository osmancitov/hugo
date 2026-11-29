import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
test('Variación diaria: el activo elegido lleva canal de máximo y mínimo de las mismas velas, con el eje ampliado y sin tocar las demás curvas', () => {
  assert.ok(html.includes('porDiaMax.set(d, (+r[2] / +r[1] - 1) * 100)'));
  assert.ok(html.includes('porDiaMin.set(d, (+r[3] / +r[1] - 1) * 100)'));
  assert.ok(html.includes('return { fechas, series, ext, puntos };'));
  assert.ok(html.includes("const canal = seleccion && ext && ext[seleccion] && series[seleccion] ? ext[seleccion] : null;"));
  assert.ok(html.includes('m = Math.max(m, Math.ceil(me / 5) * 5); }'));
  assert.ok(html.includes('const ESCALA_VAR = 10;') && html.includes('let m = ESCALA_VAR;'));
  assert.ok(html.includes("class: 'camp-canal-rel'") && html.includes("class: 'camp-canal-lin'"));
});
test('Horizontes: escala predeterminada de 0,5 a 4, ajustada al activo elegido y recortada al marco', () => {
  assert.ok(html.includes('ESC_HOR_LO=-1,ESC_HOR_HI=2'));
  assert.equal(html.split('let lo=ESC_HOR_LO,hi=ESC_HOR_HI;').length - 1, 2);
  assert.ok(html.includes('if(seleccion&&perfiles[seleccion])') && html.includes('if(seleccion&&perfP[seleccion])'));
  assert.equal(html.split('svg.append(clipHor(svg,W,H,L,R,T,B,capa,cima))').length - 1, 2);
});
