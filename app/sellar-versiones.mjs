// Sella la versión de los archivos que carga cada página (10-dic-2026).
//
// Cada etiqueta que apunta a un .mjs, .js o .css con ?v= lleva detrás la huella
// del archivo (sha256, 10 letras). Así, cuando el archivo cambia, cambia la
// dirección y el navegador no puede quedarse con la copia vieja: GitHub Pages
// guarda cada archivo 10 minutos y con una dirección igual seguiría sirviendo
// lo anterior.
//
// Desde el 26-dic-2026 sella también las importaciones dentro de los .mjs: un módulo que carga otro tiene el
// mismo problema que una página, y era el que quedaba abierto (si cambia tokens.mjs, la dirección no cambiaba y
// quien tenía la página abierta veía el módulo viejo o la página en blanco hasta que expiraba la caché).
// Los módulos se sellan en orden de dependencias —primero el que no importa a nadie—, así la huella de un módulo
// incluye la de los suyos y un cambio en una hoja cambia también la dirección de lo que cuelga de ella.
//
// Corre en el despliegue (pages.yml), después de generar las páginas y antes de
// empaquetar el sitio, así que nadie tiene que acordarse de subir el número.
// Es idempotente: si la huella ya es la buena, no toca el archivo.
//
// Uso: node app/sellar-versiones.mjs [raíz]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const raiz = path.resolve(process.argv[2] || '.');
const huella = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 10);
const patron = /(["'])([^"'?#\s]+\.(?:mjs|js|css))\?v=[^"'&\s]*/g;
const saltar = new Set(['.git', 'node_modules']);

// Dónde está la raíz del sitio para esta página: <base href="/hugo/"> manda.
// El repositorio se publica en /hugo/, así que esa parte no cuenta como carpeta.
function baseDe(html) {
  const m = /<base\s+href="([^"]+)"/i.exec(html);
  if (!m) return null;
  const ruta = m[1].replace(/^\//, '');
  return ruta.startsWith('hugo/') ? ruta.slice(5) : ruta;
}

function htmls(dir, salida = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (saltar.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) htmls(p, salida);
    else if (e.isFile() && e.name.endsWith('.html')) salida.push(p);
  }
  return salida;
}

/* ---------- las importaciones dentro de los módulos ---------- */
// Una importación relativa a otro módulo: `from './x.mjs'`, `import './x.mjs'`, `import('./x.mjs')`,
// `export … from './x.mjs'`. Solo las que empiezan por ./ o ../, que son las del repositorio.
const patronImport = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]+?\.(?:mjs|js|css))(?:\?v=[^'"]*)?\2/g;

const modulos = [];
(function recorre(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (saltar.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) recorre(p);
    else if (e.isFile() && /\.(?:mjs|js)$/.test(e.name)) modulos.push(p);
  }
})(raiz);

const huellas = new Map();   // archivo -> huella de su contenido ya sellado
const enCurso = new Set();   // los que están en la pila: si vuelve uno, hay círculo
const sinModulo = new Set();
let sellados = 0, tocadosModulos = 0;
const circulos = new Set();

function destinoDe(archivo, ref) {
  for (const base of [path.dirname(archivo), raiz]) {
    const d = path.resolve(base, ref);
    if (fs.existsSync(d) && fs.statSync(d).isFile()) return d;
  }
  return null;
}

function sellaModulo(archivo) {
  if (huellas.has(archivo)) return huellas.get(archivo);
  const original = fs.readFileSync(archivo, 'utf8');
  if (enCurso.has(archivo)) { circulos.add(path.relative(raiz, archivo)); return huella(Buffer.from(original)); }
  enCurso.add(archivo);
  const nuevo = original.replace(patronImport, (todo, antes, comilla, ref) => {
    const destino = destinoDe(archivo, ref);
    if (!destino) { sinModulo.add(ref); return todo; }
    if (destino === archivo) return todo;
    sellados++;
    return `${antes}${comilla}${ref}?v=${sellaModulo(destino)}${comilla}`;
  });
  enCurso.delete(archivo);
  if (nuevo !== original) { fs.writeFileSync(archivo, nuevo); tocadosModulos++; }
  const h = huella(Buffer.from(nuevo, 'utf8'));
  huellas.set(archivo, h);
  return h;
}

for (const m of modulos) sellaModulo(m);
console.log(`Módulos revisados: ${modulos.length}. Importaciones selladas: ${sellados}. Módulos con la versión corregida: ${tocadosModulos}.`);
if (sinModulo.size) console.log(`Importaciones sin archivo (se dejan como están): ${[...sinModulo].join(', ')}`);
if (circulos.size) console.log(`AVISO: círculo de importaciones, ese tramo queda sin sellar: ${[...circulos].join(', ')}`);

let paginas = 0, tocadas = 0, etiquetas = 0, sinArchivo = new Set();
for (const archivo of htmls(raiz)) {
  const original = fs.readFileSync(archivo, 'utf8');
  const base = baseDe(original);
  const dirBase = base === null ? path.dirname(archivo) : path.join(raiz, base);
  let cambio = false;
  const nuevo = original.replace(patron, (todo, comilla, ref) => {
    let destino = path.resolve(dirBase, ref);
    if (!fs.existsSync(destino)) destino = path.resolve(path.dirname(archivo), ref);
    if (!fs.existsSync(destino)) destino = path.resolve(raiz, ref);
    if (!fs.existsSync(destino)) { sinArchivo.add(ref); return todo; }
    etiquetas++;
    const v = huella(fs.readFileSync(destino));
    if (todo === `${comilla}${ref}?v=${v}`) return todo;
    cambio = true;
    return `${comilla}${ref}?v=${v}`;
  });
  paginas++;
  if (cambio) { fs.writeFileSync(archivo, nuevo); tocadas++; }
}

console.log(`Páginas revisadas: ${paginas}. Etiquetas con archivo: ${etiquetas}. Páginas con la versión corregida: ${tocadas}.`);
if (sinArchivo.size) console.log(`Referencias sin archivo (se dejan como están): ${[...sinArchivo].join(', ')}`);
