// Los dos números del registro del SOX (19-dic-2026: era el script suelto de la página; se movió a su archivo
// para que la página elija el token sin cargar los dos).
// Los dos números del registro, de la misma cuenta que el Vigía, el Executor y el monitor (15-dic-2026):
// la tabla de cruces deja el recorrido (el punto 0 es el cero del 1-ago y cada punto siguiente es un cruce,
// así que el cruce k abre el ciclo k) y los cruces que llegan después de la tabla suman uno cada uno.
const fecha = (ms) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms));
const pone = (id, valor) => { const e = document.getElementById(id); if (e) e.textContent = valor; };
try {
  const tabla = await fetch('../mercado/fondos/monitor-sox/tabla-cruces.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null));
  const base = (tabla && tabla.recorrido) || [];
  if (base.length < 2) throw new Error('sin recorrido');
  const abren = base.slice(1).map((p) => p[0]); // el punto 0 es el cero; el 1 abre el ciclo 1
  const abre = base.map((p) => p[0]);           // abre[k-1] es el cruce que abrió el ciclo k
  let ciclo = Number.isSafeInteger(tabla?.ciclo) ? tabla.ciclo : base.length;
  // El registro único de cruces manda también aquí (16-dic-2026): su número es el del ciclo en curso, y sus
  // cruces posteriores a la tabla son los que abrieron los ciclos que la tabla todavía no horneó.
  try {
    const registro = await fetch('../mercado/fondos/monitor-sox/cruces.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null));
    if (registro && Number.isFinite(+registro.ciclo)) {
      ciclo = +registro.ciclo;
      const ultimo = base[base.length - 1][0];
      const despues = (registro.cruces || []).map((c) => +c.vela).filter((t) => Number.isFinite(t) && t > ultimo).sort((a, b) => a - b);
      abren.push(...despues);
      abre.push(...despues);
    }
  } catch (e) { /* sin registro queda el número de la tabla */ }
  pone('primero', '1');
  pone('primero-fecha', 'abrió el ' + fecha(abren[0]));
  pone('actual', ciclo.toLocaleString('es-VE'));
  pone('actual-fecha', abre[ciclo - 1] ? 'abrió el ' + fecha(abre[ciclo - 1]) : '');
} catch (e) {
  pone('primero', 'sin dato'); pone('actual', 'sin dato'); pone('primero-fecha', 'no se pudo leer la tabla de cruces'); pone('actual-fecha', '');
}
