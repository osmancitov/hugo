import fs from 'node:fs';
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
const barraDe=(p)=>`<div class="barra ${p>0?'ganancia':p<0?'perdida':''}" data-barra aria-hidden="true"><i style="width:${p==null?0:Math.min(100,Math.abs(p))}%"></i></div>`; // la misma barra del historial, con su punta según el signo (15-dic-2026)
// El capital en una sola curva (15-dic-2026, pedido del dueño): Cimiento y Exec empalman el 7-dic con 160,
// un solo punto en esa fecha, sin duplicar ni dejar hueco. Cada operación lleva su punto, verde si cerró en
// positivo y rojo si en negativo, como el cierre de la curva de Ciclos SOX; el saldo de hoy cierra la serie.
const cim=JSON.parse(fs.readFileSync(new URL('../cimiento/historial/movimientos.json',import.meta.url))).records;
const serieCapital=[...cim.slice().reverse(),...data.records.slice().reverse().filter(r=>r.asset!=='Inicio')]
 .map(r=>({t:r.date,v:r.balance,p:r.percent==null?null:r.percent,s:r.asset==='SOXL'||r.asset==='SOXS'?1:0}));
const datosCapital=`<script type="application/json" id="capital-datos">${JSON.stringify(serieCapital)}</script>`;
const lineaCapital=`<p class="capital-linea">${windows.map(w=>`${w.label} <b data-v="${w.label}" class="${w.percent<0?'baja':w.percent>0?'sube':'igual'}">${pct(w.percent)}</b>`).join('<i>·</i>')}</p>`;
const dibujoCapital=[
 '<script>(function(){',
 'var d=document.getElementById("capital-datos"),lienzo=document.getElementById("capital");',
 'if(!d||!lienzo)return;',
 'var S=JSON.parse(d.textContent);',
 'var dos=function(n){return String(n).padStart(2,"0")},h=new Date();',
 'var hoy=h.getFullYear()+"-"+dos(h.getMonth()+1)+"-"+dos(h.getDate());',
 'var ultimo=S[S.length-1];',
 'if(ultimo&&hoy>ultimo.t)S=S.concat([{t:hoy,v:ultimo.v,p:null,s:0,hoy:true}]);',
 'var ctx=lienzo.getContext("2d");',
 'var MES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];',
 'var ms=function(t){var a=t.split("-").map(Number);return Date.UTC(a[0],a[1]-1,a[2])};',
 'var corto=function(t){var a=t.split("-").map(Number);return a[2]+" "+MES[a[1]-1]};',
 'var n2=function(v){return v.toLocaleString("es-VE",{minimumFractionDigits:2,maximumFractionDigits:2})};',
 'var CORTE="2026-12-07",SOX="2026-11-25";',
 'function dibuja(){',
 ' var W=lienzo.clientWidth||1100,H=lienzo.clientHeight||340,dpr=window.devicePixelRatio||1;',
 ' if(lienzo.width!==Math.round(W*dpr)||lienzo.height!==Math.round(H*dpr)){lienzo.width=Math.round(W*dpr);lienzo.height=Math.round(H*dpr)}',
 ' ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);',
 ' var ML=70,MR=18,MT=30,MB=30;',
 ' var x0=ms(S[0].t),x1=ms(S[S.length-1].t);if(x1<=x0)x1=x0+86400000;',
 ' var mn=Infinity,mx=-Infinity;for(var i=0;i<S.length;i++){if(S[i].v<mn)mn=S[i].v;if(S[i].v>mx)mx=S[i].v}',
 ' var m=Math.max(8,(mx-mn)*0.16);mn=Math.floor((mn-m)/10)*10;mx=Math.ceil((mx+m)/10)*10;',
 ' var X=function(t){return ML+((t-x0)/(x1-x0))*(W-ML-MR)},Y=function(v){return MT+(1-(v-mn)/(mx-mn))*(H-MT-MB)};',
 ' var xc=X(ms(CORTE));',
 ' ctx.fillStyle="rgba(127,178,229,0.06)";ctx.fillRect(ML,MT,xc-ML,H-MT-MB);',
 ' ctx.fillStyle="rgba(194,161,90,0.10)";ctx.fillRect(xc,MT,W-MR-xc,H-MT-MB);',
 ' ctx.textAlign="center";ctx.font="10px Lora, Georgia, serif";ctx.textBaseline="middle";',
 ' ctx.fillStyle="#8b93a3";ctx.fillText("CIMIENTO",(ML+xc)/2,MT-14);',
 ' ctx.fillStyle="#c2a15a";ctx.fillText("EXEC",(xc+W-MR)/2,MT-14);',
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
 ' ctx.strokeStyle="rgba(194,161,90,0.75)";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(xc,MT);ctx.lineTo(xc,H-MB);ctx.stroke();',
 ' var xs=X(ms(SOX));ctx.save();ctx.setLineDash([2,3]);ctx.strokeStyle="rgba(180,186,198,0.5)";ctx.lineWidth=1;',
 ' ctx.beginPath();ctx.moveTo(xs,MT);ctx.lineTo(xs,H-MB);ctx.stroke();ctx.restore();',
 ' ctx.fillStyle="#8b93a3";ctx.font="9px Lora, Georgia, serif";ctx.textAlign="center";ctx.fillText("entra SOX",xs,MT+8);',
 ' ctx.beginPath();S.forEach(function(p,i){var x=X(ms(p.t)),y=Y(p.v);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});',
 ' ctx.strokeStyle="#7fb2e5";ctx.lineWidth=1.9;ctx.stroke();',
 ' S.forEach(function(p){var x=X(ms(p.t)),y=Y(p.v);',
 '  if(p.hoy||!p.s||p.p==null)return;',
 '  ctx.beginPath();ctx.arc(x,y,2.8,0,6.2832);',
 '  ctx.fillStyle=p.p>0?"#00ff00":"#ff0000";ctx.fill();',
 '  ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke()});',
 ' ctx.font="12px Lora, Georgia, serif";ctx.fillStyle="#e8eaed";',
 ' var p0=S[0],x0p=X(ms(p0.t)),y0p=Y(p0.v);',
 ' ctx.beginPath();ctx.arc(x0p,y0p,3.2,0,6.2832);ctx.fillStyle="#7fb2e5";ctx.fill();ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke();',
 ' ctx.textAlign="left";ctx.fillText(n2(p0.v),x0p+8,y0p-13);',
 ' var pc=S.filter(function(q){return q.t===CORTE})[0]||null;',
 ' if(pc){var xcp=X(ms(pc.t)),ycp=Y(pc.v);',
 '  ctx.beginPath();ctx.arc(xcp,ycp,3.2,0,6.2832);ctx.fillStyle="#c2a15a";ctx.fill();ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke();',
 '  ctx.textAlign="center";ctx.fillText(n2(pc.v),xcp,ycp+16)}',
 ' var pf=S[S.length-1],xf=X(ms(pf.t)),yf=Y(pf.v);',
 ' ctx.beginPath();ctx.arc(xf,yf,4.4,0,6.2832);ctx.fillStyle="#e0c07a";ctx.fill();ctx.strokeStyle="#131722";ctx.lineWidth=1;ctx.stroke();',
 ' ctx.textAlign="right";ctx.fillText(n2(pf.v),xf-9,yf-13);',
 '}',
 'window.addEventListener("resize",dibuja);dibuja();',
 '})();</script>'
].join('');
const summaries=windows.map(w=>`<section class="ventana" data-ventana="${w.label}" aria-label="Variación ${w.label}"><h2>${w.label}</h2><div class="corte"><div><span data-desde-fecha>${fechaBreve(w.start)}</span><strong><span data-desde-saldo>${num(w.base)}</span> <small>USD</small></strong></div><div class="puente"><span class="flecha" aria-hidden="true">→</span><strong class="variacion-total ${w.percent<0?'baja':w.percent>0?'sube':'igual'}" data-variacion>${pct(w.percent)}</strong></div><div><span data-hasta-fecha>${fechaBreve(w.end)}</span><strong><span data-hasta-saldo>${num(w.current)}</span> <small>USD</small></strong></div>${barraDe(w.percent)}</div></section>`).join('');
const sg=n=>(n>=0?'+':'−')+num(n);
const mv=n=>n.toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
const desg=r=>(r.desglose?`<p class="desglose">${r.desglose.pares} pares compra-venta · ${mv(r.desglose.movido)} USD movidos<br>Por precio ${sg(r.desglose.precio)} · Comisiones ${sg(r.desglose.comisiones)} USD</p>`:'')+(r.desglose_total?`<p class="desglose total">${r.desglose_total.titulo}: ${r.desglose_total.pares} pares compra-venta, ${mv(r.desglose_total.movido)} USD movidos · por precio ${sg(r.desglose_total.precio)} · comisiones ${sg(r.desglose_total.comisiones)} · total ${sg(r.desglose_total.total)} USD</p>`:'');
const desgMd=r=>(r.desglose?` ${r.desglose.pares} pares compra-venta, ${mv(r.desglose.movido)} USD movidos. Por precio ${sg(r.desglose.precio)} USD, comisiones ${sg(r.desglose.comisiones)} USD.`:'')+(r.desglose_total?` ${r.desglose_total.titulo}: ${r.desglose_total.pares} pares compra-venta, ${mv(r.desglose_total.movido)} USD movidos, por precio ${sg(r.desglose_total.precio)} USD, comisiones ${sg(r.desglose_total.comisiones)} USD, total ${sg(r.desglose_total.total)} USD.`:'');
const barra=r=>r.percent!==null?`<div class="barra ${r.percent<0?'perdida':'ganancia'}" aria-hidden="true"><i style="width:${Math.abs(r.percent)}%"></i></div>`:r===data.records.at(-1)?'<div class="barra inicio" aria-hidden="true"><i style="width:100%"></i></div>':'';
const TIPOS={parcial:'Parcial',abortado:'Ciclo abortado',manual:'Salida manual',movimiento:'Movimiento',operacion:'',inicio:''};
const tipoDe=r=>r.tipo??(r.asset==='Inicio'?'inicio':(r.buy&&r.cantidad?'operacion':'movimiento'));
const ultimaOperacion=data.records.findIndex(r=>r.buy&&r.cantidad);
const rows=data.records.map((r,i)=>{const t=tipoDe(r);const sello=[TIPOS[t]?`<span class="tipo">${TIPOS[t]}</span>`:'',i===ultimaOperacion?'<span>Última operación</span>':''].join('');const saldo=r.balance===null?'':(r.buy&&r.cantidad?`<div class="saldo dos"><span>Saldo inicial<b>${num(totales(r,i).compra)} USD</b></span><span class="final">Saldo final<b>${num(r.balance)} USD</b>${r.percent!==null?`<i class="porcentaje">${signed(r.percent)} %</i>`:''}</span></div>`:`<div class="saldo"><span>Saldo</span><b>${num(r.balance)} USD</b>${r.percent!==null?`<span class="porcentaje">${signed(r.percent)} %</span>`:''}</div>`);return `<li class="movimiento ${r.change>=0?'positivo':'negativo'} ${i===0?'reciente':''} ${t}"><div class="fecha"><time datetime="${r.date}">${r.label}</time>${sello}</div><div class="linea"><h2>${activo(r)}</h2><strong class="cambio">${signed(r.change)} <small>USD</small></strong></div>${r.buy&&r.cantidad?`<div class="precios"><p><span>Compra</span><span class="op">${operacion(r,r.buy)}</span></p><p><span>Venta</span><span class="op">${operacion(r,r.sell)}</span></p></div>`:''}${desg(r)}${r.nota?`<p class="desglose">${r.nota}</p>`:''}${saldo}${r.balance!==null?barra(r):''}</li>`}).join('\n');
const MESES_P=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];const largo=iso=>{const [,m,d]=iso.split('-').map(Number);return `${d} de ${MESES_P[m-1]}`};const periodo=`Del ${largo(data.records.at(-1).date)} al ${largo(data.records[0].date)} de ${data.year}`;
const datosVentanas=`<script type="application/json" id="ventanas-datos">${JSON.stringify({records:data.records.map(r=>({date:r.date,change:r.change,approximate:r.approximate===true}))})}</script>`;
const vivo=[
 '<script>(function(){',
 'var datos=document.getElementById("ventanas-datos");if(!datos)return;',
 'var ventanasCerradas=',ventanasCerradas.toString(),';',
 'var fechaBreve=',fechaBreve.toString(),';',
 'var num=',num.toString(),';',
 'var pct=',pct.toString(),';',
 'var hoy=new Date(),dos=function(n){return String(n).padStart(2,"0")};',
 'var iso=hoy.getFullYear()+"-"+dos(hoy.getMonth()+1)+"-"+dos(hoy.getDate());',
 'var ws;try{ws=ventanasCerradas(JSON.parse(datos.textContent).records,iso)}catch(e){return}',
 'ws.forEach(function(w){var b=document.querySelector(\'[data-v="\'+w.label+\'"]\');if(!b)return;',
 'b.textContent=pct(w.percent);b.className=w.percent<0?"baja":w.percent>0?"sube":"igual"});',
'})();</script>'
].join('');
const content=`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#080604"><title>Proyecto Exec · Observatorio Bursátil Osmancito</title><meta name="description" content="La moneda verde, la moneda roja y el registro de cada cambio."><meta property="og:title" content="Proyecto Exec"><meta property="og:description" content="La moneda verde, la moneda roja y el registro de cada cambio."><meta property="og:type" content="website"><meta property="og:image" content="https://osmancitov.github.io/hugo/exec/recorrido.jpg"><meta property="og:url" content="https://osmancitov.github.io/hugo/exec/"><meta property="og:image:width" content="1672"><meta property="og:image:height" content="941"><meta property="og:image:alt" content="Cuaderno abierto con un recorrido dorado, bajo la luz de una lámpara y junto a un observatorio nocturno."><meta name="twitter:card" content="summary_large_image"><link rel="icon" href="../identidad/icono.png"><link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600&family=Lora:ital@0;1&display=swap" rel="stylesheet"><link rel="stylesheet" href="exec.css?v=3"></head><body><header class="cabecera"><a class="tit-link" href="../"><img class="avatar" src="../identidad/avatar.png" alt="Observatorio Bursátil" width="44" height="44"><h1>Observatorio Bursátil</h1></a></header><section id="portada-observatorio" aria-label="El recorrido registrado"><img src="./recorrido.jpg" alt="Cuaderno abierto con un recorrido dorado, bajo la luz de una lámpara y junto a un observatorio nocturno." width="1672" height="941" fetchpriority="high"></section><nav class="mercados" aria-label="Mercados"><a href="../" class="actual" title="Cambiar selección">Exec</a></nav><script>// Volver desde un nivel encendido: a la navegación de entrada; Entrar: a la imagen (3-dic-2026, pedido del dueño).for (const a of document.querySelectorAll('nav a')) a.addEventListener('click', () => {  const raiz = '/' + location.pathname.split('/')[1] + '/';  if (new URL(a.href, location.href).pathname === raiz) sessionStorage.setItem('menu', '1');  else sessionStorage.removeItem('menu');});</script><main><div class="intro"><p class="etiqueta">${periodo}</p></div><p class="presentacion">Proyecto Exec es un fondo que opera entre la moneda verde (SOXL) y la moneda roja (SOXS). Cada cambio de moneda queda asentado con su precio de compra, su precio de venta y el saldo que marca la wallet.</p>${data.cierre?`<p class="presentacion"><a href="${data.cierre.enlace}">${data.cierre.texto}</a></p>`:''}<h2 class="titulo-bloque">Rendimiento de la cuenta</h2><p class="nota-ventanas">El capital en una sola curva, desde el 23 de octubre. Cimiento empieza con acciones sueltas y el SOX entra el 25 de noviembre; los puntos marcan los cruces desde entonces, verde si cerraron en positivo y rojo si en negativo. El dorado del final es el saldo de hoy.</p><div class="capital"><canvas id="capital" role="img" aria-label="Capital del fondo en dólares desde el 23 de octubre de 2026 hasta hoy"></canvas></div>${lineaCapital}<h2 class="titulo-bloque historial-titulo">Historial de movimientos</h2><ol class="movimientos">${rows}</ol><footer><p>© 2026 Osmancito</p><a href="../">Volver al Observatorio</a></footer></main>${datosVentanas}${datosCapital}${dibujoCapital}${vivo}</body></html>`;
fs.writeFileSync(new URL('./index.html',import.meta.url),content);
let md=`# La moneda verde, la moneda roja y el registro de cada cambio.\n\nProyecto Exec es un fondo que opera entre la moneda verde (SOXL) y la moneda roja (SOXS).${data.cierre?`\n\n${data.cierre.texto}`:''}\n\n## Rendimiento de la cuenta\n\n`;
md+='El capital va en una sola curva en la página, desde el 23 de octubre, con cada cruce marcado. Los tres números se calculan al abrir la página contra la fecha de hoy; aquí quedan con el último movimiento asentado.\n\n';
for(const w of windows)md+=`## ${w.label}: ${fechaBreve(w.start)} → ${fechaBreve(w.end)}\n\n${num(w.base)} USD → ${num(w.current)} USD. Variación: ${pct(w.percent)}.\n\n`;
md+='## Historial de movimientos\n\n';
for(const r of data.records){md+=`## ${r.label}: ${r.codigo?(rutaCodigo(r)?`[${r.codigo}](https://osmancitov.github.io/hugo/${rutaCodigo(r)})`:r.codigo):r.asset}\n\n${r.approximate?'Aproximadamente ':''}${signed(r.change)} USD.`;if(r.percent!==null)md+=` ${signed(r.percent)} %.`;if(r.buy&&r.cantidad)md+=` Compra: ${operacion(r,r.buy)}. Venta: ${operacion(r,r.sell)}.`;if(r.nota)md+=` ${r.nota}.`;if(r.balance!==null){const i=data.records.indexOf(r);if(r.buy&&r.cantidad)md+=` Saldo inicial: ${num(totales(r,i).compra)} USD. Saldo final: ${num(r.balance)} USD.`;else md+=` Saldo: ${num(r.balance)} USD.`;}md+=desgMd(r);md+='\n\n';}
md+='Cifras del registro personal de Osmancito.\n\n© 2026 Osmancito\n';
fs.writeFileSync(new URL('./exec.md',import.meta.url),md);

// Serie de saldos para la gráfica de participación: un punto por movimiento, con su hora.
const puntos=[...data.records].reverse().map(r=>({ts:`${r.sell_date??r.date}T${r.sell_time??'00:00'}:00-04:00`,fecha:r.date,hora:r.sell_time??null,saldo:r.balance,cambio:r.change,tipo:r.tipo??(r.asset==='Inicio'?'inicio':r.buy&&r.cantidad?'operacion':'movimiento'),activo:r.codigo??null}));
fs.writeFileSync(new URL('./participacion.json',import.meta.url),JSON.stringify({moneda:data.currency,desde:puntos[0].fecha,hasta:puntos.at(-1).fecha,puntos},null,1)+'\n');
