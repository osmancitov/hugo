# Cómo se construye y cómo funciona el Observatorio Bursátil

Una página web que cada día ordena cientos de activos por rendimiento y constancia, y que durante el día sigue a los que importan.

## Palabras que este documento usa

- **Activo**: algo que se compra y se vende en un mercado, como una acción o una criptomoneda.
- **Binance**: plataforma que lista activos y publica sus precios, en USDT.
- **Vela diaria**: los cuatro precios de un activo en un día UTC (apertura, máximo, mínimo, cierre) y su volumen.
- **UTC**: hora universal, sin cambio de horario. Cada día de velas va de las 00:00 a las 23:59 UTC.
- **API**: dirección web que responde con datos cuando se la consulta.
- **JSON**: formato de texto para guardar datos: pares de nombre y valor, y listas ordenadas.
- **Repositorio**: carpeta de archivos con su historial de cambios, alojada en GitHub.
- **Commit**: un cambio guardado en ese historial, con autor, fecha y mensaje.
- **GitHub Actions**: servicio de GitHub que ejecuta programas en sus servidores. Un **flujo** (workflow) dice qué ejecutar y cuándo.
- **GitHub Pages**: servicio de GitHub que publica los archivos del repositorio como página web.
- **Piso**: la fecha más antigua que se guarda y se calcula, el 1 de agosto de 2026.
- **Mercado**: `stock` (acciones y fondos tokenizados) o `cripto` (criptomonedas).
- **Carrera y puesto**: una carrera es un día de comparación; se ordenan los activos por variación y el puesto es la posición, con 1 para la mejor.
- **Campaña, P y C**: P es la potencia (suma de variaciones positivas entre el valor absoluto de las negativas) y C la constancia (días al alza entre días a la baja); Campaña = raíz((P² + C²) / 2).
- **Núcleo**: la lista vigente de cada mercado, la que selecciona todo lo demás.
- **Pre-calculado**: resultado ya calculado y guardado para que el visor lo lea sin calcular.

## 1. Qué es y para qué sirve

La pregunta que responde: cada día, sobre un mercado de cientos de activos, cuáles vienen rindiendo mejor y con cuánta constancia. Un activo que subió 40 % un día y cayó el resto no es lo mismo que otro que sube poco casi todos los días.

Mira dos mercados de Binance contra USDT: `stock` (acciones y fondos tokenizados, la etiqueta `bStocks` de Binance) y `cripto`.

Produce, a partir de una vela diaria por activo y por día:

- el **iceberg**: cuántos activos subieron y cuántos bajaron cada día;
- el **ranking** de la jornada: cada activo con su variación del día;
- la **lectura del día**: racha, acumulado, razón entre lo que gana y lo que pierde;
- la **persistencia**: el puesto promedio de un activo al ordenar todos por variación;
- la **Campaña** de 30 días: potencia y constancia combinadas, con grupos;
- el **núcleo**: la lista de activos que aguanta en las 46 campañas de 15 a 60 días;
- las **seis listas** del menú Mercado, con sus promedios «Todos»;
- una **foto cada 15 minutos** de los precios de los activos de la lista;
- tres series de contexto: miedo y codicia de cripto, miedo y codicia de bolsa y el VIX.

Todo se publica en https://osmancitov.github.io/hugo/ como página estática, y los datos quedan abiertos en https://github.com/osmancitov/hugo.

**Los principios que explican el diseño:**

- **Sin servidor propio.** Los cálculos corren en GitHub Actions y el resultado se guarda como archivos en el repositorio. No hay máquina que mantener y el historial queda versionado.
- **El pasado no se reescribe.** Un día cerrado se guarda una vez; si un archivo ya existe con otro contenido, el sistema avisa y no lo toca.
- **Una sola fuente por regla.** Qué activos cuentan, a qué grupo va cada uno, cómo se escribe un nombre: cada regla vive en un solo archivo y el resto la lee.
- **Ante la duda, se detiene.** Una respuesta incompleta de la fuente termina en error visible, no en un dato inventado.
- **Un día sin dato es un hueco visible.** Nunca se rellena ni se inventa.

## 2. El plano

