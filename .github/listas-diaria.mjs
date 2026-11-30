// Paso diario del Listas VIP (constancia.mjs): mismas 46 campañas, de 15 a 60 días, pero con el criterio de cada lista (Líderes o Medianos). Tras el núcleo,
// calcula el del último día cerrado para stock y cripto, lo guarda en registros/listas/<mercado>/ y lo sube en un commit
// (autor y committer Osmancito). Debe correr antes del canónico y de la lectura horaria, que lo leen.
// Idempotente: si el cierre ya tiene Listas VIP no cambia nada. Sin Listas VIP válido el paso falla a la vista.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { escribirLista, CLAVES_NUEVAS } from '../app/modulos/listas-vip.mjs';
import { ultimoCerrado } from '../app/modulos/ciclo-diario.mjs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const id = ['-c', 'user.name=Osmancito', '-c', 'user.email=osmanvielma@gmail.com'];
const raiz = path.join(process.cwd(), 'registros');
git('fetch', '--quiet', 'origin', 'main');
git('checkout', '--quiet', '--force', '-B', 'main', 'origin/main');
const cierre = ultimoCerrado(Date.now());
for (const clave of CLAVES_NUEVAS) for (const mercado of ['stock', 'cripto']) {
  const j = escribirLista({ raiz, clave, mercado, cierre });
  console.log(`Lista ${clave} ${mercado} del cierre ${j.cierre}: ${j.nucleo.length} activos (${j.nucleo.join(', ')}).`);
}
git('add', 'registros/listas');
if (!git('status', '--porcelain', 'registros/listas')) { console.log('Listas VIP: sin cambios que registrar.'); process.exit(0); }
git(...id, 'commit', '--quiet', '--author=Osmancito <osmanvielma@gmail.com>', '-m', `Listas VIP: cierre ${new Date(cierre).toISOString().slice(0, 10)}`);
for (let i = 1; ; i++) {
  try { git('push', 'origin', 'HEAD:main'); break; } catch (e) {
    if (i >= 5) throw e;
    git('fetch', '--quiet', 'origin', 'main');
    git(...id, 'rebase', 'origin/main');
  }
}
console.log('Listas VIP publicado.');
