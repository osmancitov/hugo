// Series diarias de los 21 «Todos» (megareto, módulo 1): miembros por grupo y lista, promedio por día con la
// regla del visor, forma del archivo e idempotencia por cierre.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GRUPOS_TODOS, CLAVES_TODOS, DIAS_SERIE_TODOS, miembrosTodos, serieTodos, archivoTodos, validarTodos, escribirTodos } from '../app/modulos/todos-series.mjs';

const DIA = 86400000;
const cierre = Date.UTC(2026, 10, 29); // 2026-11-29, con la regla vigente (15-60, mínimo 35)
const ahora = cierre + DIA + 3600000; // la lista del cierre está al día para la lectura

// Vela diaria mínima: [ts, apertura, máximo, mínimo, cierre]. La variación es cierre/apertura - 1.
const vela = (t, o, c) => [t, String(o), String(Math.max(o, c)), String(Math.min(o, c)), String(c), '0', t + DIA - 1, '0', 1, '0', '0', '0'];

function raizPrueba() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'todos-series-'));
  const reg = (...p) => path.join(raiz, 'registros', ...p);
  // Catálogo stock: dos empresas (AAA, BBB), un fondo (FFF) y uno sin tipo (ZZZ); cripto: CCC.
  fs.mkdirSync(reg('catalogo'), { recursive: true });
  fs.writeFileSync(reg('catalogo', 'stock'), JSON.stringify({
    mercado: 'stock', generado: '2026-11-29', activos: [
      { codigo: 'AAA', nombre: 'A', tipo: 'empresa', meses: ['2611'] },
      { codigo: 'BBB', nombre: 'B', tipo: 'empresa', meses: ['2611'] },
      { codigo: 'FFF', nombre: 'F', tipo: 'fondo ETF', meses: ['2611'] },
      { codigo: 'ZZZ', nombre: 'Z', meses: ['2611'] },
    ],
  }));
  fs.writeFileSync(reg('catalogo', 'cripto'), JSON.stringify({
    mercado: 'cripto', generado: '2026-11-29', activos: [{ codigo: 'CCC', nombre: 'C', meses: ['2611'] }],
  }));
  const poner = (mercado, cod, velas) => {
    fs.mkdirSync(reg('velas-24h', mercado, cod), { recursive: true });
    fs.writeFileSync(reg('velas-24h', mercado, cod, `2611_${cod}`), JSON.stringify(velas));
  };
  poner('stock', 'AAA', [vela(cierre - 2 * DIA, 100, 110), vela(cierre - DIA, 110, 99), vela(cierre, 99, 100.98)]); // +10, -10, +2
  poner('stock', 'BBB', [vela(cierre - 2 * DIA, 100, 120), vela(cierre - DIA, 100, 100)]); // +20, 0; sin vela en el cierre
  poner('stock', 'FFF', [vela(cierre - 2 * DIA, 100, 100), vela(cierre - DIA, 100, 104)]); // 0, +4; sin vela en el cierre
  poner('stock', 'ZZZ', [vela(cierre, 100, 101)]); // +1 solo en el cierre
  poner('cripto', 'CCC', [vela(cierre - 2 * DIA, 100, 105), vela(cierre - DIA, 100, 105), vela(cierre, 100, 105)]); // +5 siempre
  // Núcleo (Campaña Líderes) de stock: AAA, BBB y FFF; de cripto: CCC.
  const lista = (mercado, codigos) => ({
    version: 1, mercado, cierre: '2026-11-29',
    regla: { duraciones: [15, 60], total: 46, minimo: 35 },
    nucleo: codigos, activos: codigos.map((codigo) => ({ codigo, apariciones: 46 })),
  });
  fs.mkdirSync(reg('nucleo', 'stock'), { recursive: true });
  fs.writeFileSync(reg('nucleo', 'stock', 'actual_nucleo'), JSON.stringify(lista('stock', ['AAA', 'BBB', 'FFF'])));
  fs.mkdirSync(reg('nucleo', 'cripto'), { recursive: true });
  fs.writeFileSync(reg('nucleo', 'cripto', 'actual_nucleo'), JSON.stringify(lista('cripto', ['CCC'])));
  return path.join(raiz, 'registros');
}

test('los 21 Todos: 7 claves por cada uno de los 3 grupos', () => {
  assert.deepEqual(GRUPOS_TODOS, ['empresas', 'fondos', 'cripto']);
  assert.deepEqual(CLAVES_TODOS, ['campana-lideres', 'campana-medianos', 'potencia-lideres', 'potencia-medianos', 'constancia-lideres', 'constancia-medianos', 'todas']);
  assert.equal(GRUPOS_TODOS.length * CLAVES_TODOS.length, 21);
  assert.ok(DIAS_SERIE_TODOS >= 90, 'la serie cubre la ventana más larga del visor');
});

