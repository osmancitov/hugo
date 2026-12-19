// Los avisos de cercanía del Vigía: dos niveles, 2 y 1 puntos de PR, y el 3 solo como rearme, con el
// formato de cuatro líneas aprobado el 17-dic-2026.
// El mensaje de inicio de ciclo, en el Vigía y en el Executor, dice el ciclo y su color.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { nivelAviso, avisoNivelPR, textoNivelPR, textoCercania, NIVELES_PR } from '../bot-vigia/worker.js';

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
  assert.ok(vigia.includes('`Inicio ciclo${'), 'el Vigía anuncia el ciclo con la plantilla exacta');
  assert.ok(!vigia.includes('Cambia a ${d.estado}'), 'el Vigía ya no dice «cambia a»');
  const exec = leer('bot-executor/executor.sh');
  assert.ok(exec.includes('suma "Inicio ciclo ${ciclo_n:+$ciclo_n }$(palabra_ciclo "$zona")'), 'el Executor anuncia el ciclo con su número y en masculino');
  assert.ok(exec.includes('palabra_ciclo() {'), 'la palabra del ciclo, en un solo sitio');
});

test('los avisos de nivel: 5, 10 y 15, en orden y una sola vez cada uno', () => {
  const serie = [4.9, 5.1, 5.4, 4.8, 6.2, 9.9, 10.2, 11.5, 14.9, 15.3, 16.1];
  let previo = 0;
  const salieron = [];
  for (const pr of serie) {
    const a = avisoNivelPR(pr, previo);
    if (a.avisar) salieron.push(a.avisar);
    previo = a.nivel;
  }
  assert.deepEqual(salieron, [5, 10, 15]);
});

test('el nivel no se repite cuando el PR oscila alrededor', () => {
  assert.deepEqual(avisoNivelPR(5.1, 0), { nivel: 5, avisar: 5 });
  assert.deepEqual(avisoNivelPR(4.6, 5), { nivel: 5, avisar: 0 });
  assert.deepEqual(avisoNivelPR(5.2, 5), { nivel: 5, avisar: 0 });
  assert.deepEqual(avisoNivelPR(9.9, 5), { nivel: 5, avisar: 0 });
  assert.deepEqual(avisoNivelPR(10.1, 10), { nivel: 10, avisar: 0 });
});

test('un salto anuncia el nivel más alto alcanzado, no los tres', () => {
  assert.deepEqual(avisoNivelPR(16.4, 0), { nivel: 15, avisar: 15 });
  assert.deepEqual(avisoNivelPR(16.4, 15), { nivel: 15, avisar: 0 });
});

test('al empezar el ciclo se rearma', () => {
  assert.deepEqual(avisoNivelPR(-0.4, 0), { nivel: 0, avisar: 0 });
  assert.deepEqual(avisoNivelPR(5.0, 0), { nivel: 5, avisar: 5 });
});

test('los tres niveles llevan emoji propio y el mensaje lo lleva delante', () => {
  assert.deepEqual(NIVELES_PR.map((x) => x.nivel), [15, 10, 5]);
  const emojis = NIVELES_PR.map((x) => x.emoji);
  assert.equal(new Set(emojis).size, 3, 'tres emoji distintos');
  const d = { estado: 'verde', vela: Date.now(), pr: 10.4, ciclo: 169 };
  const txt = textoNivelPR(d, 10, emojis[1]);
  assert.ok(txt.startsWith(emojis[1]), 'el emoji abre el mensaje');
  assert.ok(txt.includes('PR:'), 'y debajo va el PR');
  assert.ok(txt.includes('Ciclo 169'), 'con el ciclo');
});