```
Binance (API pública, solo lectura)
   │
   ▼
[A] UNIVERSO: qué activos existen y de qué clase
   │
   ▼
[B] VELAS DIARIAS: una vela por activo y día UTC cerrado, por mes en registros/velas-24h/
   │
   ▼
[C] CATÁLOGO: la lista oficial de quién participa, en registros/catalogo/
   │
   ▼
[D] CÁLCULOS que leen velas filtradas por el catálogo
   ├─ iceberg, ranking y lectura del día   (pre-calculados)
   ├─ persistencia y Campaña de 30 días
   ├─ núcleo, constancia y las demás listas
   ├─ series «Todos» de cada grupo
   ├─ historial del Monitor
   └─ inventario de días
   │
[E] FOTO cada 15 minutos de los activos de la lista (stock y cripto)
   │
   ▼
Todo se guarda en registros/ y se sube a main
   │                                 │
   ▼                                 ▼
Pages publica el visor          El visor lee los datos de raw.githubusercontent.com
```

El navegador no recibe los datos de Pages: los pide a `https://raw.githubusercontent.com/osmancitov/hugo/main/registros/...`. Un dato nuevo aparece en cuanto está en `main`, sin esperar a Pages; un cambio en el código del visor aparece cuando Pages termina de publicar.

## 3. Pieza A: el universo

`app/modulos/universo-binance.mjs`, con las reglas en `activos.mjs` y `exclusiones.mjs`.

Se piden dos listas públicas de Binance: los pares con su estado (`/api/v3/exchangeInfo`) y los productos con su nombre y sus etiquetas (`www.binance.com/bapi/asset/...`). Cuentan solo los pares en `TRADING` contra USDT, con el símbolo exacto base + USDT.

- Una **acción tokenizada** es un par cuyo producto lleva la etiqueta `bStocks` y cuyo nombre termina en «(bStocks)». Si una condición está y la otra no, el sistema se detiene. Su base termina en `B` y el código visible es la base sin esa `B`: `NVDAB` es `NVDA`.
- Una **cripto** es cualquier otro par.
- Códigos válidos: de 1 a 15 letras o números Unicode. Por eso hay criptos de una letra y de caracteres chinos.
- **Exclusiones**: fuera el euro y las stablecoins en dólares, por identidad verificada y no por el nombre. USDT sigue siendo la moneda en que se cotiza todo. Una alta que parezca dólar y no esté en la lista revisada detiene el lote hasta que alguien mire qué es.

**Protecciones** (`registro-universo.mjs`): una lista vacía o de más de 500 activos detiene la corrida; antes de dar de baja un activo se confirma con Binance que el par ya no existe; una baja masiva inesperada es error; un activo dado de baja conserva sus velas.

## 4. Pieza B: las velas diarias

Todo lo demás se calcula de aquí. `registro-motor.mjs`, `registro-serie.mjs`, `velas.mjs`.

- **Formato**: el arreglo de 12 campos de Binance (`klines`). Se usan la apertura en milisegundos UTC, apertura, máximo, mínimo, cierre, volumen y el cierre en milisegundos.
- **Guardado**: un archivo por activo y por mes, `registros/velas-24h/<mercado>/<CÓDIGO>/<AAMM>_<CÓDIGO>`, con las velas ordenadas.
- **Piso**: 1 de agosto de 2026.
- **Último día cerrado** (`ciclo-diario.mjs`): `ultimoCerrado(ahora)` = inicio del día UTC de (ahora − 5 minutos) menos un día. El margen deja que la fuente tenga la vela de las 00:00.
- **Descarga**: para cada activo y cada mes hacia atrás hasta el piso se piden las velas del mes. Se validan (12 campos, apertura dentro del mes y múltiplo de un día, orden creciente, cierre antes del corte) y se comparan con lo guardado: sin archivo se guarda; igual no se hace nada; si lo guardado es un prefijo se amplía; cualquier vela ya guardada que difiera es un conflicto y no se pisa.
- **Escritura**: a un archivo temporal que se renombra al terminar, para que nadie lea un archivo a medias.
- **Para no repetir trabajo**: marcas locales por activo que no suben al repositorio; en Actions cada corrida las rehace mirando los meses completos que ya tienen archivo.
- **Host**: desde los servidores de GitHub, `api.binance.com` a veces responde 451. La diaria desvía dos rutas exactas (`/api/v3/exchangeInfo` y `/api/v3/klines`, solo GET) a `data-api.binance.vision` y no toca ningún otro destino.

