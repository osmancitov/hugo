// Hornea la serie de ciclos de los tokens sueltos (20-dic-2026, pedido del dueño) y decide cuáles están en
// observación (25-dic-2026). El registro de EDEN calculaba sus ciclos en el navegador y bajaba 90.000 velas cada
// vez que se abría la página: en el teléfono tardaba. El registro del SOX lee un archivo ya horneado y sale al
// instante. Este programa deja el mismo tipo de archivo para cada token de la lista que usa el motor de un token
// suelto, y el registro lo lee. Lo corre el flujo de la tabla de cruces.
//
// Desde el 25-dic-2026 hay dos pasadas, para no hornear todo cada vez:
//   corta   unas 24.000 velas, las justas para ocho ciclos del token más lento (EDEN). Con ellas se calcula la
//           ventana de 7 de las dos métricas y se compara con la referencia de la serie ya horneada: si alguna de
//           las dos cruza por debajo, el token está EN OBSERVACIÓN (el criterio del dueño: por debajo del promedio
//           es cuando el token se vuelve atractivo y hay que mirarlo).
//   larga   las 90.000 velas de siempre, solo para los que están en observación. Ahí la ventana de 30 confirma si el
//           token no acaba de caer sino que lleva tiempo abajo.
// Los dormidos conservan su historia publicada; un dormido nunca necesita la 30 para despertar, le basta la 7.
// El estado queda en observacion.json, que es lo que ordena y pliega el selector de la página.
import { writeFile, readFile } from 'node:fs/promises';
import { TOKENS, ORDEN } from '../mercado/fondos/monitor-sox/tokens.mjs';
import { velas1m, cerradas, ciclosDePuntos, ciclosDePrecio, ciclosDeRazon } from '../mercado/fondos/monitor-sox/motor-token.mjs';
import { cuentaVictorias, cuentaCierres, cierresDe, estadoDeObservacion } from '../registros/curvas-banda.mjs';

const HISTORIA = 90000; // 62 días de velas de un minuto, lo mismo que el Monitor
const CORTA = 24000;    // la pasada corta: unos siete ciclos del token más lento
const CORTA_MAX = 96000; // si con la corta no llega a siete ciclos, se pide más antes de darlo por nuevo
const MIN_CICLOS = 7;   // los que necesita la ventana de 7
const ENTRADAS = 10;    // las entradas del Bull and bear que se publican por token
const dosDecimales = (v) => +v.toFixed(2);
const rutaSerie = (clave) => 'mercado/fondos/monitor-sox/registro-' + clave + '.json';
// La serie de la razón es del par, no del token: una sola por familia, que la leen las dos páginas.
const rutaRazon = (T) => 'mercado/fondos/monitor-sox/registro-' + T.familia + '-razon.json';
const rutaBull = (clave) => 'mercado/fondos/monitor-sox/bull-bear-' + clave + '.json';
const RUTA_ESTADO = 'mercado/fondos/monitor-sox/observacion.json';

async function leeJSON(ruta) {
  try { return JSON.parse(await readFile(ruta, 'utf8')); } catch { return null; }
}

const serieDe = (ciclos) => ciclos
  .filter((c) => Array.isArray(c.pts) && c.pts.length > 1)
  .map((c) => ({
    t0: c.t0, t1: c.t1 ?? null, dur: c.pts.length, abierto: !!c.abierto,
    // la ficha que se tiene en el ciclo: la lleva la serie de la razón, y la página de cada token se queda con las suyas
    ...(c.ficha ? { ficha: c.ficha } : {}),
    pr: c.pts.map((p) => dosDecimales(p[1])),
  }));

// La banda con la que se hornea: la del Registro si el token la declara, y si no la de su página.
const bandaDe = (T) => T.registro || T.banda;

async function ciclosDe(simbolo, T, velas) {
  const puntos = cerradas(await velas1m(simbolo, velas));
  const banda = bandaDe(T);
  const salida = banda.modo === 'fijo'
    ? ciclosDePrecio(puntos, { ventana: T.ventana, pct: banda.valor })
    : ciclosDePuntos(puntos, { ventana: T.ventana, k: banda.valor });
  return { puntos, serie: serieDe(salida.ciclos) };
}

