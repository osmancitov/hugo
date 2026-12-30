# Método de estudio SOXL / SOXS

Estudio sobre una sola historia, del 29-jul-2026 al 11-dic-2026. No predice: describe lo que hizo el par. Se ve en el Monitor SOX, en las figuras de «Los últimos 30 cruces» y «Los últimos 100 cruces», y en las gráficas de «Cauce». Esta es la explicación completa.

## El método

1. El eje se mide sobre las últimas 15 horas: el punto medio entre el máximo y el mínimo de ese tramo.
2. Alrededor del eje van dos rayas, 2 % arriba y 2 % abajo.
3. Se compra cuando el precio cierra por encima de la raya de arriba, y se vende cuando cierra por debajo de la de abajo.
4. El ciclo gana si, mientras dura, el eje corre lo suficiente para cubrir la raya de la compra, la raya de la venta y la fricción de 0,4 %. Si corre menos, pierde.

La fricción de 0,4 % se descompone en 0,1 % de comisión al entrar, 0,1 % de comisión al salir y 0,2 % de deslizamiento.

El método no vive de acertar, vive de que el eje va subiendo detrás del precio.

El 4 % de la razón que miden los programas es esa misma banda en la medida vieja: la razón se mueve cerca del doble que el precio de una moneda, así que 4 % de razón y 2 % de precio dibujan la misma raya.

Los programas que corren hoy siguen midiendo la banda sobre la razón SOXL/SOXS con ese 4 %; pasarlos a precio es un paso aparte.

## Acta del método 900/4

1. **Nombre del método**: 900/4.

2. **Dos fechas**, escritas por separado:
   - **Congelamiento de perillas**: 11-dic-2026, 06:20, hora de Venezuela; commit 63e2f9ce9. Banda ±3,333 % → ±4 %. Desde ahí ningún parámetro que cambie el resultado se ha movido.
   - **Bautizo (inicio del registro)**: el primer cruce posterior al congelamiento. Todavía no ha ocurrido al 13-dic-2026 18:35, hora de Venezuela.

3. **Perillas congeladas, tal como están en el código**: N = 900 velas de un minuto; eje = raíz de máximo × mínimo de la razón SOXL/SOXS; banda ±4 % de un solo disparo; fricción 0,4 % por cambio; posición inicial verde. El ciclo queda abierto hasta que la razón cruza al otro lado, El Executor muestra en el parte la S, el 4 % del máximo del ciclo pasado a puntos de PR, en sus tres modos, y no vende por ese nivel: desde v2.28 ninguna vuelta vende por nivel, y la única venta es la del cruce. El Monitor, el Vigía y el modo Auto del Executor miden el ciclo hasta el cruce. El modo Auto Stop vende en el cruce y no compra la ficha nueva; el modo Reporte no opera.

4. **Sin excepciones en las perillas**: la banda, el eje, la ventana y la fricción son las mismas en los cuatro programas. El Vigía solo avisa; no decide ni opera. No hay regla de salida por nivel: la S se muestra y no vende, y no mueve ninguna de esas perillas.

5. **Regla de registro**: la posición verde abierta el 11-dic a las 06:12, hora de Venezuela, ocho minutos antes del congelamiento, no cuenta ni por la entrada ni por la salida. El registro empieza en el primer cruce posterior al congelamiento.

6. **Fuente de las velas**: Binance, `SOXLBUSDT` y `SOXSBUSDT`, velas cerradas de un minuto. Es la única con historia suficiente para el recorrido: Binance entrega meses de velas de un minuto, y HTX solo devuelve las últimas 2 000, unas 33 horas. El Monitor, el Executor y el Vigía local leen esa fuente y dan el mismo número en el mismo minuto. El Vigía de la nube es la excepción: corre en Cloudflare, y Binance bloquea a la nube (403 en `data-api.binance.vision`, 451 en `api.binance.com`, medido el 14-dic-2026; ningún espejo público lo resuelve), así que lee la misma pareja y la misma ventana en HTX. Entre las dos casas el hueco es de 0,06 % en la mediana y 0,15 % en el p90, y por eso un cruce puede caer un minuto antes o después. El precio real de compra es el de la casa donde se ejecuta: el Executor opera en Binance.

