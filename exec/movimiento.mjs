// Asienta un movimiento pequeño: parcial, ciclo abortado o salida manual.
// Uso: node exec/movimiento.mjs --tipo parcial --saldo-final 191.40 --fecha 2026-12-12 \
//        --hora 14:20 --nota "vendí la mitad del verde" [--activo SOXL --mercado stock] [--solo-mostrar]
// El único dato que no se puede deducir es el saldo de la wallet después del movimiento:
// el cambio y el porcentaje salen de ese saldo y del último asentado.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const a = {}; const v = process.argv.slice(2);
for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) a[v[i].slice(2)] = v[i + 1]?.startsWith('--') || v[i + 1] === undefined ? true : v[++i];
for (const k of ['saldo-final', 'fecha', 'nota']) if (!a[k]) throw Error('Falta --' + k);
const TIPOS = ['parcial', 'abortado', 'manual'];
const tipo = a.tipo || 'manual';
if (!TIPOS.includes(tipo)) throw Error(`--tipo debe ser uno de: ${TIPOS.join(', ')}`);
const c2 = n => Math.round(n * 100) / 100;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const etiqueta = iso => { const [, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]}` };
const ruta = new URL('./movimientos.json', import.meta.url);
const data = JSON.parse(fs.readFileSync(ruta, 'utf8'));
const saldoPrevio = data.records[0].balance;
if (saldoPrevio === null || saldoPrevio === undefined) throw Error('El último asiento no tiene saldo: no se puede encadenar el movimiento');
const saldoFinal = Number(String(a['saldo-final']).replace(',', '.'));
if (!Number.isFinite(saldoFinal) || saldoFinal <= 0) throw Error('--saldo-final debe ser un número positivo');
const reg = { date: a.fecha, label: etiqueta(a.fecha), asset: a.activo || 'Cuenta', tipo };
if (a.activo && a.mercado) { reg.codigo = a.activo; reg.mercado = a.mercado; }
Object.assign(reg, { change: c2(saldoFinal - saldoPrevio), balance: c2(saldoFinal), percent: c2((saldoFinal / saldoPrevio - 1) * 100), hora: a.hora, nota: a.nota, balance_confirmed: true });
console.log(JSON.stringify(reg, null, 2));
if (a['solo-mostrar']) process.exit(0);
data.records.unshift(reg);
data.reconciliation.current_balance = reg.balance; data.reconciliation.date = a.fecha;
fs.writeFileSync(ruta, JSON.stringify(data, null, 2) + '\n');
execFileSync('node', [new URL('./generar.mjs', import.meta.url).pathname], { stdio: 'inherit' });
