// El registro del Exec empatado con el Trade History de Binance y la serie de saldos.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync(new URL('../exec/movimientos.json',import.meta.url)));
const serie=JSON.parse(fs.readFileSync(new URL('../exec/participacion.json',import.meta.url)));

// El saldo del cierre cambia con cada asiento: se comprueba que cuadre consigo mismo, no un número fijo.
test('el registro cierra en el saldo del último asiento y la reconciliación dice lo mismo',()=>{
  assert.equal(data.reconciliation.current_balance,data.records[0].balance);
  assert.equal(data.reconciliation.date,data.records[0].date);
  assert.equal(data.records[0].balance,Math.round((data.records[1].balance+data.records[0].change)*100)/100);
});

test('la cadena del saldo cuadra al centavo en los 14 asientos',()=>{
  for(let i=data.records.length-1;i>0;i--){
    const antes=data.records[i].balance,despues=data.records[i-1].balance,cambio=data.records[i-1].change;
    assert.ok(Math.abs(despues-antes-cambio)<0.005,`${data.records[i-1].date} ${data.records[i-1].asset}: ${antes}+${cambio}≠${despues}`);
  }
  assert.equal(data.records.at(-1).balance,160);
});

test('las 10 operaciones nuevas van del 9-dic 16:20 al 14-dic 12:54 y ninguna se filtra',()=>{
  const nuevas=data.records.filter(r=>r.orden_compra);
  assert.equal(nuevas.length,10);
  assert.equal(nuevas.at(-1).date,'2026-12-09');assert.equal(nuevas.at(-1).buy_time,'16:20');
  assert.equal(nuevas[0].date,'2026-12-14');assert.equal(nuevas[0].sell_time,'12:54');
  assert.equal(nuevas.filter(r=>r.change<0).length,4,'las cuatro que cierran en pérdida también entran');
  assert.equal(nuevas.reduce((s,r)=>Math.round(s+r.change*100),0),Math.round((198.08-188.01)*100),'los cambios suman lo que subió la wallet desde el 9-dic');
});

test('cada operación agrupa sus ejecuciones y el USDT de la orden es la suma de sus pedazos',()=>{
  for(const r of data.records.filter(r=>r.ejecuciones)){
    const c=r.ejecuciones.compra,v=r.ejecuciones.venta;
    const suma=e=>Math.round(e.reduce((s,x)=>s+x.total,0)*1e5)/1e5;
    const cant=e=>Math.round(e.reduce((s,x)=>s+x.cantidad,0)*1e5)/1e5;
    assert.equal(cant(c),cant(v),r.date+': compra y venta con la misma cantidad');
    assert.equal(cant(c),r.cantidad);
    assert.equal(suma(c),r.usdt.compra);assert.equal(suma(v),r.usdt.venta);
    assert.equal(r.par.endsWith('USDT'),true);
    assert.ok(r.orden_compra&&r.orden_venta);
  }
});

test('la serie de saldos queda lista para la gráfica de participación',()=>{
  assert.equal(serie.puntos.length,data.records.length);
  assert.equal(serie.desde,data.records.at(-1).date);
  assert.equal(serie.hasta,data.records[0].date);
  assert.equal(serie.puntos.at(-1).saldo,data.records[0].balance);
  assert.equal(serie.puntos[0].saldo,data.records.at(-1).balance);
  for(let i=1;i<serie.puntos.length;i++)assert.ok(serie.puntos[i].ts>serie.puntos[i-1].ts,'la serie va en orden de tiempo');
  for(const p of serie.puntos)assert.ok(p.ts&&p.saldo>0&&p.tipo);
});
