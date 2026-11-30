# Datos: carpeta `registros/`

Referencia técnica de consulta. El porqué de cada pieza está en [construccion.md](construccion.md).

## Términos de este documento

- **UTC**: hora universal, sin cambio de horario; cada día de velas va de las 00:00 a las 23:59 UTC.
- **Vela diaria**: los precios de apertura, máximo, mínimo y cierre de un activo en un día, más su volumen.
- **Binance**: plataforma que lista activos y publica sus precios.
- **JSON**: formato de texto para guardar datos: pares nombre y valor, y listas ordenadas de valores.
- **Commit**: un cambio guardado en el historial de un repositorio, con autor, fecha y mensaje.
- **GitHub Pages**: servicio de GitHub que publica los archivos de un repositorio como página web.
- **Repositorio**: carpeta de archivos con su historial de cambios, alojada en GitHub.
- **AAMM y AAMMDD**: año, mes y día con dos cifras cada uno: `2611` es noviembre de 2026, `261124` el 24 de noviembre de 2026.
- **ms (milisegundo)**: milésima de segundo; las fechas internas cuentan milisegundos desde el 1 de enero de 1970 UTC (época Unix).
- **Piso**: fecha más antigua que se guarda y se calcula: 1 de agosto de 2026.
- **Carrera y puesto**: una carrera es un día de comparación; ese día se ordenan todos los activos por variación y el puesto es la posición (1 es la mejor variación).
- **Campaña, P y C**: P es la potencia (suma de variaciones positivas entre el valor absoluto de la suma de las negativas) y C la constancia (días al alza entre días a la baja); Campaña = raíz((P² + C²) / 2).
- **Iceberg**: para cada día, cuántos activos subieron (cierre igual o mayor que apertura) y cuántos bajaron.
- **Persistencia**: promedio simple de los puestos de un activo en las carreras donde participó.
- **Ranking**: lista de activos con su variación porcentual de un día.
- **Pre-calculado**: resultado calculado de antemano y guardado como archivo para que el visor lo lea sin calcular.
- **Mercado**: `stock` (acciones y fondos tokenizados) o `cripto` (criptomonedas).
- **`cap`**: capitalización: valor total de mercado de un activo.
- **G/P**: razón entre la suma de variaciones positivas y el valor absoluto de la suma de las negativas.


Todo lo que publica el Observatorio vive aquí como archivos JSON sin extensión. Las fechas internas son milisegundos UTC (época Unix). Piso fijo: 1-ago-2026. Los registros históricos no se reescriben (excepción: el regrupado de `grupo` del 25-nov-2026, abajo): los generadores de Pages escriben solo derivados fuera de esta carpeta.

