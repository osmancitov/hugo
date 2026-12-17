const cents = n => Math.round(n * 100);

// Agrupa solo para la lista. Conserva las operaciones y sus datos individuales sin cambios.
export function agruparHistorial(registros, umbral = 2) {
  const filas = [];
  let pendientes = [], saldo;
  for (const r of registros.slice().reverse()) {
    if (r.asset === 'Inicio' || !Number.isFinite(saldo) || !Number.isFinite(r.balance) || !Number.isFinite(r.change)) {
      filas.push(...pendientes.map(x => ({ registros: [x] })), {registros: [r]});
      pendientes = [];
      saldo = r.balance;
      continue;
    }
    if (Math.abs(cents(r.change)) < cents(umbral)) {
      pendientes.push(r);
      continue;
    }
    // Si el neto que quedaría con la siguiente grande cae por debajo del umbral por
    // compensación, prueba la grande anterior, sin saltar ninguna operación intermedia.
    const anterior = filas.at(-1);
    const intermedio = pendientes.at(-1)?.balance;
    if (pendientes.length && Math.abs(cents(r.balance)-cents(saldo)) < cents(umbral)
      && Number.isFinite(anterior?.inicial) && Math.abs(cents(intermedio)-cents(anterior.inicial)) >= cents(umbral)) {
      anterior.registros.push(...pendientes);
      anterior.final = intermedio;
      saldo = intermedio;
      pendientes = [];
    }
    filas.push({registros:[...pendientes,r], inicial:saldo, final:r.balance});
    pendientes = [];
    saldo = r.balance;
  }
  if (pendientes.length) {
    const anterior = filas.at(-1);
    if (anterior && Number.isFinite(anterior.inicial)) {
      anterior.registros.push(...pendientes);
      anterior.final = pendientes.at(-1).balance;
    } else {
      filas.push({registros:pendientes, inicial:saldo, final:pendientes.at(-1).balance});
    }
  }
  return filas.reverse().map(f => {
    if (f.registros.length <= 1 || !Number.isFinite(f.inicial) || !Number.isFinite(f.final)) return f;
    const delta = cents(f.final) - cents(f.inicial);
    return {...f, cambio:delta/100, porcentaje:f.inicial ? Math.round(delta/cents(f.inicial)*10000)/100 : null};
  });
}
