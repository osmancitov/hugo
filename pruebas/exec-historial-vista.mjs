import test from 'node:test';
import assert from 'node:assert/strict';
import {agruparHistorial} from '../exec/historial-vista.mjs';
const r=(asset,change,balance)=>({asset,change,balance});
test('la lista agrupa sin cambiar ni perder originales; el neto sale de los saldos',()=>{
  const registros=[r('SOXL',10,110),r('SOXS',-1,100),r('SOXL',1,101),r('Inicio',100,100)];
  const original=structuredClone(registros);
  const f=agruparHistorial(registros,2);
  assert.equal(f.length,2);
  assert.deepEqual([f[0].inicial,f[0].final,f[0].cambio,f[0].porcentaje],[100,110,10,10]);
  assert.deepEqual(f.flatMap(x=>x.registros.slice().reverse()),registros);
  assert.deepEqual(registros, original);
});
test('si se compensa con la siguiente, prefiere la anterior cuando mantiene el umbral',()=>{
  const f=agruparHistorial([r('SOXL',-5,105),r('SOXL',3,110),r('SOXL',7,107),r('Inicio',100,100)],5);
  assert.deepEqual(f.map(g=>g.cambio??g.registros[0].change),[-5,10,100]);
  assert.equal(f[1].final,110);
});
