// Los avisos de cercanía del Vigía: dos niveles, 2 y 1 puntos de PR, y el 3 solo como rearme.
// El mensaje de inicio de ciclo, en el Vigía y en el Executor, dice el ciclo y su color.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { nivelAviso } from '../bot-vigia/worker.js';

const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');

test('el aviso de 2 sale al bajar de 2 puntos y el de 1 al bajar de 1', () => {
  assert.deepEqual(nivelAviso(-1.9, 0), { nivel: 2, avisar: 2 });
  assert.deepEqual(nivelAviso(-0.9, 2), { nivel: 1, avisar: 1 });
  assert.deepEqual(nivelAviso(-0.2, 0), { nivel: 1, avisar: 1 });
  assert.deepEqual(nivelAviso(-2.4, 0), { nivel: 0, avisar: 0 }); // a 2,4 todavía no toca el 2
});

test('cada nivel avisa una sola vez por acercamiento', () => {
  assert.deepEqual(nivelAviso(-1.6, 2), { nivel: 2, avisar: 0 }); // ya avisó el 2
  assert.deepEqual(nivelAviso(-1.4, 1), { nivel: 1, avisar: 0 }); // ya avisó el 1, no vuelve al 2
});

test('no hay aviso de 3: entre 2 y 3 puntos no avisa y conserva el nivel', () => {
  for (const piso of [-2.01, -2.5, -2.99]) assert.equal(nivelAviso(piso, 0).avisar, 0, `piso ${piso}`);
  assert.deepEqual(nivelAviso(-2.6, 1), { nivel: 1, avisar: 0 });
});

test('se rearma cuando la distancia vuelve a pasar de 3 puntos', () => {
  assert.deepEqual(nivelAviso(-3.2, 1), { nivel: 0, avisar: 0 });
  assert.deepEqual(nivelAviso(-1.9, 0), { nivel: 2, avisar: 2 }); // y vuelve a avisar al acercarse
});

test('sin piso no hay aviso', () => {
  assert.deepEqual(nivelAviso(null, 1), { nivel: 0, avisar: 0 });
  assert.deepEqual(nivelAviso(undefined, 1), { nivel: 0, avisar: 0 });
});

test('el cambio de color anuncia el ciclo, con su número, en el Vigía y en el Executor', () => {
  const vigia = leer('bot-vigia/worker.js');
  assert.ok(vigia.includes('Inicio del ciclo'), 'el Vigía anuncia el ciclo');
  assert.ok(!vigia.includes('Cambia a ${d.estado}'), 'el Vigía ya no dice «cambia a»');
  const exec = leer('bot-executor/executor.sh');
  assert.ok(exec.includes('suma "Inicio del ciclo ${ciclo_n:+$ciclo_n }$zona"'), 'el Executor anuncia el ciclo con su número');
});
