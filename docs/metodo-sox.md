# Método de estudio SOXL / SOXS

Método vigente, fijado por el dueño. Es un estudio sobre una sola historia (1-ago a 5-dic-2026); no es una predicción. Se muestra en el Monitor SOX, sección «Doble franja», solo con las gráficas (la página no lleva texto explicativo; la explicación completa es este documento). No cambia las señales ni las lecturas del resto del Monitor.

## Los nombres

- Mov. 15 h: el ancho del rango de 15 h relativo al eje (2 × semirango, con el semirango en logaritmo). Es la medida que manda en el piso, y la que sale en el bloque como «Mov. 15 h: X %».
- Banda: los dos bordes de disparo, eje × (1 ± FIJO), con FIJO = 0,04, o sea ±4 % del eje (8 % de borde a borde). Es una sola banda, fija: no cambia con el rango de 15 h.
- Disparo: el borde de la banda que manda, uno solo por lado. La razón que lo cruza hacia arriba cambia a SOXL (verde); hacia abajo, a SOXS (roja).
- Razón sobre el eje: el porcentaje que la razón lleva por encima o por debajo del eje, (razón / eje − 1) × 100, con el mismo criterio de la banda (un borde a eje × 1,04 se lee 4). Salió en el bloque como tercer término del renglón «R/E/P: 0,69 / 0,62 / +7,6», con signo explícito en los dos sentidos y un decimal, hasta el 11-dic-2026: esa tarde el dueño dejó el porcentaje solo, con signo y un decimal y el % detrás, en el renglón «R/E: +7,6 %», y la razón pasó a su propio renglón encima, «Razón: 0,69». El eje no se escribe en el bloque (se sigue calculando: es el que da la banda y el que da este porcentaje).
- Ranking de la PR: pegadas a la PR, dos puestos sobre los últimos 30 cruces cerrados. El primero es el de cierre: cuántos de esos cruces terminaron en ese nivel o más. El segundo es el de máximo: cuántos llegaron a ese nivel en su mejor momento. El puesto es ese número más uno, así que el 1º es el mejor y los que empatan comparten puesto; sale en los dos bloques igual: «PR: +10,3 · 4º / 9º» (el total, los 30, no se escribe: se memoriza y estorbaba en la pantalla del teléfono, 11-dic-2026). Se recalculan en cada vuelta con la PR del momento, así que no son números fijos: suben al acercarse a un nivel que casi todos alcanzaron y bajan al pasar a uno que casi ninguno. La tabla de esos 30 cruces (fecha, zona, PR máxima, PR final y duración) la publica todos los días el trabajo «Tabla de cruces» del repositorio, con velas de 1 minuto de Binance y el mismo motor y la misma fricción de 0,4; el Vigía la guarda en su almacén y el Executor en `keys/`, y los dos la refrescan una vez al día. Sin tabla, el renglón se queda en la PR sola.
- Puesto de duración: en vez de la distancia recorrida desde el cruce, el puesto de lo que lleva la operación en curso entre las duraciones de esos mismos 30 cruces, con el 1º para la más larga y los que empatan compartiendo puesto. Sale pegado al tiempo en la zona, que desde el 11-dic-2026 lleva el rótulo «Tiempo» y no el color (el color ya lo dice el emoji): «Tiempo: 8,6 h · 17º». La duración de cada cruce la trae la tabla diaria en minutos (`dur`). Con «más de N h» no se pone: esa duración es un piso y el puesto saldría peor de lo que es. Sin tabla, o con una tabla de antes de que llevara las duraciones, se queda en el tiempo solo.
- Precio real (PR): el cambio del precio de la ficha que se tiene (SOXL en verde, SOXS en roja) desde el cierre de la vela del cruce, menos los 0,4 de fricción de la entrada: (precio de ahora / precio en el cruce − 1) × 100 − 0,4, con signo y un decimal. Sin voltear el signo: la ficha que se tiene sube cuando va bien, sea verde o roja. Es el número de la curva violeta del monitor sin el eje, y arranca en −0,4 en el cruce. Sale solo en su renglón, justo debajo de la hora y encima del tiempo en la zona: «PR: +5,6». Sin precio de cruce guardado, un guion.
- Distancia desde el cruce: el cambio de la razón desde el valor que tenía en la vela del cruce a la zona actual, (razón de ahora / razón en el cruce − 1) × 100, con signo y un decimal. Positivo si la razón siguió en el sentido del cruce (en verde, más arriba; en rojo, más abajo) y negativo si se devolvió. No lleva fricción: es el movimiento de la razón, no el resultado neto, así que un -0,4 no es empate (comisión y resbalón cuestan 0,4 % por cambio). Salía pegado al tiempo en la zona («En verde: 0,4 h / -1,2») hasta el 11-dic-2026, que el dueño lo cambió por el puesto de duración; el número se sigue calculando para el JSON del Vigía, pero ya no se escribe en el bloque.
- Precios de los dos colores: el precio de la ficha que se tiene en verde (SOXL) y en roja (SOXS) en una sola línea con el rótulo «L / S» (largo y corto): «L / S: 35,07 / 49,82». Cada uno llevaba en su renglón el corte aproximado al próximo cruce (el par de precios que tendrían a la vez si la razón tocara el borde, «Verde: 35,07 / 33,56»); el dueño lo quitó el 11-dic-2026 y juntó los dos precios en la línea de arriba.

