// El estado del vivo: la cabecera no debe anunciar una avería mientras carga.
// La regresión del 13-dic-2026: el rótulo solo sabía de mensajes del WebSocket y el HTML inicial
// decía «sin datos aún» aunque ya mostraba precios del registro.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { textoUltimo, horaUTC, SIN_DATOS } from '../app/modulos/estado-vivo.mjs';

const leer = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8');
const mon = leer('app/monitor.mjs');

test('el caso del 13-dic-2026: registro del día en la tabla y ningún mensaje del vivo', () => {
  // 00:37:16Z, la lectura más reciente del registro era la de las 00:30 UTC.
  const rotulo = textoUltimo({ desdeMensaje: 0, desdeRegistro: '2026-12-13T00:30:22.837Z', ahora: Date.parse('2026-12-13T00:37:16Z'), hayDatos: true });
  assert.notEqual(rotulo, 'sin datos aún', 'con precios en la tabla la cabecera no puede decir que no hay datos');
  assert.equal(rotulo, 'registro de las 00:30 UTC', 'dice de qué registro son los datos que se ven');
});

test('sin nada todavía se está leyendo: nunca «sin datos»', () => {
  assert.ok(!SIN_DATOS.includes('sin datos'), 'el texto de espera no afirma que no haya datos');
  assert.equal(textoUltimo({ hayDatos: false }), SIN_DATOS);
  assert.equal(textoUltimo({}), SIN_DATOS);
});

test('con datos y sin sello del registro el rótulo sigue siendo cierto', () => {
  assert.equal(textoUltimo({ hayDatos: true }), 'datos del registro del día');
  assert.equal(textoUltimo({ hayDatos: true, desdeRegistro: 'no es una fecha' }), 'datos del registro del día');
});

test('cuando el vivo entrega, el rótulo vuelve a contar segundos', () => {
  const ahora = Date.parse('2026-12-13T00:40:00Z');
  assert.equal(textoUltimo({ desdeMensaje: ahora - 2000, ahora, hayDatos: true }), 'último dato ahora');
  assert.equal(textoUltimo({ desdeMensaje: ahora - 42000, ahora, hayDatos: true }), 'último dato hace 42 s');
  assert.equal(textoUltimo({ desdeMensaje: ahora - 42000, ahora, hayDatos: false }), 'último dato hace 42 s');
});

test('horaUTC lee el sello de la lectura en UTC', () => {
  assert.equal(horaUTC('2026-12-13T00:30:22.837Z'), '00:30 UTC');
  assert.equal(horaUTC('2026-12-13T21:05:00Z'), '21:05 UTC');
  assert.equal(horaUTC(null), null);
  assert.equal(horaUTC(''), null);
});

test('el monitor usa el módulo y no lleva el rótulo fijo que mentía', () => {
  assert.ok(mon.includes("from './modulos/estado-vivo.mjs'"), 'la decisión del rótulo vive en el módulo');
  assert.ok(mon.includes('pintarEstadoVivo()'), 'la cabecera se repinta con los datos, no solo con el latido');
  assert.ok(!mon.includes('sin datos aún'), 'la cadena que se veía con la página llena no vuelve al monitor');
  assert.ok(!/<span id="ultimo">[^<]*sin datos/.test(mon), 'el HTML inicial no afirma que no haya datos');
});
