# Arquitectura del Observatorio Bursátil

Mapa del repositorio: qué hay en cada carpeta y qué papel cumple cada módulo. El porqué de cada pieza está en [construccion.md](construccion.md).

## Qué es

Un visor estático publicado por GitHub Pages, con sus registros guardados como archivos en este mismo repositorio. No hay servidor propio: todo lo producen GitHub Actions y el navegador lee los datos de `raw.githubusercontent.com/osmancitov/hugo/main/registros/`.

- Sitio: https://osmancitov.github.io/hugo/
- Repositorio: `osmancitov/hugo`, público. «hugo» queda solo en la URL y en el nombre del repositorio; el nombre visible es «Observatorio Bursátil».
- Mercados: `stock` y `cripto`. Piso de los registros: 1-ago-2026.

## Flujo de punta a punta

1. Un reloj externo despacha la diaria a las 00:05 UTC y la lectura cada 15 minutos.
2. La diaria ingiere las velas que faltan y corre la pasada de publicación: indicadores, catálogo, pre-cálculos e inventario, en un commit.
3. Después, cada paso en su commit: núcleo, constancia, listas, «Todos», historial del Monitor, Campaña de 30 días y registro canónico del día.
4. La lectura de cada 15 minutos guarda su foto en `registros/intradia/`.
5. Pages genera los derivados, comprueba la estructura, sella las versiones y publica la raíz.
6. El visor pide catálogo, series y carreras y dibuja las vistas.

## Carpetas

| Ruta | Qué hay |
|---|---|
| `index.html` | El visor completo: HTML, estilos y el script principal. |
| `visor-rachas.mjs`, `visor-relieve.mjs` | Vistas en su propio módulo. |
| `app/modulos/` | Lógica compartida por el visor y los flujos. |
| `app/generar-*.mjs`, `app/sellar-versiones.mjs` | Lo que corre Pages antes de empaquetar. |
| `.github/workflows/` | Los cuatro flujos. |
| `.github/*.mjs` | Los programas que ejecutan los flujos. |
| `registros/` | Todos los datos publicados. Ver [datos.md](datos.md). |
| `mercado/` | Las páginas de Mercado: el Monitor SOX y Mareas (el reloj, las franjas y lo que viene). La marea vive en `mercado/mareas/marea.mjs`: se calcula una vez por familia y la leen Mareas y el registro de cada token. |
| `registros/` | Las páginas de Registros: el ciclo de cada token, con su marea y su Bull and bear. |
| `mercado/fondos/monitor-sox/cruces.json` | El registro único de cruces: lo escribe Actions y de él leen la página, el Vigía y el Executor. |
| `docs/` | Esta documentación. |
| `pruebas/` | Pruebas sin red. |
| `bot-executor/`, `bot-vigia/` | El Executor y el Vigía; el Vigía lleva su `worker.js` desplegado y su README. |
| `exec/`, `cimiento/` | Los dos proyectos personales de operación. |
| `identidad/`, `img/` | Imágenes del sitio. |

## El reporte, el Vigía y el Executor

- **El reporte** es el mensaje de Slack que se edita cada minuto con el estado del ciclo: el color, la hora de la vela que decidió, el número de ciclo, G, el PR de ahora con el máximo del ciclo, C/S (S/C en el Vigía), el movimiento y lo negociado en la hora, la V (ese movimiento contra su norma), los dos puestos de la PR, el tiempo en la zona y los dos precios; el Executor cierra con el saldo. El modo va al final del bloque del Executor, después del saldo y una línea en blanco; el título de pantalla solo dice `Executor` y la versión. Al cambiar de color sale un mensaje nuevo, en el minuto del cruce.
- **El Vigía** (`bot-vigia/`) es el programa de la nube que arma ese mensaje: mira el precio cada minuto y decide el color. Su código desplegado es el de `bot-vigia/worker.js`.
- **El Executor** (`bot-executor/`) opera entre las dos fichas y escribe su propio bloque con las mismas líneas.
- **El registro único de cruces** (`mercado/fondos/monitor-sox/cruces.json`) es la única lista de cruces del sistema: la escribe `registro-cruces.mjs` dentro de la lectura de cada 15 minutos, con la misma casa que el Executor (Binance), y de ella leen la página de Ciclos SOX, el Vigía y el Executor. El número de ciclo sale de ahí; cuando el Vigía acaba de ver un cruce que el registro todavía no publicó, cuenta uno más.