## El registro de cruces

Hay un solo registro de cruces, y sale de Binance: `mercado/fondos/monitor-sox/cruces.json`, que escribe cada cinco minutos el trabajo «Registro de cruces» del repositorio con la misma regla del método. De él leen los tres: la página, el aviso del Vigía en Slack y el Executor. Vive en el repositorio porque es el único sitio siempre encendido que alcanza Binance; desde Cloudflare Binance responde 403 y 451, y por eso el registro nació antes en la nube del Vigía leyendo HTX, que marcaba el mismo cruce una vela después que la tabla horneada y sacaba un ciclo falso de un minuto con su punto.

La tabla horneada no compite con el registro: la identidad de un cruce es su vela, no una cercanía. Un cruce que la tabla ya horneó no se vuelve a dibujar, y uno que la tabla todavía no horneó abre su ciclo. El número del ciclo en curso es el del registro más los cruces que cada programa ya vio y el registro todavía no publicó, así que la página, el aviso y el Executor dicen el mismo número.

## El registro de cada ficha

Las páginas del SOXL y del SOXS son el mismo método medido sobre una sola ficha: el eje en la raíz de máximo × mínimo de la ventana de 900 y las dos rayas al 2 % del precio (`registro` en `tokens.mjs`). Desde el 28-dic-2026 se hornean sobre **toda la historia del par** —del 29-jul, cuando aparece SOXS, al último minuto cerrado—, no sobre las 90.000 velas de antes, para que su cuenta se pueda leer contra la del par. Las hornea la tabla de cruces, que ya tiene las velas alineadas, y `registro-tokens` no las toca.

Con esa ventana, el 28-dic-2026, el par da 175 ciclos (87 verdes y 88 rojas, uno rojo abierto) y las fichas dan 87 ciclos el SOXL y 92 el SOXS. Los verdes cuadran en número, 87 y 87, aunque no ciclo a ciclo: 75 de los 87 abren en la misma vela o a menos de cinco minutos del cruce del par. Las rojas no cuadran: el método de precio abre cuatro más, 92 contra 88. La causa no es la banda sino lo que se mide: la razón de las dos fichas no es el precio de ninguna, así que una subida de SOXS que rompe su propia raya no siempre baja la razón el 4 % que abre la roja del par.

## Los nombres

