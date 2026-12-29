// El aviso de IP no autorizada (v2.35): el primer rechazo se atiende sin una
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
const FORMATO = [funcion('mensaje_api'), funcion('motivo_saldo')].join('\n\n');
const motivo = (resp) => execFileSync('bash', ['-c', FORMATO + '\nmotivo_saldo "$1"\n', 'bash', resp], { encoding: 'utf8' });
const estado = (resp) => execFileSync('bash', ['-c', DETECCION + '\nestado_lectura "$1"\n', 'bash', resp], { encoding: 'utf8' }).trim();
const esIp = (resp) => {
  try {
    execFileSync('bash', ['-c', DETECCION + '\nes_ip_no_autorizada "$1"\n', 'bash', resp], { encoding: 'utf8', stdio: 'pipe' });
    return true;
  } catch { return false; }
};

// Respuestas simuladas con la forma que documenta la casa.
const IP_RECHAZO = '{"code":-2015,"msg":"Invalid API-key, IP, or permissions for action, request ip: 190.12.34.56"}';
const IP_RECHAZO_SIN_IP = '{"code":-2015,"msg":"Invalid API-key, IP, or permissions for action."}';
const CLAVE_MALA = '{"code":-2014,"msg":"API-key format invalid."}';
const CLAVE_MALA_ESPACIADA = '{"code" : -2014,"msg":"API-key format invalid."}';
const FIRMA_MALA = '{"code":-1022,"msg":"Signature for this request is not valid."}';
const SALDOS_OK = '{"asset":"USDT","free":"10.00000000","locked":"0","freeze":"0"}';