## Las constantes

En un solo bloque, sin literales sueltos por el archivo. Esta tabla es el único origen de los números; los programas la repiten idéntica donde no pueden compartirla (el Executor en bash, el Vigía local, el Worker de la nube y la página).

| Constante | Valor | De dónde sale |
|---|---|---|
| K: proporción | 5/3 = 1,6667 | 3/5 y 5/3 son las proporciones del dueño. Con ella y el tope salía el tamaño de la banda (la cuenta vieja, ±3,333 %). |
| TOPE: rango 15 h máximo | 0,04 | el rango 15 h con el que el método se estudió como más movido; con él se fijó aquella banda. |
| FIJO: banda y disparo | 0,04 | ±4 % del eje, 8 % de borde a borde. Es la única banda y el único disparo; no depende del rango 15 h. Fijado directo por el dueño el 11-dic-2026 (antes, K × TOPE/2 = 0,033333). |
| PISO: rango 15 h mínimo | 0,03 | por debajo, el método se apaga y mantiene la posición. |

FIJO se lee directo sobre el eje: la línea verde va en eje × 1,04 y la roja en eje × 0,96, y ahí mismo dispara.

## La regla

1. Razón = SOXL / SOXS, con velas cerradas de 1 minuto.
2. Ventana de 15 h (900 velas de 1 minuto). Se toma el máximo y el mínimo de la razón (en logaritmo) y con ellos el semirango: (máximo − mínimo) / 2.
3. Eje = raíz de (máx × mín).
4. Banda fija: eje × (1 ± FIJO), con FIJO = 0,04, o sea ±4 % del eje. No cambia con el rango de 15 h.
5. Punto de disparo: el borde de la banda, uno solo por lado. No hay un disparo aparte de la banda.
6. Piso: si el rango 15 h baja de 3 %, el método se apaga y mantiene la posición.
7. La razón cruza el borde de arriba de la banda: cambia a SOXL (verde). Cruza el de abajo: a SOXS (roja). Entre los dos bordes se mantiene la posición.
8. Comisión: 0,2 % por cambio.
9. Lo que se dibuja alrededor del eje, por lado, es una sola línea: la verde arriba y la roja abajo, en ±4 % del eje. Fuera el adorno (las parejas de ±6,18 % y ±10 %) y fuera la doble línea (la banda variable y la referencia de ±2,5 %), quitados el 10-dic-2026 por pedido del dueño.

## Qué hace, en palabras simples

Vigila la razón SOXL / SOXS contra un eje que se mueve con el rango de las últimas 15 h. La banda está fija a ±4 % del eje y ahí dispara: si la razón sube hasta la línea verde, la posición pasa a la moneda verde (SOXL); si baja hasta la roja, a la moneda roja (SOXS); mientras esté dentro, no cambia. Con poco movimiento (rango 15 h bajo 3 %) se apaga y mantiene lo que tenga.

## Qué significa cada línea y color

