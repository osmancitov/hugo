import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('identidad aprobada usa avatar y portada externos sin androide incrustado',()=>{
 assert.match(html,/<img class="avatar" src="identidad\/avatar.png"/);
 assert.match(html,/id="portada-observatorio"/);
 assert.match(html,/hidden=Boolean\(m\|\|mi\|\|r\|\|mu\|\|esBusqueda\)/); // cualquier vista elegida oculta la portada (2-dic-2026)
 for(const p of ['avatar.png','icono.png','portada.jpg','tarjeta.jpg'])assert.ok(fs.statSync(new URL('../identidad/'+p,import.meta.url)).size>0);
});
test('la tarjeta general es la aprobada (la tarjeta propia de la Superficie se retiró con ella, 29-nov-2026)',()=>{
 assert.match(html,/og:image" content="https:\/\/osmancitov.github.io\/hugo\/identidad\/tarjeta.jpg/);
});