- **Razón**: SOXL / SOXS, con velas cerradas de 1 minuto de Binance (`SOXLBUSDT` / `SOXSBUSDT`). La vela del minuto en curso no entra.
- **Ventana de 15 h**: las últimas 900 velas cerradas de 1 minuto.
- **Eje**: raíz de (máximo × mínimo) de la razón en la ventana.
- **Banda**: eje × (1 ± 0,04), o sea ±4 % del eje, 8 % de borde a borde. Es fija: no depende del rango de la ventana.
- **Disparo**: el borde de la banda, uno por lado. Cruzar el de arriba cambia a SOXL (verde); cruzar el de abajo, a SOXS (roja). Entre los dos bordes se mantiene la posición.
- **Mov. 15 h**: el ancho del rango de 15 h sobre el eje, en porcentaje.
- **Mov. 1 h**: lo mismo con el rango de la última hora.
- **V**: el movimiento de la hora contra dos normas. Es el rango de la última hora (la misma cuenta de Mov. 1 h) dividido por cada una. La primera es la del conjunto: la mediana de todas las horas de los últimos 14 días, mezcladas. La segunda es la de su clase: la mediana de esa misma hora y ese mismo tipo de día —lunes a viernes contra sábados y domingos— en esos 14 días, en hora de Caracas. Se escribe `V: 0,3× · 1,0×`: 0,3× dice que el mercado, mirado entero, está muerto, y 1,0× que este domingo a las 16 es normal para un domingo. Las dos normas las publica la tabla de cruces, en `volatilidadConjunto` y `volatilidadClase`.
- **PR (precio real)**: el cambio del precio de la ficha que se tiene desde el cierre de la vela del cruce, menos 0,4 % de fricción: (precio de ahora / precio del cruce − 1) × 100 − 0,4, con signo y un decimal. No se voltea el signo: la ficha que se tiene sube cuando va bien, sea verde o roja. Arranca en −0,4 en el cruce y es el número de la curva violeta del Monitor sin el eje.
- **S (Salida)**: el PR máximo del ciclo menos el 4 % de (100 + PR máximo), o sea `S = prmax − 0,04 × (100 + prmax)`. Es el 4 % del precio máximo pasado a puntos de PR: a 0 de PR vale −4 y a 45 vale 39,2, no 41. Se calcula y se muestra en los tres modos del Executor y **no dispara ninguna venta** desde v2.28: es un número del parte. Sin PR máximo del ciclo el renglón dice `sin máximo`. En el código es `suelo_num`, `bot-executor/executor.sh` línea 1790.
- **C (Cruce)**: la distancia que le queda a la razón para tocar su borde, puesta en puntos de PR y medida desde el PR de ahora: `PR + (100 + PR + 0,4) × d`, con `d` el desplazamiento de la ficha si la razón toca su borde. No es un umbral que se compare con el PR: el cruce se detecta sobre la razón, y la C es ese mismo cruce expresado en puntos de PR, así que se mueve cada minuto con el PR y con la banda. En el código es `subsuelo`, línea 1793, y se imprime en el renglón C/S.
- **Una sola salida**: el cruce. La S no se compara con el PR para vender; se muestra y nada más.
- **Los tres llevan un 4 y no son lo mismo**: la banda es 4 % de la razón sobre el eje, la S es 4 % del precio máximo (100 + PR) llevado a puntos de PR, y la C es esa banda pasada a puntos de PR desde el PR de ahora. Son tres cuentas distintas con el mismo número delante.
- **Fricción**: 0,4 % por cambio, 0,2 % de comisión y 0,2 % de resbalón.
- **R/E**: el porcentaje que la razón lleva sobre el eje, (razón / eje − 1) × 100, con signo y un decimal. El eje no se escribe.
- **Ranking de la PR**: dos puestos entre los últimos 30 cruces cerrados. El primero es el de cierre: cuántos terminaron en ese nivel o más. El segundo es el de máximo: cuántos llegaron en su mejor momento. El puesto es ese número más uno; el total no se escribe. Se recalculan en cada vuelta.
- **Puesto de duración**: el puesto de lo que lleva la operación en curso entre las duraciones de esos mismos 30 cruces, el 1º para la más larga.
- **Tabla de cruces**: los 30 cruces cerrados con fecha, zona, PR máxima, PR final y duración en minutos. La publica todos los días el flujo «Tabla de cruces» en `mercado/fondos/monitor-sox/tabla-cruces.json`; el Vigía y el Executor la guardan y la leen de ahí. Sin tabla, el renglón de la PR se queda en la PR sola y el tiempo sin puesto.

## Las constantes

```
ventana       900 velas de 1 minuto = 15 h
FIJO          0,04   ±4 % del eje: la banda y el disparo
fricción      0,4 %  por cambio (0,2 comisión + 0,2 resbalón)
salida        0,04 × (100 + PR) bajo el máximo del ciclo (el 4 % del precio máximo en puntos de PR; se muestra, no vende)
```

Los cuatro programas que calculan el método repiten estas constantes en su propio bloque: `bot-executor/executor.sh`, `bot-vigia/worker.js`, `bot-vigia/vigia.mjs` y `mercado/fondos/monitor-sox/monitor-sox.mjs`.

## La regla

