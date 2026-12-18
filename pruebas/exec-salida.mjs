// La Salida del Executor: el 4 % del precio máximo, en puntos de PR.
// El nivel se calcula en bot-executor/executor.sh a partir del PR máximo del ciclo:
//   S = prmax − 0,04 × (100 + prmax)
// Antes restaba 4 puntos fijos, y eso se desviaba a medida que la PR crecía (a 45
// daba 41 en vez de 39,2). Esta prueba corre la expresión que está en el script,
// no una copia, para que el cambio no se pierda en un refactor.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const FUENTE = fs.readFileSync(new URL('../bot-executor/executor.sh', import.meta.url), 'utf8');

// la cuenta del nivel, tal como está escrita en el script
const LINEA = /suelo_num=\$\(awk -v p="\$\{prmax\/,\/\.\}" 'BEGIN \{ printf "%\.1f", (.+?) \}'\)/;

function expresion() {
  const m = FUENTE.match(LINEA);
  assert.ok(m, 'no encontré en executor.sh la línea que calcula el nivel de Salida (suelo_num)');
  return m[1];
}

function nivel(prmax) {
  return execFileSync('awk', ['-v', `p=${prmax}`, `BEGIN { printf "%.1f", ${expresion()} }`], { encoding: 'utf8' });
}

test('el nivel de Salida es el 4 % de (100 + PR) bajo el máximo, no 4 puntos fijos', () => {
  for (const prmax of [0, 5.3, 10, 18.1, 30, 45.8]) {
    const esperado = (prmax - 0.04 * (100 + prmax)).toFixed(1);
    assert.equal(nivel(prmax), esperado, `con PR máximo ${prmax}`);
  }
});

test('a PR alta el nivel queda por encima de la resta de 4 puntos', () => {
  // 45,8: el 4 % de 145,8 son 5,8 puntos, no 4. La diferencia es lo que se corrigió.
  assert.equal(nivel(45.8), '40.0');
  assert.notEqual(nivel(45.8), '41.8');
});

test('no queda la resta de 4 puntos fijos', () => {
  assert.ok(!/printf "%\.1f", p - 4 \}/.test(FUENTE), 'volvió la resta de 4 puntos fijos en el nivel de Salida');
});