test('los miembros son la lista vigente filtrada al grupo, como en el visor', () => {
  const raiz = raizPrueba();
  assert.deepEqual(miembrosTodos({ raiz, grupo: 'empresas', clave: 'campana-lideres', ahora }).map((a) => a.codigo), ['AAA', 'BBB']);
  assert.deepEqual(miembrosTodos({ raiz, grupo: 'fondos', clave: 'campana-lideres', ahora }).map((a) => a.codigo), ['FFF']);
  assert.deepEqual(miembrosTodos({ raiz, grupo: 'cripto', clave: 'campana-lideres', ahora }).map((a) => a.codigo), ['CCC']);
  assert.deepEqual(miembrosTodos({ raiz, grupo: 'fondos', clave: 'todas', ahora }).map((a) => a.codigo), ['FFF', 'ZZZ'], 'en «todas» entra también el stock sin tipo, como en grupoMercadoDe');
  assert.equal(miembrosTodos({ raiz, grupo: 'empresas', clave: 'todas', ahora }).length, 2);
});

test('la serie promedia las variaciones de los miembros con vela cada día', () => {
  const raiz = raizPrueba();
  const s = serieTodos({ raiz, grupo: 'empresas', clave: 'campana-lideres', cierre, dias: 3, ahora });
  assert.deepEqual(s.fechas, ['2026-11-27', '2026-11-28', '2026-11-29']);
  assert.ok(Math.abs(s.valores[0] - 15) < 1e-9, 'día 1: (10 + 20) / 2');
  assert.ok(Math.abs(s.valores[1] - (-5)) < 1e-9, 'día 2: (-10 + 0) / 2');
  assert.ok(Math.abs(s.valores[2] - 2) < 1e-9, 'día 3: solo AAA tiene vela y entra solo él');
  assert.deepEqual(s.conteo, [2, 2, 1]);
  assert.equal(s.miembros, 2);
  const f = serieTodos({ raiz, grupo: 'fondos', clave: 'campana-lideres', cierre, dias: 3, ahora });
  assert.ok(Math.abs(f.valores[0] - 0) < 1e-9 && Math.abs(f.valores[1] - 4) < 1e-9 && f.valores[2] === null, 'sin vela ningún miembro: null, no cero');
  assert.deepEqual(f.conteo, [1, 1, 0]);
});

test('el archivo lleva la forma publicada y pasa su validación; la idempotencia es por cierre', () => {
  const raiz = raizPrueba();
  const { j, escrito } = escribirTodos({ raiz, grupo: 'empresas', clave: 'campana-lideres', cierre, dias: 3, ahora, generado: '2026-11-30T00:10:00.000Z' });
  assert.ok(escrito);
  assert.equal(j.version, 1);
  assert.equal(j.grupo, 'empresas');
  assert.equal(j.todos, 'campana-lideres');
  assert.equal(j.mercado, 'stock');
  assert.equal(j.cierre, '2026-11-29');
  assert.equal(j.dias, 3);
  assert.equal(j.miembros, 2);
  assert.equal(j.fechas.at(-1), '2026-11-29');
  validarTodos(j, 'empresas', 'campana-lideres');
  const otraVez = escribirTodos({ raiz, grupo: 'empresas', clave: 'campana-lideres', cierre, dias: 3, ahora });
  assert.equal(otraVez.escrito, false, 'con el cierre ya cubierto no se reescribe');
  const diaSiguiente = escribirTodos({ raiz, grupo: 'empresas', clave: 'campana-lideres', cierre: cierre + DIA, dias: 3, ahora: ahora + DIA });
  assert.equal(diaSiguiente.escrito, true, 'un cierre más nuevo sí reescribe');
  assert.equal(diaSiguiente.j.cierre, '2026-11-30');
  assert.throws(() => validarTodos({ ...j, valores: j.valores.slice(1) }, 'empresas', 'campana-lideres'), /disparejos/);
  assert.throws(() => validarTodos({ ...j, grupo: 'fondos' }, 'empresas', 'campana-lideres'), /ilegible/);
});

test('«todas» de cripto promedia todo el catálogo del grupo', () => {
  const raiz = raizPrueba();
  const j = archivoTodos({ raiz, grupo: 'cripto', clave: 'todas', cierre, dias: 3, ahora });
  assert.equal(j.mercado, 'cripto');
  assert.equal(j.miembros, 1);
  assert.ok(j.valores.every((v) => Math.abs(v - 5) < 1e-9));
});
