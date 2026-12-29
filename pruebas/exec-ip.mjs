// El aviso de IP no autorizada (v2.32): el primer rechazo se atiende sin una
// segunda lectura y cada vuelta fallida vuelve a avisar. Estas pruebas sacan
// las funciones del script tal como están escritas y simulan respuestas de la casa.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const FUENTE = fs.readFileSync(new URL('../bot-executor/executor.sh', import.meta.url), 'utf8');

// una función del script, desde su línea hasta la llave que la cierra en la primera columna
function funcion(nombre) {
  const m = FUENTE.match(new RegExp('^' + nombre + '\\(\\) \\{\\n[\\s\\S]*?\\n\\}', 'm'));
  assert.ok(m, 'no encontré ' + nombre + ' en executor.sh');
  return m[0];
}

const DETECCION = [funcion('es_ip_no_autorizada'), funcion('estado_lectura')].join('\n\n');
const estado = (resp) => execFileSync('bash', ['-c', DETECCION + '\nestado_lectura "$1"\n', 'bash', resp], { encoding: 'utf8' }).trim();
const esIp = (resp) => {
  try {
    execFileSync('bash', ['-c', DETECCION + '\nes_ip_no_autorizada "$1"\n', 'bash', resp], { encoding: 'utf8', stdio: 'pipe' });
    return true;
  } catch { return false; }
};

// Respuestas simuladas con la forma que documenta la casa.
const IP_RECHAZO = '{"code":-2015,"msg":"Invalid API-key, IP, or permissions for action, request ip: 190.12.34.56"}';
const CLAVE_MALA = '{"code":-2014,"msg":"API-key format invalid."}';
const CLAVE_SIN_PERMISO = '{"code":-2015,"msg":"Invalid API-key, IP, or permissions for action."}';
const SALDOS_OK = '{"asset":"USDT","free":"10.00000000","locked":"0","freeze":"0"}';

test('el rechazo por IP se reconoce y se distingue de una clave mala y de la red caída', () => {
  assert.equal(estado(IP_RECHAZO), 'ip', 'la respuesta con la IP en el mensaje es la de IP');
  assert.ok(esIp(IP_RECHAZO));
  assert.equal(estado(CLAVE_MALA), 'clave', '-2014 es la clave, no la IP');
  assert.equal(estado(CLAVE_SIN_PERMISO), 'clave', 'un -2015 sin la IP en el mensaje no se puede afirmar que sea la IP');
  assert.ok(!esIp(CLAVE_SIN_PERMISO));
  assert.equal(estado(''), 'caida', 'sin respuesta es la red, no la clave ni la IP');
  assert.equal(estado(SALDOS_OK), 'ok');
  assert.ok(!esIp(SALDOS_OK));
});

test('la IP también se reconoce si la casa la nombra en otro texto', () => {
  const otra = '{"code":-2015,"msg":"Invalid API-key, IP, or permissions for action, Request IP: 10.0.0.7"}';
  assert.equal(estado(otra), 'ip', 'la comparación no depende de mayúsculas');
});

// Stubs de los tres canales y de los registros, siempre apuntados al archivo de salida.
function stubs() {
  return [
    'vibrar_aviso() { printf "vibra\\n" >> "$SALIDA"; }',
    'hablar_aviso() { printf "voz %s\\n" "$1" >> "$SALIDA"; }',
    'espejo() { printf "slack %s | %s\\n" "$1" "$2" >> "$SALIDA"; }',
    'anotar() { printf "registro %s | %s\\n" "$1" "$2" >> "$SALIDA"; }',
    'suma() { printf "parte %s\\n" "$1" >> "$SALIDA"; }',
  ].join('\n');
}

function correr(script, dir, cuerpo, extras = {}) {
  const salida = path.join(dir, 'salida.txt');
  fs.writeFileSync(salida, '');
  const r = spawnSync('bash', ['-c', script + '\n' + cuerpo], {
    encoding: 'utf8',
    env: { ...process.env, SALIDA: salida, ...extras },
  });
  assert.equal(r.stderr, '', 'el guion no debe soltar errores');
  assert.ok(r.status === 0 || r.status === 1, 'estado inesperado: ' + r.status);
  return fs.readFileSync(salida, 'utf8');
}

