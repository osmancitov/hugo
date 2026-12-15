// Saldo realizado: se reconoce cada movimiento al cierre registrado.
// Las tres ventanas se calculan contra la fecha que se pida (la página pide hoy al abrirse);
// sin fecha, contra el último movimiento asentado. Un día, siete días y un mes calendario.
export function ventanasCerradas(records,endOverride){
 const ordered=records.map((r,i)=>({...r,position:i})).sort((a,b)=>a.date.localeCompare(b.date)||b.position-a.position);
 const asentado=ordered.at(-1).date;
 const end=endOverride&&endOverride>asentado?endOverride:asentado;
 const at=iso=>Math.round(ordered.filter(r=>r.date<=iso).reduce((sum,r)=>sum+r.change*100,0))/100; // cambios con decimales finos (p. ej. 4,5504) cuadran al centavo solo al sumar sin redondear cada uno
 const date=new Date(end+'T12:00:00Z');
 const cutoff=(unit,n)=>{const d=new Date(date);if(unit==='month'){const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-n);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));}else d.setUTCDate(d.getUTCDate()-n);return d.toISOString().slice(0,10)};
 const current=at(end);
 return [['Día','day',1],['Semana','day',7],['Mes','month',1]].map(([label,unit,n])=>{
  const start=cutoff(unit,n),base=at(start);
  return {label,start,end,base,current,percent:base?Math.round((current/base-1)*10000)/100:null,approximate:ordered.some(r=>r.date>start&&r.date<=end&&r.approximate)};
 });
}
export const fechaBreve=iso=>{const [,m,d]=iso.split('-').map(Number);return `${d} ${['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][m-1]}`};
export const num=n=>Math.abs(n).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
export const pct=n=>n===null?'Sin corte':(n<0?'−':n>0?'+':'')+Math.abs(n).toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
