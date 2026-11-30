// Paso diario de las series de los 21 «Todos» (megareto del 30-nov-2026, módulo 1): tras las Listas, promedia
// las variaciones diarias de los miembros de cada lista por grupo (7 por grupo: las seis listas y «todas») y
// las guarda en registros/todos/<grupo>/<clave>.json, con la misma regla del visor (todos-promedio.mjs), y lo
// sube en un commit (autor y committer Osmancito). Debe correr después del núcleo, la constancia y las Listas,
// que arman los miembros. Idempotente por cierre: ya escrito el cierre, no cambia nada.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { escribirTodos, GRUPOS_TODOS, CLAVES_TODOS } from '../app/modulos/todos-series.mjs';
import { ultimoCerrado } from '../app/modulos/ciclo-diario.mjs';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const id = ['-c', 'user.name=Osmancito', '-c', 'user.email=osmanvielma@gmail.com'];
const raiz = path.join(process.cwd(), 'registros');
git('fetch', '--quiet', 'origin', 'main');
git('checkout', '--quiet', '--force', '-B', 'main', 'origin/main');
const cierre = ultimoCerrado(Date.now());
const cache = new Map(); // los retornos de cada activo se leen una sola vez por corrida
for (const grupo of GRUPOS_TODOS) for (const clave of CLAVES_TODOS) {
  const { j, escrito } = escribirTodos({ raiz, grupo, clave, cierre, cache });
  console.log(`Todos ${grupo}/${clave} del cierre ${j.cierre}: ${j.miembros} miembros${escrito ? '' : ' (ya estaba)'}.`);
}
git('add', 'registros/todos');
if (!git('status', '--porcelain', 'registros/todos')) { console.log('Series de Todos: sin cambios que registrar.'); process.exit(0); }
git(...id, 'commit', '--quiet', '--author=Osmancito <osmanvielma@gmail.com>', '-m', `Todos: series del cierre ${new Date(cierre).toISOString().slice(0, 10)}`);
for (let i = 1; ; i++) {
  try { git('push', 'origin', 'HEAD:main'); break; } catch (e) {
    if (i >= 5) throw e;
    git('fetch', '--quiet', 'origin', 'main');
    git(...id, 'rebase', 'origin/main');
  }
}
console.log('Series de Todos publicadas.');
