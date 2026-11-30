// Auxiliar de pruebas: a partir de un núcleo ya escrito (registros/nucleo/<mercado>/actual_nucleo) deja las otras cinco listas VIP con el mismo contenido,
// para que el universo de lectura (unión de las seis listas, listas-vip.mjs) sea legible en un árbol de prueba.
import fs from 'node:fs';
import path from 'node:path';
import { CLAVES_NUEVAS } from '../app/modulos/listas-vip.mjs';
export function copiarListas(raiz, mercado) {
  const n = JSON.parse(fs.readFileSync(path.join(raiz, 'nucleo', mercado, 'actual_nucleo'), 'utf8'));
  const w = (r, j) => { fs.mkdirSync(path.dirname(path.join(raiz, r)), { recursive: true }); fs.writeFileSync(path.join(raiz, r), JSON.stringify(j)); };
  w(`constancia/${mercado}/actual_constancia`, n);
  for (const clave of CLAVES_NUEVAS) w(`listas/${clave}/${mercado}/actual`, { ...n, lista: clave });
}
