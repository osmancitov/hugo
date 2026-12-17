import fs from 'node:fs';
import {agruparHistorial} from './historial-vista.mjs';
import {serieConReconstruccion, trazoCapital} from './capital.mjs';
import {ventanasCerradas,fechaBreve,num,pct} from './ventanas.mjs';
import {conjuntoDeCodigo} from '../app/modulos/conjuntos.mjs';
const data=JSON.parse(fs.readFileSync(new URL('./movimientos.json',import.meta.url)));
const price=(n,r)=>{const t=n.toLocaleString('es-VE',{minimumFractionDigits:r.price_decimals??2,maximumFractionDigits:r.price_decimals??2});return r.price_sin_cero_inicial?t.replace(/^0(?=[,.])/,''):t;};
// La ruta de un código: la de su conjunto en Mercado (mercado/<conjunto>/<código>/, 15-dic-2026). Antes
// salía mercado/<mercado>/<código>/ con el mercado viejo («stock»), que ya no existe y daba 404.
const rutaCodigo=(r)=>conjuntoDeCodigo(r.codigo)?`mercado/${conjuntoDeCodigo(r.codigo)}/${encodeURIComponent(r.codigo)}/`:null;
// Sin conjunto no hay página: el código va como texto, sin enlace (15-dic-2026: los códigos viejos no tienen ruta).
const activo=r=>r.codigo?(rutaCodigo(r)?`<a href="../${rutaCodigo(r)}">${r.codigo}</a>`:r.codigo):r.asset;
const op=(n,r)=>{const d=r.price_decimals??2;return n.toLocaleString('es-VE',{minimumFractionDigits:d,maximumFractionDigits:d})};
const cant=r=>r.cantidad.toLocaleString('es-VE',{minimumFractionDigits:0,maximumFractionDigits:5});
const operacion=(r,p)=>`${cant(r)} * ${op(p,r)}`;
const totales=(r,i)=>({compra:r.invertido??data.records[i+1].balance,venta:r.recibido??r.balance});
const signed=n=>(n>=0?'+':'−')+num(n);
const initial=data.records.at(-1).balance;
const lastKnown=data.records.findIndex(r=>r.balance!==null);
const current=data.records[lastKnown].balance+data.records.slice(0,lastKnown).reduce((sum,r)=>sum+r.change,0);
const windows=ventanasCerradas(data.records);
// El capital en una sola curva (15-dic-2026, pedido del dueño): Cimiento y Exec empalman el 7-dic con 160,
// un solo punto en esa fecha, sin duplicar ni dejar hueco. El trazo agrupa variaciones de saldo pequeñas
// y separa las grandes sin cambiar el historial; el saldo de hoy cierra la serie.
const cim=JSON.parse(fs.readFileSync(new URL('../cimiento/historial/movimientos.json',import.meta.url))).records;
const serieCapital=[...cim.slice().reverse(),...data.records.slice().reverse().filter(r=>r.asset!=='Inicio')]
 .map(r=>({t:r.date,v:r.balance,p:r.percent==null?null:r.percent,s:r.asset==='SOXL'||r.asset==='SOXS'?1:0}));
