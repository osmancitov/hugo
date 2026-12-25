// Hornea la serie de ciclos de los tokens sueltos (20-dic-2026, pedido del dueño). El
// registro de EDEN calculaba sus ciclos en el navegador y bajaba 90.000 velas cada vez
// que se abría la página: en el teléfono tardaba. El registro del SOX lee un archivo ya
// horneado y sale al instante. Este programa deja el mismo tipo de archivo para cada
// token de la lista que usa el motor de un token suelto, y el registro lo lee.
// Lo corre el flujo de la tabla de cruces, dos veces al día. Desde el 25-dic-2026 hornea solo los tokens
// activos: despertar uno es ponerlo en activo en tokens.mjs y la pasada siguiente lo trae con su serie completa.
import { writeFile } from 'node:fs/promises';
import { TOKENS } from '../mercado/fondos/monitor-sox/tokens.mjs';
import { velas1m, cerradas, ciclosDePuntos } from '../mercado/fondos/monitor-sox/motor-token.mjs';

const HISTORIA = 90000; // 62 días de velas de un minuto, lo mismo que el Monitor
const dosDecimales = (v) => +v.toFixed(2);

for (const [clave, T] of Object.entries(TOKENS)) {
  if (!T.activo) continue; // los dormidos conservan su historia publicada y no gastan tiempo ni peso (25-dic-2026)
  if (T.modulo !== './monitor-token.mjs') continue; // el SOX tiene su tabla horneada aparte
  const velas = await velas1m(T.simbolos[0], HISTORIA);
  const puntos = cerradas(velas);
  const { ciclos } = ciclosDePuntos(puntos, { ventana: T.ventana, k: T.banda.valor });
  const serie = ciclos
    .filter((c) => Array.isArray(c.pts) && c.pts.length > 1)
    .map((c) => ({ t0: c.t0, t1: c.t1 ?? null, dur: c.pts.length, abierto: !!c.abierto, pr: c.pts.map((p) => dosDecimales(p[1])) }));
  if (!serie.length) {
    console.error(clave + ': sin ciclos, no se escribe el archivo');
    process.exitCode = 1;
    continue;
  }
  const salida = {
    generado: new Date().toISOString(),
    fuente: 'binance.vision velas de 1 minuto',
    token: clave,
    ventana: T.ventana,
    k: T.banda.valor,
    friccion: 0.4,
    velas: puntos.length,
    ciclos: serie,
  };
  const ruta = 'mercado/fondos/monitor-sox/registro-' + clave + '.json';
  await writeFile(ruta, JSON.stringify(salida) + '\n');
  console.log(clave + ': ' + serie.length + ' ciclos, ' + puntos.length + ' velas → ' + ruta);
}
