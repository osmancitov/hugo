// Lectura horaria de Hugo desde GitHub Actions, que despacha el reloj de Google.
// Reutiliza la toma de barra y el registro intradiario, sin Slack. Reglas del dueño:
// - La lectura se toma a la hora en punto UTC (minuto 00) y guarda su instante
//   real de consulta; nunca se fuerza ni se arrastra una hora distinta.
// - Lo publicado manda: un intervalo que el remoto ya cubre nunca se
//   duplica. La corrida empieza unos minutos antes del minuto 00 para absorber
//   la demora de GitHub; si aun así llega tarde, toma la lectura en cuanto
//   puede, con su hora real.
// - La cola se publica recombinada contra origin/main antes de cada intento, con
//   prioridad del remoto por hora (cola-horaria.mjs): nunca se pisa ni se
//   duplica lo que otra corrida publicó mientras esta no lograba publicar.
import fs from 'node:fs';
import path from 'node:path';
import { generarBarra, leerBarra } from '../app/modulos/barra-movil.mjs';
import { activosAdmitidos } from '../app/modulos/completar-canonico.mjs';
import { RITMO_MIN, ESPERA_MAX_MS as ESPERA_RITMO_MS, cubeta } from '../app/modulos/ritmo-lectura.mjs';
import { fetchConPausa } from '../app/modulos/intradia-fuente.mjs';
import { guardarLectura, siguienteHitoUTC, intervaloIntradia, ultimaLecturaLocal, primeraLecturaDelDia } from '../app/modulos/registro-intradia.mjs';
import { RUTA_INDICE, diaUTC } from '../app/modulos/intradia-datos.mjs';
import { guardarEstado } from '../app/modulos/registro-motor.mjs';
import { RAIZ, COLA, COLA_JSON, salida, dormir, traerRemoto, ultimaRemota, materializarCola } from './cola-horaria.mjs';

const DIR_VELAS = path.join(RAIZ, 'velas-24h');
// La corrida empieza unos minutos antes del minuto 00; si GitHub la retrasa más de
// esta espera, toma la lectura ya, con su hora real, en vez de esperar a la siguiente.
const ESPERA_MAX_MS = Number(process.env.HUGO_HORARIA_ESPERA_MAX_MS || ESPERA_RITMO_MS);
const ahora = () => Date.now();
// Corrida manual autorizada (workflow_dispatch con intrahora): toma la lectura ya,
// con su instante real, aunque la hora ya esté cubierta, y la publica sin esperas.
// La deduplicación por hora de las corridas automáticas no se toca.
const MANUAL = Boolean(process.env.HUGO_HORARIA_MANUAL) && process.env.HUGO_HORARIA_MANUAL !== 'false' && process.env.HUGO_HORARIA_MANUAL !== '0';

// Fuente pública de solo lectura: data-api.binance.vision es el host documentado
// para datos públicos de mercado; api.binance.com responde 451 (ubicación
// restringida) desde algunas redes. Se comprueba la hora del servicio antes de elegir.
async function elegirHost() {
  for (const host of ['https://data-api.binance.vision', 'https://api.binance.com']) {
    try {
      const r = await fetch(`${host}/api/v3/time`, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'hugo' } });
      if (r.ok) return host;
      console.log(`${host} respondió HTTP ${r.status}; pruebo la siguiente fuente.`);
    } catch (e) { console.log(`${host} no respondió (${e.message}); pruebo la siguiente fuente.`); }
  }
  throw Error('Ninguna fuente pública de Binance respondió; no tomo la lectura.');
}

fs.mkdirSync(COLA, { recursive: true });
const host = await elegirHost();
console.log(`Fuente de mercado: ${host}`);
const fetchPausa = fetchConPausa(RAIZ, fetch, ahora);

// ¿De qué hora es la lectura de esta corrida? La próxima hora en punto si falta
// poco; si la corrida llegó tarde (GitHub la demoró), la hora que ya empezó.
const inicioHora = cubeta(ahora());
const siguiente = siguienteHitoUTC(ahora(), intervaloIntradia(String(RITMO_MIN)));
const objetivo = siguiente - ahora() <= ESPERA_MAX_MS ? siguiente : inicioHora;
console.log(`Intervalo objetivo de la lectura: ${new Date(objetivo).toISOString()}.`);

await traerRemoto();
const ultima = await ultimaRemota();
if (!MANUAL && ultima !== null && ultima >= objetivo) {
  console.log(`El remoto ya tiene lectura de este intervalo (${new Date(ultima).toISOString()}); no duplico.`);
  const p = await materializarCola();
  salida('cambios', Object.keys(p).length ? 'si' : 'no');
  process.exit(0);
}

const espera = objetivo - ahora();
if (!MANUAL && espera > 0) { console.log(`Esperando al minuto 00 (${Math.ceil(espera / 1000)} s).`); await dormir(espera); }
await traerRemoto();
if (!MANUAL && (await ultimaRemota()) >= objetivo) {
  console.log('El remoto ya cubre este intervalo; no tomo otra.');
  const p = await materializarCola();
  salida('cambios', Object.keys(p).length ? 'si' : 'no');
  process.exit(0);
}

const respaldoCola = await materializarCola();
// La foto se toma en cuanto llega el minuto 00; el instante guardado es el real.
// Referencia diaria de la primera lectura
// del día y comparación con la lectura previa, sin depender de la ingesta diaria.
const instante = ahora();
const inicialTexto = primeraLecturaDelDia(RAIZ, instante);
const previaLocal = ultimaLecturaLocal(RAIZ);
const anteriorTexto = previaLocal !== null && diaUTC(leerBarra(previaLocal).generada) === diaUTC(instante) ? previaLocal : null;
const r = await generarBarra({ dirVelas: DIR_VELAS, host, fetchImpl: fetchPausa, anteriorTexto, inicialTexto, ahora: instante, universo: activosAdmitidos(RAIZ).stock });
// Desde el relanzamiento (25-nov-2026) la lectura horaria de stocks cubre solo los activos de la lista del núcleo (46 campañas de 15 a 60 días) del último cierre; entre el 25 y el 27-nov-2026 era la unión 30/60/90.
const reg = guardarLectura(RAIZ, r.texto);
console.log(`Lectura ${new Date(r.generada).toISOString()} guardada localmente: ${reg.lecturas} lectura(s) del día.`);

console.log(`Rutas por publicar: ${reg.rutas.join(', ')}.`);
salida('cambios', 'si');
salida('generada', new Date(r.generada).toISOString());