## 5. Pieza C: el catálogo

`registros/catalogo/stock` y `registros/catalogo/cripto`. Es la lista oficial de quién participa: cada cálculo y cada pantalla preguntan ahí.

Forma:

```
{"mercado": "cripto", "generado": "AAAA-MM-DD",
 "activos": [{"codigo": "0G", "nombre": "0G", "cap": 90000000, "meses": ["2608", "2609"]}],
 "retirados": [{"codigo": "...", "nombre": "...", "retirado": "AAAA-MM-DD"}]}
```

Los de stock llevan además `tipo` (empresa o un tipo de fondo), `cap_sub`, `edgar`, `web` y `ficha`. Los de nombre chino llevan `lectura` y `traduccion`.

- **La vigencia** (`vigencia.mjs`): todo cálculo empieza llamando a `esVigente`, que lee el catálogo. Si falta, está vacío, es de otro mercado o trae códigos inválidos, lanza un error y el cálculo se detiene. No cae en «mirar las carpetas»: eso reintroduciría en silencio activos dados de baja.
- **Cómo se genera** (`catalogo.mjs`): recorre las carpetas de velas, quita excluidos y retirados, y arma cada entrada con la tabla `activos-info.mjs`, la capa curada `activos-curados.json`, el nombre del cotejo de Binance y, como último recurso, el código. El tipo solo sale de la capa curada. Escribe solo si cambió el contenido.
- **Una baja de Binance no saca sola al activo**: su carpeta de velas sigue ahí. Para retirarlo se anota a mano en `retirados`.

## 6. Los cálculos

Todos leen velas filtradas por el catálogo y no modifican velas. Dos reglas comunes: el día UTC en curso nunca entra y un día sin vela no tiene fila.

**Variación de un día**: (cierre / apertura − 1) × 100, con la apertura y el cierre de la misma vela. Sube es mayor que cero; baja, menor; plana, exactamente cero.

**Iceberg** (`pre-calculado.mjs`): para cada día de la ventana de 90 días y cada mercado, cuántos activos cerraron en alza (verde, con la vela plana incluida) y cuántos a la baja (rojo). Un archivo por día en `registros/pre-calculado/<mercado>/iceberg-90d/`.

**Ranking** (`pre-calculado.mjs`): cada activo con vela en el día, ordenado de la mayor caída a la mayor subida. Un archivo por día en `registros/ranking-24h/<mercado>/`.

**Lectura del día** (`pre-calculado.mjs`, con `visor-rachas-datos.mjs`): sobre la ventana de 90 días de cada activo, la racha (días seguidos en la misma dirección, cortada por un día contrario, un día plano o un hueco), lo acumulado en la racha, la variación y el rango del último día, la razón G/P y los cambios de dirección. Un archivo por día en `registros/pre-calculado/<mercado>/lectura-dia-90d/`.

**Persistencia** (`persistencia.mjs`): cada fecha con velas cerradas es una carrera de los dos mercados juntos, ordenados por variación; el puesto 1 es la mejor. La persistencia de un activo es el promedio simple de sus puestos en las carreras en que participó.

**Campaña de 30 días** (`campana-carrera.mjs`, `campana-serie.mjs`): con la ventana de 30 días que termina en cada día cerrado, clasifica solo el activo que tiene las 30 velas. P = suma de variaciones positivas / valor absoluto de las negativas; C = días al alza / días a la baja; Campaña = raíz((P² + C²) / 2). Los días planos no cuentan para P ni para C. Sin días a la baja no hay denominador y el programa se detiene en vez de inventar una regla.

- **Grupo** (`grupoDe`, la única fuente): Campaña menor que 1 es `rezagados`; desde 1, `premium` con P ≥ 1 y C ≥ 1, `potentes` solo con P ≥ 1, `constantes` solo con C ≥ 1.
- Un archivo por día en `registros/categorias/<inicio>-<fin>_carrera-30d`, con la carrera, los clasificados y los no clasificados. Un archivo existente no se reescribe.
- La serie junta los últimos 90 días en `serie_carrera-30d` y el visor lee de ahí, no de los archivos diarios.

