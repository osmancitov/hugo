import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const ini = html.indexOf("if(window.atajoLista)window.removeEventListener('keydown',window.atajoLista);");
const fin = html.indexOf("window.atajoLista=atajo;window.addEventListener('keydown',atajo);");
assert.ok(ini > 0 && fin > ini, 'falta el atajo de los activos de la lista');
const cuerpo = html.slice(ini, fin);

function montar(ids, sel0, idT = null) {
  const llamadas = [];
  let oyente = null;
  const ventana = { atajoLista: null, removeEventListener() {}, addEventListener: (_, f) => { oyente = f; } };
  const lista = { isConnected: true };
  const filasLista = ids.map(id => ({ id }));
  let sel = sel0;
  const elegir = id => { llamadas.push(id); sel = id; };
  const f = new Function('window', 'lista', 'filasLista', 'elegir', 'estado', 'idT', `with(estado){ ${cuerpo} window.atajoLista=atajo;window.addEventListener('keydown',atajo); }`);
  const estado = { get sel() { return sel; } };
  f(ventana, lista, filasLista, elegir, estado, idT);
  const tecla = (key, extra = {}) => {
    let previno = false;
    oyente({ key, target: { closest: () => null }, preventDefault() { previno = true; }, ...extra });
    return previno;
  };
  return { llamadas, tecla, lista };
}

test('flecha derecha recorre los activos de la lista en orden y vuelve al primero', () => {
  const m = montar(['a', 'b', 'c'], null);
  m.tecla('ArrowRight'); m.tecla('ArrowRight'); m.tecla('ArrowRight'); m.tecla('ArrowRight');
  assert.deepEqual(m.llamadas, ['a', 'b', 'c', 'a']);
});

test('flecha izquierda va al anterior y desde el primero al último', () => {
  const m = montar(['a', 'b', 'c'], 'a');
  m.tecla('ArrowLeft'); m.tecla('ArrowLeft');
  assert.deepEqual(m.llamadas, ['c', 'b']);
});

test('no actúa con modificadores, en campos de texto ni con otras teclas', () => {
  const m = montar(['a', 'b'], null);
  assert.equal(m.tecla('ArrowRight', { ctrlKey: true }), false);
  assert.equal(m.tecla('ArrowRight', { target: { closest: () => ({}) } }), false);
  assert.equal(m.tecla('ArrowDown'), false);
  assert.deepEqual(m.llamadas, []);
});

test('con un solo activo elegido no lo deselecciona', () => {
  const m = montar(['a'], 'a');
  m.tecla('ArrowRight');
  assert.deepEqual(m.llamadas, []);
});

test('Todos va primero en el ciclo de las flechas cuando la lista lo tiene', () => {
  const m = montar(['a', 'b'], null, 'stock:TODOS');
  m.tecla('ArrowRight'); m.tecla('ArrowRight'); m.tecla('ArrowRight');
  assert.deepEqual(m.llamadas, ['stock:TODOS', 'a', 'b']);
});
