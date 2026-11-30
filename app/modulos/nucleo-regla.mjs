// Regla del VIP núcleo por cierre (sin dependencias: la leen nucleo.mjs y el Monitor). Ver nucleo.mjs.
export const PORCENTAJE = 75;
// Reglas por cierre (ISO). La primera cuyo `desdeCierre` <= cierre es la que rige; la última es la de siempre (27-nov).
const crear = (desdeCierre, DESDE, HASTA) => { const TOTAL = HASTA - DESDE + 1; return { desdeCierre, DESDE, HASTA, TOTAL, MINIMO: Math.ceil((PORCENTAJE * TOTAL) / 100) }; };
export const REGLAS = [crear('2026-11-29', 15, 60), crear('0000-00-00', 7, 60)]; // 15-60: 46 campañas, mínimo 35; 7-60: 54, mínimo 41
export const reglaDe = (cierre) => { const iso = typeof cierre === 'number' ? new Date(cierre).toISOString().slice(0, 10) : cierre; return REGLAS.find((r) => iso >= r.desdeCierre); };
