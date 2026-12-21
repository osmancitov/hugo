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

test('la Salida solo existe en el Automático con stop', () => {
  // 21-dic-2026: el automático se partió en dos. La forma sin stop no calcula el
  // nivel ni vende antes del cruce; la de con stop es la de siempre.
  assert.ok(
    FUENTE.includes('if [ "$con_stop" = "con_stop" ] && [ -n "$prmax" ]; then'),
    'el nivel de Salida se calcula solo en el Automático con stop',
  );
  assert.ok(
    FUENTE.includes('if [ "$con_stop" = "con_stop" ] && [ -z "$disparo" ]'),
    'la venta por Salida también exige el modo con stop',
  );
});

test('el menú ofrece las dos formas y el parte dice cuál corre', () => {
  assert.ok(FUENTE.includes('echo "  5) Automático con stop"'), 'opción 5: Automático con stop');
  assert.ok(FUENTE.includes('echo "  6) Automático sin stop"'), 'opción 6: Automático sin stop');
  assert.ok(FUENTE.includes('5) echo; automatico con_stop ;;'), 'la 5 arranca el automático con stop');
  assert.ok(FUENTE.includes('6) echo; automatico sin_stop ;;'), 'la 6 arranca el automático sin stop');
  assert.ok(FUENTE.includes('suma "Automático con stop"'), 'el parte nombra el modo con stop');
  assert.ok(FUENTE.includes('suma "Automático sin stop"'), 'el parte nombra el modo sin stop');
});

test('no queda la resta de 4 puntos fijos', () => {
  assert.ok(!/printf "%\.1f", p - 4 \}/.test(FUENTE), 'volvió la resta de 4 puntos fijos en el nivel de Salida');
});
