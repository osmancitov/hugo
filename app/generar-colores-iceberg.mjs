// Derivado visual durante publicación. Nunca escribe ni reemplaza registros históricos, con una
// excepción (11-dic-2026): si el pre-cálculo del iceberg de la ventana VIGENTE no cuadra con las
// velas publicadas, se rehace ese archivo en esta copia de trabajo en vez de tumbar la
// publicación. El desfase de otra clase (archivo ilegible, fila fuera de la ventana, día sin
// velas) sigue deteniendo el build con su error, y el archivo rehecho se relee y se compara
// antes de seguir. Los pre-cálculos de ventanas anteriores no se tocan: quedan congelados.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { EXCLUIDOS } from './modulos/activos.mjs';
import { DIA, PISO_DIA } from './modulos/indicadores.mjs';
import { esVigente } from './modulos/vigencia.mjs';
import { leerIceberg } from './modulos/iceberg.mjs';

// Fecha de un nombre AAMMDD a las 00:00 UTC.
const tsDe = (aammdd) => Date.UTC(2000 + Number(aammdd.slice(0,2)), Number(aammdd.slice(2,4)) - 1, Number(aammdd.slice(4,6)));

// Serie de la ventana desde el detalle diario: [[ts, subieron, bajaron], ...].
function serieDeVentana(dias, inicio, fin) {
 const serie = [];
 for (const ts of Object.keys(dias).map(Number).sort((a, b) => a - b)) {
  if (ts < inicio || ts > fin) continue;
  serie.push([ts, dias[ts][0], dias[ts][1]]);
 }
 return serie;
}

// Motivo por el que el desfase NO se rehace (y hay que avisar), o null si es una foto anterior
// de las mismas velas: una vela que llegó tarde o que se corrigió después del pre-cálculo.
function desfaseAjeno(guardada, dias, inicio, fin) {
 for (const f of guardada) {
  const ts = f[0];
  if (ts < inicio || ts > fin) return `fila fuera de la ventana (${ts})`;
  if (!dias[ts]) return `día sin velas (${ts})`;
 }
 return null;
}
export function detalleIguales(dirVelas, clase, ahora = Date.now()) {
 const dias = {}, corte = Math.floor(ahora / DIA) * DIA;
 const dir = path.join(dirVelas, clase);
 const cuenta = esVigente(dirVelas, clase);
 for (const a of fs.readdirSync(dir,{withFileTypes:true})) {
  if (!a.isDirectory() || (clase === 'cripto' && EXCLUIDOS.has(a.name)) || !cuenta(a.name)) continue;
  const carpeta = path.join(dir,a.name);
  for (const archivo of fs.readdirSync(carpeta)) {
   if (!/^\d{4}_.+$/.test(archivo) || archivo.slice(5) !== a.name) continue;
   const filas = JSON.parse(fs.readFileSync(path.join(carpeta,archivo),'utf8'));
   for (const f of filas) {
    const ts=Number(f[0]), apertura=Number(f[1]), cierre=Number(f[4]);
    if (!Number.isSafeInteger(ts) || ts % DIA || ts < PISO_DIA || ts >= corte || !Number.isFinite(apertura) || !Number.isFinite(cierre)) continue;
    const d=dias[ts]??=[0,0,0];
    if(cierre>=apertura)d[0]++;else d[1]++;
    if(cierre===apertura)d[2]++;
   }
  }
 }
 return dias;
}
export function generarDetalles(raiz, ahora = Date.now()) {
 const salida={};
 // Solo se exige la ventana vigente (fin = última jornada cerrada), la que el visor prefiere.
 // Las anteriores quedan congeladas (sin sobrescribir, decisión del usuario 20-nov-2026): una
 // vela que llega tarde o el historial de un activo nuevo las deja viejas frente a las velas
 // actuales, y eso no debe tumbar la publicación; el visor ya tolera un archivo incompatible
 // y prueba el día anterior.
 const finVigente = Math.floor(ahora / DIA) * DIA - DIA;
 for(const clase of ['stock','cripto']){
  salida[clase]=detalleIguales(path.join(raiz,'registros/velas-24h'),clase,ahora);
  const pre=path.join(raiz,'registros/pre-calculado',clase,'iceberg-90d');
  if(fs.existsSync(pre))for(const n of fs.readdirSync(pre)){
   const m = n.match(/^(\d{6})-(\d{6})_iceberg$/);
   if(!m)continue;
   const inicio = tsDe(m[1]), fin = tsDe(m[2]);
   if(fin !== finVigente)continue;
   const ruta = path.join(pre,n);
   // Ilegible o fuera de forma: es un fallo, no un desfase de datos.
   const guardada = leerIceberg(fs.readFileSync(ruta,'utf8'));
   const serie = serieDeVentana(salida[clase], inicio, fin);
   const cuadra = guardada.length===serie.length && guardada.every((f,i)=>f[0]===serie[i][0]&&f[1]===serie[i][1]&&f[2]===serie[i][2]);
   if(cuadra)continue;
   const ajeno = desfaseAjeno(guardada, salida[clase], inicio, fin);
   if(ajeno)throw Error(`Detalle no coincide con ${clase}/${n}: ${ajeno}`);
   const texto = JSON.stringify(serie) + '\n';
   const tmp = ruta + '.tmp';
   fs.writeFileSync(tmp, texto);
   fs.renameSync(tmp, ruta);
   if(JSON.stringify(leerIceberg(fs.readFileSync(ruta,'utf8')))!==JSON.stringify(serie))throw Error(`El pre-cálculo rehecho no quedó igual a las velas: ${clase}/${n}`);
   console.log(`Pre-cálculo del iceberg rehecho desde las velas: ${clase}/${n} (${guardada.length} → ${serie.length} filas).`);
  }
 }
 fs.writeFileSync(path.join(raiz,'iceberg-colores.json'),JSON.stringify(salida)+'\n');
 return salida;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)generarDetalles(path.resolve(new URL('..',import.meta.url).pathname));
