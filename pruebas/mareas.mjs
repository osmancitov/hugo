import test from 'node:test';
import assert from 'node:assert/strict';
import { cicloDelDia, cierresProximos, instanteLocal, TRAMOS, tramoEn } from '../mercado/mareas/mareas.mjs';
import { lecturaMarea, estadoAlReves } from '../mercado/mareas/marea.mjs';
import { TOKENS, MARES, ORDEN, familias } from '../mercado/fondos/monitor-sox/tokens.mjs';
import { estadoDeObservacion } from '../registros/curvas-banda.mjs';

test('tramos: ocho, continuos de 20:00 a 20:00, con lectura del registro', () => {
  assert.equal(TRAMOS.length, 8);
  assert.equal(TRAMOS[0].desde, 20);
  assert.equal(TRAMOS[TRAMOS.length - 1].hasta, 44);
  for (let i = 1; i < TRAMOS.length; i++) assert.equal(TRAMOS[i].desde, TRAMOS[i - 1].hasta);
  for (const t of TRAMOS) {
    assert.ok(t.nombre && Number.isFinite(t.mediana) && t.sube >= 0 && t.sube <= 100 && t.tamano > 0 && t.giro >= 0 && t.giro <= 100, t.nombre);
  }
});

test('tramoEn: la noche de Asia cruza medianoche', () => {
  assert.equal(tramoEn(21).nombre, 'Asia');
  assert.equal(tramoEn(0.5).nombre, 'Asia');
  assert.equal(tramoEn(2).nombre, 'Cierre de Asia');
  assert.equal(tramoEn(11).nombre, 'Nueva York, mañana');
  assert.equal(tramoEn(18).nombre, 'Extendido');
});

test('reloj en invierno: Nueva York abre 10:30 y Tokio abre 20:00 UTC-4', () => {
  const { puntos, esHoy } = cicloDelDia(Date.UTC(2026, 11, 3, 12, 0)); // jueves 3-dic-2026
  assert.equal(esHoy, true);
  assert.equal(puntos.find((p) => p.texto === 'abre Nueva York').pos, 10.5);
  assert.equal(puntos.find((p) => p.texto === 'cierra Nueva York').pos, 17);
  assert.equal(puntos.find((p) => p.texto === 'abren Tokio y Seúl').pos, 20);
  assert.equal(puntos.find((p) => p.texto.includes('abren Europa')).pos, 4);
  assert.equal(puntos.find((p) => p.texto === 'cierra Seúl').pos, 2.5); // 15:30 en Seúl
  assert.equal(puntos.find((p) => p.texto === 'cierra Taiwán').pos, 1.5); // 13:30 en Taiwán
  assert.ok(puntos.find((p) => p.texto === 'datos de EE. UU.'));
  assert.ok(puntos.every((p) => !p.texto.includes('choque')));
});

test('reloj en verano: Nueva York abre 9:30 UTC-4 (horario adelantado)', () => {
  const { puntos } = cicloDelDia(Date.UTC(2026, 6, 15, 12, 0)); // miércoles 15-jul-2026
  assert.equal(puntos.find((p) => p.texto === 'abre Nueva York').pos, 9.5);
  assert.equal(puntos.find((p) => p.texto === 'cierra Nueva York').pos, 16);
});

test('fin de semana: el reloj muestra el último día con sesión', () => {
  const { puntos, esHoy } = cicloDelDia(Date.UTC(2026, 11, 6, 12, 0)); // domingo 6-dic-2026
  assert.equal(esHoy, false);
  assert.ok(puntos.find((p) => p.texto === 'abre Nueva York'));
});

test('feriado: Navidad 2026 no tiene sesión y el ciclo cae al día anterior', () => {
  const { puntos, esHoy } = cicloDelDia(Date.UTC(2026, 11, 25, 18, 0)); // viernes 25-dic-2026
  assert.equal(esHoy, false);
  assert.ok(puntos.find((p) => p.texto === 'abre Nueva York')); // ciclo del jueves 24
});

test('lectura: expansión al alza mayor a 5 %', () => {
  const l = lecturaMarea({ apertura: 40.37, actual: 44.21, cierreAyer: 40.18, horas: 8.2 });
  assert.equal(l.estado, 'expansión al alza');
  assert.ok(l.lineas.join(' ').includes('narrativa'));
  assert.ok(!l.lineas.join(' ').includes('no predice')); // sin aclaratorias: solo números y regla del modelo
});