1. Razón = SOXL / SOXS, con velas cerradas de 1 minuto.
2. Ventana de 15 h: máximo y mínimo de la razón en logaritmo; semirango = (máximo − mínimo) / 2.
3. Eje = raíz de (máximo × mínimo).
4. Banda fija: eje × (1 ± 0,04).
5. Punto de disparo: el borde de la banda. No hay un disparo aparte.
7. La razón cruza el borde de arriba: cambia a SOXL. Cruza el de abajo: cambia a SOXS. Entre los dos, se mantiene.
8. Sin salida por nivel: la S se muestra en el parte y no vende. La única venta es la del cruce, y solo en los modos que operan.

## Qué se dibuja

**«Los últimos 30 cruces» y «Los últimos 100 cruces»**, las dos primeras figuras del Monitor, una debajo de la otra. Cada cuadro dibuja una vela por cruce cerrado, con su cuerpo (el resultado del tramo, en por ciento de PR) y su mecha (lo que recorrió dentro del tramo, medido desde su apertura), y una línea con el acumulado de ese cuadro. Cada uno mide desde cero en su propia ventana: el primer punto vale 0 y desde ahí suma, así que lo que se lee es cuánto rindió ese periodo, no el acumulado desde el cero del recorrido. La escala de las velas se ajusta a lo que dibuja cada cuadro; la de la línea es suya, con el cero a la misma altura que el de las velas. El máximo y el valor de ahora van anotados junto a su punto. El eje de abajo lleva el número del cruce en todo el recorrido, que crece con cada cruce cerrado: el 1 es el primero que cierra después del cero del 23 de junio de 2026 a las 0:00 UTC, el mismo cruce lleva el mismo número en los dos cuadros, y el rótulo del cruce señalado lo repite. La figura se dibuja con la serie guardada, sin esperar a las lecturas; el punto de ahora entra cuando llegan las velas.

**«Cauce»**, dos gráficas, 15 horas y 1 día, con siete líneas:

- blanca: la razón;
- dorada brillante: el eje;
- doradas apagadas (dos): el rango de 15 h, eje × e^(±semirango), los extremos de la ventana;
- verde y roja: los dos bordes de la banda;
- violeta: la curva neta de precio, el precio de la ficha que se tiene desde el cruce pasado al cuadro de la banda, con la fricción ya pagada.

Las líneas de referencia se prolongan en horizontal, con su último valor, hasta el extremo derecho. La escala vertical mínima es la de la banda y se abre solo si algo queda fuera.

## El bloque

El Vigía y el Executor escriben bloques parecidos: líneas cortas, separadas por una línea en blanco, sin rótulos de más.

El título de pantalla del Executor sigue siendo `Executor v2.34`. El bloque empieza con el emoji solo, una línea en blanco y los datos desde la fecha y la hora. Cada mensaje o bloque queda separado del siguiente por una línea en blanco; después del saldo y otra línea en blanco, cierra con `Executor v2.34 · <modo>`. Ese mismo bloque se publica en Slack. El Vigía no lleva ni el modo ni el saldo.

```
🟢

Dic 27 · 4:54 pm

Ciclo: 175

G: 9/30

PR/max: 0,8 / 2,0

C/S: −1,3 / −2,1

M/Q: 0,8 % / $39 mil

V: 0,3× · 1,0×

Rank: 10º / 24º

T: 75 h

L/S: 38,28 / 37,41

Saldo: 0,00 / 185,59 / 0,26

Executor v2.34 · Auto
```

