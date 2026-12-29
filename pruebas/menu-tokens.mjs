import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { menuTokens } from '../mercado/fondos/monitor-sox/tokens.mjs';

test('ningún botón de navegación muestra porcentajes, ni activo ni Dormidos', () => {
  for (const edenAviso of [true, false]) {
    const nav = { innerHTML: '', querySelectorAll: () => [] };
    menuTokens(nav, 'SOX', {
      SOX: { deficit7: 8.76, aviso: true },
      SOXL: { deficit7: 14.29, aviso: true },
      SOXS: { deficit7: 28.57, aviso: true },
      EDEN: { deficit7: 4.76, aviso: edenAviso },
    });
    assert.match(nav.innerHTML, /data-token="SOX"[^>]*>SOX<\/a>/);
    assert.match(nav.innerHTML, /data-token="SOXL"[^>]*>SOXL<\/a>/);
    assert.match(nav.innerHTML, /data-token="SOXS"[^>]*>SOXS<\/a>/);
    assert.match(nav.innerHTML, /data-token="EDEN"[^>]*>EDEN<\/a>/);
    assert.doesNotMatch(nav.innerHTML, /%|<b>/);
    if (!edenAviso) assert.match(nav.innerHTML, /<summary>Dormidos \(1\)<\/summary>/);
  }
});

test('Monitor y Registros visten Dormidos como botón del menú con marcador propio', () => {
  for (const path of ['../mercado/fondos/monitor-sox/index.html', '../registros/index.html']) {
    const html = fs.readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(html, /details\.resto summary\s*\{[^}]*font-family:\s*'Lora',\s*Georgia,\s*serif/);
    assert.match(html, /details\.resto summary\s*\{[^}]*color:\s*(?:var\(--oro\)|#c2a15a)/);
    assert.match(html, /details\.resto summary\s*\{[^}]*border-radius:\s*999px/);
    assert.match(html, /details\.resto summary\s*\{[^}]*list-style:\s*none/);
    assert.match(html, /details\.resto summary::marker\s*\{\s*content:\s*'';?\s*\}/);
    assert.match(html, /details\.resto summary::-webkit-details-marker\s*\{\s*display:\s*none;?\s*\}/);
    assert.match(html, /details\.resto summary::before\s*\{\s*content:\s*'▸';?\s*color:\s*(?:var\(--oro\)|#c2a15a);?\s*\}/);
    assert.match(html, /details\.resto\[open\] summary::before\s*\{\s*content:\s*'▾';?\s*\}/);
  }
});
