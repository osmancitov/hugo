import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('diaria solicita Pages después de guardar datos, con un solo paso de ingesta y sin if: always',()=>{
 const s=fs.readFileSync(new URL('../.github/workflows/actualizacion-diaria.yml',import.meta.url),'utf8');
 assert.match(s,/actions: write/);
 assert.ok(s.indexOf('Publicar el visor con los registros actualizados')>s.indexOf('run: node .github/actualizacion-diaria.mjs'));
 const j=fs.readFileSync(new URL('../.github/publicar-visor.mjs',import.meta.url),'utf8');
 assert.match(s,/node \.github\/publicar-visor\.mjs/);
 assert.match(j,/pages.yml/);assert.match(j,/dispatches/);
 assert.match(j,/r.status !== 204/);
 // El reloj de Google es el disparo principal y hay un cron de respaldo a las 00:42 UTC; lo que no
 // puede volver es un `if: always` ni una segunda ingesta del mismo paso.
 assert.doesNotMatch(s,/if: always/);
 assert.match(s,/schedule:\s*\n\s*- cron: '42 0 \* \* \*'/);
 assert.equal((s.match(/node \.github\/actualizacion-diaria\.mjs/g)||[]).length,1);
});