test('avisa en la primera lectura, repite en la siguiente vuelta y no vuelve a avisar tras recuperarse', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exec-ip-'));
  const script = [
    'set -u',
    'IP_NO_AUTORIZADA=0',
    funcion('es_ip_no_autorizada'),
    funcion('estado_lectura'),
    funcion('leer_saldos'),
    funcion('aviso_ip'),
    funcion('aviso_ip_ok'),
    'activos() { printf "lectura\\n" >> "$SALIDA"; printf "%s" "$RESP_SIMULADA"; }',
    'registrar_falla() { printf "fallo %s\\n" "$2" >> "$SALIDA"; }',
    'mensaje_api() { printf "rechazo IP"; }',
    'motivo_saldo() { printf "sin lista"; }',
    'sleep() { printf "espera\\n" >> "$SALIDA"; }',
    stubs(),
  ].join('\n');

  const salida = correr(
    script,
    dir,
    'leer_saldos; leer_saldos; RESP_SIMULADA="$RESP_OK"; leer_saldos; aviso_ip_ok; aviso_ip_ok; leer_saldos; aviso_ip_ok',
    { RESP_SIMULADA: IP_RECHAZO, RESP_OK: SALDOS_OK },
  );
  assert.equal(salida, [
    'lectura',
    'vibra',
    'voz IP verificar',
    'slack corte | IP verificar',
    'registro IP | IP verificar: la clave no acepta la IP de ahora',
    'fallo ip',
    'lectura',
    'vibra',
    'voz IP verificar',
    'slack corte | IP verificar',
    'registro IP | IP verificar: la clave no acepta la IP de ahora',
    'fallo ip',
    'lectura',
    'registro IP | IP verificada: la lectura de saldos volvió',
    'parte IP verificada',
    'lectura',
    '',
  ].join('\n'), 'el primer aviso ocurre antes del registro, se repite una vuelta después y la recuperación se anota solo una vez');
  assert.equal(salida.split('\n').filter((linea) => linea === 'lectura').length, 4, 'cada ciclo usa solo una lectura');
  assert.equal((salida.match(/voz IP verificar/g) || []).length, 2, 'no hay aviso de voz después de que la lectura vuelve');
  assert.ok(!salida.includes('espera'), 'no se pausa para confirmar una segunda lectura');
  assert.ok(!FUENTE.includes('.ip-aviso'), 'se eliminó el estado persistente del aviso');
});

test('el parte lleva la frase en su propia línea, debajo del saldo que no está', () => {
  const parte = FUENTE.slice(FUENTE.indexOf('if [ -n "$saldo_fallo" ]; then'), FUENTE.indexOf('if [ -n "$vela_vieja" ] || [ -n "$disparo" ]'));
  const i = parte.indexOf('suma "Saldo: no disponible"');
  const j = parte.indexOf('suma "IP verificar"');
  const k = parte.indexOf('suma "$saldo_fallo"');
  assert.ok(i >= 0 && j > i && k > j, 'la frase va entre «Saldo: no disponible» y el mensaje de la casa');
  assert.ok(parte.includes('[ "$ESTADO_LECTURA" = "ip" ] && suma "IP verificar"'), 'solo sale cuando el fallo es de IP');
});

test('el rechazo por IP no cuenta como falla de orden ni para el programa', () => {
  const venta = FUENTE.slice(FUENTE.indexOf('--- venta del color saliente ---'), FUENTE.indexOf('--- compra del color nuevo ---'));
  const compra = FUENTE.slice(FUENTE.indexOf('--- compra del color nuevo con todo el saldo ---'), FUENTE.indexOf('--- estado final del cruce ---'));
  for (const [nombre, tramo, frase] of [['venta', venta, 'no se vende'], ['compra', compra, 'no se compra']]) {
    const ip = tramo.indexOf('es_ip_no_autorizada "$r"');
    const falla = tramo.indexOf('error_salvable', ip);
    assert.ok(ip > 0, 'la ' + nombre + ' mira si el rechazo es por IP');
    assert.ok(falla > ip, 'la ' + nombre + ' resuelve la IP antes del camino de la falla');
    const bloque = tramo.slice(ip, falla);
    assert.ok(bloque.includes('aviso_ip'), 'la ' + nombre + ' da el aviso');
    assert.ok(bloque.includes('return 2'), 'la ' + nombre + ' deja el cruce perdido y sigue, sin parar el programa');
    assert.ok(bloque.includes(frase), 'la ' + nombre + ' dice en pantalla por qué no operó');
    assert.ok(!bloque.includes('fallas='), 'la ' + nombre + ' no cuenta la IP como falla de orden');
  }
  assert.ok(FUENTE.includes('avisar "Una orden falló 3 veces seguidas. Modo parado."'), 'el tope de fallas de orden sigue como estaba');
});