const curvasCiclos=JSON.parse(fs.readFileSync(new URL('../mercado/fondos/monitor-sox/curvas-todas.json',import.meta.url))).ciclos;
const desdeSox=Date.UTC(2026,10,25);
const fronteras=curvasCiclos.map((c,i)=>({n:i+1,t:c.t,abierto:c.abierto===true})).filter((f)=>f.t>=desdeSox);
// El saldo de hoy, leído del canal del Executor (15-dic-2026, pedido del dueño): va como último punto de la
// curva, con su hora, para que la línea llegue hasta lo que vale la cuenta ahora y no se quede en el último cierre.
const vivoCapital=(()=>{try{return JSON.parse(fs.readFileSync(new URL('./saldo-actual.json',import.meta.url)))}catch{return null}})();
if(vivoCapital&&Number.isFinite(vivoCapital.total)&&vivoCapital.leido){
 const ultimoCierre=serieCapital[serieCapital.length-1];
 if(!ultimoCierre||vivoCapital.leido>=ultimoCierre.t)
  serieCapital.push({t:vivoCapital.leido,v:vivoCapital.total,p:null,s:0,vivo:true,hora:vivoCapital.hora||null});
}
const ultimoCierre=[...serieCapital].reverse().find(p=>!p.vivo);
const corteCapital='2026-12-07';
const reconstruccion=JSON.parse(fs.readFileSync(new URL('./capital-reconstruido.json',import.meta.url)));
const {serie:serieDibujo,reconstruida}=serieConReconstruccion(serieCapital,reconstruccion.registros,reconstruccion.hasta_visual);
const trazo=trazoCapital(serieDibujo,corteCapital);
const notaCapital=reconstruida?'Curva reconstruida con precios de referencia. Operaciones reales en el historial.':'Movimientos agrupados para la gráfica. Fechas reales en el historial.';
const datosCapital=`<script type="application/json" id="capital-datos">${JSON.stringify({serie:serieDibujo,fronteras,trazo,corte:corteCapital})}</script>`;
const dibujoCapital=[
 '<script>(function(){',
 'var d=document.getElementById("capital-datos"),lienzo=document.getElementById("capital");',
 'if(!d||!lienzo)return;',
 'var D=JSON.parse(d.textContent),S=D.trazo.map(function(a){return Object.assign({},D.serie[a[0]],{x:a[1]})}),F=D.fronteras||[];',
 'if(!S.length)return;',
 'var dos=function(n){return String(n).padStart(2,"0")},h=new Date();',
 'var hoy=h.getFullYear()+"-"+dos(h.getMonth()+1)+"-"+dos(h.getDate());',
 'var ctx=lienzo.getContext("2d");',
 'var MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];',
 'var ms=function(t){var a=t.split("-").map(Number);return Date.UTC(a[0],a[1]-1,a[2])};',
 'var corto=function(t){var a=t.split("-").map(Number);return a[2]+" "+MES[a[1]-1]};',
 'var n2=function(v){return v.toLocaleString("es-VE",{minimumFractionDigits:2,maximumFractionDigits:2})};',
 'var CORTE=D.corte;',
 'function dibuja(){',
 ' var W=lienzo.clientWidth||1100,H=lienzo.clientHeight||340,dpr=window.devicePixelRatio||1;',
 ' if(lienzo.width!==Math.round(W*dpr)||lienzo.height!==Math.round(H*dpr)){lienzo.width=Math.round(W*dpr);lienzo.height=Math.round(H*dpr)}',
 ' ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);',
 ' var ML=70,MR=18,MT=30,MB=30;',
 ' var x0=S[0].x,x1=Math.max(x0+86400000,S[S.length-1].x,ms(hoy));',
 ' var mn=Infinity,mx=-Infinity;for(var i=0;i<S.length;i++){if(S[i].v<mn)mn=S[i].v;if(S[i].v>mx)mx=S[i].v}',
 ' var m=Math.max(8,(mx-mn)*0.16);mn=Math.floor((mn-m)/10)*10;mx=Math.ceil((mx+m)/10)*10;',
 ' var X=function(t){return ML+((t-x0)/(x1-x0))*(W-ML-MR)},Y=function(v){return MT+(1-(v-mn)/(mx-mn))*(H-MT-MB)};',
 ' var xc=X(ms(CORTE));',
 ' ctx.fillStyle="rgba(127,178,229,0.05)";ctx.fillRect(ML,MT,xc-ML,H-MT-MB);',
 ' ctx.fillStyle="rgba(194,161,90,0.10)";ctx.fillRect(xc,MT,W-MR-xc,H-MT-MB);',
 ' ctx.textAlign="center";ctx.font="11px Lora, Georgia, serif";ctx.textBaseline="middle";',
 ' ctx.font="11px Lora, Georgia, serif";',
 ' var paso=[5,10,20,25,50,100].find(function(p){return (mx-mn)/p<=7})||200;',
 ' for(var v=Math.ceil(mn/paso)*paso;v<=mx;v+=paso){var y=Y(v);',
 '  ctx.strokeStyle="#323b52";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(ML,y);ctx.lineTo(W-MR,y);ctx.stroke();',
 '  ctx.fillStyle="#b4bac6";ctx.textAlign="right";ctx.fillText(n2(v),ML-8,y)}',
 ' ctx.textAlign="right";ctx.fillStyle="#9aa0ac";ctx.fillText("USD",W-MR,MT+8);',
 ' ctx.textAlign="center";',
 ' var semana=7*86400000,t=Math.ceil(x0/semana)*semana;',
 ' for(;t<=x1;t+=semana){var x=X(t);ctx.strokeStyle="#242b39";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,MT);ctx.lineTo(x,H-MB);ctx.stroke();',
 '  ctx.fillStyle="#9aa0ac";ctx.fillText(corto(new Date(t).toISOString().slice(0,10)),x,H-MB+14)}',
 ' ctx.textAlign="left";ctx.fillStyle="#9aa0ac";ctx.fillText(corto(S[0].t),ML,H-MB+14);',
 ' F.forEach(function(f){var x=X(f.t);if(x<ML||x>W-MR)return;',
 '  ctx.strokeStyle=f.abierto?"rgba(224,192,122,0.9)":"rgba(200,206,216,0.12)";ctx.lineWidth=1;',
 '  if(f.abierto)ctx.setLineDash([3,3]);else ctx.setLineDash([]);',
 '  ctx.beginPath();ctx.moveTo(x,MT);ctx.lineTo(x,H-MB);ctx.stroke()});ctx.setLineDash([]);',
 ' ctx.save();ctx.setLineDash([2,3]);ctx.strokeStyle="rgba(180,186,198,0.35)";ctx.lineWidth=1;',
 ' ctx.beginPath();ctx.moveTo(xc,MT);ctx.lineTo(xc,H-MB);ctx.stroke();ctx.restore();',
 ' var Xp=function(p){return X(p.x)},Yp=function(p){return Y(p.v)};',
 ' ctx.beginPath();S.forEach(function(p,i){i?ctx.lineTo(Xp(p),Yp(p)):ctx.moveTo(Xp(p),Yp(p))});',
 ' ctx.lineTo(Xp(S[S.length-1]),Y(mn));ctx.lineTo(Xp(S[0]),Y(mn));ctx.closePath();',
 ' ctx.fillStyle="rgba(127,178,229,0.13)";ctx.fill();',
 ' ctx.beginPath();S.forEach(function(p,i){i?ctx.lineTo(Xp(p),Yp(p)):ctx.moveTo(Xp(p),Yp(p))});',
 ' ctx.strokeStyle="#7fb2e5";ctx.lineWidth=1.9;ctx.stroke();',
 ' S.forEach(function(p,i){var x=Xp(p),y=Yp(p);',
 '  if(!i||i===S.length-1||p.t===CORTE||p.p==null||!p.s)return;',
 '  var cambio=p.v-S[i-1].v;if(!cambio)return;',
 '  ctx.beginPath();ctx.arc(x,y,2.8,0,6.2832);',
 '  ctx.fillStyle=cambio>0?"#00ff00":"#ff0000";ctx.fill();',
 '  ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke()});',
 ' var anota=function(cap,val,x,y,align){',
 '  ctx.font="11px Lora, Georgia, serif";var wc=ctx.measureText(cap).width,wv=ctx.measureText(val).width,tot=wc+4+wv;',
 '  var xi=align==="left"?x:align==="right"?x-tot:x-tot/2;ctx.textAlign="left";',
 '  ctx.fillStyle="rgba(8,6,4,0.72)";ctx.fillRect(xi-3,y-7,tot+6,14);',
 '  ctx.fillStyle="#8b93a3";ctx.fillText(cap,xi,y);ctx.fillStyle="#e8eaed";ctx.fillText(val,xi+wc+4,y)};',
 ' var p0=S[0],x0p=Xp(p0),y0p=Yp(p0);',
 ' ctx.beginPath();ctx.arc(x0p,y0p,3.2,0,6.2832);ctx.fillStyle="#7fb2e5";ctx.fill();ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke();',
 ' anota("",n2(p0.v),x0p+10,y0p-12,"left");',
 ' var pc=S.filter(function(q){return q.t===CORTE})[0]||null;',
 ' if(pc){var xcp=Xp(pc),ycp=Yp(pc);',
 '  ctx.beginPath();ctx.arc(xcp,ycp,3.2,0,6.2832);ctx.fillStyle="#c2a15a";ctx.fill();ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke();',
 '  anota("",n2(pc.v),xcp,ycp+18,"center")}',
 ' var pf=S[S.length-1],xf=Xp(pf),yf=Yp(pf);',
 ' ctx.beginPath();ctx.arc(xf,yf,4.4,0,6.2832);ctx.fillStyle="#e0c07a";ctx.fill();ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke();',
 ' if(pf.vivo){',
 '  var pc2=S.length>1?S[S.length-2]:null;',
 '  var real=D.serie[D.serie.length-2];',
 '  if(real&&(!pc2||pc2.t!==real.t))pc2={t:real.t,v:real.v,x:pf.x};',
 '  if(pc2)anota(corto(pc2.t)+" ·",n2(pc2.v),Xp(pc2)-7,Yp(pc2)-13,"right");',
 '  anota((pf.hora?pf.hora+" ·":""),n2(pf.v),xf-9,yf+18,"right");',
 ' }else{',
 '  anota(corto(pf.t)+" ·",n2(pf.v),xf-9,yf-14,"right")}',
 '}',
 'window.addEventListener("resize",dibuja);dibuja();',
 '})();</script>'
].join('');
const sg=n=>(n>=0?'+':'−')+num(n);
const mv=n=>n.toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
const desg=r=>(r.desglose?`<p class="desglose">${r.desglose.pares} pares compra-venta · ${mv(r.desglose.movido)} USD movidos<br>Por precio ${sg(r.desglose.precio)} · Comisiones ${sg(r.desglose.comisiones)} USD</p>`:'')+(r.desglose_total?`<p class="desglose total">${r.desglose_total.titulo}: ${r.desglose_total.pares} pares compra-venta, ${mv(r.desglose_total.movido)} USD movidos · por precio ${sg(r.desglose_total.precio)} · comisiones ${sg(r.desglose_total.comisiones)} · total ${sg(r.desglose_total.total)} USD</p>`:'');
const desgMd=r=>(r.desglose?` ${r.desglose.pares} pares compra-venta, ${mv(r.desglose.movido)} USD movidos. Por precio ${sg(r.desglose.precio)} USD, comisiones ${sg(r.desglose.comisiones)} USD.`:'')+(r.desglose_total?` ${r.desglose_total.titulo}: ${r.desglose_total.pares} pares compra-venta, ${mv(r.desglose_total.movido)} USD movidos, por precio ${sg(r.desglose_total.precio)} USD, comisiones ${sg(r.desglose_total.comisiones)} USD, total ${sg(r.desglose_total.total)} USD.`:'');
const barra=r=>r.percent!==null?`<div class="barra ${r.percent<0?'perdida':'ganancia'}" aria-hidden="true"><i style="width:${Math.abs(r.percent)}%"></i></div>`:r===data.records.at(-1)?'<div class="barra inicio" aria-hidden="true"><i style="width:100%"></i></div>':'';
const TIPOS={parcial:'Parcial',abortado:'Ciclo abortado',manual:'Salida manual',movimiento:'Movimiento',operacion:'',inicio:''};
const tipoDe=r=>r.tipo??(r.asset==='Inicio'?'inicio':(r.buy&&r.cantidad?'operacion':'movimiento'));
const ultimaOperacion=data.records.findIndex(r=>r.buy&&r.cantidad);
const filasOriginales=data.records.map((r,i)=>{const t=tipoDe(r);const sello=[TIPOS[t]?`<span class="tipo">${TIPOS[t]}</span>`:'',i===ultimaOperacion?'<span>Última operación</span>':''].join('');const saldo=r.balance===null?'':(r.buy&&r.cantidad?`<div class="saldo dos"><span>Saldo inicial<b>${num(totales(r,i).compra)} USD</b></span><span class="final">Saldo final<b>${num(r.balance)} USD</b>${r.percent!==null?`<i class="porcentaje">${signed(r.percent)} %</i>`:''}</span></div>`:`<div class="saldo"><span>Saldo</span><b>${num(r.balance)} USD</b>${r.percent!==null?`<span class="porcentaje">${signed(r.percent)} %</span>`:''}</div>`);return `<li class="movimiento ${r.change>=0?'positivo':'negativo'} ${i===0?'reciente':''} ${t}"><div class="fecha"><time datetime="${r.date}">${r.label}</time>${sello}</div><div class="linea"><h2>${activo(r)}</h2><strong class="cambio">${signed(r.change)} <small>USD</small></strong></div>${r.buy&&r.cantidad?`<div class="precios"><p><span>Compra</span><span class="op">${operacion(r,r.buy)}</span></p><p><span>Venta</span><span class="op">${operacion(r,r.sell)}</span></p></div>`:''}${desg(r)}${r.nota?`<p class="desglose">${r.nota}</p>`:''}${saldo}${r.balance!==null?barra(r):''}</li>` });
const umbralHistorial=2;
const rows=agruparHistorial(data.records,umbralHistorial).map((f,i)=>{
 const primero=f.registros[0], ultimo=f.registros.at(-1);
 const original=r=>filasOriginales[data.records.indexOf(r)];
 if(f.registros.length<2 || !Number.isFinite(f.cambio))return f.registros.slice().reverse().map(original).join('');
 const fecha=primero.date===ultimo.date?`<time datetime="${ultimo.date}">${ultimo.label}</time>`:
  `<time datetime="${primero.date}">${primero.label}</time> a <time datetime="${ultimo.date}">${ultimo.label}</time>`;
 const n=f.registros.length;
 return `<li class="movimiento grupo ${f.cambio>=0?'positivo':'negativo'} ${i===0?'reciente':''}"><div class="fecha"><span class="fecha-grupo">${fecha}</span></div><div class="linea"><h2>Movimientos agrupados</h2><strong class="cambio">${signed(f.cambio)} <small>USD</small></strong></div><div class="saldo dos"><span>Saldo inicial<b>${num(f.inicial)} USD</b></span><span class="final">Saldo final<b>${num(f.final)} USD</b>${f.porcentaje===null?'':`<i class="porcentaje">${signed(f.porcentaje)} %</i>`}</span></div>${f.porcentaje===null?'':barra({percent:f.porcentaje})}<details class="operaciones-grupo"><summary>Ver ${n} operaciones originales</summary><ol class="detalle-operaciones">${f.registros.slice().reverse().map(original).join('')}</ol></details></li>`;
}).join('\n');
const MESES_P=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];const largo=iso=>{const [,m,d]=iso.split('-').map(Number);return `${d} de ${MESES_P[m-1]}`};const finPeriodo=(vivoCapital&&vivoCapital.leido&&vivoCapital.leido>data.records[0].date)?vivoCapital.leido:data.records[0].date; // la curva llega al saldo de hoy, así que el rango también (15-dic-2026)
const periodo=`Del ${largo(data.records.at(-1).date)} al ${largo(finPeriodo)} de ${data.year}`;
const content=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#080604"><title>Proyecto Exec · Observatorio Bursátil Osmancito</title><meta name="description" content="La moneda verde, la moneda roja y el registro de cada cambio."><meta property="og:title" content="Proyecto Exec"><meta property="og:description" content="La moneda verde, la moneda roja y el registro de cada cambio."><meta property="og:type" content="website"><meta property="og:image" content="https://osmancitov.github.io/hugo/exec/recorrido.jpg"><meta property="og:url" content="https://osmancitov.github.io/hugo/exec/"><meta property="og:image:width" content="1672"><meta property="og:image:height" content="941"><meta property="og:image:alt" content="Cuaderno abierto con un recorrido dorado, bajo la luz de una lámpara y junto a un observatorio nocturno."><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="../identidad/icono.png"><link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600&family=Lora:ital@0;1&display=swap" rel="stylesheet"><link rel="stylesheet" href="exec.css?v=3"></head><body><header class="cabecera"><a class="tit-link" href="../"><img class="avatar" src="../identidad/avatar.png" alt="Observatorio Bursátil" width="44" height="44"><h1>Observatorio Bursátil</h1></a></header><nav class="mercados" aria-label="Mercados"><a href="../" class="actual" title="Cambiar selección">Exec</a></nav><script>// Volver desde un nivel encendido: a la navegación de entrada; Entrar: a la imagen (3-dic-2026, pedido del dueño).
for (const a of document.querySelectorAll('nav a')) a.addEventListener('click', () => {  const raiz = '/' + location.pathname.split('/')[1] + '/';  if (new URL(a.href, location.href).pathname === raiz) sessionStorage.setItem('menu', '1');  else sessionStorage.removeItem('menu');});</script><main><div class="intro"><p class="etiqueta">${periodo}</p></div><p class="presentacion">Proyecto Exec es un fondo que opera en el mercado bursátil.</p>${data.cierre?`<p class="presentacion"><a href="${data.cierre.enlace}">${data.cierre.texto}</a></p>`:''}<h2 class="titulo-bloque">Rendimiento de la cuenta</h2><div class="capital"><canvas id="capital" aria-describedby="capital-nota" role="img" aria-label="Capital del fondo en dólares: Cimiento del ${largo(serieCapital[0].t)} al 7 de diciembre, con ${num(serieCapital[0].v)} al empezar y ${num(serieCapital.find(p=>p.t==='2026-12-07').v)} al entrar al Exec; el Exec del 7 de diciembre al ${largo(ultimoCierre.t)}, con ${num(ultimoCierre.v)} en el último cierre"></canvas></div><p class="capital-nota" id="capital-nota">${notaCapital}</p><h2 class="titulo-bloque historial-titulo">Historial de movimientos</h2><ol class="movimientos">${rows}</ol><footer><p>© 2026 Osmancito</p><a href="../">Volver al Observatorio</a></footer></main>${datosCapital}${dibujoCapital}</body></html>`;
fs.writeFileSync(new URL('./index.html',import.meta.url),content);
let md=`# La moneda verde, la moneda roja y el registro de cada cambio.\n\nProyecto Exec es un fondo que opera entre la moneda verde (SOXL) y la moneda roja (SOXS).${data.cierre?`\n\n${data.cierre.texto}`:''}\n\n## Rendimiento de la cuenta\n\n`;
md+='El capital va en una sola curva: Cimiento del 23 de octubre al 7 de diciembre y el Exec del 7 de diciembre a hoy.\n\n';
md+='## Historial de movimientos\n\n';
for(const r of data.records){md+=`## ${r.label}: ${r.codigo?(rutaCodigo(r)?`[${r.codigo}](https://osmancitov.github.io/hugo/${rutaCodigo(r)})`:r.codigo):r.asset}\n\n${r.approximate?'Aproximadamente ':''}${signed(r.change)} USD.`;if(r.percent!==null)md+=` ${signed(r.percent)} %.`;if(r.buy&&r.cantidad)md+=` Compra: ${operacion(r,r.buy)}. Venta: ${operacion(r,r.sell)}.`;if(r.nota)md+=` ${r.nota}${/[.!?]$/.test(r.nota)?'':'.'}`;if(r.balance!==null){const i=data.records.indexOf(r);if(r.buy&&r.cantidad)md+=` Saldo inicial: ${num(totales(r,i).compra)} USD. Saldo final: ${num(r.balance)} USD.`;else md+=` Saldo: ${num(r.balance)} USD.`;}md+=desgMd(r);md+='\n\n';}
md+='Cifras del registro personal de Osmancito.\n\n© 2026 Osmancito\n';
fs.writeFileSync(new URL('./exec.md',import.meta.url),md);

// Serie de saldos para la gráfica de participación: un punto por movimiento, con su hora.
const puntos=[...data.records].reverse().map(r=>({ts:r.sell_time===null?(r.sell_date??r.date):`${r.sell_date??r.date}T${r.sell_time??'00:00'}:00-04:00`,fecha:r.date,hora:r.sell_time??null,saldo:r.balance,cambio:r.change,tipo:r.tipo??(r.asset==='Inicio'?'inicio':r.buy&&r.cantidad?'operacion':'movimiento'),activo:r.codigo??null}));
fs.writeFileSync(new URL('./participacion.json',import.meta.url),JSON.stringify({moneda:data.currency,desde:puntos[0].fecha,hasta:puntos.at(-1).fecha,puntos},null,1)+'\n');
