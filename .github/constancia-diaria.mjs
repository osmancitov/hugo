// Paso diario del lista de constancia (constancia.mjs): mismas 46 campañas, de 15 a 60 días, pero por cercanía de la constancia a 1. Tras el núcleo,
// calcula el del último día cerrado para stock y cripto, lo guarda en registros/constancia/<mercado>/ y lo sube en un commit
// (autor y committer Osmancito). Debe correr antes del canónico y de la lectura horaria, que lo leen.
// Idempotente: si el cierre ya tiene lista de constancia no cambia nada. Sin lista de constancia válido el paso falla a la vista.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { escribirConstancia } from '../app/modulos/constancia.mjs';
import { ultimoCerrado } from '../app/modulos/ciclo-diario.mjs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const id = ['-c', 'user.name=Osmancito', '-c', 'user.email=osmanvielma@gmail.com'];
const raiz = path.join(process.cwd(), 'registros');
git('fetch', '--quiet', 'origin', 'main');
git('checkout', '--quiet', '--force', '-B', 'main', 'origin/main');
const cierre = ultimoCerrado(Date.now());
for (const mercado of ['stock', 'cripto']) {
  const j = escribirConstancia({ raiz, mercado, cierre });
  console.log(`lista de constancia ${mercado} del cierre ${j.cierre}: ${j.nucleo.length} activos (${j.nucleo.join(', ')}).`);
}
git('add', 'registros/constancia');
if (!git('status', '--porcelain', 'registros/constancia')) { console.log('lista de constancia: sin cambios que registrar.'); process.exit(0); }
git(...id, 'commit', '--quiet', '--author=Osmancito <osmanvielma@gmail.com>', '-m', `lista de constancia: cierre ${new Date(cierre).toISOString().slice(0, 10)}`);
for (let i = 1; ; i++) {
  try { git('push', 'origin', 'HEAD:main'); break; } catch (e) {
    if (i >= 5) throw e;
    git('fetch', '--quiet', 'origin', 'main');
    git(...id, 'rebase', 'origin/main');
  }
}
console.log('lista de constancia publicado.');