// La serie de la razón (28-dic-2026): el mismo recorrido medido sobre SOXL/SOXS, con la banda del 4 %. Se hornea
// solo para los tokens que la piden, y al lado de la suya, para que el Registro pueda poner los dos conteos juntos.
// El par sale de la cabeza de la familia, que es la única que lleva las dos fichas en su lista de símbolos.
const parDe = (T) => {
  const cabeza = ORDEN.map((k) => TOKENS[k]).find((X) => X.familia === T.familia && X.simbolos.length === 2);
  return cabeza ? cabeza.simbolos : T.simbolos;
};

async function serieDeRazon(T, velas) {
  const [sA, sB] = parDe(T);
  const a = cerradas(await velas1m(sA, velas));
  const b = cerradas(await velas1m(sB, velas));
  const porTiempo = new Map(b.map((p) => [p.t, p]));
  const pares = a.filter((p) => porTiempo.has(p.t));
  const puntos = pares.map((p) => porTiempo.get(p.t));
  return { puntos: pares, serie: serieDe(ciclosDeRazon(pares, puntos, { ventana: T.ventana, pct: 0.04 }).ciclos) };
}

// La referencia con la que se compara la ventana corta: la de la serie ya horneada, que es larga y se mueve despacio.
function referenciaDe(serie) {
  const cierres = cierresDe(serie);
  if (cierres.length < 2) return null;
  return { deficit: cuentaVictorias(cierres).referencia, tamano: cuentaCierres(cierres).referencia };
}

// El Bull and bear: las entradas recientes del archivo narrativo de la familia, horneadas por token para que el
// registro no baje el archivo entero (25-dic-2026). El texto no se toca; solo se recorta a las que el bloque muestra.
// Una familia sin archivo narrativo no tiene Bull and bear, y la sección se oculta sola en sus tokens: es la regla
// general, no un caso del EDEN. Cuando otra familia escriba el suyo, se agrega una línea aquí.
const NARRATIVAS = { SOX: 'mercado/mareas/registro.json' };
for (const [familia, ruta] of Object.entries(NARRATIVAS)) {
  const narrativa = await leeJSON(ruta);
  if (!Array.isArray(narrativa) || !narrativa.length) {
    console.error(familia + ': sin ' + ruta + ', sus tokens quedan sin Bull and bear');
    continue;
  }
  const suyos = ORDEN.filter((k) => TOKENS[k].familia === familia);
  for (const clave of suyos) {
    await writeFile(rutaBull(clave), JSON.stringify({
      generado: new Date().toISOString(),
      fuente: ruta,
      familia,
      token: clave,
      entradas: narrativa.slice(0, ENTRADAS),
      total: narrativa.length,
    }) + '\n');
  }
  console.log('Bull and bear: ' + Math.min(ENTRADAS, narrativa.length) + ' entradas para ' + suyos.join(', ') + ' (de ' + narrativa.length + ')');
}

const estado = { generado: new Date().toISOString(), criterio: 'la ventana de 7 avisa; la de 30 confirma', tokens: {} };