**El núcleo** (`nucleo.mjs`, `.github/nucleo-diario.mjs`): en cada cierre se calculan 46 campañas de duración variable, de 15 a 60 días, que terminan en el último día cerrado, con la misma fórmula. Un activo entra si tiene Campaña de 1 o más en al menos el 75 % de las 46 (35, denominador fijo). Se guarda por mercado en `registros/nucleo/<mercado>/` con el archivo del día y `actual_nucleo`. De esa lista sale la lista Campaña · Líderes de la vista Mercado, con su balance del mes y su historial; la lectura de cada 15 minutos y el registro canónico leen el universo de las seis listas, que se describe más abajo. Si el núcleo falta, no sirve o lleva dos días de atraso, el cálculo y la página fallan a la vista; nunca se vuelve a una lista vieja.

**Constancia** (`constancia.mjs`, `.github/constancia-diaria.mjs`): las mismas 46 campañas y el mismo 75 %, pero un activo aparece en una campaña si su constancia queda a menos de 0,15 de 1, por arriba o por abajo. Busca los constantes y callados, no los extremos. Se guarda en `registros/constancia/<mercado>/`.

**Las demás listas** (`listas.mjs`, `.github/listas-diaria.mjs`): Campaña Medianos, Potencia Líderes, Potencia Medianos y Constancia Líderes, con el mismo criterio de cercanía o de valor de 1 o más. Se guardan en `registros/listas/<clave>/<mercado>/`.

**El universo de la lectura y del canónico** (`universoListas` en `listas.mjs`): la unión de las seis listas del último cierre (el núcleo o Campaña Líderes, Campaña Medianos, Potencia Líderes, Potencia Medianos, Constancia Líderes y Constancia Medianos) y, en stock, todos los códigos de los conjuntos fijos (`conjuntos.mjs`: SOX, QQQ, Simples, Temáticos, Alcistas apalancados, Inversos y Fear), para que todo activo que se vea en una página de conjunto tenga su lectura. Una lista que falte o esté atrasada detiene el cálculo.

**Los «Todos»** (`todos-series.mjs`, `todos-promedio.mjs`): el promedio simple de las variaciones diarias de los miembros de una lista, que equivale a una cartera de pesos iguales rebalanceada cada día. La serie de cada grupo se guarda en `registros/todos/<grupo>/todas.json`; el activo «Todos» de cada lista se arma en el visor con las mismas velas.

**Historial del Monitor** (`historial-monitor.mjs`): por cada jornada cerrada, la lista del cierre anterior y el rendimiento de la vela del día. Nunca se elige la lista con la subida del propio día. Se guarda en `registros/historial-monitor/`, por lista y mercado.

**Inventario de días** (`inventario-dias.mjs`): por mercado, el acumulado de días UTC cerrados con vela válida desde el piso. Se calcula mirando si la vela existe, nunca sumando uno a ciegas.

**Indicadores** (`indicadores.mjs`): tres series mensuales de un valor por día. Miedo y codicia de cripto (alternative.me), miedo y codicia de bolsa (FearGreedChart) y el VIX. Solo hay valor en los días con sesión; los fines de semana y los festivos quedan sin dato, visibles. El día en curso no se guarda.

## 7. La pasada diaria y los pasos que van después

La diaria corre nueve pasos, cada uno con su commit. El primero es la pasada de publicación (`sincronizar-registros.mjs`), que deja velas y cálculos juntos para que el visor no lea velas nuevas con una lectura vieja:

1. **Indicadores**: el día nuevo, si lo hay.
2. **Catálogo**: se regenera antes de los cálculos, para que un activo nuevo cuente en la misma pasada.
3. **Pre-cálculos**: iceberg, lectura del día y ranking.
4. **Inventario de días.**
5. **Comparación** con GitHub por contenido (huella del blob), nunca por nombre ni por fecha. Solo local se sube; solo remoto se baja; distinto contenido se acepta si es una ampliación al final y, si no, es conflicto y no se toca ningún lado.
6. **Un commit** con todo lo que hay que subir, sin `--force`.