- El bloque empieza con el emoji solo, una línea en blanco y los datos desde la fecha y la hora. Cada mensaje o bloque queda separado del siguiente por una línea en blanco. Al final, después del saldo y otra línea en blanco, va el modo (`Reporte`, `Auto` o `Auto Stop`) junto a `Executor v2.34`.
- El Vigía solo muestra 🟢 verde o 🔴 roja, el color del ciclo.
- La hora es la de la vela que decidió, no la del reloj, y va en hora de Caracas; cuando esa vela no es la del minuto en curso, la hora lleva `atrasada`, en el Vigía y en el Executor. Así un número viejo se ve viejo.
- `Ciclo:` es el número del registro único de cruces (ver [arquitectura.md](arquitectura.md)); cuando el Vigía acaba de ver un cruce que el registro todavía no publicó, cuenta uno más. No sale en el mensaje del cruce: ahí va al final, con el ciclo que empieza.
- `G:` son los ciclos cerrados en ganancia entre los últimos 30.
- `PR/max:` lleva el PR de ahora y el máximo del ciclo, sin el `+` y con un decimal. El estado sale del saldo real de la vuelta: con la ficha del ciclo por encima del mínimo operable (5 USDT) van los números; sin esa ficha el renglón dice `fuera`; si la lectura de saldos falla, deja el guion y no afirma ninguna de las dos cosas.
- `C/S:` lleva la C y la S, las dos en puntos de PR, con el menos tipográfico: primero la distancia al cruce, después la S. La S se muestra en los tres modos del Executor y no vende; si el cruce no se identifica, dice `sin máximo`. El Vigía sigue rotulando ese renglón `S/C`, con la S primero: su bloque es el de la nube y no cambió en v2.28.
- `M/Q:` lleva el movimiento de la última hora (el ancho del rango de la razón en esas 60 velas, en por ciento del eje) y lo negociado por las dos fichas en esa misma hora.
- `V:` es ese mismo movimiento de la hora contra dos normas, en cocientes y separadas por un punto medio: primero contra el conjunto (la mediana de todas las horas de los últimos 14 días) y después contra su clase (esa misma hora y ese mismo tipo de día). `V: 0,3× · 1,0×` se lee «el mercado está muerto, y esta hora es normal para un domingo». Las dos normas las publica la tabla de cruces y las leen los dos; sin tabla el renglón no sale, y sin una de las dos normas esa mitad va con un guion.
- `Rank:` lleva los dos puestos entre los últimos 30 cruces: por cierre y por máximo. Se cae si no hay tabla.
- `T:` es el tiempo en la zona.
- `piso` no es un renglón: es la distancia en puntos de PR entre el PR de ahora y el que habría si la razón tocara su borde, con reparto igual entre las dos fichas. Va siempre en negativo, porque la banda del otro lado siempre está contra la ficha que se tiene. El Executor lo usa para la C y para los avisos; no se escribe.
- Los avisos de acercamiento al cruce van en esos mismos puntos de PR, no en unidades de razón: dos niveles, a 2 y 1 puntos del piso. Se mira la magnitud, porque el piso va siempre en negativo. Cada nivel avisa una sola vez, al pasar de lejos a cerca, y se rearma cuando el piso se aleja más de 3 puntos. El Executor lo dice con voz, con el número de puntos que toca, y el Vigía manda su aviso igual que antes.
- Si falla la lectura de saldo, el bloque muestra `Saldo: no disponible`, una línea en blanco y solo el mensaje de Binance, tal como llega, sin anteponer el código. Si el rechazo activa el aviso de IP, `IP verificar` aparece después de otra línea en blanco. Cada mensaje o bloque queda separado del siguiente por una línea en blanco; si no hay mensaje de Binance, se conserva el texto recibido.
- El aviso se activa por cualquier código `-2015`, con o sin `request ip` en el mensaje, porque ese código agrupa causas de clave API, IP y permisos. `-2014` y `-1022` no disparan el aviso. El parte muestra solo el mensaje de Binance, seguido de una línea en blanco y `IP verificar`; cada mensaje o bloque queda separado del siguiente por una línea en blanco. En Slack sale un mensaje propio y la voz lo dice, inmediatamente y en cada vuelta que falle; no cuenta como falla de orden. Cuando la lectura vuelve, el parte dice una vez `IP verificada`, sin voz ni mensaje propio.
- Los avisos de nivel van al revés, cuando el ciclo sube: al alcanzar 5, 10 y 15 puntos de PR sale un aviso por nivel y por ciclo, cada uno con su emoji (amarillo el 5, azul el 10 y violeta el 15). No se repiten si el PR oscila alrededor del nivel: el estado guarda el nivel más alto ya avisado y solo sube, y al cambiar de color se rearma. Si el PR salta de golpe a un nivel alto, se anuncia el más alto alcanzado, no los tres seguidos.
- La conclusión se escribe solo cuando hay algo que decir: sin vela nueva o cruce.
- La línea del saldo es solo del Executor: el Vigía no consulta saldos.

