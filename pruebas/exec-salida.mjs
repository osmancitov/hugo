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

function funcion(nombre) {
  const m = FUENTE.match(new RegExp('^' + nombre + '\\(\\) \\{\\n[\\s\\S]*?\\n\\}', 'm'));
  assert.ok(m, 'no encontré ' + nombre + ' en executor.sh');
  return m[0];
}

test('solo las separaciones explícitas dejan línea en blanco entre bloques', () => {
  const funciones = [funcion('suma'), funcion('decir')].join('\n\n');
  const salida = execFileSync('bash', ['-c', [
    "NL=$'\\n'",
    "bloque=''",
    "CRUCE_LOG=''",
    funciones,
    "suma 'Uno'",
    "suma 'Dos'",
    "suma ''",
    "decir 'Tres'",
    "suma 'Cuatro'",
    "printf '\\n--BLOQUE--\\n%s' \"$bloque\"",
  ].join('\n')], { encoding: 'utf8' });
  const [pantalla, bloque] = salida.split('\n--BLOQUE--\n');
  assert.equal(pantalla, 'Uno\nDos\n\nTres\nCuatro\n');
  assert.equal(bloque, 'Uno\nDos\n\nTres\nCuatro');
});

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

test('el menú y el bloque colocan el modo al final, no arriba', () => {
  assert.ok(FUENTE.includes('echo "  4) Vender"'), 'opción 4: Vender');
  assert.ok(FUENTE.includes('echo "  5) Reporte"'), 'opción 5: Reporte');
  assert.ok(FUENTE.includes('echo "  6) Auto"'), 'opción 6: Auto');
  assert.ok(FUENTE.includes('echo "  7) Auto Stop"'), 'opción 7: Auto Stop');
  assert.ok(FUENTE.includes('echo "  8) exit"'), 'opción 8: exit');
  assert.ok(FUENTE.includes('4) echo; vender ;;'), 'la 4 vende a mano');
  assert.ok(FUENTE.includes('5) echo; automatico reporte ;;'), 'la 5 arranca Reporte, el que no opera');
  assert.ok(FUENTE.includes('6) echo; automatico auto ;;'), 'la 6 arranca Auto, el que aguanta hasta el cruce');
  assert.ok(FUENTE.includes('7) echo; automatico auto_stop ;;'), 'la 7 arranca Auto Stop, el que vende y no compra');
  assert.ok(FUENTE.includes('VERSION="v2.37"'), 'la versión subió a v2.37');
  assert.ok(FUENTE.includes(String.raw`printf '  \033[1;36mExecutor\033[0m  \033[2m%s\033[0m\n' "$VERSION"`), 'el título de pantalla conserva Executor y la versión');
  assert.ok(!FUENTE.includes(String.raw`printf '  \033[1;36mExecutor\033[0m  \033[2m%s · %s\033[0m\n' "$VERSION" "$(nombre_modo "$modo")"`), 'el modo no se agrega al título de pantalla');
  assert.ok(FUENTE.includes('suma ""\n      suma "Executor $VERSION · $(nombre_modo "$modo")"\n      marca="refresco"'), 'el bloque cierra con una línea vacía y el modo');
  assert.ok(FUENTE.indexOf('suma "Executor $VERSION · $(nombre_modo "$modo")"') > FUENTE.indexOf('suma "Saldo: $(fmt2 "$vv") / $(fmt2 "$rv") / $(fmt2 "$uu")"'), 'el modo va después del saldo');
  assert.ok(
    FUENTE.includes("verde) suma \"$(printf '\\360\\237\\237\\242')\" ;;")
      && FUENTE.includes("roja)  suma \"$(printf '\\360\\237\\224\\264')\" ;;")
      && FUENTE.includes('suma ""\n      suma "${fecha_lectura:+$fecha_lectura · }$hora_lectura"'),
    'el bloque empieza con el emoji solo, luego una línea en blanco y los datos desde la fecha y hora',
  );
  for (const [clave, rotulo] of [['reporte', 'Reporte'], ['auto_stop', 'Auto Stop'], ['auto', 'Auto']]) {
    assert.match(FUENTE, new RegExp(clave + "\\)\\s+printf '" + rotulo + "'"), `nombre_modo dice «${rotulo}» para ${clave}`);
  }
  assert.ok(!FUENTE.includes('auto_corte'), 'no quedó el modo Auto Corte');
});