test('el código -2015 dispara el aviso con y sin texto de IP; -2014 y -1022 no', () => {
  for (const resp of [IP_RECHAZO, IP_RECHAZO_SIN_IP]) {
    assert.equal(estado(resp), 'ip', 'todo -2015 se clasifica para revisar la IP');
    assert.ok(esIp(resp));
  }
  assert.equal(estado(CLAVE_MALA), 'clave', '-2014 es formato de clave inválido');
  assert.equal(estado(CLAVE_MALA_ESPACIADA), 'clave', 'los espacios del JSON no alteran el -2014');
  assert.ok(!esIp(CLAVE_MALA));
  assert.equal(estado(FIRMA_MALA), 'caida', '-1022 es firma, no aviso de IP');
  assert.ok(!esIp(FIRMA_MALA));
  assert.equal(estado(''), 'caida', 'sin respuesta es la red');
  assert.equal(estado(SALDOS_OK), 'ok');
  assert.ok(!esIp(SALDOS_OK));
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

test('el parte muestra solo el mensaje de Binance, sin anteponer el código', () => {
  assert.equal(motivo(IP_RECHAZO), 'Invalid API-key, IP, or permissions for action, request ip: 190.12.34.56');
  assert.equal(motivo(IP_RECHAZO_SIN_IP), 'Invalid API-key, IP, or permissions for action.');
  assert.equal(motivo(CLAVE_MALA), 'API-key format invalid.');
  assert.equal(motivo('{"msg":"Service unavailable."}'), 'Service unavailable.');
  assert.equal(motivo('{"error":"Bad gateway"}'), '{"error":"Bad gateway"}');
  assert.equal(motivo('Gateway timeout'), 'Gateway timeout');
  assert.equal(motivo(''), 'sin respuesta');
});

test('avisa en cada lectura rechazada, sin publicar otro mensaje ni soltar el vivo', () => {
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
    { RESP_SIMULADA: IP_RECHAZO_SIN_IP, RESP_OK: SALDOS_OK },
  );
  assert.equal(salida, [
    'lectura',
    'vibra',
    'voz IP verificar',
    'registro IP | IP verificar: la clave no acepta la IP de ahora',
    'fallo ip',
    'lectura',
    'vibra',
    'voz IP verificar',
    'registro IP | IP verificar: la clave no acepta la IP de ahora',
    'fallo ip',
    'lectura',
    'registro IP | IP verificada: la lectura de saldos volvió',
    'parte ',
    'parte IP verificada',
    'lectura',
    '',
  ].join('\n'), 'la voz avisa en cada rechazo; el reporte queda en el mismo mensaje y la recuperación se anota solo una vez');
  assert.equal(salida.split('\n').filter((linea) => linea === 'lectura').length, 4, 'cada ciclo usa solo una lectura');
  assert.equal((salida.match(/voz IP verificar/g) || []).length, 2, 'la voz se mantiene en cada vuelta rechazada');
  assert.ok(!salida.includes('slack corte'), 'el aviso de IP no publica un mensaje propio ni suelta el vivo');
  assert.ok(!salida.includes('espera'), 'no se pausa para confirmar una segunda lectura');
  assert.ok(!FUENTE.includes('.ip-aviso'), 'se eliminó el estado persistente del aviso');
});

test('el IP no abre ni suelta el mensaje vivo; el cruce conserva el corte', () => {
  assert.ok(!funcion('aviso_ip').includes('espejo'), 'el aviso de IP queda dentro del parte editado');
  assert.ok(FUENTE.includes('marca="refresco"\n      [ -n "$disparo" ] && marca="corte"'), 'solo el cruce pasa por la marca de corte');
  assert.ok(funcion('slack_parte').includes('if [ "$marca" = "corte" ]; then'), 'el camino de corte sigue existiendo para el cruce');
});

test('el refresco actualiza el mensaje vivo y el corte real sigue publicando otro', () => {
  const script = [
    'set -u',
    'SLACK_CANAL="C0CPUD7B8N9"',
    'SLACK_TS="123.456"',
    'RESP_T=""',
    'json_texto() { printf "%s" "$1"; }',
    'slack_ts_leer() { return 0; }',
    'slack_api() { printf "%s\\n" "$1" >> "$SALIDA"; RESP_T="{\\"ok\\":true}"; }',
    'slack_ok() { case "$1" in *true*) return 0;; *) return 1;; esac; }',
    'slack_error() { printf "error"; }',
    'slack_fallo() { printf "fallo\\n" >> "$SALIDA"; }',
    'slack_ts_borrar() { printf "borrar\\n" >> "$SALIDA"; }',
    'slack_ts_guardar() { printf "guardar %s\\n" "$1" >> "$SALIDA"; }',
    funcion('slack_parte'),
  ].join('\n');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exec-live-'));
  const salida = path.join(dir, 'salida.txt');
  fs.writeFileSync(salida, '');
  const r = spawnSync('bash', ['-c', script + '\nslack_parte "refresco" "reporte"; slack_parte "corte" "cruce"'], {
    encoding: 'utf8', env: { ...process.env, SALIDA: salida },
  });
  assert.equal(r.status, 0, `estado ${r.status}; stderr: ${r.stderr}`);
  assert.equal(fs.readFileSync(salida, 'utf8'), 'chat.update\nchat.postMessage\nborrar\n',
    'el refresco usa chat.update y el corte del cruce conserva su mensaje aparte');
});

test('el parte deja solo el mensaje de Binance y separa el aviso de IP', () => {
  const parte = FUENTE.slice(FUENTE.indexOf('if [ -n "$saldo_fallo" ]; then'), FUENTE.indexOf('if [ -n "$vela_vieja" ] || [ -n "$disparo" ]'));
  const i = parte.indexOf('suma "Saldo: no disponible"');
  const j = parte.indexOf('suma ""', i);
  const k = parte.indexOf('suma "$saldo_fallo"', j);
  const l = parte.indexOf('suma ""', k);
  const m = parte.indexOf('suma "IP verificar"', l);
  assert.ok(i >= 0 && j > i && k > j, 'el mensaje va después de una línea en blanco tras el saldo no disponible');
  assert.ok(l > k && m > l, 'el aviso de IP va después de una línea en blanco del mensaje de Binance');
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
