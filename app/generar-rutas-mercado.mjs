// Direcciones limpias de Mercado para GitHub Pages (que no reescribe rutas): al publicar se generan, a partir de
// index.html (la única fuente), una entrada mínima por dirección: mercado/<grupo>/<rama>/<modo>/[<CÓDIGO>/] y
// mercado/<grupo>/todas/[<CÓDIGO>/]. Las páginas reales (mercado/mareas/, mercado/fondos/monitor-sox/)
// se versionan en su carpeta: la URL coincide con la estructura del repo (3-dic-2026). Todas dan 200 real y cargan los mismos app/observatorio.css y
// app/observatorio.mjs, que también se derivan de index.html (estilos y script de la página). No se versiona nada de esto:
// .gitignore lo excluye y el flujo de Pages lo regenera en cada publicación.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CONJUNTOS, CLAVES_CONJUNTO } from './modulos/conjuntos.mjs';
import { LISTAS, RAMAS, MODOS, urlLista, urlTodas, urlConjunto, urlMaestro, CLAVES_TODOS_MAESTRO, nombreTodas, nombreRamaModo, nombreClaveTodos } from './modulos/nucleo-regla.mjs';

export const GRUPOS = ['empresas', 'fondos', 'cripto'];
const CODIGO_VALIDO = /^[^\/\\?#%\s.][^\/\\?#%\s]*$/; // sin separadores ni caracteres de ruta; admite códigos no latinos

export function partirIndice(html) {
  const ini = html.indexOf('<style>'), fin = html.indexOf('</style>');
  const mi = html.indexOf('<script type="module">'), mf = html.lastIndexOf('</script>');
  if (ini < 0 || fin < ini || mi < fin || mf < mi) throw new Error('index.html no tiene la forma esperada (style y script module)');
  const css = html.slice(ini + '<style>'.length, fin);
  const js = html.slice(mi + '<script type="module">'.length, mf);
  return { css, js, antes: html.slice(0, ini), medio: html.slice(fin + '</style>'.length, mi), despues: html.slice(mf + '</script>'.length) };
}

// El script vive en app/: sus importaciones './x' (relativas a la raíz) pasan a ser relativas a app/.
export function reubicarImportaciones(js) {
  return js.replace(/(\bfrom\s*|\bimport\()\s*(['"])\.\/([^'"]+)\2/g, (_, pre, q, ruta) => {
    const rel = path.posix.relative('app', ruta);
    return `${pre}${q}${rel.startsWith('.') ? rel : './' + rel}${q}`;
  });
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function entrada(partes, { base, titulo, descripcion, url, hashCss, hashJs }) {
  let antes = partes.antes
    .replace('<title>Observatorio Bursátil</title>', `<title>${esc(titulo)}</title>`)
    .replace('<meta property="og:title" content="Observatorio Bursátil">', `<meta property="og:title" content="${esc(titulo)}">`)
    .replace('<meta property="og:description" content="Empresas y fondos · stocks y cripto">', `<meta property="og:description" content="${esc(descripcion)}">`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(descripcion)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${esc(url)}">`)
    .replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<base href="${esc(base)}">`);
  if (!/name="description"/.test(antes)) antes = antes.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta name="description" content="${esc(descripcion)}">`);
  if (!antes.includes('<base ')) throw new Error('no se pudo poner <base>');
  return antes + `<link rel="stylesheet" href="app/observatorio.css?v=${hashCss}">` + partes.medio +
    `<script type="module" src="app/observatorio.mjs?v=${hashJs}"></script>` + partes.despues;
}

export function grupoDe(mercado, codigo) { return mercado === 'cripto' ? 'cripto' : (tiposStock.get(codigo) === 'empresa' ? 'empresas' : 'fondos'); }
const tiposStock = new Map();
export function activos(raiz) {
  const lista = [];
  for (const m of ['stock', 'cripto']) {
    const cat = JSON.parse(fs.readFileSync(path.join(raiz, 'registros/catalogo', m), 'utf8'));
    for (const a of cat.activos) { lista.push([m, a.codigo]); if (m === 'stock') tiposStock.set(a.codigo, a.tipo); }
  }
  return lista;
}

export function generar(raiz, { escribir = true } = {}) {
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  const partes = partirIndice(html);
  const og = /<meta property="og:url" content="([^"]*)">/.exec(html)[1]; // https://…/hugo/
  const base = new URL(og).pathname;
  const hash = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 10);
  const js = reubicarImportaciones(partes.js);
  const hashCss = hash(partes.css), hashJs = hash(js);
  const paginas = new Map(); // ruta relativa → html
  const hacer = (ruta, titulo, descripcion) => paginas.set(ruta, entrada(partes, { base, titulo, descripcion, url: og + ruta, hashCss, hashJs }));
  hacer('mercado/', 'Mercado · Observatorio Bursátil', 'Empresas, fondos y cripto');
  const descMonitor = 'Precios en vivo e historial de días cerrados de los activos de la lista del Observatorio · solo lectura';
  hacer('cimiento/', 'Cimiento · Observatorio Bursátil', descMonitor);
  hacer('cimiento/posiciones/', 'Posiciones · Cimiento · Observatorio Bursátil', descMonitor);
  const nombres = { empresas: 'Empresas', fondos: 'Fondos', cripto: 'Cripto' };
  // Menú Mercado (30-nov-2026): /mercado/ ofrece los grupos; /mercado/<grupo>/ los análisis (Campaña, Potencia, Constancia, Todas);
  // /mercado/<grupo>/<rama>/ los modos (Líderes y Medianos); cada lista y «Todas» tienen su página y la ficha de cada activo del catálogo.
  for (const g of GRUPOS) {
    hacer(`mercado/${g}/`, `${nombres[g]} · Mercado · Observatorio Bursátil`, 'Empresas, fondos y cripto');
    hacer(urlTodas(g), `${nombres[g]} · ${nombreTodas(g)} · Observatorio Bursátil`, 'Todo el catálogo del grupo, sin ranking');
    for (const r of RAMAS) {
      hacer(`mercado/${g}/${r[0]}/`, `${nombres[g]} · ${r[1]} · Observatorio Bursátil`, 'Listas: Líderes y Medianos');
      for (const md of MODOS) {
        const nom = nombreRamaModo(r[0], md[0]); // «Potencia · Líderes»: el orden del menú (dueño, 1-dic-2026)
        hacer(urlLista(g, `${r[0]}-${md[0]}`), `${nombres[g]} · ${nom} · Observatorio Bursátil`, `${nom}: empresas, fondos y cripto`);
      }
    }
  }
  // Grupos de conjunto fijo: /mercado/sox/ y /mercado/qqq/, con la ficha de cada activo del conjunto y su «Todos».
  for (const k of CLAVES_CONJUNTO) {
    const n = CONJUNTOS[k].nombre;
    hacer(urlConjunto(k), `${n} · Mercado · Observatorio Bursátil`, CONJUNTOS[k].descripcion);
    hacer(urlConjunto(k, 'TODOS'), `TODOS · ${n} · Mercado · Observatorio Bursátil`, CONJUNTOS[k].descripcion);
    for (const c of CONJUNTOS[k].codigos) if (CODIGO_VALIDO.test(c)) hacer(urlConjunto(k, c), `${c} · ${n} · Mercado · Observatorio Bursátil`, CONJUNTOS[k].descripcion);
  }
  // Botón maestro «Todos» (megareto, módulo 2, 30-nov-2026): su página y la de cada uno de los 21.
  const nomClaveMaestro = nombreClaveTodos; // misma fuente que la página (nucleo-regla.mjs)
  const descMaestro = 'Los 21 promedios: los «Todos» de cada lista y cada grupo';
  hacer(urlMaestro(), 'Todos · Mercado · Observatorio Bursátil', descMaestro);
  for (const g of GRUPOS) for (const c of CLAVES_TODOS_MAESTRO) hacer(urlMaestro(g, c), c === 'todas' ? `${nombres[g]} · Todos · Mercado · Observatorio Bursátil` : `${nombres[g]} · ${nomClaveMaestro(g, c)} · Todos · Mercado · Observatorio Bursátil`, descMaestro); // con «todas» el nombre de la clave repite el del maestro: la página tampoco lo muestra
  // Indicadores: /mercado/indicador/<código>/. (La Superficie 3D y las tablas de barras se retiraron
  // el 29-nov-2026: la una quedó obsoleta frente al Relieve del día y las otras solo se alcanzaban desde ella.)
  const indicadores = new Set();
  for (const m of html.matchAll(/codigo: '([^']+)'[^\n]*indicador: true/g)) indicadores.add(m[1]);
  for (const cod of indicadores) hacer(`mercado/indicador/${cod}/`, `${cod.split('/').pop()} · Mercado · Observatorio Bursátil`, 'Empresas, fondos y cripto');
  const omitidos = [];
  for (const [m, cod] of activos(raiz)) {
    if (!CODIGO_VALIDO.test(cod)) { omitidos.push(`${m}:${cod}`); continue; }
    const g = grupoDe(m, cod);
    for (const l of LISTAS) hacer(urlLista(g, l.clave, cod), `${cod} · ${l.clave} · Observatorio Bursátil`, 'Lista: empresas, fondos y cripto');
    hacer(urlTodas(g, cod), `${cod} · ${nombreTodas(g)} · Observatorio Bursátil`, 'Todo el catálogo del grupo, sin ranking');
  }
  // Todos, el activo promedio de cada lista (no está en el catálogo): una entrada por grupo y lista, y la de Todas.
  for (const g of GRUPOS) {
    for (const l of LISTAS) hacer(urlLista(g, l.clave, 'TODOS'), `TODOS · ${l.clave} · Observatorio Bursátil`, 'Lista: empresas, fondos y cripto');
    hacer(urlTodas(g, 'TODOS'), `TODOS · ${nombreTodas(g)} · Observatorio Bursátil`, 'Todo el catálogo del grupo, sin ranking');
  }
  if (escribir) {
    fs.mkdirSync(path.join(raiz, 'app'), { recursive: true });
    fs.writeFileSync(path.join(raiz, 'app/observatorio.css'), partes.css);
    fs.writeFileSync(path.join(raiz, 'app/observatorio.mjs'), js);
    // app/monitor.mjs es fuente versionada (no derivada).
    for (const [ruta, contenido] of paginas) {
      const f = path.join(raiz, ruta, 'index.html');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, contenido);
    }
  }
  return { paginas, omitidos, base };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const raiz = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
  const { paginas, omitidos } = generar(raiz);
  console.log(`Rutas de Mercado: ${paginas.size} entradas${omitidos.length ? '; omitidos por código no apto: ' + omitidos.join(', ') : ''}`);
}

// El Monitor SOX (estructura del sitio, 3-dic-2026): cada sección vive en un solo lugar.
// El Monitor cuelga de Fondos, sin «del» en la dirección: /mercado/fondos/monitor-sox/.
// Es una página estática propia (no la envoltura de la SPA): mismo css, su módulo versionado
// app/monitor-sox.mjs y las rutas con base absoluta, porque la genera este despliegue.