test('Reporte no manda una sola orden ni toca estado de posición', () => {
  // v2.29: el modo 5 publica el bloque y no opera. El cruce se dice y se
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

// v2.37: el estado del parte sale del saldo real de la ficha del ciclo, no de la
// marca keys/.fuera. Se corre el bloque tal como está escrito en el script.
const BLOQUE_ESTADO = (() => {
  const desde = FUENTE.indexOf('estado_pos=""\n      if [ -n "$vals" ]; then');
  assert.ok(desde > 0, 'no encontré el estado de posición (estado_pos) en executor.sh');
  const hasta = FUENTE.indexOf('\n      fi\n', desde);
  assert.ok(hasta > desde, 'no encontré el cierre del estado de posición');
  return FUENTE.slice(desde, hasta + 11).split('\n').map((l) => l.replace(/^ {6}/, '')).join('\n');
})();

function estadoCon(saldo, zona) {
  const guion = [
    `vals=${JSON.stringify(saldo)}`,
    `zona=${zona}`,
    'vv=""; rv=""; uu=""',
    'if [ -n "$vals" ]; then read -r vv rv uu <<< "$vals"; fi',
    BLOQUE_ESTADO,
    'printf "%s" "${estado_pos:-}"',
  ].join('\n');
  return execFileSync('bash', ['-c', guion], { encoding: 'utf8' });
}

test('el estado de PR/max sale del saldo de la ficha del ciclo, no de la marca .fuera', () => {
  // el verde en 12,30 y el rojo en polvo: el ciclo verde está dentro
  assert.equal(estadoCon('12.30 0.00 0.00', 'verde'), 'dentro', 'la ficha del ciclo por encima del mínimo cuenta como dentro');
  // compró a mano el verde: ya no queda el «fuera» de la marca vieja
  assert.equal(estadoCon('185.59 0.00 0.26', 'verde'), 'dentro', 'la compra a mano lo deja dentro');
  // sin ficha del ciclo, fuera
  assert.equal(estadoCon('0.00 185.59 0.26', 'verde'), 'fuera', 'sin la ficha del ciclo el parte dice fuera');
  assert.equal(estadoCon('185.59 0.00 0.26', 'roja'), 'fuera', 'la ficha del otro color no cuenta como posición');
  // el mínimo operable es 5 USDT, con la misma vara que la línea del estado
  assert.equal(estadoCon('5.00 0.00 0.00', 'verde'), 'dentro', 'justo en el mínimo operable cuenta como dentro');
  assert.equal(estadoCon('4.99 0.00 0.00', 'verde'), 'fuera', 'por debajo del mínimo operable está fuera');
  // lectura de saldos caída: no se afirma ni dentro ni fuera
  assert.equal(estadoCon('', 'verde'), '', 'sin lectura de saldos no se afirma el estado');
});

test('el renglón PR/max y el aviso siguen el estado del saldo', () => {
  assert.ok(FUENTE.includes('if [ "$estado_pos" = "fuera" ]; then suma "PR/max: fuera"'), 'el renglón dice fuera por el saldo');
  assert.ok(FUENTE.includes('elif [ "$estado_pos" = "dentro" ] && [ -n "$pneto" ]'), 'con la ficha dentro y PR, van sus números');
  assert.ok(FUENTE.includes('else suma "PR/max: —"; fi'), 'sin estado ni PR, el renglón deja el guion');
  assert.ok(FUENTE.includes('if [ "$estado_pos" = "fuera" ]; then prtxt="fuera"'), 'el aviso lleva fuera por el saldo');
  assert.ok(!FUENTE.includes('[ -n "$fuera" ] && prtxt="fuera"'), 'la marca .fuera ya no decide el aviso');
  assert.ok(!FUENTE.includes('if [ -n "$fuera" ]; then suma "PR/max: fuera"'), 'la marca .fuera ya no decide el renglón');
});

test('no queda la resta de 4 puntos fijos', () => {
  assert.ok(!/printf "%\.1f", p - 4 \}/.test(FUENTE), 'volvió la resta de 4 puntos fijos en el nivel de la S');
});
