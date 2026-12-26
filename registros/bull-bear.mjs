// El Bull and bear del token (25-dic-2026). Las entradas viven en mercado/mareas/registro.json, que se escribe a
// mano o con el trabajo programado; hasta hoy solo estaban en la página de Mareas, debajo de la marea del SOX.
// Ahora cada token las enseña en su propio registro, y el barco inverso (SOXS) las lee al revés: la franja que en
// el SOXL fue alcista es bajista para él, porque su subida es la bajada del índice.
// Un token cuya familia no tiene relato escrito no enseña la sección: no se inventa un relato.
import { TOKENS } from '../mercado/fondos/monitor-sox/tokens.mjs';

// La franja vista por el barco inverso.
const alReves = (franja) => (/alcista/i.test(franja) ? franja.replace(/alcista/i, 'bajista') : franja.replace(/bajista/i, 'alcista'));

export async function pintaBullBear(clave) {
  const T = TOKENS[clave];
  const seccion = document.getElementById('bull-bear');
  if (!seccion) return;
  const lista = document.getElementById('bull-bear-lista');
  const intro = document.getElementById('bull-bear-intro');
  // Las entradas vienen horneadas por token (bull-bear-<CLAVE>.json): son las que el bloque muestra, y así la página
  // no baja el archivo narrativo entero. Sin horneado no hay sección: no hay respaldo que lea mercado/mareas/registro.json
  // (26-dic-2026: ese respaldo se prometió aquí pero nunca se escribió, y por eso el EDEN no enseña la suya).
  let datos = null;
  try {
    const r = await fetch('../mercado/fondos/monitor-sox/bull-bear-' + clave + '.json', { cache: 'no-cache' });
    if (r.ok) { const j = await r.json(); if (Array.isArray(j.entradas) && j.entradas.length) datos = j.entradas; }
  } catch { /* sin horneado */ }

  if (!Array.isArray(datos) || !datos.length) { seccion.hidden = true; return; }
  seccion.hidden = false;
  lista.textContent = '';
  intro.hidden = !T.inversa;
  intro.textContent = T.inversa
    ? 'Leído al revés: estas son las entradas del SOXL, el barco alcista del SOX. Para el ' + T.nombre + ' cada franja va cambiada —su subida es la bajada del índice— y el relato sigue siendo el del SOXL.'
    : '';

  let resto = null;
  for (const [i, e] of datos.entries()) {
    const det = document.createElement('details');
    det.className = 'entrada';
    const res = document.createElement('summary');
    const fecha = document.createElement('p');
    fecha.className = 'fecha';
    fecha.textContent = e.fecha + ' · ' + e.tramo;
    const h3 = document.createElement('h3');
    h3.textContent = T.inversa ? alReves(e.franja) + ' (el SOXL, ' + e.franja.toLowerCase() + ')' : e.franja;
    const desenlace = document.createElement('p');
    desenlace.textContent = e.desenlace;
    res.append(fecha, h3, desenlace);
    det.append(res);
    if (e.titulo) { const p = document.createElement('p'); const em = document.createElement('em'); em.textContent = e.titulo; p.append(em); det.append(p); }
    for (const [rotulo, valor] of [['Lo que se vio', e.visto], ['Lo que decía el modelo', e.modelo], ['Lo que pasó', e.paso]]) {
      if (!valor) continue;
      const p = document.createElement('p');
      const b = document.createElement('strong');
      b.textContent = rotulo + '. ';
      p.append(b, valor);
      det.append(p);
    }
    if (i < 3) lista.append(det);
    else {
      if (!resto) { resto = document.createElement('details'); resto.className = 'anteriores'; const s = document.createElement('summary'); s.textContent = 'Ver más'; resto.append(s); lista.append(resto); }
      resto.append(det);
    }
  }
}
