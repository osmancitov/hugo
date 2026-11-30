// Paso diario de la proyección experimental de los VIP (proyeccion-vip.mjs): tras el núcleo, proyecta la jornada que acaba
// de empezar (día UTC siguiente al último cierre) con las velas hasta el cierre y la guarda en registros/proyecciones/stock/<día>
// (autor y committer Osmancito), y con ella las proyecciones 2 y 3 (proyeccion-continua.mjs) en registros/proyecciones/stock-continua/<día>.
// No usa la vela del día. No sobrescribe: si el día ya tiene proyección no cambia nada.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { escribirProyeccion } from '../app/modulos/proyeccion-vip.mjs';
import { escribirContinuas } from '../app/modulos/proyeccion-continua.mjs';
import { ultimoCerrado } from '../app/modulos/ciclo-diario.mjs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const id = ['-c', 'user.name=Osmancito', '-c', 'user.email=osmanvielma@gmail.com'];
const raiz = path.join(process.cwd(), 'registros');
git('fetch', '--quiet', 'origin', 'main');
git('checkout', '--quiet', '--force', '-B', 'main', 'origin/main');
const dia = new Date(ultimoCerrado(Date.now()) + 86400000).toISOString().slice(0, 10);
const hoy = new Date().toISOString().slice(0, 10);
if (dia !== hoy) throw Error(`La jornada a proyectar (${dia}) no es el día UTC de hoy (${hoy}): datos o reloj atrasados; no escribo.`);
const { escrito, proyeccion } = escribirProyeccion({ raiz, mercado: 'stock', dia });
console.log(`Proyección stock ${dia} (${proyeccion.clase}): ${Object.keys(proyeccion.activos).length} VIP, ${escrito ? 'nueva' : 'ya existía'}, emitida ${proyeccion.emitida_utc}.`);
// Proyecciones 2 y 3 (continua y promedio de los VIP): mismo día, mismo corte de datos, otro archivo. Si fallan no frenan la 1, pero dejan el paso en rojo.
let falloContinuas = null;
try {
  const c = escribirContinuas({ raiz, dia });
  console.log(`Proyecciones 2 y 3 ${dia}: ${Object.keys(c.proyeccion.continua).length} VIP, promedios ${Object.keys(c.proyeccion.promedio).join('/')}, ${c.escrito ? 'nuevas' : 'ya existían'}.`);
} catch (e) { falloContinuas = e; console.error(`Proyecciones 2 y 3: ${e.message}`); }
git('add', 'registros/proyecciones');
if (!git('status', '--porcelain', 'registros/proyecciones')) { console.log('Proyección: sin cambios que registrar.'); process.exit(falloContinuas ? 1 : 0); }
git(...id, 'commit', '--quiet', '--author=Osmancito <osmanvielma@gmail.com>', '-m', `Proyecciones experimentales de los VIP: jornada ${dia}`);
for (let i = 1; ; i++) {
  try { git('push', 'origin', 'HEAD:main'); break; } catch (e) {
    if (i >= 5) throw e;
    git('fetch', '--quiet', 'origin', 'main');
    git(...id, 'rebase', 'origin/main');
  }
}
console.log('Proyección publicada.');
if (falloContinuas) throw falloContinuas;
