// Las tres ventanas del saldo realizado: la regla vive en exec/ventanas.mjs y se prueba con un
// registro fijo, no con el del aparato, para que la prueba no cambie cuando se asienta un movimiento.
// La página del Exec ya no dibuja las ventanas (la curva de capital las reemplazó), así que aquí
// solo se comprueba que la página traiga su bloque de datos y no el de ventanas.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {ventanasCerradas} from '../exec/ventanas.mjs';

// Del más nuevo al más viejo, como en movimientos.json. El módulo solo usa date, change y approximate.
const registro=[
  {date:'2026-12-15',change:-1.22,approximate:false},
  {date:'2026-12-14',change:2},
  {date:'2026-12-08',change:10},
  {date:'2026-12-01',change:88},
  {date:'2026-11-15',change:100},
];

test('sin fecha, las ventanas cierran en el último asiento',()=>{
  const w=ventanasCerradas(registro);
  assert.deepEqual(w.map(x=>x.label),['Día','Semana','Mes']);
  for(const x of w){assert.equal(x.end,'2026-12-15');assert.equal(x.current,198.78)}
});

test('el día se compara con ayer, la semana con hace siete días y el mes con el mismo día del anterior',()=>{
  const [dia,semana,mes]=ventanasCerradas(registro);
  assert.equal(dia.start,'2026-12-14');assert.equal(dia.base,200);
  assert.equal(dia.percent,Math.round((198.78/200-1)*10000)/100);
  assert.equal(semana.start,'2026-12-08');assert.equal(semana.base,198);
  assert.equal(semana.percent,Math.round((198.78/198-1)*10000)/100);
  assert.equal(mes.start,'2026-11-15');assert.equal(mes.base,100);
  assert.equal(mes.percent,Math.round((198.78/100-1)*10000)/100);
});

test('un día después del último asiento el día se compara con ayer, no con el asiento',()=>{
  const [dia]=ventanasCerradas([
    {date:'2026-12-14',change:2},{date:'2026-12-08',change:10},{date:'2026-12-01',change:88},{date:'2026-11-15',change:100},
  ],'2026-12-15');
  assert.equal(dia.start,'2026-12-14');assert.equal(dia.base,200);assert.equal(dia.current,200);assert.equal(dia.percent,0);
});

test('sin base no se inventa el porcentaje: el mes queda en Sin corte',()=>{
  const [,,mes]=ventanasCerradas([{date:'2026-12-02',change:5}]);
  assert.equal(mes.base,0);assert.equal(mes.percent,null);
});

test('un movimiento pequeño entra al registro con su tipo y su etiqueta',()=>{
  const chico={date:'2026-12-15',change:-1.2,approximate:false,tipo:'abortado',nota:'salí antes de la señal'};
  const [dia]=ventanasCerradas([chico,...registro.slice(1)]);
  assert.equal(dia.current,198.8);assert.equal(dia.base,200);assert.equal(dia.percent,-0.6);
});

test('la página del Exec trae la curva de capital y sus datos, no las ventanas',()=>{
  const html=fs.readFileSync(new URL('../exec/index.html',import.meta.url),'utf8');
  assert.ok(html.includes('id="capital"'),'el lienzo de la curva');
  assert.ok(!html.includes('data-ventana='),'las ventanas ya no están en la página');
  const datos=JSON.parse(html.match(/id="capital-datos">(.*?)<\/script>/s)[1]);
  assert.ok(Array.isArray(datos.serie)&&datos.serie.length>1,'la serie del capital');
  assert.ok(Array.isArray(datos.trazo)&&datos.trazo.length>1,'el trazo agrupado');
});
