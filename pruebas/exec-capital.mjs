import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {serieConReconstruccion, trazoCapital} from '../exec/capital.mjs';

const fecha = n => `2026-12-${String(n).padStart(2, '0')}`;
const serie = entradas => entradas.map(([dia, v, vivo]) => ({t: fecha(dia), v, vivo}));
const dias = trazo => trazo.map(([i, ms]) => [i, new Date(ms).toISOString().slice(0, 10)]);

test('agrupa variaciones de menos de 2 USD y mueve las fechas visuales solo hacia atrás', () => {
  const s = serie([[1,100],[3,101],[6,111],[6,107],[7,107.50],[8,108]]);
  const original = structuredClone(s);
  const trazo = trazoCapital(s, fecha(9));
  assert.deepEqual(dias(trazo), [[0,fecha(1)],[2,fecha(5)],[3,fecha(6)],[5,fecha(8)]]);
  assert.deepEqual(trazo.slice(1).map(([i],k) => s[i].v - s[trazo[k][0]].v), [11,-4,1]);
  assert.deepEqual(s, original);
});

test('si no caben, combina el movimiento menor sin mover las anclas', () => {
  const s = serie([[1,100],[2,97],[2,113],[2,106],[3,100],[3,92],[5,95],[6,96]]);
  assert.deepEqual(dias(trazoCapital(s, fecha(3))), [[0,fecha(1)],[2,fecha(2)],[4,fecha(3)],[6,fecha(5)],[7,fecha(6)]]);
});

test('si el cierre y el saldo vivo son del mismo día, traza un punto con el saldo vivo', () => {
  const s = serie([[1,100],[4,105],[6,103],[6,104,true]]);
  assert.deepEqual(dias(trazoCapital(s, fecha(2))), [[0,fecha(1)],[1,fecha(4)],[2,fecha(5)],[3,fecha(6)]]);
});

test('la reconstrucción cuadra sola, con precios archivados, sin exceder el saldo y con un cierre al día', () => {
  const read = rel => JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8'));
  const {registros} = read('../exec/capital-reconstruido.json');
  const fijo = (s, d) => {
    const [e, f=''] = s.split('.');
    return BigInt(e + f.padEnd(d, '0'));
  };
  const miles = 10n ** 14n; // 8 decimales de precio por 8 de cantidad, convertido a centavos.
  const porCentavos = (a, b) => (fijo(a,8) * fijo(b,8) + miles/2n) / miles;
  let saldo = fijo(registros[0].saldo,2);
  assert.equal(saldo,30655n);
  for (let i = 1; i < registros.length; i++) {
    const r = registros[i];
    assert.ok(registros[i-1].fecha < r.fecha);
    const vela = read('../'+r.fuente).find(v => v[0] === Date.parse(r.fecha));
    assert.equal(r.precio_compra,vela[1]);
    assert.equal(r.precio_venta,vela[4]);
    const compra = porCentavos(r.precio_compra,r.cantidad);
    const venta = porCentavos(r.precio_venta,r.cantidad);
    assert.equal(compra,fijo(r.monto_compra,2));
    assert.equal(venta,fijo(r.monto_venta,2));
    assert.equal(venta-compra,fijo(r.cambio,2));
    assert.ok(compra<=saldo);
    assert.ok(venta-compra>=200n || compra-venta>=200n);
    saldo+=venta-compra;
    assert.equal(saldo,fijo(r.saldo,2));
  }
  assert.equal(saldo,18026n);
  assert.equal(registros.find(r=>r.fecha===fecha(7)).saldo,'160.00');
});

test('conserva los puntos reales nuevos y no mezcla la reconstrucción si cambió el cierre base', () => {
  const s = serie([[1,100],[3,95],[4,120],[5,110],[6,112,true]]);
  const reconstruccion = [{fecha:fecha(1),saldo:'100.00'},{fecha:fecha(4),saldo:'120.00',cambio:'20.00',activo:'SOXL'}];
  const r = serieConReconstruccion(s,reconstruccion);
  assert.equal(r.reconstruida,true);
  assert.deepEqual(r.serie.map(p=>p.v),[100,120,110,112]);
  assert.deepEqual(r.serie.slice(-2),s.slice(-2));
  s[2].v=121;
  assert.deepEqual(serieConReconstruccion(s,reconstruccion),{serie:s,reconstruida:false});
});

test('la consolidación del 17 conserva el cierre intermedio real y el asiento anterior', () => {
  const read = rel => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
  const d = JSON.parse(read('../exec/movimientos.json'));
  const html = read('../exec/index.html');
  const a = JSON.parse(html.match(/id="capital-datos">(.*?)<\/script>/s)[1]);
  const i = d.records.findIndex(r=>r.date===fecha(17)&&r.referencia_asiento_anterior?.date===fecha(16));
  assert.ok(i>=0);
  const r = d.records[i];
  const saldoInicial = d.records[i+1].balance;
  assert.deepEqual([r.date, r.sell_time, saldoInicial, r.balance, r.change, r.percent], ['2026-12-17',null,168.51,192.50,23.99,14.24]);
  assert.equal(r.referencia_asiento_anterior.balance, 180.26);
  assert.equal(r.referencia_asiento_anterior.date, '2026-12-16');
  assert.equal(Math.round(r.sell*r.cantidad*100), 19250);
  assert.equal(Math.round(r.change/saldoInicial*10000)/100, 14.24);
  if(i===0 && !a.serie.at(-1).vivo) assert.deepEqual(a.trazo.slice(-3).map(([i,ms])=>[new Date(ms).toISOString().slice(0,10),a.serie[i].v]), [[fecha(14),174.05],[fecha(15),168.51],[fecha(17),192.50]]);
});