test('el Executor avisa los mismos tres niveles, con el mismo criterio', () => {
  const exec = leer('bot-executor/executor.sh');
  const m = exec.match(/avisos_nivel_pr\(\) \{[\s\S]*?awk -v p="\$pr" -v n="\$\{n:-0\}" 'BEGIN \{([\s\S]*?)\}'/);
  assert.ok(m, 'la cuenta de los niveles en el Executor');
  const corre = (p, n) => execFileSync('awk', ['-v', `p=${p}`, '-v', `n=${n}`, `BEGIN {${m[1]}}`], { encoding: 'utf8' }).trim();
  assert.equal(corre(4.9, 0), '0');
  assert.equal(corre(5.1, 0), '5');
  assert.equal(corre(5.2, 5), '0');
  assert.equal(corre(10.2, 5), '10');
  assert.equal(corre(16.4, 0), '15');
  assert.equal(corre(16.4, 15), '0');
});

test('el ciclo se dice en masculino: verde y rojo', () => {
  const rojo = { estado: 'roja', vela: Date.now(), pr: 3.2, piso: -1.4, ciclo: 170 };
  const verde = { ...rojo, estado: 'verde' };
  assert.ok(textoCercania(rojo).includes('Rojo'), 'cercania en rojo');
  assert.ok(!textoCercania(rojo).includes('Roja'), 'sin femenino');
  assert.ok(textoCercania(verde).includes('Verde'), 'cercania en verde');
  assert.ok(textoNivelPR(rojo, 5, 'X').includes('Rojo'), 'nivel en rojo');
});

test('los tres emoji de nivel: amarillo el 5, azul el 10, violeta el 15', () => {
  const porNivel = Object.fromEntries(NIVELES_PR.map((x) => [x.nivel, x.emoji]));
  assert.equal(porNivel[5], '\u{1F7E1}');
  assert.equal(porNivel[10], '\u{1F535}');
  assert.equal(porNivel[15], '\u{1F7E3}');
});

test('el aviso de cercanía son cuatro líneas: emoji, fecha, el cambio y los tres números', () => {
  const d = { estado: 'verde', vela: '2026-12-17T23:08:00Z', pr: 3.5, piso: -3.0, ciclo: 169 };
  const lineas = textoCercania(d).split('\n');
  assert.equal(lineas.length, 4, 'cuatro líneas, sin nada más');
  assert.equal(lineas[0], ':large_orange_circle:', 'el emoji naranja, solo');
  assert.match(lineas[1], /^[A-Z][a-z]{2} \d{1,2} · \d{1,2}:\d{2}/, 'la fecha y la hora como en los reportes');
  assert.equal(lineas[2], 'Verde → Rojo', 'el cambio que se aproxima, con la flecha');
  const nums = lineas[3].split(' / ');
  assert.equal(nums.length, 3, 'PR de ahora, PR en el piso y la distancia');
  assert.ok(nums[0].startsWith('PR: '), 'el renglón abre con PR');
  assert.ok(nums[2].endsWith(' %'), 'la distancia en por ciento');
  // sin piso no se inventa nada: dos rayas
  const sin = textoCercania({ estado: 'roja', vela: '2026-12-17T23:08:00Z', pr: null, piso: null }).split('\n');
  assert.equal(sin.length, 4);
  assert.equal(sin[2], 'Rojo → Verde');
  assert.ok(sin[3].includes('—'), 'sin datos, raya');
});

test('el Vigía cuenta un cruce solo cuando cambia la ficha, no al rozar el borde propio', () => {
  const w = leer('bot-vigia/worker.js');
  assert.ok(w.includes('let ficha = null;'), 'la ficha en curso arranca por nivel');
  assert.ok(w.includes('ficha = lado;'), 'y solo cambia al cruzar el borde contrario');
  assert.ok(!w.includes('lado !== pos'), 'ya no se compara contra el color guardado');
});

test('el registro y la tabla se retienen en memoria: ni un put a KV por vuelta', () => {
  const w = leer('bot-vigia/worker.js');
  assert.ok(w.includes('let registroMemo'), 'el registro, en memoria');
  assert.ok(w.includes('let tablaMemo'), 'la tabla, en memoria');
  assert.ok(!w.includes("'registro_intento'"), 'sin la clave de intento del registro');
  assert.ok(!w.includes("'tabla_intento'"), 'sin la clave de intento de la tabla');
  assert.ok(!w.includes("env.ESTADO.put('registro'"), 'el registro no se guarda en KV');
  assert.ok(w.includes('if (t !== guardada) await env.ESTADO.put(\'tabla\', t);'), 'la tabla solo cuando cambia');
});
