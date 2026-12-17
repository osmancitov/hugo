import test from 'node:test';
import assert from 'node:assert/strict';
import { conciliarRegistro } from '../.github/registro-cruces.mjs';

const t=n=>60000*n;
const c=(n,a)=>({vela:t(n),a});
const archivo=(n,zona)=>({t:new Date(t(n)).toISOString(),zona});
const tabla={cruces:[archivo(1,'roja'),archivo(6,'verde'),archivo(9,'roja')],recorrido:[[t(12),10]],ciclo:164};

test('el archivo repara los recortes viejos y la última zona abre un solo ciclo',()=>{
  const guardado=[c(3,'roja'),c(6,'verde'),c(7,'verde'),c(9,'roja'),c(12,'verde'),c(15,'verde')];
  const nuevo=[c(18,'verde'),c(19,'roja'),c(20,'roja'),c(21,'verde')];
  assert.deepEqual(conciliarRegistro(guardado,nuevo,tabla),[c(6,'verde'),c(9,'roja'),c(12,'verde'),c(19,'roja'),c(21,'verde')]);
});

test('sin archivo no se reinicia un ciclo al cruzar otra vez hacia la misma zona',()=>{
  assert.deepEqual(conciliarRegistro([c(2,'verde')],[c(4,'verde'),c(6,'roja'),c(8,'roja')],null), [c(2,'verde'),c(6,'roja')]);
});
