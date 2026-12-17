// Una zona solo cambia cuando se alcanza el lado contrario. Conserva la primera vela del tramo.
export function alternarCruces(cruces, zonaAnterior = null) {
  const orden = (cruces || []).filter(c => c && Number.isFinite(c.vela) && (c.a === 'verde' || c.a === 'roja'))
    .slice().sort((a, b) => a.vela - b.vela);
  const salida = [];
  for (const c of orden) {
    if (c.a === zonaAnterior || c.vela === salida.at(-1)?.vela) continue;
    salida.push(c);
    zonaAnterior = c.a;
  }
  return salida;
}