Después, en este orden: el **núcleo**, la **constancia**, las **demás listas**, los **«Todos»**, el **historial del Monitor**, la **Campaña de 30 días** y el **registro canónico** del día. Al final, `.github/publicar-visor.mjs` pide la publicación del sitio y espera el resultado.

Un paso que falla se anota y no detiene a los demás. Repetir la diaria es inofensivo: un día ya cubierto no cambia nada y, si hubo noches sin correr, la corrida alcanza los pendientes.

## 8. La lectura viva

Cada 15 minutos se toma una foto de los activos de la unión de las seis listas (en stock, más los de los conjuntos), en stock y en cripto por trabajos separados.

- Cada lectura es una **barra móvil de 24 h**: la variación entre el precio de hace 24 horas y el último precio, pedida a Binance por tandas de 100 símbolos.
- Se guarda el **instante real** de la consulta, agrupado por cuarto de hora, y nunca se fuerza ni se arrastra otro intervalo. Si el repositorio ya trae una lectura de ese cuarto, la corrida no toma otra.
- Si la fuente responde con límite de peticiones, se guarda una **pausa** con su plazo y no se consulta hasta que pase.
- Si no se puede publicar, la foto queda en una **cola** en la caché de Actions y se reintenta; la cola se recombina con `main` antes de cada intento.
- Archivos: `registros/intradia/<mercado>/<AAAA-MM-DD>.json` con la foto en texto, e `indice.json` con los días y la última.

Al cerrar cada día se reconstruye el día completo de esos mismos activos con velas de 15 minutos: 97 puntos de 00:00 a 24:00 UTC, en `registros/intradia/<mercado>/canonico/`. Mercado usa el canónico si existe y el registro vivo si no.

## 9. Publicar y ver

**Pages** (`.github/workflows/pages.yml`): con cada push a `main` que no sea solo una lectura intradiaria, genera los derivados, comprueba la estructura del sitio, sella la versión de los archivos que carga cada página, empaqueta la raíz del repositorio y publica. Si la publicación falla, espera 20 segundos y reintenta una vez.

**El visor** (`index.html`, `visor-rachas.mjs`, `visor-relieve.mjs` y los módulos de `app/modulos/`): Mercado con sus seis listas, la ficha de cada activo, el monitor en vivo de cada lista, el Monitor SOX, Mareas y Exec. Las pantallas y las direcciones están en [visor.md](visor.md).

## 10. El monitor y el método

El Monitor SOX (`/mercado/fondos/monitor-sox/`) sigue el par SOXL / SOXS con la razón, el eje y una banda fija de ±4 %. La regla, las constantes, lo que dibuja cada gráfica y lo que dicen los estudios están en [metodo-sox.md](metodo-sox.md).

El Vigía (`bot-vigia/`) avisa los cambios de zona en Slack y el Executor (`bot-executor/`) opera la cuenta del dueño con la misma regla. Cada uno tiene su README.

## 11. Exec y Cimiento

El repositorio guarda además dos proyectos personales de operación, con su página: **Exec** (`exec/`, la moneda verde y la roja con el registro de cada cambio) y **Cimiento** (`cimiento/`, cerrado el 7-dic-2026, publicado como páginas estáticas). Comparten repositorio y publicación, pero no forman parte de los datos ni de los cálculos del Observatorio.

## 12. El reloj

Los flujos diario y de cada 15 minutos no tienen horario propio: los despacha un reloj externo, un Google Apps Script que no vive en este repositorio. El registro de corridas muestra el despacho cada 15 minutos y la diaria a las 00:05 UTC. El flujo de la tabla de cruces sí lleva su propio horario dentro de GitHub, a las 09:17 UTC.

## 13. Cómo saber que todo vive

1. Hay un commit de lectura de la última hora: «Guardar lectura horaria de las HH:MM UTC desde Actions».
2. Tras las 00:05 UTC hay commits de velas, núcleo, listas, «Todos», historial, Campaña y canónico.
3. La última corrida de Pages está en `success`.
4. El sitio, abierto con `?v=<sha de 7 cifras>`, muestra el último día cerrado.
5. `node --test pruebas/*.mjs` desde la raíz: 548 pruebas, sin red, en algo más de un minuto.
