// Todo activo de bolsa del catálogo tiene que traer su tipo (26-dic-2026, pedido del dueño).
//
// Ocho empresas reales (BYD, COST, GIGADEV, KUAISHOU, MEITUAN, POPMART, XIAOMI y ZHONGJI) llegaron al
// registro sin fila en la tabla de nombre y tipo (ACTIVOS_INFO) y el visor las mandaba a Fondos: el catálogo
// las publicaba sin `tipo` y la página las contaba como fondos, sin que nada avisara. El catálogo se regenera
// solo en cada pasada diaria desde el registro, así que la próxima alta sin tipo volvería a colarse igual.
//
// Esta prueba lee el catálogo publicado y falla si alguna entrada de bolsa se queda sin tipo. NVDL es la
// única excepción declarada: es un ETF apalancado y el catálogo lo deja sin tipo a propósito. Corre en la
// puerta del despliegue (pages.yml): con una entrada sin tipo el sitio no publica.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const CATALOGO = new URL('../registros/catalogo/stock', import.meta.url);

// Códigos admitidos sin tipo, cada uno con su motivo. Aquí solo entra uno que no sea empresa ni fondo del
// catálogo; una empresa o un fondo nuevo se anota en ACTIVOS_INFO (app/modulos/activos-info.mjs), no aquí.
export const SIN_TIPO_ADMITIDOS = new Map([
  ['NVDL', 'ETF apalancado 2× sobre NVDA: el catálogo lo deja sin tipo a propósito'],
]);

// Los códigos del catálogo que salen sin tipo y no están admitidos: lo que la página mandaría a Fondos.
export function sinTipo(catalogo, admitidos = SIN_TIPO_ADMITIDOS) {
  return (catalogo?.activos || [])
    .filter((e) => e && !e.tipo && !admitidos.has(e.codigo))
    .map((e) => e.codigo);
}

const leerCatalogo = () => JSON.parse(fs.readFileSync(CATALOGO, 'utf8'));

test('catálogo de bolsa: ningún activo se queda sin tipo', () => {
  const j = leerCatalogo();
  assert.ok(Array.isArray(j.activos) && j.activos.length > 0, 'el catálogo de bolsa no se pudo leer');
  assert.deepEqual(sinTipo(j), [], 'activos de bolsa sin tipo: el visor los manda a Fondos');
});

test('las excepciones declaradas siguen en el catálogo', () => {
  const codigos = new Set(leerCatalogo().activos.map((e) => e.codigo));
  for (const [codigo, motivo] of SIN_TIPO_ADMITIDOS) {
    assert.ok(codigos.has(codigo), `${codigo} ya no está en el catálogo: quita su excepción (${motivo})`);
  }
});

test('la comprobación caza una entrada sin tipo y respeta la excepción', () => {
  // Catálogo de mentira: una empresa con tipo, una sin tipo, una con tipo vacío y la excepción declarada.
  const mini = { activos: [
    { codigo: 'AAA', nombre: 'Con tipo', tipo: 'empresa', meses: ['2612'] },
    { codigo: 'BBB', nombre: 'Sin tipo', meses: ['2612'] },
    { codigo: 'CCC', nombre: 'Tipo vacío', tipo: '', meses: ['2612'] },
    { codigo: 'NVDL', nombre: 'Excepción declarada', meses: ['2612'] },
  ] };
  assert.deepEqual(sinTipo(mini), ['BBB', 'CCC']);
  assert.deepEqual(sinTipo(mini, new Map([...SIN_TIPO_ADMITIDOS, ['BBB', 'admitido a mano']])), ['CCC']);
});
