// El aviso de IP no autorizada (v2.31): cuando la casa rechaza la petición porque la IP de
// ahora no está en la clave, el Executor dice la frase corta «IP verificar» en el parte, como
// mensaje propio en Slack y con la misma voz de la alerta del cruce. Estas pruebas sacan las
// funciones del script tal como están escritas y les dan respuestas simuladas de la casa: no
// copian la regla, así que un cambio en executor.sh se nota aquí.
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

// Respuestas simuladas con la forma que documenta la casa (el rechazo por IP lleva la IP en
// el mensaje: «Invalid API-key, IP, or permissions for action, request ip: 1.2.3.4»).
const IP_RECHAZO = '{"code":-2015,"msg":"Invalid API-key, IP, or permissions for action, request ip: 190.12.34.56"}';
const CLAVE_MALA = '{"code":-2014,"msg":"API-key format invalid."}';
const CLAVE_SIN_PERMISO = '{"code":-2015,"msg":"Invalid API-key, IP, or permissions for action."}';
const SALDOS_OK = '{"balances":[{"asset":"USDT","free":"10.00000000","locked":"0","freeze":"0"}]}';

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

// El aviso, con lo que hace cada sitio apuntado en un archivo: voz, Slack, registro y parte.
function guion(dir) {
  const cada = Number(FUENTE.match(/^IP_AVISO_CADA=(\d+)$/m)?.[1]);
  assert.ok(cada > 0, 'no encontré IP_AVISO_CADA en executor.sh');
  return {
    cada,
    script: [
      'set -u',
      funcion('aviso_ip'),
      funcion('aviso_ip_ok'),
      'IP_AVISO_FILE=' + JSON.stringify(path.join(dir, '.ip-aviso')),
      'IP_AVISO_CADA=' + cada,
      'hablar_aviso() { printf "voz %s\\n" "$1" >> "$SALIDA"; }',
      'vibrar_aviso() { printf "vibra\\n" >> "$SALIDA"; }',
      'espejo() { printf "slack %s | %s\\n" "$1" "$2" >> "$SALIDA"; }',
      'anotar() { printf "registro %s | %s\\n" "$1" "$2" >> "$SALIDA"; }',
      'suma() { printf "parte %s\\n" "$1" >> "$SALIDA"; }',
    ].join('\n'),
  };
}

// El aviso devuelve 1 cuando no toca repetirlo, así que el estado de salida no es un fallo:
// lo que se mira es que no haya error en la salida de error y lo que quedó apuntado.
function correr(script, dir, cuerpo) {
  const salida = path.join(dir, 'salida.txt');
  fs.writeFileSync(salida, '');
  const r = spawnSync('bash', ['-c', script + '\n' + cuerpo], { encoding: 'utf8', env: { ...process.env, SALIDA: salida } });
  assert.equal(r.stderr, '', 'el guion no debe soltar errores');
  assert.ok(r.status === 0 || r.status === 1, 'estado inesperado: ' + r.status);
  return fs.readFileSync(salida, 'utf8');
}

test('el aviso sale en los tres sitios con la frase exacta y no se repite en cada vuelta', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exec-ip-'));
  const { script, cada } = guion(dir);
  assert.equal(cada, 21600, 'el recordatorio es cada 6 h: ni a cada minuto ni una sola vez para siempre');

  const primera = correr(script, dir, 'aviso_ip');
  assert.equal(primera, [
    'vibra',
    'voz IP verificar',
    'slack corte | IP verificar',
    'registro IP | IP verificar: la clave no acepta la IP de ahora',
    '',
  ].join('\n'), 'vibra, lo dice la voz, va como mensaje propio en Slack y queda anotado');
  assert.ok(fs.existsSync(path.join(dir, '.ip-aviso')), 'queda la marca con la hora del aviso');

  const segunda = correr(script, dir, 'aviso_ip');
  assert.equal(segunda, '', 'con el aviso ya dado no se repite en la vuelta siguiente');

  // seis horas justas después del aviso: vuelve a salir una vez
  const marca = path.join(dir, '.ip-aviso');
  fs.writeFileSync(marca, 'aviso ' + (Math.floor(Date.now() / 1000) - cada) + '\n');
  const tercera = correr(script, dir, 'aviso_ip');
  assert.ok(tercera.includes('voz IP verificar'), 'pasadas las 6 h el recordatorio vuelve a salir');

  // el aviso no usa la palabra «cambio», que ya significa otra cosa
  assert.ok(!tercera.includes('cambio'));
});

test('cuando la lectura vuelve, el parte lo dice en una línea y no se habla', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exec-ip-'));
  const { script } = guion(dir);
  correr(script, dir, 'aviso_ip');
  const vuelta = correr(script, dir, 'aviso_ip_ok');
  assert.equal(vuelta, 'registro IP | IP verificada: la lectura de saldos volvió\nparte IP verificada\n');
  assert.ok(!vuelta.includes('voz') && !vuelta.includes('slack'), 'la vuelta no habla ni manda mensaje propio');
  assert.ok(!fs.existsSync(path.join(dir, '.ip-aviso')), 'la marca del aviso se borra');
  assert.equal(correr(script, dir, 'aviso_ip_ok'), '', 'sin aviso previo no hay línea ni nada');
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
    // el camino de la falla empieza en error_salvable y sigue con fallas + 1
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