for (const clave of ORDEN) {
  const T = TOKENS[clave];
  if (T.modulo !== './monitor-token.mjs') continue; // el SOX tiene su tabla horneada aparte y no se pliega
  const previo = await leeJSON(rutaSerie(clave));
  const referencia = previo ? referenciaDe(previo.ciclos) : null;

  // 1) la pasada corta: ¿avisa la ventana de 7? Si el token es lento y con 24.000 velas no llega a siete
  // ciclos, se pide más antes de darlo por nuevo: un token nuevo entra en observación, que es lo prudente, y no
  // tumba la pasada del día.
  let corta = null;
  try {
    for (let velas = CORTA; velas <= CORTA_MAX; velas *= 2) {
      corta = await ciclosDe(T.simbolos[0], T, velas);
      if (cierresDe(corta.serie).length >= MIN_CICLOS) break;
    }
  } catch (e) {
    console.error(clave + ': falló la pasada corta (' + e.message + '); se queda con su estado anterior');
    process.exitCode = 1;
    continue;
  }
  let suyo = corta ? estadoDeObservacion(cierresDe(corta.serie), referencia) : null;
  if (!suyo) {
    console.error(clave + ': menos de siete ciclos en ' + CORTA_MAX + ' velas: entra en observación sin número');
    estado.tokens[clave] = { aviso: true, confirmado: false, sinDato: true, deficit7: null, tamano7: null, deficit30: null, tamano30: null, referencia: referencia || null, ciclos: corta ? cierresDe(corta.serie).length : 0 };
    continue;
  }

  // 2) si avisa, la pasada larga y la confirmación de la ventana de 30. Las fichas del par no se hornean aquí:
  // su serie la escribe la tabla de cruces sobre toda la historia del par (28-dic-2026), que es la ventana con la
  // que se cuenta el par; aquí solo queda su estado, que ya salió de la pasada corta.
  if (T.historia === 'par') {
    console.log(clave + ': su serie la hornea la tabla de cruces sobre toda la historia del par; aquí solo el estado');
  } else if (suyo.aviso) {
    try {
      const larga = await ciclosDe(T.simbolos[0], T, HISTORIA);
      if (larga.serie.length) {
        const refLarga = referenciaDe(larga.serie) || referencia;
        suyo = estadoDeObservacion(cierresDe(larga.serie), refLarga);
        const banda = bandaDe(T);
        const salida = {
          generado: new Date().toISOString(),
          fuente: 'binance.vision velas de 1 minuto',
          token: clave,
          ventana: T.ventana,
          k: banda.valor,
          banda,
          friccion: 0.4,
          velas: larga.puntos.length,
          ciclos: larga.serie,
        };
        await writeFile(rutaSerie(clave), JSON.stringify(salida) + '\n');
        console.log(clave + ': en observación, horneado completo: ' + larga.serie.length + ' ciclos, ' + larga.puntos.length + ' velas');
        if (T.registro) {
          try {
            const razon = await serieDeRazon(T, HISTORIA);
            await writeFile(rutaRazon(T), JSON.stringify({
              generado: new Date().toISOString(),
              fuente: 'binance.vision velas de 1 minuto',
              token: clave,
              par: parDe(T).join(' / '),
              ventana: T.ventana,
              banda: { modo: 'fijo', valor: 0.04 },
              friccion: 0.4,
              velas: razon.puntos.length,
              ciclos: razon.serie,
            }) + '\n');
            console.log(clave + ': la razón horneada al lado: ' + razon.serie.length + ' ciclos');
          } catch (e) {
            console.error(clave + ': falló la serie de la razón (' + e.message + ')');
            process.exitCode = 1;
          }
        }
      }
    } catch (e) {
      console.error(clave + ': falló la pasada larga (' + e.message + '); queda con su serie anterior');
      process.exitCode = 1;
    }
  } else {
    console.log(clave + ': dormido, solo la pasada corta (' + corta.serie.length + ' ciclos)');
  }

  estado.tokens[clave] = {
    aviso: !!suyo.aviso,
    confirmado: !!suyo.confirmado,
    deficit7: suyo.deficit7 === null ? null : dosDecimales(suyo.deficit7),
    tamano7: suyo.tamano7 === null ? null : dosDecimales(suyo.tamano7),
    deficit30: suyo.deficit30 === null ? null : dosDecimales(suyo.deficit30),
    tamano30: suyo.tamano30 === null ? null : dosDecimales(suyo.tamano30),
    referencia: { deficit: dosDecimales(suyo.referencia.deficit), tamano: dosDecimales(suyo.referencia.tamano) },
    ciclos: suyo.ciclos,
  };
}

await writeFile(RUTA_ESTADO, JSON.stringify(estado) + '\n');
console.log('observación: ' + Object.entries(estado.tokens).map(([k, v]) => k + (v.aviso ? (v.confirmado ? ' confirmado' : ' aviso') : ' dormido')).join(', '));