- Blanca: la razón SOXL / SOXS, con velas cerradas de 1 minuto.
- Dorada brillante: el eje, la raíz de (máximo × mínimo) de la razón en las últimas 15 h, con velas cerradas de 1 minuto.
- Doradas apagadas (dos): el rango 15 h, eje × e^(±semirango): el máximo y el mínimo de la razón en las 900 velas de la ventana. Su separación es el rango 15 h que manda en el piso.
- Verde y roja: el borde de arriba y el de abajo de la banda, a ±4 % del eje. Cruzar el verde hacia arriba favorece a SOXL; cruzar el rojo hacia abajo, a SOXS.
- Violeta (#B388FF): la curva neta de precio. Es el precio de la ficha que se tiene (SOXL en verde, SOXS en rojo) desde la vela del cruce, pasado al cuadro de la banda: eje × (1 + (desviación − 0,4) / 100), con el eje de cada minuto y la fricción de la entrada ya pagada (cada cambio paga 0,4 una vez, y sirve de salida y de entrada, así que no hay un segundo 0,4). Sin voltear el signo: la ficha que se tiene sube cuando va bien, sea verde o roja. Nace 0,4 % bajo el eje en el cruce y toca el borde verde con +4 % de precio neto; empieza en la vela del cruce y se recalcula en cada vuelta, con el precio del cruce de la ficha nueva.

Siete líneas en total: razón, eje, rango 15 h (2), banda fija (2) y la curva neta de precio. Todas las de referencia se prolongan en horizontal, con su último valor vigente, hasta el extremo derecho de la gráfica.

La escala vertical mínima de cada gráfica es la de la banda (±4 %); se abre solo lo necesario para que ninguna línea quede fuera.

## Resultados (historial completo)

Una sola medida, del 1-ago-2026 al 5-dic-2026, con velas de 1 minuto y comisión de 0,2 % por cambio. 1a y 2a son las dos mitades del historial, con el corte el 3-oct-2026 a las 12:00 UTC. Ojo: la medida se hizo con los parámetros anteriores del método (piso 5 %, tope 6,667 %, recorte a ±3,333 %); con los de ahora (piso 3 %, banda fija de ±4 %) no está medida.

| Fricción | Total | 1a | 2a | Cambios |
|---|---|---|---|---|
| Sin retraso, sin desliz | +327,9 % | +29,8 | +229,6 | 168 |
| Sin retraso, desliz 0,2 % | +205,5 % | +12,6 | +171,3 | 168 |
| 1 vela de retraso, sin desliz | +296,4 % | +24,8 | +217,6 | 168 |
| 1 vela de retraso, desliz 0,2 % | +183,0 % | +8,3 | +161,4 | 168 |
| 1 vela de retraso, desliz 0,3 % | +139,1 % | +0,8 | +137,1 | 168 |

La fila que vale como medida del método corriendo es la cuarta: +183,0 % con 168 cambios (1 vela de retraso y desliz de 0,2 %).

## Aviso

- Una sola historia: el riesgo de sobreajuste es alto.
- El beneficio se concentra en la 2a mitad (+29,8 % en la 1a contra +229,6 % en la 2a, sin fricción).
- El resultado depende de ejecutar en la vela que dispara: con 1 vela de retraso y sin desliz baja de +327,9 % a +296,4 %; con el desliz de 0,2 % baja de +205,5 % a +183,0 %.

## El nombre y el otro método

El método de este documento se llama «Doble franja» y es la sección de abajo del Monitor SOX. El método clásico de las gráficas de arriba (SOXL y SOXS en espejo) se llama «Espejo». Nombres fijados por el dueño, sin la palabra «método».

## Dónde vive

- `mercado/fondos/monitor-sox/monitor-sox.mjs`: función `metodoDoble` (banda fija de FIJO = 0,04 = ±4 % del eje, que es también el disparo; rango 15 h dibujado como los dos extremos del rango, eje × e^(±semirango); piso 3 %; siete líneas: razón, eje, rango 15 h (2), banda fija (2) y la curva neta de precio; la escala vertical mínima es la de la banda y se abre solo lo necesario para que nada quede fuera). Las bandas y la línea de la razón salen de velas cerradas de 1 minuto: 900 puntos en la ventana de 15 horas y 1440 en la de 1 día, sobre un búfer de 4000 velas (unas 52 h) que es el que alcanza a ver el último cruce. En las dos ventanas (15 horas y 1 día), cada línea de referencia se prolonga en horizontal, con su último valor vigente, hasta el extremo derecho.
- `mercado/fondos/monitor-sox/index.html`: la sección «Doble franja», única sección de método del Monitor, con dos gráficas y sin texto explicativo: «15 horas» y «1 día», bajo el título único «Doble franja». Colores: eje en dorado brillante, rango 15 h en dorado apagado, verde arriba y roja abajo para la banda fija, y violeta para la curva neta de precio.
- Las mismas constantes, en el mismo bloque, están en `bot-executor/executor.sh` (los dos programas de cálculo de la zona), `bot-vigia/worker.js`, `bot-vigia/vigia.mjs` y `mercado/fondos/monitor-sox/monitor-sox.mjs`. `bot-vigia/config.json` no lleva números del método: solo fuente, símbolos, ventana e historia extra.