## Los resultados

Historial completo, 29-jul-2026 08:00 a 10-dic-2026 23:59, hora de Venezuela, velas de 1 minuto, 1 vela de retraso y 0,4 % de fricción por operación (0,2 % de comisión y 0,2 % de resbalón).

Todo lo de abajo sale de una sola corrida: entrada en la vela siguiente al cruce, la Salida ejecutada en el nivel que la dispara, y la fricción descontada en la entrada y en la salida. La cifra que estaba antes en este bloque (x4,02) venía de una cuenta que no se conservó y no se pudo reproducir; esta sí se reproduce.

```
155 operaciones
total            x2,01   (+101,1 %)
primera mitad    +22,6 %
segunda mitad    +64,1 %
positivas        62 de 155 (40 %)
operación mediana −0,80 %
peor             −4,19 %
mejor            +19,52 %
```

El dinero está en pocas operaciones.

```
las 5 mejores     x2,3
las otras 150     x0,88
sin las 10 mejores −52,3 %
sin las 15 mejores −68,3 %
```

## Los estudios

**Aguantar gana a las tijeras.** Cortar la posición en un nivel de PR se probó de 0,1 en 0,1 hasta 17. En los 155 cruces cerrados ningún corte le gana a aguantar en dinero; los mejores quedan por debajo y con más victorias solo en los niveles muy bajos, donde el resultado se hunde.

```
aguantar            +292,3 puntos   44 % de victorias
mejor corte (8,0)   +216,3 puntos   46 % de victorias
```

En el tramo de la sequía, con 27 cruces, el mejor corte fue 8,6 % y dio +16,4 % contra −33,1 % sin cortar. Es un pico de esa muestra, no una meseta: 8,5 da +14,9 % y 8,7 da +9,4 %. La tijera no se adopta. Ese barrido corta en un nivel de PR fijo desde la entrada y no prueba la Salida del Executor, que persigue el máximo del ciclo y vende el 4 % de (100 + PR) abajo: son dos reglas distintas y el estudio no dice nada de la segunda.

**El detector de sequía no existe.** Se probaron 1.080 combinaciones de ventana, umbral y corte para encender y apagar el método. La mejor bate a aguantar por +21,6, un 7 %. Al barajar el orden de los 155 cruces y repetir el barrido 300 veces, la mejora mediana de una barajada es +26,9 y 299 de las 300 mejoran más que la secuencia real. La mejora es el premio de elegir el máximo entre mil combinaciones, no una señal. No se construye.

## Aviso

- Una sola historia: el riesgo de sobreajuste es alto.
- El resultado depende de ejecutar en la vela que dispara.
- El beneficio se concentra en cinco operaciones; sin ellas el método pierde.

## Dónde vive

- `mercado/fondos/monitor-sox/monitor-sox.mjs`: `metodoDoble` (banda, eje, rango, siete líneas) y `ventanaRecorrido` con `velasSueltas` (las dos ventanas del recorrido, «Los últimos 30 cruces» y «Los últimos 100 cruces»).
- `mercado/fondos/monitor-sox/index.html`: las secciones de la página.
- `.github/tabla-cruces.mjs`: la tabla diaria de los 30 cruces.
- `bot-vigia/worker.js`, `bot-vigia/vigia.mjs`: la misma banda y el mismo cruce. El Executor repite la banda en su propio bloque y añade la S (línea 1790, solo como número del parte) y la C (línea 1793).
- La fuente de las velas es Binance público (`data-api.binance.vision`), `SOXLBUSDT` y `SOXSBUSDT`, velas cerradas de 1 minuto, para el Monitor, el Executor y el Vigía local. El Vigía de la nube lee HTX porque Binance bloquea a la nube (403).
