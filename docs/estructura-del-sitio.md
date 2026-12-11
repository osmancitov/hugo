# Estructura del sitio

Regla de orden del Observatorio (3-dic-2026), al servicio de la [misión](mision.md). La prueba `pruebas/estructura-sitio.mjs` la vigila en cada publicación: si falla, el sitio no se publica.

## Cada sección en un solo lugar

- Las secciones del sitio son **Mercado** y **Exec**, y el menú principal lleva solo esas dos.
- Lo que pertenece a una sección vive dentro de ella, no repetido en el menú. Mareas es del Mercado, en `/mercado/mareas/`, y el Monitor SOX cuelga de Mercado, en `/mercado/fondos/monitor-sox/`.
- Un grupo de Mercado (SOX, QQQ, Fondos, Temáticos) no aparece como entrada del menú principal ni como directorio suelto en la raíz.
- Cada página de conjunto sigue el mismo molde: mismo balance del mes, misma tabla en vivo y mismo relieve.
- La URL y la estructura de carpetas coinciden: una página se mueve moviendo su directorio, no solo los enlaces.
- La raíz solo admite las secciones y los recursos compartidos: `app/`, `identidad/`, `img/`, `registros/`, `docs/`, `pruebas/`, `bot-vigia/`, `bot-executor/`, `mercado/`, `exec/`, `cimiento/`. Un directorio nuevo en la raíz hace fallar la comprobación.

## Gráficas: al ancho de la pantalla

- Toda gráfica se aplasta al ancho de la pantalla (`width: 100%`, sin `min-width`): en el teléfono el desplazamiento horizontal es un fastidio. Ninguna desborda a 390 px y todas siguen legibles; en computadora se ven al ancho de su caja.
- Contenedores cubiertos: `.lienzo` (páginas estáticas), `.camp-svg` (Campaña) y `.lienzo-caja` (lienzos del visor). Los mapas de bits van al ancho por su naturaleza.

## La comprobación automática

Corre con `node --test pruebas/estructura-sitio.mjs` en `pages.yml`, después de generar los derivados y antes de empaquetar. Detecta una entrada duplicada o fuera de lugar en el menú, un directorio de página fuera de su sección, una página sin su carpeta real, una gráfica que desborda a 390 px y el Monitor o Mareas fuera de su sitio.