| Carpeta | Archivo | Contenido | Escribe | Lee |
|---|---|---|---|---|
| `velas-24h/<mercado>/<COD>/` | `<AAMM>_<COD>` | Velas diarias cerradas de Binance, un mes por archivo. Cada vela es el arreglo de 12 campos de Binance (apertura en ms, abrir, máx, mín, cerrar, volumen, cierre en ms, ...). | ingesta diaria (`velas`, `registro-motor`) | visor, iceberg, persistencia, campaña |
| `catalogo/` | `stock`, `cripto` | `{mercado, generado, activos:[{codigo, nombre, tipo, cap, cap_sub, edgar, web, ficha, lectura, traduccion, meses}]}`. Lista quién participa en vistas y cálculos. | pasada de sincronización (`catalogo.mjs`), con la capa curada `app/modulos/activos-curados.json` | visor y cálculos |
| `iceberg-<mercado>/` | `<AAMM>` | Serie diaria `[día, activos en alza, activos a la baja]`, del módulo `iceberg.mjs` (no cuenta la vela plana). **Serie congelada; el visor no la lee** (usa `pre-calculado/.../iceberg-90d`). | ninguno hoy | ninguno |
| `alternative-fear-greed/` | `<AAMM>` | Miedo y codicia de cripto: `[día, valor 0-100]`. | pasada (`indicadores.mjs`) | visor |
| `feargreedchart-bolsa/` | `<AAMM>` | Miedo y codicia de bolsa, mismo formato. | pasada | visor |
| `ranking-24h/<mercado>/` | `<AAMMDD>_ranking-24h` | Ranking de la jornada: `[código, variación %]`, de la mayor caída a la mayor subida (orden creciente). | pasada (`pre-calculado.mjs`) | visor |
| `pre-calculado/<mercado>/lectura-dia-90d/` | `<AAMMDD>_lectura-dia` | Lectura del día sobre la ventana de 90 días: por activo, dirección, acumulado, variación, razón G/P, límites. | pasada | visor |
| `pre-calculado/<mercado>/iceberg-90d/` | `<inicio>-<fin>_iceberg` | Iceberg de la ventana de 90 días, `[día, alza, baja]`. | pasada | visor |
| `inventario/` | `stock`, `cripto`, `README.md` | Días registrados acumulados por activo desde el piso. Formato y reglas en su README. | pasada (`inventario-dias.mjs`) | uso de admisión por días |
| `intradia/<mercado>/canonico/` | `<AAAA-MM-DD>.json` | Registro VIP canónico del día cerrado (97 puntos de 15 min con `ritmo_min: 15`; sin ese campo, 25 puntos de 60 min): `{version, canonico: true, dia, mercado, lecturas:[{generada, texto}]}` con 25 puntos (00:00 a 24:00 UTC), reconstruidos al cierre con velas de 1 h de Binance para los VIP del núcleo. Convive con los vivos, que no se tocan. | cierre diario (`canonico-diario.mjs`) | visor (Mercado, día cerrado) |
| `intradia/stock/` | `<AAAA-MM-DD>.json`, `indice.json` | Fotos de la barra móvil de 24 h: `{version, dia, lecturas:[{generada, texto, ...}]}`. `indice.json`: `{version, dias, ultima}`. | lectura horaria | visor (barra móvil) |
| `categorias/` | `<inicio>-<fin>_carrera-30d` | Un día de la Campaña (ventana de 30 días). Contiene `carrera` (encabezado con reglas), `clasificados` (puesto, `promedio`, `potencia`, `constancia`, `grupo`) y `no_clasificados`. Un archivo por día cerrado; no se reescribe si existe. | `.github/campana-diaria.mjs` (`campana-carrera.mjs`) | visor |
| `categorias/` | `serie_carrera-30d` | La serie compacta de la carrera: fechas y, por activo, `[puesto, potencia, constancia]` por día (`null` si no clasificó). No lleva el campo `grupo`. | `campana-serie.mjs` | visor |
| `categorias/` | `balance_carrera-30d` | Conteo por día del conjunto VIP núcleo seguido hacia atrás durante 30 días calendario cerrados: cuántos suben (cierre > apertura), bajan y quedan iguales; un activo sin vela ese día no cuenta. Se recalcula entero en cada cierre (mismo cierre, mismo archivo). Hoy no lo lee ninguna vista del visor: el «Balance del mes» del Monitor calcula su serie desde la carrera de 30 días y el núcleo. | `.github/campana-diaria.mjs` (`campana-balance.mjs`) | (sin lector actual) |

## Detalles que importan
- **Mercado**: `stock` o `cripto`. Los códigos de cripto pueden estar en caracteres chinos (hoy `币安人生` y `牛来`): en rutas y archivos van codificados en URL; el visor muestra su lectura latina (ver `visor.md`).
- **Grupo de campaña**: el campo `grupo` de cada clasificado sale de una sola función, `grupoDe` en `app/modulos/campana-carrera.mjs`. La regla vigente está en `visor.md`. Los 171 archivos diarios anteriores se regruparon el 25-nov-2026 (commit `cc539d9`). El script de ese regrupado no está en el repositorio; el detalle del único caso que difiere está en `construccion.md`, apartado 7.6.
- **Cuántos archivos hay**: `velas-24h` es la carpeta grande (miles de archivos mensuales); `categorias` tiene 93 archivos (91 diarios más la serie y el balance) al 29-nov-2026.
- **Derivados fuera de `registros/`** (generados en Pages, no versionados como historia): `iceberg-colores.json`, `cuenta/index.html`.

### `nucleo/<mercado>/`
`<AAMMDD>_nucleo` y `actual_nucleo` (copia del más reciente): VIP núcleo (46 campañas, de 15 a 60 días), por mercado (`stock`, `cripto`). Campos: `cierre`, `regla`, `nucleo` (códigos) y `activos` (código, apariciones, evaluables, sin_bajas, indefinidas). Lo escribe `.github/nucleo-diario.mjs`; lo lee `app/modulos/nucleo.mjs` (`leerNucleo` lanza si falta o está atrasado).

### `constancia/<mercado>/`
`<AAMMDD>_constancia` y `actual_constancia`: VIP de constancia (pestaña Constancia, 30-nov-2026), por mercado. Misma forma que `nucleo/`, con las mismas 46 campañas de 15 a 60 días y el 75 %, pero cada aparición es una campaña con |constancia - 1| <= 0,15 (`regla.delta`); cada activo lleva su `desvio` medio |C - 1|. Lo escribe `.github/constancia-diaria.mjs` y lo lee el visor en `/constancia/`. Un cierre guardado no se reescribe.

