import test from 'node:test';
import assert from 'node:assert/strict';
import { referenciaPreApertura, estadoBolsa, textoBolsa, textoCorto, horaUTC4 } from '../app/modulos/bolsa-nyse.mjs';
const t = (s) => textoBolsa(estadoBolsa(Date.parse(s)));
test('sábado: cerrada por fin de semana, abre el lunes 10:30 UTC-4 (invierno)', () => {
  assert.match(t('2026-11-28T21:00:00Z'), /fin de semana.*sábados ni los domingos.*abre lunes 30 nov, 10:30 a\. m\. y cierra lunes 30 nov, 5:00 p\. m\./);
});
test('sesión regular abierta y cierre a las 5:00 p. m. UTC-4 en invierno, 4:00 p. m. en verano', () => {
  assert.match(t('2026-11-30T16:00:00Z'), /abierta · cierra lunes 30 nov, 5:00 p\. m\./);
  assert.match(t('2026-06-02T15:00:00Z'), /abierta · cierra martes 2 jun, 4:00 p\. m\./);
});
test('cambio de hora: lunes 9 mar 2026 abre 9:30 a. m. UTC-4', () => {
  assert.match(t('2026-03-06T22:00:00Z'), /abre lunes 9 mar, 9:30 a\. m\./);
});
test('feriado y cierre anticipado', () => {
  assert.match(t('2026-11-26T15:00:00Z'), /feriado: Acción de Gracias.*abre viernes 27 nov, 10:30 a\. m\. y cierra viernes 27 nov, 2:00 p\. m\..*cierre anticipado/);
  assert.match(t('2026-11-27T17:30:00Z'), /cierra viernes 27 nov, 2:00 p\. m\..*cierre anticipado/);
  assert.match(t('2026-12-24T16:00:00Z'), /cierre anticipado/);
});
test('fuera de 2026 a 2028 no afirma nada', () => {
  assert.match(t('2029-01-02T15:00:00Z'), /sin calendario cargado/);
  assert.equal(horaUTC4(Date.parse('2026-11-30T14:30:00Z')), 'lunes 30 nov, 10:30 a. m.');
});
test('texto corto junto al reloj', () => {
  const c = (s) => textoCorto(estadoBolsa(Date.parse(s)));
  assert.equal(c('2026-11-28T21:00:00Z'), 'Bolsa cerrada · lun 30: 10:30 a. m.–5:00 p. m. (UTC-4)');
  assert.equal(c('2026-11-30T16:00:00Z'), 'Bolsa abierta · cierra 5:00 p. m. (UTC-4)');
  assert.equal(c('2026-11-26T15:00:00Z'), 'Bolsa cerrada · vie 27: 10:30 a. m.–2:00 p. m. (UTC-4) · cierre anticipado');
  assert.equal(c('2029-01-02T15:00:00Z'), 'Bolsa: sin calendario cargado');
});

test('referencia previa a la apertura: 10 min antes de las 9:30 de Nueva York (10:20 UTC-4 en invierno, 9:20 en verano)', () => {
  const h = (ms) => horaUTC4(ms).replace(/^[^,]*, /, '');
  const a = referenciaPreApertura(Date.parse('2026-11-30T16:00:00Z')); // lunes con sesión abierta
  assert.equal(h(a.ref), '10:20 a. m.'); assert.equal(a.deHoy, true); assert.equal(a.abre - a.ref, 600000);
  const v = referenciaPreApertura(Date.parse('2026-06-02T15:00:00Z'));
  assert.equal(h(v.ref), '9:20 a. m.');
});
test('antes de la referencia de hoy usa la sesión anterior y anuncia la de hoy; fin de semana usa el viernes', () => {
  const lun = referenciaPreApertura(Date.parse('2026-11-30T09:55:00Z')); // lunes 5:55 UTC-4
  assert.equal(lun.deHoy, false); assert.match(horaUTC4(lun.ref), /viernes 27 nov, 10:20/); assert.match(horaUTC4(lun.hoyPendiente.ref), /lunes 30 nov, 10:20/);
  const sab = referenciaPreApertura(Date.parse('2026-11-28T21:00:00Z'));
  assert.match(horaUTC4(sab.ref), /viernes 27 nov, 10:20/); assert.equal(sab.hoyPendiente, null);
  const jue = referenciaPreApertura(Date.parse('2026-11-26T20:00:00Z')); // Acción de Gracias: la del miércoles
  assert.match(horaUTC4(jue.ref), /miércoles 25 nov, 10:20/);
});
test('sin calendario fuera de 2026 a 2028', () => { assert.equal(referenciaPreApertura(Date.parse('2030-01-10T15:00:00Z')), null); });