## Los programas de `.github/`

| Archivo | Papel |
|---|---|
| `actualizacion-diaria.mjs` | Ingiere las velas que faltan y corre la pasada de publicación. |
| `nucleo-diario.mjs` | Calcula el núcleo del último cierre. |
| `constancia-diaria.mjs` | Calcula la lista de constancia. |
| `listas-diaria.mjs` | Calcula Campaña Medianos, Potencia Líderes, Potencia Medianos y Constancia Líderes. |
| `todos-diaria.mjs` | Calcula la serie diaria de los «Todos» de cada grupo. |
| `historial-monitor.mjs` | Agrega la jornada cerrada al historial del Monitor. |
| `campana-diaria.mjs` | Genera la carrera de 30 días, su serie y su balance. |
| `canonico-diario.mjs` | Reconstruye el día cerrado de los activos de la lista. |
| `publicar-visor.mjs` | Pide Pages, espera el resultado y reintenta una vez. |
| `lectura-horaria.mjs`, `lectura-horaria-cripto.mjs` | Toman la foto de cada 15 minutos, stock y cripto. |
| `cola-horaria.mjs`, `recombinar-horaria.mjs`, `confirmar-horaria.mjs` | Cola de las fotos que no se pudieron publicar. |
| `completar-cuartos.mjs`, `completar-hora-cripto.mjs` | Rellenan un cuarto de hora que quedó sin guardar, con la vela de Binance. |
| `datos-publicos-diaria.mjs` | Desvía dos rutas de Binance al host público de datos en Actions. |
| `contexto-diaria.mjs` | Identidad de la corrida para los avisos. |
| `tabla-cruces.mjs` | Publica la tabla diaria de los 30 cruces del método. |
| `registro-cruces.mjs` | Escribe el registro único de cruces con velas de 1 minuto de Binance. Corre dentro de la lectura de cada 15 minutos y solo escribe cuando cambia la lista. |

## Módulos de `app/modulos/`

**Ingesta de velas**
`velas`, `registro-motor`, `registro-serie`, `registro-universo`, `universo-binance`, `activos`, `exclusiones`, `retirar-eur`.

**Pasada de publicación**
`sincronizar-registros` (la pasada completa), `ciclo-diario` (el último día cerrado), `catalogo`, `activos-info`, `activos-curados.json` (la capa curada), `vigencia` (quién participa), `lectura-latina` (nombres chinos).

**Indicadores**
`indicadores`, `indicadores-rotulos`, `colores-lectura`.

**Pre-cálculos**
`pre-calculado` (iceberg, lectura del día y ranking), `iceberg`, `persistencia`, `visor-rachas-datos`.

**Campaña, núcleo y listas**
`campana-carrera`, `campana-serie`, `campana-orden`, `campana-balance`, `nucleo`, `nucleo-regla` (la regla y las rutas de Mercado), `constancia`, `listas`, `todos-series`, `todos-promedio`.

**Historial e inventario**
`historial-monitor`, `inventario-dias`.

**Lectura viva**
`ritmo-lectura` (el cuarto de hora), `registro-intradia`, `registro-cripto`, `intradia-datos`, `intradia-fuente` (la pausa por límite), `intradia-cierre`, `intradia-reintentos`, `canonico-lectura`, `completar-canonico`.

**Visor**
`navegacion-observatorio`, `fechas-visor`, `bolsa-nyse`, `conjuntos` (SOX, QQQ y los grupos de página fija), `app/monitor.mjs` (el monitor dentro de cada lista).

## Lo que conviene saber

- **Un solo sitio por regla**: el grupo de la Campaña en `grupoDe`; el rango del núcleo y las rutas de Mercado en `nucleo-regla.mjs`; los nombres chinos en `lectura-latina.mjs`; los colores en `colores-lectura.mjs`; los rótulos de los indicadores en `indicadores-rotulos.mjs`.
- **Los módulos conservan la forma de una orden de bot**: los flujos arman un `ctx` mínimo y llaman a `registrar(ctx)`.
- **Marcas de ingesta locales**: el motor escribe su avance en un directorio temporal de la corrida; no sube al repositorio.
- **Hora del cierre**: la ingesta falla, y no publica, si el registro llega solo hasta un día anterior al objetivo.
- **Los datos del visor no salen de Pages**: salen de `raw.githubusercontent.com`.