test('lectura: calma y expansión a la baja', () => {
  assert.equal(lecturaMarea({ apertura: 40, actual: 40.8, cierreAyer: 39.9, horas: 3 }).estado, 'calma');
  assert.equal(lecturaMarea({ apertura: 44, actual: 41.3, cierreAyer: 44.1, horas: 5 }).estado, 'expansión a la baja');
});

test('cierres próximos: diciembre 2026 trae el cierre temprano del 24 y Navidad', () => {
  const lista = cierresProximos(Date.UTC(2026, 11, 3, 12, 0));
  assert.ok(lista.find((c) => c.texto.includes('cierra temprano') && c.texto.includes('2:00 p. m.')));
  assert.ok(lista.find((c) => c.texto.includes('Navidad')));
  assert.ok(lista.find((c) => c.texto.includes('Año Nuevo')));
});

test('instanteLocal resuelve el desfase de cada mercado', () => {
  assert.equal(new Date(instanteLocal('Asia/Tokyo', 2026, 12, 4, 9, 0)).toISOString(), '2026-12-04T00:00:00.000Z');
  assert.equal(new Date(instanteLocal('Europe/London', 2026, 12, 4, 8, 0)).toISOString(), '2026-12-04T08:00:00.000Z');
  assert.equal(new Date(instanteLocal('America/New_York', 2026, 7, 15, 9, 30)).toISOString(), '2026-07-15T13:30:00.000Z');
});

test('la marea es una por familia: cada token declara su mar y si va al revés', () => {
  for (const k of ORDEN) {
    const T = TOKENS[k];
    assert.ok(MARES[T.familia], k + ' declara una familia con su mar');
    assert.equal(typeof T.inversa, 'boolean', k + ' dice si va al revés de su mar');
  }
  const f = familias();
  assert.deepEqual(f.map((x) => x.familia), ['SOX', 'EDEN'], 'SOX y EDEN, cada familia aparte');
  assert.deepEqual(f[0].tokens, ['SOX', 'SOXL', 'SOXS'], 'SOXL y SOXS cuelgan del SOX');
  assert.equal(MARES.SOX.simbolo, 'SOXLBUSDT', 'las tres páginas del SOX leen el mismo mar');
  assert.equal(MARES.EDEN.simbolo, 'EDENUSDT', 'EDEN trae su propio mar');
  assert.equal(TOKENS.SOXS.inversa, true, 'el SOXS se lee al revés del índice');
  assert.equal(TOKENS.SOXL.inversa, false);
});

test('el estado leído por el barco inverso', () => {
  assert.equal(estadoAlReves('expansión al alza'), 'expansión a la baja');
  assert.equal(estadoAlReves('expansión a la baja'), 'expansión al alza');
  assert.equal(estadoAlReves('calma'), 'calma');
});

test('la lectura nombra el instrumento del mar: el SOXL para el SOX, el EDEN para EDEN', () => {
  const sox = lecturaMarea({ apertura: 40, actual: 40.8, cierreAyer: 39.9, horas: 3, instrumento: 'SOXL' });
  assert.ok(sox.lineas[0].startsWith('El SOXL abrió hoy'));
  const eden = lecturaMarea({ apertura: 2, actual: 2.1, cierreAyer: 1.98, horas: 4, instrumento: 'EDEN' });
  assert.ok(eden.lineas[0].startsWith('El EDEN abrió hoy'));
});

test('el estado de observación: la ventana de 7 avisa y la de 30 confirma', () => {
  const gana = (n) => Array.from({ length: n }, () => 1);
  const pierde = (n) => Array.from({ length: n }, () => -1);
  const arriba = estadoDeObservacion(gana(40));
  assert.equal(arriba.aviso, false, 'todo en verde: no avisa');
  const cae = estadoDeObservacion([...gana(40), ...pierde(7)]);
  assert.equal(cae.aviso, true, 'los últimos siete ciclos pierden: avisa');
  assert.equal(cae.confirmado, true, 'y la ventana de 30 también está por debajo: confirma');
  assert.equal(estadoDeObservacion(gana(5)), null, 'con menos de siete ciclos no hay estado');
  // la referencia de la serie larga manda: el mismo tramo corto, comparado con una raya más alta, avisa igual
  const conReferencia = estadoDeObservacion([...gana(6), -1], { deficit: 95, tamano: 0 });
  assert.equal(conReferencia.aviso, true, 'la ventana de 7 queda por debajo de la referencia larga');
});
