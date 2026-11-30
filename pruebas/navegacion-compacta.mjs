import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('selecciones contraen los niveles y se puede volver al nivel anterior',()=>{
 assert.match(html,/contraerNavegacion\(navMerc,mercado\|\|esBusqueda\|\|Boolean\(mu\),RAIZ,Boolean\(mu\)\)/);
 assert.match(html,/document\.querySelector\('\.mercados'\)\.after\(relojEntrada\)/);
  assert.match(html,/relojEntrada\.hidden=true;/); // la hora solo aparece en la página del grupo
 assert.match(html,/contraerNavegacion\(navCat,/);
 assert.doesNotMatch(html,/contraerNavegacion\(navV,/); // los botones #/stock heredados se retiraron
 assert.match(html,/a.hidden=!a.classList.contains\('actual'\)&&!\(conservarMercado&&a.id==='mercado-enlace'&&!enConstancia\(\)\)/);
 assert.match(html,/a.href=volver/);
 assert.match(html,/rot.hidden=true/);
});
test('Mercado abre directamente selección de grupo para la única campaña de 30 días',()=>{
 assert.match(html,/const mu=muA\|\|muG, elegirGrupo=Boolean\(muG&&!muG\[1\]\)/);
 assert.ok(html.includes("if(mu){if(elegirGrupo){app.replaceChildren();return;}vistaMercado(muA?muA[1]+':'+decodeURIComponent(muA[2]):null,30,g2Ruta);return;}"));
 assert.ok(html.includes("vistaMercado(muA?muA[1]+':'+decodeURIComponent(muA[2]):null,30,g2Ruta)"));
 assert.ok(html.includes("urlMercado(g[0])"));
 assert.ok(html.includes("urlMercado(g[0]),!elegirGrupo&&g[0]===g2Ruta"));
 assert.ok(html.includes("vistaMercado(muA?muA[1]+':'+decodeURIComponent(muA[2]):null,30,g2Ruta)"));
});

test('capitalización sin explicación eliminada; la vista Promedio ya no existe',()=>{
 assert.doesNotMatch(html,/Capitalización del token y, en su caso/);
 assert.doesNotMatch(html,/montarPersistencia|visor-persistencia|persistencia:'Promedio'/);
 assert.doesNotMatch(html,/location.replace\(hash.replace\('\/persistencia'/); // enlaces antiguos de Promedio: sin redirección (usuario rechazó conservar enlaces viejos)
});

test('Variación sin párrafo introductorio eliminado',()=>{
 const src=fs.readFileSync(new URL('../visor-rachas.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(src,/Lectura del día sobre la ventana de 90 días terminada/);
 assert.match(src,/contenedor.append\(controles,estado,fuente,reglas,cuerpo\)/);
});

test('menú de entrada: Campaña (antes Mercado), Monitor, Cimiento y Constancia; sin botones de Stocks, Cripto ni Buscar',()=>{
 const m=html.match(/<nav class="mercados" aria-label="Mercados">(.*?)<\/nav>/)?.[1];
 assert.ok(m, 'menú principal presente');
 assert.deepEqual([...m.matchAll(/<a\b[^>]*>([^<]+)<\/a>/g)].map(x=>x[1]), ['Campaña','Monitor','Cimiento','Constancia']);
 for(const id of ['mercado-stock','mercado-cripto','mercado-buscar','mercado-campana'])assert.doesNotMatch(m,new RegExp(id));
});
assert.match(html,/getElementById\('mercado-enlace'\)\.classList\.toggle\('actual',Boolean\(mu\)&&!enConstancia\(\)\)/);

test('el logo (también desde /mercado/…) apunta a la raíz del sitio',()=>{
 assert.ok(html.includes("document.querySelector('.tit-link').href=RAIZ;"));
});

test('el logo y los retornos de Mercado usan dirección limpia, sin #/',async()=>{
 assert.ok(html.includes('<a class="tit-link" href="./">'));
 assert.doesNotMatch(html,/href="#\/"/);
 assert.doesNotMatch(html,/location\.(replace|hash\s*=)\s*\(?\s*'#\/'\s*[);]/);
 assert.ok(html.includes("Boolean(mu),RAIZ,Boolean(mu))"));
  const { generar } = await import('../app/generar-rutas-mercado.mjs');
 const mon=generar(new URL('../',import.meta.url).pathname,{escribir:false}).paginas.get('monitor/');
 for(const m of ['theme-color','description','og:title','og:description','og:image','og:url','og:type'])assert.ok(mon.includes('"'+m+'"'),m);
 assert.match(mon,/og:url" content="https:\/\/osmancitov.github.io\/hugo\/monitor\/"/);
 assert.match(mon,/name="description" content="Precios en vivo e historial/);
});

test('la portada fija su base para que las lecturas relativas funcionen tras navegar a /mercado/…',()=>{
 assert.ok(html.includes("document.createElement('base');b.href=location.origin+location.pathname.replace(/[^\\/]*$/,'')"));
});
