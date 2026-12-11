# Datos: la carpeta `registros/`

Todo lo que publica el Observatorio vive aquí, como archivos JSON sin extensión. Las fechas internas son milisegundos UTC. Piso fijo: 1-ago-2026. Los registros históricos no se reescriben: los derivados se generan aparte y nunca pisan un día guardado.

| Carpeta | Archivo | Contenido | Escribe | Lee |
|---|---|---|---|---|
| `velas-24h/<mercado>/<CÓD>/` | `<AAMM>_<CÓD>` | Velas diarias cerradas de Binance, un mes por archivo: el arreglo de 12 campos de Binance (apertura en ms, abrir, máx, mín, cerrar, volumen, cierre en ms, ...). | ingesta diaria | visor, pre-cálculos, persistencia, Campaña |
| `catalogo/` | `stock`, `cripto` | `{mercado, generado, activos:[{codigo, nombre, tipo, cap, cap_sub, edgar, web, ficha, lectura, traduccion, meses}], retirados}`. La lista oficial de quién participa. | pasada de sincronización, con la capa curada | visor y todos los cálculos |
| `pre-calculado/<mercado>/iceberg-90d/` | `<inicio>-<fin>_iceberg` | Iceberg de la ventana de 90 días: `[día, alza, baja]`, con la vela plana contada como alza. | pasada | visor |
| `pre-calculado/<mercado>/lectura-dia-90d/` | `<AAMMDD>_lectura-dia` | Lectura del día por activo: dirección, acumulado, variación, razón G/P, límites. | pasada | visor |
| `ranking-24h/<mercado>/` | `<AAMMDD>_ranking-24h` | La jornada: `[código, variación %]`, de la mayor caída a la mayor subida. | pasada | visor |
| `inventario/` | `stock`, `cripto` | Días registrados por activo desde el piso. Formato en su README. | pasada | admisión por días |
| `nucleo/<mercado>/` | `<AAMMDD>_nucleo`, `actual_nucleo` | Núcleo del cierre: `cierre`, `regla`, `nucleo` (códigos) y `activos` (código, apariciones, evaluables, sin_bajas, indefinidas). | `.github/nucleo-diario.mjs` | visor, lectura viva, balance, historial, canónico |
| `constancia/<mercado>/` | `<AAMMDD>_constancia`, `actual_constancia` | Misma forma que el núcleo, con el criterio de cercanía de la constancia a 1 y el `desvio` de cada activo. | `.github/constancia-diaria.mjs` | visor (Constancia · Medianos) |
| `listas/<clave>/<mercado>/` | `<AAMMDD>`, `actual` | Las otras cuatro listas, con la forma del núcleo. Claves: `campana-medianos`, `potencia-lideres`, `potencia-medianos`, `constancia-lideres`. | `.github/listas-diaria.mjs` | visor |
| `todos/<grupo>/` | `todas.json` | Serie diaria del «Todos» de cada grupo (`empresas`, `fondos`, `cripto`): `cierre`, `dias`, `miembros`, `fechas`, `valores`, `conteo`. | `.github/todos-diaria.mjs` | visor |
| `categorias/` | `<inicio>-<fin>_carrera-30d` | Un día de la Campaña de 30 días: `carrera` (encabezado con las reglas), `clasificados` (puesto, promedio, potencia, constancia, grupo) y `no_clasificados`. Un archivo por día cerrado; no se reescribe. | `.github/campana-diaria.mjs` | visor |
| `categorias/` | `serie_carrera-30d` | La serie compacta: fechas y, por activo, `[puesto, potencia, constancia]` por día, `null` si no clasificó. Sin el campo `grupo`. | `.github/campana-diaria.mjs` | visor |
| `categorias/` | `balance_carrera-30d` | Conteo por día del núcleo seguido 30 días atrás: cuántos suben, bajan e igualan. | `.github/campana-diaria.mjs` | sin lector en el visor |
| `historial-monitor/<mercado>/` | `<AAMM>`, `indice` | Historial diario del Monitor, desde la jornada 2026-09-30: la lista del cierre anterior y el rendimiento de la vela del día. | `.github/historial-monitor.mjs` | visor (selector «Día») |
| `historial-monitor/<clave>/<mercado>/` | igual | Lo mismo para las otras cinco listas, desde el 30-nov-2026. | `.github/historial-monitor.mjs` | visor |
| `intradia/<mercado>/` | `<AAAA-MM-DD>.json`, `indice.json` | Fotos de la barra móvil de 24 h: `{version, dia, lecturas:[{generada, texto}]}`; el índice lleva `dias` y `ultima`. | lectura de cada 15 minutos | visor (relieve del día) |
| `intradia/<mercado>/canonico/` | `<AAAA-MM-DD>.json` | Día cerrado reconstruido: 97 puntos de 15 minutos con `ritmo_min: 15`, `{version, canonico, dia, mercado, lecturas:[{generada, texto}]}`. | `.github/canonico-diario.mjs` | visor |
| `alternative-fear-greed/` | `<AAMM>` | Miedo y codicia de cripto: `[día, valor 0-100]`. | pasada | visor |
| `feargreedchart-bolsa/` | `<AAMM>` | Miedo y codicia de bolsa, mismo formato. | pasada | visor |
| `vix/` | `<AAMM>` | Cierre diario del VIX, mismo formato. | pasada | visor |
| `posiciones/` | `binance-spot` | Posiciones del dueño en Binance Spot: `codigo`, `simbolo`, `cantidad`, `precio_compra`, `comprada`. Lo usa el registro de Exec. | a mano, al asentar cada operación | Exec |

## Detalles que importan

- **Mercado**: `stock` o `cripto`. Los códigos de cripto pueden venir en caracteres chinos; en rutas y archivos van codificados en URL y el visor muestra su lectura latina.
- **El día en curso no entra**: los registros diarios guardan solo días UTC cerrados. La lectura de cada 15 minutos es la única que mira el día vivo.
- **Un archivo por día, sin sobrescribir**: núcleo, constancia, listas, Campaña e historial se escriben una vez. Repetir la corrida no cambia lo guardado.
- **Derivados fuera de `registros/`**, generados en Pages y nunca versionados como historia: `iceberg-colores.json`, `cimiento/historial/index.html`, `exec/index.html`, `exec/exec.md` y `cimiento/historial/historial.md`.
- **Lo que no se publica**: claves, `node_modules/` y los registros locales del Executor. Nunca entran al repositorio.
