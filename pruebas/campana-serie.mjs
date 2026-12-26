import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { construirSerie } from '../app/modulos/campana-serie.mjs';
import { leerRetirados } from '../app/modulos/catalogo.mjs';

const dia = (fin, cl) => ({ carrera: { ventana: { fin } }, clasificados: cl, no_clasificados: [] });
const a = (id, puesto, p, c) => ({ id, puesto, potencia: p, constancia: c });

test('la serie ordena por fecha, deja null donde no hay punto y no inventa valores', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-'));
  fs.writeFileSync(path.join(d, '260930-261029_carrera-30d'), JSON.stringify(dia('2026-10-29', [a('stock:A', 1, 1.5, 1.2)])));
  fs.writeFileSync(path.join(d, '261001-261030_carrera-30d'), JSON.stringify(dia('2026-10-30', [a('stock:A', 2, 1.4, 1.1), a('cripto:B', 1, 0.9, 1.3)])));
  fs.writeFileSync(path.join(d, 'serie_carrera-30d'), '{}'); // la serie previa no cuenta como día
  const s = construirSerie(d);
  assert.deepEqual(s.fechas, ['2026-10-29', '2026-10-30']);
  assert.deepEqual(s.activos['stock:A'], [[1, 1.5, 1.2], [2, 1.4, 1.1]]);
  assert.deepEqual(s.activos['cripto:B'], [null, [1, 0.9, 1.3]]);
  assert.equal(s.ultimo, '261001-261030_carrera-30d');
});
test('el visor conserva las rutas de Campaña, Stocks, Cripto y Buscar aunque no aparezcan como botones de entrada',()=>{
 const h=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.doesNotMatch(h,/#\/campana/); // sin rutas de las vistas antiguas de Campaña
 assert.match(h,/const r=hash\.match\(\/\^#\\\/\(stock\|cripto\)/);
 assert.ok(h.includes("const esBusqueda=hash==='#/buscar'"));
 assert.ok(h.indexOf('id="portada-observatorio"') < h.indexOf('id="reloj-entrada"') && h.indexOf('id="reloj-entrada"') < h.indexOf('<nav class="mercados"'));
 assert.match(h,/id="busqueda-global" hidden/);
});
test('la diaria registra la Campaña antes de pedir Pages', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/actualizacion-diaria.yml', import.meta.url), 'utf8');
  assert.ok(y.indexOf('node .github/campana-diaria.mjs') > y.indexOf('node .github/actualizacion-diaria.mjs'));
  assert.ok(y.indexOf('node .github/campana-diaria.mjs') < y.indexOf('node .github/publicar-visor.mjs'));
});
test('la carrera ya escrita no se reescribe y las existentes coinciden con su recálculo', async () => {
  const { generarCarreras, nombreCarrera, grupoDe } = await import('../app/modulos/campana-carrera.mjs');
  const r = generarCarreras({ raiz: process.cwd(), hasta: Date.UTC(2026, 9, 29) });
  assert.deepEqual(r.escritos, []); // 29-oct ya existe en registros/categorias
  assert.equal(nombreCarrera(Date.UTC(2026, 9, 29), 90), '260801-261029_carrera-90d');
  assert.equal(nombreCarrera(Date.UTC(2026, 8, 30)), '260901-260930_carrera-30d'); // la ventana vigente es 30
  // Regla: campaña = raiz((P²+C²)/2); campaña < 1 es rezagado; desde 1, premium con P y C >= 1, potentes solo P, constantes solo C.
  assert.equal(grupoDe(1, 1), 'premium'); assert.equal(grupoDe(0.99, 0.99), 'rezagados'); assert.equal(grupoDe(1.01, 1.01), 'premium'); assert.equal(grupoDe(1, 0.9), 'rezagados'); assert.equal(grupoDe(1.5, 0.9), 'potentes'); assert.equal(grupoDe(0.9, 1.5), 'constantes'); assert.equal(grupoDe(0.99, 0.99), 'rezagados');
  assert.equal(grupoDe(1.4, 1.4), 'premium'); assert.equal(grupoDe(2, 0.1), 'potentes'); assert.equal(grupoDe(0.5, 1.5), 'constantes');
  // Los archivos guardan P y C a 4 decimales, pero el grupo se decide con los valores sin redondear: el guardado no puede
  // reproducir el grupo en el borde. Se comprueba contra el cálculo desde las velas (lo publicado coincide con él).
  assert.equal(grupoDe(1.08, 0.913), 'rezagados'); assert.equal(grupoDe(1.08004, 0.91304), 'potentes'); // Campaña 0,99999 y 1,00004
  assert.equal(grupoDe(0.99996, 1.4), 'constantes'); // 0,99996 se guarda como 1 y no por eso es premium
  assert.equal(grupoDe(1, 1), 'premium'); assert.equal(grupoDe(1, 0.9999), 'rezagados');
  const dir = path.join(process.cwd(), 'registros', 'categorias');
  // Activos retirados del catálogo (sector `retirados`, 24-nov-2026): el recálculo lee solo `.activos`, así que
  // un retirado no vuelve a aparecer ni clasificado ni fuera. Su ausencia en un día congelado es correcta.
  const retirados = new Set(['stock', 'cripto'].flatMap((m) => leerRetirados(path.join(process.cwd(), 'registros'), m).map((r) => `${m}:${r.codigo}`)));
  const ventanas = [30], nombres = (n) => fs.readdirSync(dir).filter((f) => new RegExp(`^\\d{6}-\\d{6}_carrera-${n}d$`).test(f));
  for (const n of ventanas) {
    const pub = nombres(n), fin = Math.max(...pub.map((f) => Date.UTC(2000 + +f.slice(7, 9), +f.slice(9, 11) - 1, +f.slice(11, 13))));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-regen-'));
    generarCarreras({ raiz: process.cwd(), hasta: fin, ventana: n, salida: tmp });
    for (const f of pub) {
      const regen = JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8'));
      const reg = new Map(regen.clasificados.map((x) => [x.id, x.grupo]));
      const hoyFuera = new Map(regen.no_clasificados.map((x) => [x.id, x.carreras]));
      const guardado = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      const escrito = new Set(guardado.clasificados.map((x) => x.id));
      // El día congelado no se reescribe. Al recalcularlo con las velas de hoy solo se admite una
      // diferencia: un activo cuyas velas se completaron después. Por eso se exige que ningún
      // clasificado cambie de grupo, y que el que hoy clasifica y el archivo dejó fuera esté en su
      // no_clasificados con menos carreras de las que pide la ventana.
      // El clasificado de un día congelado o sigue clasificando con el mismo grupo, o perdió una vela
      // y hoy queda en no_clasificados con menos de las N carreras, o salió del catálogo (retirado). Nunca
      // cambia de grupo. Un activo vivo que desaparece no tiene excusa: la prueba falla.
      for (const x of guardado.clasificados) {
        if (reg.has(x.id)) assert.equal(x.grupo, reg.get(x.id), `${f} ${x.id}`);
        else if (retirados.has(x.id)) continue; // retirado del catálogo: el recálculo ya no lo mira y su ausencia es la correcta
        else assert.ok(hoyFuera.has(x.id) && hoyFuera.get(x.id) < n, `${f} ${x.id}: hoy no clasifica y no quedó fuera por velas incompletas`);
      }
      const fuera = new Map(guardado.no_clasificados.map((x) => [x.id, x.carreras]));
      for (const id of reg.keys()) {
        if (escrito.has(id)) continue;
        assert.ok(fuera.has(id) && fuera.get(id) < n, `${f} ${id}: clasifica hoy y el archivo no lo dejó fuera con menos de ${n} carreras`);
      }
    }
  }
});
test('60d y 30d: nombres, primera carrera y serie topada a 90 puntos', async () => {
  const c = await import('../app/modulos/campana-carrera.mjs');
  const { construirSerie, MAX_PUNTOS } = await import('../app/modulos/campana-serie.mjs');
  assert.equal(new Date(c.primeraCarrera(60)).toISOString().slice(0, 10), '2026-09-29');
  assert.equal(new Date(c.primeraCarrera(30)).toISOString().slice(0, 10), '2026-08-30');
  assert.equal(c.nombreCarrera(Date.UTC(2026, 10, 24), 60), '260926-261124_carrera-60d');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'camp-'));
  for (let i = 0; i < 95; i++) { const f = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10); const e = f.slice(2).replace(/-/g, ''); fs.writeFileSync(path.join(d, `${e}-${e}_carrera-30d`), JSON.stringify(dia(f, [a('stock:A', 1, 1, 1)]))); }
  assert.equal(construirSerie(d, 30).fechas.length, MAX_PUNTOS);
  assert.throws(() => construirSerie(d, 60), /Sin archivos de carrera 60d/);
});
test('Campañas: título enlazado a la ficha y columna Tipo sin Detalles', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(h, /camp-det/);
  assert.match(h, /\^fondo ETF\/i\.test\(t\)\?'Fondo ETF'/);
  assert.match(h, /startsWith\('cripto:'\)\?'Cripto'/);
  assert.doesNotMatch(h, /camp-enlace/);
});

