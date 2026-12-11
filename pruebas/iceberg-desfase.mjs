// El pre-cálculo del iceberg de la ventana vigente puede quedar viejo frente a las velas
// publicadas (una vela que llegó tarde o que se corrigió después del cálculo). La publicación
// lo rehace en vez de detenerse (11-dic-2026), pero un desfase de otra clase sigue siendo un
// fallo: archivo ilegible, fila fuera de la ventana o un día que no tiene velas.
import { catalogoDeCarpetas } from './_catalogo.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { generarDetalles } from '../app/generar-colores-iceberg.mjs';
import { rehacerIcebergVigente } from '../app/modulos/pre-calculado.mjs';

const DIA = 86400000;
const TS = Date.UTC(2026, 10, 20); // 20-nov-2026, 00:00 UTC
const AHORA = TS + 2 * DIA; // la jornada del 20 ya cerró: es la vigente
const aammdd = (ts) => new Date(ts).toISOString().slice(2, 10).replace(/-/g, '');

// Tres activos: A sube (10→11), B baja (10→9) y C queda plana (10→10): dos verdes y un rojo.
function armar() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hugo-desfase-'));
  const velas = path.join(dir, 'registros/velas-24h');
  for (const clase of ['stock', 'cripto']) {
    for (const [c, cierre] of [['A', '11'], ['B', '9'], ['C', '10']]) {
      const p = path.join(velas, clase, c);
      fs.mkdirSync(p, { recursive: true });
      fs.writeFileSync(path.join(p, '2611_' + c), JSON.stringify([[TS, '10', '11', '9', cierre]]));
    }
  }
  catalogoDeCarpetas(path.join(dir, 'registros'));
  const pre = path.join(dir, 'registros/pre-calculado/stock/iceberg-90d');
  fs.mkdirSync(pre, { recursive: true });
  return { dir, pre, archivo: path.join(pre, `${aammdd(TS - 88 * DIA)}-${aammdd(TS + DIA)}_iceberg`) };
}

test('un pre-cálculo viejo se rehace con las velas y la publicación sigue', () => {
  const { dir, archivo } = armar();
  try {
    fs.writeFileSync(archivo, JSON.stringify([[TS, 2, 0]]) + '\n'); // foto anterior: faltaba el bajista
    const out = generarDetalles(dir, AHORA);
    assert.deepEqual(out.stock[TS], [2, 1, 1]);
    assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')), [[TS, 2, 1]]);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'iceberg-colores.json'), 'utf8')).stock[TS], [2, 1, 1]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('una fila de un día sin velas sigue deteniendo la publicación', () => {
  const { dir, archivo } = armar();
  try {
    fs.writeFileSync(archivo, JSON.stringify([[TS - 10 * DIA, 1, 0], [TS, 2, 1]]) + '\n');
    assert.throws(() => generarDetalles(dir, AHORA), /Detalle no coincide con stock.*día sin velas/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('una fila fuera de la ventana del nombre sigue deteniendo la publicación', () => {
  const { dir, archivo } = armar();
  try {
    fs.writeFileSync(archivo, JSON.stringify([[TS - 90 * DIA, 1, 1]]) + '\n');
    assert.throws(() => generarDetalles(dir, AHORA), /Detalle no coincide con stock.*fuera de la ventana/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('un pre-cálculo ilegible sigue deteniendo la publicación', () => {
  const { dir, archivo } = armar();
  try {
    fs.writeFileSync(archivo, 'no es json');
    assert.throws(() => generarDetalles(dir, AHORA), /ilegible/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('la pasada rehace el pre-cálculo del período solo si aún no está publicado', () => {
  const { dir, archivo } = armar();
  try {
    const rel = 'registros/pre-calculado/stock/iceberg-90d/' + path.basename(archivo);
    fs.writeFileSync(archivo, JSON.stringify([[TS, 2, 0]]) + '\n');
    // No está en la lista de lo que se va a subir: no se toca.
    assert.deepEqual(rehacerIcebergVigente({ dirRaiz: path.join(dir, 'registros'), ahora: AHORA, permitidos: new Set() }), []);
    assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')), [[TS, 2, 0]]);
    // Está por subir: se rehace con las velas y queda igual a ellas.
    assert.deepEqual(rehacerIcebergVigente({ dirRaiz: path.join(dir, 'registros'), ahora: AHORA, permitidos: new Set([rel]) }), [rel]);
    assert.deepEqual(JSON.parse(fs.readFileSync(archivo, 'utf8')), [[TS, 2, 1]]);
    // Ya cuadra: no vuelve a escribirlo.
    assert.deepEqual(rehacerIcebergVigente({ dirRaiz: path.join(dir, 'registros'), ahora: AHORA, permitidos: new Set([rel]) }), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
