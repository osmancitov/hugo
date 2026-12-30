import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { menuTokens, tokenElegido, tokenEnDireccion } from '../mercado/fondos/monitor-sox/tokens.mjs';

const navVacio = () => ({ innerHTML: '', querySelectorAll: () => [] });

test('ningún botón de navegación muestra porcentajes, ni activo ni Dormidos', () => {
  for (const edenAviso of [true, false]) {
    const nav = navVacio();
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

test('Monitor: Dormidos es un botón del menú con marcador propio', () => {
  const html = fs.readFileSync(new URL('../mercado/fondos/monitor-sox/index.html', import.meta.url), 'utf8');
  assert.match(html, /details\.resto summary\s*\{[^}]*font-family:\s*'Lora',\s*Georgia,\s*serif/);
  assert.match(html, /details\.resto summary\s*\{[^}]*color:\s*(?:var\(--oro\)|#c2a15a)/);
  assert.match(html, /details\.resto summary\s*\{[^}]*border-radius:\s*999px/);
  assert.match(html, /details\.resto summary\s*\{[^}]*list-style:\s*none/);
  assert.match(html, /details\.resto summary::marker\s*\{\s*content:\s*'';?\s*\}/);
  assert.match(html, /details\.resto summary::-webkit-details-marker\s*\{\s*display:\s*none;?\s*\}/);
  assert.match(html, /details\.resto summary::before\s*\{\s*content:\s*'▸';?\s*color:\s*(?:var\(--oro\)|#c2a15a);?\s*\}/);
  assert.match(html, /details\.resto\[open\] summary::before\s*\{\s*content:\s*'▾';?\s*\}/);
});

test('Registros: un solo nivel de opciones iguales, sin agrupar a ningún token', () => {
  // EDEN llega marcado como dormido en observacion.json: en el Registro eso no cambia nada (30-dic-2026).
  const estado = {
    SOXL: { deficit7: 14.29, aviso: true },
    SOXS: { deficit7: 28.57, aviso: true },
    EDEN: { deficit7: 4.76, aviso: false },
  };
  for (const clave of [null, 'EDEN']) {
    const nav = navVacio();
    menuTokens(nav, clave, estado, { arbol: true });
    // las cuatro opciones, en el orden de la lista y todas como enlaces del mismo nivel
    const orden = [...nav.innerHTML.matchAll(/data-token="([A-Z]+)"/g)].map((m) => m[1]);
    assert.deepEqual(orden, ['SOX', 'SOXL', 'SOXS', 'EDEN'], 'las cuatro opciones, ninguna aparte');
    assert.doesNotMatch(nav.innerHTML, /<details|class="grupo"|class="hijo"|class="familia"/);
    assert.doesNotMatch(nav.innerHTML, /dormidos|Dormidos/);
  }
  // sin estado, el mismo nivel: la página no depende de observacion.json para armar el menú
  const sinEstado = navVacio();
  menuTokens(sinEstado, null, null, { arbol: true });
  const orden = [...sinEstado.innerHTML.matchAll(/data-token="([A-Z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(orden, ['SOX', 'SOXL', 'SOXS', 'EDEN']);
});

test('el Registro no elige token por su cuenta; el Monitor sigue abriendo con el primero', () => {
  assert.equal(tokenEnDireccion(), null, 'sin ?token no hay opción elegida');
  assert.equal(tokenElegido(), 'SOX', 'el Monitor es una sola página y siempre enseña un token');
});

test('Registros nace con las opciones y sin contenido: nada se ve hasta que se elija', () => {
  const html = fs.readFileSync(new URL('../registros/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="intro" hidden/);
  assert.match(html, /id="marea"[^>]* hidden/);
  assert.match(html, /id="vista-sox" hidden/);
  assert.match(html, /id="vista-eden" hidden/);
  assert.match(html, /<nav class="mercados" aria-label="Mercados"><a class="actual" href="\.\/" title="Cambiar selección">Registros<\/a><\/nav>/);
  assert.doesNotMatch(html, /details\.resto|Dormidos|dormidos=1/);
});