test('Campañas: el campo de béisbol va bajo espaguetis y curvas, con selección compartida', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(h, /function graficaCampo\(caja,u,seleccion,alElegir,limpio=false,g2=null,todos=null\)/);
  assert.match(h, /raiz\.append\(cCuad,cHor,cHorPC,\.\.\.\(puente&&puente\.cVar\?\[puente\.cVar\]:\[\]\),\.\.\.\(puente&&puente\.listaEn\?\[\]:\[lista\]\)\)/);
  assert.match(h, /graficaCampo\(cCuad,u,sel,elegir,Boolean\(puente\),g2,datoTodos\(\)\)/);
  assert.doesNotMatch(h, /graficaCuadrantes/);
});

test('Campañas: campo con radio logarítmico solo en r desde 0,1, un color por grupo y lista única coloreada', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(h, /R0=0\.1,rho=r=>Math\.log2\(r\/R0\)/);
  assert.match(h, /camp-g-'\+a\.grupo/);
  assert.match(h, /camp-n-'\+a\.grupo/);
  assert.match(h, /\['cod','Código'\],\['nom','Nombre'\],\.\.\.\(puente\?\[\['av','Av\.'\]\]:\[\['tipo','Tipo'\]\]\),\['cap',puente\?NOMBRE_VALOR\[valorLista\(\)\]:'Campaña'\]/);
  assert.doesNotMatch(h, /textContent=`Campaña \$\{fmtCoef\(campana\(a\)\)\}`/);
  assert.doesNotMatch(h, /camp-grupo|createElement\('details'\)/);
  assert.match(h, /tx\('Premium',pol\(RMAX\*\.9,0\)/);
  assert.doesNotMatch(h, /y2:pol\(RMAX,0\)\[1\],class:'camp-uno'/); // sin guía central punteada en el campo
  assert.ok(!h.includes('Home es solo la salida de la pelota'));
});

test('el Relieve del día dibuja la curva 3D de los activos de la lista; la Superficie 3D con sus selectores de grupo y ventana se retiró (29-nov-2026)', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(h, /montarSuperficie\(zona, lecturas, parsearVista/);
  assert.ok(!h.includes('elegirVentana'));
  assert.ok(!h.includes("'Superficie 3D'"));
});

test('Campañas: el activo elegido se identifica junto a los cuadrantes y se dice jornadas, no carreras', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(h, /camp-cuad-nombre/);
  assert.ok(!h.includes("'Cuatro cuadrantes'"));
  assert.ok(!/carreras con la ventana|Carreras en horizontal|en cada carrera/.test(h));
  assert.ok(!h.includes('jornadas · escala logarítmica'));
});

test('las vistas separadas de Campaña de 30, 60 y 90 días no existen', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!/vistaCampana\(Number/.test(h));
  assert.ok(!h.includes("RAIZ + 'campana'"));
});
