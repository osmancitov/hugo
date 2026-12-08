---
id: estructura-del-sitio
---
# Estructura del sitio

Regla de orden del Observatorio (3 de diciembre de 2026), al servicio de la misión (docs/mision.md). La prueba `pruebas/estructura-sitio.mjs` la vigila en cada despliegue: si falla, el sitio no se publica.

## Cada sección en un solo lugar

- Las secciones del sitio son Mercado y Exec. El menú principal lleva solo esas dos. El proyecto Cimiento (cerrado el 7-dic-2026) queda publicado en `/cimiento/` como páginas estáticas, sin entrada en el menú.
- Lo que pertenece a una sección vive dentro de ella, no repetido en el menú principal. Mareas es del Mercado: `/mercado/mareas/`, enlazada desde la vista Mercado. El Monitor SOX cuelga del menú Mercado: `/mercado/fondos/monitor-sox/`, alcanzado desde Mercado → Monitor SOX.
- Un conjunto o grupo de Mercado (SOX, QQQ, Fondos, Temáticos…) no aparece como entrada del menú principal ni como directorio suelto en la raíz.
- Fear sigue el molde uniforme de las páginas de conjunto, sin excepciones propias: mismo Balance del mes, misma tabla en vivo y mismo relieve que el resto del sitio (decisión del usuario, 3-dic-2026).
- La URL y la estructura de carpetas del repo coinciden: una página se mueve moviendo su directorio real, no solo los enlaces. Las páginas reales bajo `mercado/` se versionan (`.gitignore` las exceptúa de las rutas generadas).
- La raíz solo admite las secciones y los recursos compartidos (`app/`, `identidad/`, `img/`, `registros/`, `docs/`, `pruebas/`, `bot-vigia/`). Una página nueva entra en su sección; un directorio nuevo en la raíz hace fallar la comprobación. `bot-vigia/` (6-dic-2026) no es página: guarda al bot Vigía, su documentación y sus archivos.

## Gráficas: sin desplazamiento, al ancho de la pantalla

- Toda gráfica del sitio se aplasta al ancho de la pantalla (`width: 100%`, sin `min-width`): en el teléfono el desplazamiento horizontal es un fastidio. Ninguna gráfica desborda la página a 390 px y debe seguir siendo legible; en computadora se ve al ancho de su caja.
- Contenedores cubiertos: `.lienzo` (páginas estáticas), `.camp-svg` (Campaña) y `.lienzo-caja` (lienzos de la SPA). Los canvas de mapa de bits (barras, superficie 3D) ya van al ancho por su naturaleza.
- (Criterio anterior, del mismo día por la mañana: ancho propio con desplazamiento horizontal. Lo reemplazó el dueño.)

## La comprobación automática

- Corre con `node --test pruebas/estructura-sitio.mjs` tras la generación, en el flujo de publicación (`.github/workflows/pages.yml`).
- Detecta hoy: una entrada duplicada o fuera de lugar en el menú principal (solo Mercado y Exec), un directorio de página fuera de su sección, una página sin su carpeta real coincidiendo con la URL, una gráfica que desborda a 390 px (ancho mínimo en vez de ancho completo) y el Monitor o Mareas fuera de su sitio.