### `proyecciones/stock/<AAAA-MM-DD>`
Proyección experimental de los VIP de la jornada D (`app/modulos/proyeccion-vip.mjs`): por activo, variación de cierre, mínimo y máximo de la vela diaria UTC de D en % contra su apertura, la posición del cierre en el rango (solo en el archivo) y la media simple de referencia. Usa solo velas con inicio anterior a D y la lista del núcleo con cierre D-1. Con sesión: oscilación sobre las últimas 14 sesiones para cierre, máximo y mínimo (periodo 5 sesiones, factor 0,5; `version` 2; la 1, solo en el archivo retrospectivo del 27-nov, usaba 30 sesiones para el máximo); sin sesión: media de los últimos 14 días sin sesión. Guarda la hora de emisión (UTC y UTC-4), `emitida_tras_inicio_de_vela`, el corte de datos, el método y el origen (`diaria` o `retrospectiva`). Nunca se sobrescribe. El Monitor la muestra bajo las barras y en el día cerrado elegido, junto a lo ocurrido.

### `proyecciones/stock-continua/<AAAA-MM-DD>`
Proyecciones experimentales 2 y 3 de la jornada D (`app/modulos/proyeccion-continua.mjs`), en el mismo corte de datos y con la misma medida que la 1 (que no cambia). Mismo ajuste (oscilación de periodo 5 y factor 0,5 sobre 14 valores); cambia la serie. `continua` (proyección 2): por VIP, su serie de los últimos 14 días corridos, con y sin sesión juntos. `promedio` (proyección 3): una proyección con la serie del promedio de todos los VIP de la lista (`todos`) y de Empresas y Fondos por separado, con sus miembros. Cada cifra trae máximo, cierre, mínimo, dirección (`sube`, `baja`, `igual`, por el signo del cierre), franja (máximo menos mínimo) y la media simple de referencia. Guarda hora de emisión (UTC y UTC-4), `emitida_tras_inicio_de_vela`, corte de datos, método y origen. Nunca se sobrescribe; el del 30-nov es el primero y se guardó con origen `retrospectiva`, después de empezar la vela (solo con velas hasta el 29-nov). El Monitor las muestra bajo la proyección 1 y las confronta con lo real (`historial-monitor`) sin recalcularlas.

### `historial-monitor/<mercado>/`
`<AAMM>` (un mes por archivo) e `indice`: historial diario consultable del Monitor, desde la jornada 2026-09-30 (primer cierre con 60 velas desde el piso del 1-ago: el del 29-sep). Cada jornada D guarda la lista VIP núcleo calculada AL CIERRE DE D-1 y el rendimiento de la vela diaria de D (apertura 00:00 UTC, cierre 23:59:59 UTC): nunca se elige la lista con la subida del propio día. Por día: `lista` (`cierre` D-1, `origen` `guardado` si es el archivo `nucleo/<mercado>/<D-1>_nucleo` publicado o `reconstruido` si se recalculó con la regla actual, fijada el 27-nov-2026, y las velas guardadas; `total`), `rendimiento` (siempre de las velas diarias guardadas), `resumen` (suben, bajan, iguales, sin_vela, media simple de variaciones) y `activos` con las columnas de `campos` (código, apariciones sobre el total de la regla de ese cierre (46; 54 hasta el cierre del 29-nov), apertura, cierre, variación %). Universo: activos del catálogo con velas guardadas hasta D-1, no el universo completo de Binance. Antes del 27-nov-2026 no existía núcleo guardado: esas jornadas son reconstruidas. Lo escribe `.github/historial-monitor.mjs` (módulo `app/modulos/historial-monitor.mjs`); no reescribe días guardados.

## registros/posiciones/binance-spot

JSON con las posiciones abiertas del dueño en Binance Spot: `codigo`, `simbolo` (par BUSDT), `cantidad`, `precio_compra`, `comprada` (hora de Caracas). Lo lee `app/posiciones.mjs`.

### `listas/<clave>/<mercado>/`
`<AAMMDD>` y `actual`: las listas VIP nuevas (30-nov-2026), con la forma del núcleo. Claves: `campana-medianos`, `potencia-lideres`, `potencia-medianos`, `constancia-lideres`. Ver «Mercado: ramas y listas» en `visor.md`.
