// Regresión (1-dic-2026): la acción BB (BlackBerry, BBBUSDT) y la cripto BB (BounceBit, BBUSDT) compartían código; el monitor las guardaba por código
// y la cripto pisaba a la acción, con un +200.000 % en «Todos». Ahora cada activo se guarda por mercado:código y las lecturas se emparejan por mercado.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const mod = fs.readFileSync(new URL('../app/monitor.mjs', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.ok(mod.includes("estado.set('stock:' + codigo"), 'las acciones se guardan por stock:código');
assert.ok(mod.includes("estado.set('cripto:' + codigo"), 'las cripto se guardan por cripto:código');
assert.ok(!/endsWith\('BUSDT'\)/.test(mod), 'las lecturas no se emparejan por sufijo del símbolo');
assert.ok(!/(buferes|refsRest|selloRefs)\.(get|set)\(a\.codigo/.test(mod), 'buferes y referencias van por id');
assert.ok(html.includes('return {id,mercado:p.mercado,grupo'), 'cada Todos del maestro dice su mercado');
const cat = (m) => JSON.parse(fs.readFileSync(new URL('../registros/catalogo/' + m, import.meta.url), 'utf8')).activos.map((a) => a.codigo);
const comunes = cat('stock').filter((c) => cat('cripto').includes(c));
assert.ok(comunes.includes('BB'), 'BB sigue repetido entre mercados: el id por mercado es necesario');
console.log('ok monitor-codigos-repetidos (códigos repetidos: ' + comunes.join(', ') + ')');
