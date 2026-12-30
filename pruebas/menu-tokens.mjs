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

test('Registros: un solo nivel de opciones iguales y Dormidos como una rama, no como un pliegue', () => {
  const estado = {
    SOXL: { deficit7: 14.29, aviso: true },
    SOXS: { deficit7: 28.57, aviso: true },
    EDEN: { deficit7: 4.76, aviso: false },
  };
  const nav = navVacio();
  menuTokens(nav, null, estado, { arbol: true });
  // las opciones del nivel, todas como enlaces y sin familias anidadas
  for (const k of ['SOX', 'SOXL', 'SOXS']) assert.match(nav.innerHTML, new RegExp('data-token="' + k + '"'), k);
  assert.doesNotMatch(nav.innerHTML, /<details|class="grupo"|class="hijo"|class="familia"/);
  // Dormidos es una opción más, con su enlace, y el dormido no se cuela en el nivel de arriba
  assert.match(nav.innerHTML, /<a href="\?dormidos=1" data-rama="dormidos">Dormidos<\/a>/);
  assert.doesNotMatch(nav.innerHTML, /data-token="EDEN"/);

  // la rama enseña sus tokens y nada más
  const rama = navVacio();
  menuTokens(rama, 'EDEN', estado, { rama: 'dormidos' });
  assert.match(rama.innerHTML, /data-token="EDEN"/);
  assert.doesNotMatch(rama.innerHTML, /data-token="SOX"|data-token="SOXL"|data-token="SOXS"/);

  // sin estado no hay rama: el menú sale con los cuatro tokens
  const sinEstado = navVacio();
  menuTokens(sinEstado, null, null, { arbol: true });
  for (const k of ['SOX', 'SOXL', 'SOXS', 'EDEN']) assert.match(sinEstado.innerHTML, new RegExp('data-token="' + k + '"'), k);
  assert.doesNotMatch(sinEstado.innerHTML, /dormidos=1/);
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
  assert.doesNotMatch(html, /details\.resto|Dormidos \(/);
});
