// La S del Executor: el 4 % del precio máximo, en puntos de PR.
// El nivel se calcula en bot-executor/executor.sh a partir del PR máximo del ciclo:
//   S = prmax − 0,04 × (100 + prmax)
// Antes restaba 4 puntos fijos, y eso se desviaba a medida que la PR crecía (a 45
// daba 41 en vez de 39,2). Desde v2.28 el nivel se muestra en los tres modos y no
// dispara ninguna venta. Esta prueba corre la expresión que está en el script, no
// una copia, para que el cambio no se pierda en un refactor.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const FUENTE = fs.readFileSync(new URL('../bot-executor/executor.sh', import.meta.url), 'utf8');

// la cuenta del nivel, tal como está escrita en el script
const LINEA = /suelo_num=\$\(awk -v p="\$\{prmax\/,\/\.\}" 'BEGIN \{ printf "%\.1f", (.+?) \}'\)/;

function expresion() {
  const m = FUENTE.match(LINEA);
  assert.ok(m, 'no encontré en executor.sh la línea que calcula el nivel de la S (suelo_num)');
  return m[1];
}

function nivel(prmax) {
  return execFileSync('awk', ['-v', `p=${prmax}`, `BEGIN { printf "%.1f", ${expresion()} }`], { encoding: 'utf8' });
}

test('el nivel de la S es el 4 % de (100 + PR) bajo el máximo, no 4 puntos fijos', () => {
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

test('la S se calcula en los tres modos y no vende', () => {
  // v2.28: el nivel es un número del parte. No queda ninguna venta por Salida:
  // ni la función que la mandaba, ni la rama que la disparaba, ni su estado.
  assert.ok(
    FUENTE.includes('if [ -n "$prmax" ]; then\n        suelo_num=$(awk'),
    'el nivel se calcula sin mirar el modo',
  );
  assert.ok(!FUENTE.includes('vender_suelo'), 'no queda la venta por Salida');
  assert.ok(!FUENTE.includes('salida-suelo'), 'no queda el estado de la salida');
  assert.ok(FUENTE.includes('suelo="sin máximo"'), 'sin PR máximo el parte lo dice en vez de dejar el hueco');
  assert.ok(FUENTE.includes('suma "C/S: ${subsuelo:-—} / $suelo"'), 'el renglón C/S lleva la C primero y la S después, y la S sale siempre');
});

test('el menú ofrece los tres modos y el parte dice cuál corre', () => {
  assert.ok(FUENTE.includes('echo "  4) Reporte"'), 'opción 4: Reporte');
  assert.ok(FUENTE.includes('echo "  5) Auto"'), 'opción 5: Auto');
  assert.ok(FUENTE.includes('echo "  6) Auto Stop"'), 'opción 6: Auto Stop');
  assert.ok(FUENTE.includes('echo "  7) Vender"'), 'opción 7: Vender');
  assert.ok(FUENTE.includes('echo "  8) exit"'), 'opción 8: exit');
  assert.ok(FUENTE.includes('4) echo; automatico reporte ;;'), 'la 4 arranca Reporte, el que no opera');
  assert.ok(FUENTE.includes('5) echo; automatico auto ;;'), 'la 5 arranca Auto, el que aguanta hasta el cruce');
  assert.ok(FUENTE.includes('6) echo; automatico auto_stop ;;'), 'la 6 arranca Auto Stop, el que vende y no compra');
  assert.ok(FUENTE.includes('7) echo; vender ;;'), 'la 7 sigue vendiendo a mano');
  assert.ok(FUENTE.includes('suma "$(nombre_modo "$modo")"'), 'el parte abre con el nombre del modo');
  for (const [clave, rotulo] of [['reporte', 'Reporte'], ['auto_stop', 'Auto Stop'], ['auto', 'Auto']]) {
    assert.match(FUENTE, new RegExp(clave + "\\)\\s+printf '" + rotulo + "'"), `nombre_modo dice «${rotulo}» para ${clave}`);
  }
  assert.ok(!FUENTE.includes('auto_corte'), 'no quedó el modo Auto Corte');
});

test('Reporte no manda una sola orden ni toca estado de posición', () => {
  // v2.28: el modo 4 publica el bloque y no opera. El cruce se dice y se
  // anota; ni compra, ni vende, ni deja marca en .fuera ni en .monitor-cambios.
  const marca = 'if [ "$modo" = "reporte" ]; then\n          # Reporte (v2.28)';
  assert.ok(FUENTE.includes(marca), 'el cruce de Reporte se atiende aparte, antes de operar');
  assert.ok(FUENTE.includes('reporte, no se opera.'), 'el cruce de Reporte solo se dice');
  const desde = FUENTE.indexOf(marca);
  const hasta = FUENTE.indexOf('elif [ -n "$conv" ]', desde);
  assert.ok(desde > 0 && hasta > desde, 'no encontré la rama de Reporte completa');
  // sin los comentarios: nombran los archivos justo para decir que no los toca
  const rama = FUENTE.slice(desde, hasta).split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.ok(!rama.includes('ejecutar_cambio'), 'la rama de Reporte no llama a ejecutar_cambio');
  assert.ok(!rama.includes('vender'), 'la rama de Reporte no vende');
  assert.ok(!rama.includes('.monitor-cambios'), 'la rama de Reporte no toca el contador de cambios');
  assert.ok(!rama.includes('.fuera'), 'la rama de Reporte no toca la marca de fuera');
});

test('el Auto Stop vende en el cruce y no compra la ficha nueva', () => {
  // v2.28: el modo 6 vende lo que haya del color saliente y no compra la del
  // ciclo nuevo. Se queda fuera, con su marca en keys/.fuera, hasta que se
  // arranque en Auto.
  assert.ok(
    FUENTE.includes('if [ -n "$disparo" ] && [ "$modo" = "auto_stop" ]; then'),
    'el Auto Stop decide en el cruce',
  );
  assert.ok(FUENTE.includes('comprar="no"'), 'el Auto Stop pide no comprar');
  assert.ok(FUENTE.includes('ejecutar_cambio "$zona" "$comprar"'), 'el cruce le pasa a ejecutar_cambio si compra o no');
  assert.ok(FUENTE.includes('local destino="$1" comprar_nuevo="${2:-si}"'), 'ejecutar_cambio compra si nadie dice lo contrario');
  assert.ok(FUENTE.includes('if [ "$comprar_nuevo" = "no" ]; then'), 'la compra se salta cuando el modo lo pide');
  assert.ok(FUENTE.includes('"$DIR_CLAVES/.fuera"'), 'la marca de fuera vive en un archivo propio');
  assert.ok(FUENTE.includes('if [ "$SIN_POSICION" = "1" ]; then'), 'la marca se escribe solo si de verdad quedó sin posición');
});

test('no queda la resta de 4 puntos fijos', () => {
  assert.ok(!/printf "%\.1f", p - 4 \}/.test(FUENTE), 'volvió la resta de 4 puntos fijos en el nivel de la S');
});
