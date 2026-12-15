// Las tres ventanas de la página del Exec se calculan contra la fecha de hoy,
// no contra el último asiento, y el registro acepta movimientos pequeños.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {ventanasCerradas} from '../exec/ventanas.mjs';
const data=JSON.parse(fs.readFileSync(new URL('../exec/movimientos.json',import.meta.url)));
const html=fs.readFileSync(new URL('../exec/index.html',import.meta.url),'utf8');

test('sin fecha, las ventanas cierran en el último asiento (lo que queda escrito en la página)',()=>{
  const w=ventanasCerradas(data.records);
  assert.deepEqual(w.map(x=>x.label),['Día','Semana','Mes']);
  for(const x of w){assert.equal(x.end,data.records[0].date);assert.equal(x.current,data.records[0].balance)}
});

test('el 15 de diciembre: día plano, semana contra el saldo del 8, mes sin corte',()=>{
  const [dia,semana,mes]=ventanasCerradas(data.records,'2026-12-15');
  assert.equal(dia.start,'2026-12-14');assert.equal(dia.end,'2026-12-15');assert.equal(dia.base,198.08);assert.equal(dia.current,198.08);assert.equal(dia.percent,0);
  assert.equal(semana.start,'2026-12-08');assert.equal(semana.base,170.96);assert.equal(semana.current,198.08);
  assert.equal(semana.percent,Math.round((198.08/170.96-1)*10000)/100);
  assert.equal(mes.start,'2026-11-15');assert.equal(mes.base,0);assert.equal(mes.percent,null);
});

test('un día después del último asiento el día se compara con ayer, no con el asiento',()=>{
  const [dia]=ventanasCerradas(data.records,'2026-12-15');
  assert.equal(dia.start,'2026-12-14');assert.equal(dia.base,198.08);assert.equal(dia.percent,0);
});

test('la fecha de hoy nunca deja fuera un asiento asentado',()=>{
  const [dia]=ventanasCerradas(data.records,'2026-12-01');
  assert.equal(dia.end,data.records[0].date);assert.equal(dia.current,data.records[0].balance);
});

test('la página trae las ventanas escritas, sus anclas y los datos para recalcularlas',()=>{
  assert.ok(html.includes('id="ventanas-datos"'));
  for(const label of ['Día','Semana','Mes'])assert.ok(html.includes(`data-ventana="${label}"`),label);
  for(const ancla of ['data-desde-fecha','data-desde-saldo','data-hasta-fecha','data-hasta-saldo','data-variacion'])assert.ok(html.includes(ancla),ancla);
  const datos=JSON.parse(html.match(/id="ventanas-datos">(.*?)<\/script>/s)[1]);
  assert.equal(datos.records.length,data.records.length);
  for(const r of datos.records){assert.ok(r.date);assert.equal(typeof r.change,'number')}
});

test('el guion de la página corre y deja las ventanas de hoy',()=>{
  const codigo=html.match(/<script>\(function\(\)\{.*?\}\)\(\);<\/script>/s)[0].replace(/^<script>|<\/script>$/g,'');
  const datos=html.match(/id="ventanas-datos">(.*?)<\/script>/s)[1];
  const nodos={};
  const seccion=label=>nodos[label]??=({label,valores:{},querySelector(sel){return this.valores[sel]??=({textContent:'',className:''})}});
  const document={getElementById:id=>id==='ventanas-datos'?{textContent:datos}:null,
    querySelector:sel=>{const m=sel.match(/^\[data-ventana="(.+)"\]$/);return m?seccion(m[1]):null}};
  new Function('document',codigo)(document);
  const hoy=new Date(),dos=n=>String(n).padStart(2,'0'),iso=`${hoy.getFullYear()}-${dos(hoy.getMonth()+1)}-${dos(hoy.getDate())}`;
  const esperadas=ventanasCerradas(data.records,iso);
  for(const w of esperadas){
    const n=seccion(w.label);
    assert.ok(n.valores['[data-hasta-fecha]'].textContent.endsWith('dic')||n.valores['[data-hasta-fecha]'].textContent.includes(' '),w.label);
    assert.equal(n.valores['[data-variacion]'].textContent,w.percent===null?'Sin corte':(w.percent<0?'−':w.percent>0?'+':'')+Math.abs(w.percent).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2})+'%',w.label);
    assert.ok(n.valores['[data-variacion]'].className.includes(w.percent<0?'baja':w.percent>0?'sube':'igual'),w.label);
  }
});

test('un movimiento pequeño entra al registro con su tipo y su etiqueta',()=>{
  const registros=[{date:'2026-12-15',change:-1.2,balance:196.88,percent:-0.61,tipo:'abortado',asset:'Cuenta',nota:'salí antes de la señal',approximate:false},...data.records];
  const [dia]=ventanasCerradas(registros,'2026-12-15');
  assert.equal(dia.current,196.88);assert.equal(dia.base,198.08);assert.equal(dia.percent,-0.61);
});
