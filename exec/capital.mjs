// Solo para la curva: registro y fecha reales quedan intactos.
const DIA = 86_400_000;
const diaUTC = fecha => Date.parse(fecha) / DIA;

export function trazoCapital(serie, corte, minimoUSD = 2) {
  const puntos = [];
  let anterior;
  serie.forEach((p, i) => {
    const dia = diaUTC(p.t);
    if (!Number.isFinite(p.v) || !Number.isInteger(dia)) return;
    const variacion = anterior === undefined ? 0 : Math.abs(p.v - anterior);
    puntos.push({i, dia, variacion, vivo: p.vivo});
    anterior = p.v;
  });
  if (!puntos.length) return [];

  // Inicio, empalme, último cierre y saldo vivo se quedan en su fecha. Si el cierre y el
  // saldo vivo caen en un mismo día, el saldo vivo ocupa ese punto como el dato más reciente.
  const cierre = puntos.findLast(p => !p.vivo);
  const anclas = new Map();
  for (const p of [puntos[0], puntos.find(p => p.dia === diaUTC(corte)), cierre, puntos.at(-1)]) {
    if (p) anclas.set(p.dia, p);
  }
  const orden = [...anclas.values()].sort((a, b) => a.i - b.i);
  const trazo = [[orden[0].i, orden[0].dia * DIA]];
  for (let j = 1; j < orden.length; j++) {
    const [ini, fin] = [orden[j-1], orden[j]];
    const visibles = [];
    for (const p of puntos) {
      if (p.i <= ini.i || p.i >= fin.i || p.variacion + 1e-9 < minimoUSD) continue;
      visibles.push(p);
      // Cada punto debe caber entre el ancla anterior y su fecha real, nunca después.
      // En un tramo lleno, se agrupa el menor con el próximo saldo que queda visible.
      const cupo = Math.min(p.dia, fin.dia - 1) - ini.dia;
      if (visibles.length > cupo) {
        let menor = 0;
        for (let k = 1; k < visibles.length; k++) {
          if (visibles[k].variacion < visibles[menor].variacion) menor = k;
        }
        visibles.splice(menor, 1);
      }
    }
    const tramo = [];
    let libre = fin.dia - 1;
    for (let k = visibles.length - 1; k >= 0; k--) {
      const p = visibles[k];
      libre = Math.min(p.dia, libre);
      tramo.push([p.i, libre * DIA]);
      libre--;
    }
    trazo.push(...tramo.reverse(), [fin.i, fin.dia * DIA]);
  }
  return trazo;
}

// La curva reconstruida es una instantánea. Los cierres posteriores siguen viniendo del
// registro real. Si se corrige la base histórica, deja de usarse la instantánea hasta revisarla.
export function serieConReconstruccion(real, registros, hastaVisual = null) {
  const tramo = hastaVisual ? registros.filter(p => p.fecha <= hastaVisual) : registros;
  const primero = tramo[0];
  const ultimo = tramo.at(-1);
  const fechaAsiento = hastaVisual ? ultimo?.referencia_asiento_real ?? ultimo?.fecha : ultimo?.fecha;
  const i = real.findIndex(p => !p.vivo && p.t === fechaAsiento && p.v === Number(ultimo?.saldo));
  if (!primero || !ultimo || i < 0 || real[0]?.t !== primero.fecha || real[0]?.v !== Number(primero.saldo)) {
    return {serie: real, reconstruida: false};
  }
  const reconstruida = tramo.map(r => ({
    t: r.fecha,
    v: Number(r.saldo),
    p: r.cambio == null ? null : Number(r.cambio),
    s: r.activo === 'SOXL' || r.activo === 'SOXS' ? 1 : 0,
  }));
  return {serie: [...reconstruida, ...real.slice(i+1)], reconstruida: true};
}
