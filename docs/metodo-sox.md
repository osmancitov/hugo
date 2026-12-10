# Método de estudio SOXL / SOXS

Método vigente, fijado por el dueño. Es un estudio sobre una sola historia (1-ago a 5-dic-2026); no es una predicción. Se muestra en el Monitor SOX, sección «Doble franja», solo con las gráficas (la página no lleva texto explicativo; la explicación completa es este documento). No cambia las señales ni las lecturas del resto del Monitor.

## Los nombres

- Mov. 15 h: el ancho del rango de 15 h relativo al eje (2 × semirango, con el semirango en logaritmo). Es la medida que manda en el piso y en el tope, y la que sale en el bloque como «Mov. 15 h: X %».
- Banda: los dos bordes de disparo, eje × (1 ± K × semirango), con K = 5/3. Cuando el rango 15 h pasa el tope, la banda se recorta y se llama banda recortada.
- Disparo: el borde de la banda que manda. La razón que lo cruza hacia arriba cambia a SOXL (verde); hacia abajo, a SOXS (roja).

## Las constantes

En un solo bloque, sin literales sueltos por el archivo. K va en decimal con su origen; PISO va declarado, y TOPE y FIJO salen de él. Esta tabla es el único origen de los números; los programas la repiten idéntica donde no pueden compartirla (el Executor en bash, el Vigía local, el Worker de la nube y la página).

| Constante | Valor | De dónde sale |
|---|---|---|
| K: banda | 5/3 = 1,6667 | 3/5 y 5/3 son las proporciones del dueño; pone los bordes de la banda a 5/3 del semirango: ±2,5 % del eje con el rango 15 h en el piso y ±3,333 % con el rango 15 h en el tope. |
| DISPARO: punto de disparo | 5/3 = 1,6667 (igual que K) | medido en el código anterior: la razón disparo/banda era 1,000 con el rango 15 h en el piso y 1,000 con el rango 15 h en el tope, o sea el disparo caía en el borde de la banda. Con la banda nueva da ese mismo borde: ±2,5 % del eje con el rango 15 h en el piso y ±3,333 % con el rango 15 h en el tope. |
| PISO: rango 15 h mínimo | 0,03 | por debajo, el método se apaga. |
| TOPE: rango 15 h máximo | 0,04 | por encima, la banda se recorta. |
| FIJO: banda recortada | K × TOPE/2 = 0,033333 | la banda con el rango 15 h en el tope: K × TOPE/2, o sea ±3,333 % del eje. Es el mismo tamaño de antes (no cambia con la escala 5/3). |

La rango 15 h es el ancho del rango sobre el eje (2 × semirango, con el semirango en logaritmo), así que PISO y TOPE se leen directo sobre el rango: con el rango 15 h en 3 % el semirango es 1,5 % y la banda queda en ±2,5 %; con el rango 15 h en 4 % el semirango es 2 % y la banda queda en ±3,333 %. El disparo cae en ese mismo borde.

## La regla

1. Razón = SOXL / SOXS, con velas cerradas de 1 minuto.
2. Ventana de 15 h (900 velas de 1 minuto). Se toma el máximo y el mínimo de la razón (en logaritmo) y con ellos el semirango: (máximo − mínimo) / 2.
3. Eje = raíz de (máx × mín).
4. Banda variable: eje × (1 ± K × semirango), con K = 5/3. Con el rango 15 h entre 3 % y 4 %, que es cuando el método opera, va de ±2,5 % a ±3,333 % del eje.
5. Punto de disparo: eje × (1 ± DISPARO × semirango), con DISPARO = K = 5/3. Cae en el borde de la banda.
6. Piso: si el rango 15 h baja de 3 %, el método se apaga y mantiene la posición.
7. Tope: si el rango 15 h pasa de 4 %, la banda no crece más y se recorta a ±3,333 % del eje (eje × 1,033333 y eje × 0,966667).
8. Entre 3 % y 4 % de rango 15 h manda la banda variable (que en esa zona va de ±2,5 % a ±3,333 % del eje).
9. La razón cruza el borde de la banda que manda, que es también el punto de disparo (±2,5 % del eje con el rango 15 h en el piso, ±3,333 % con el rango 15 h en el tope, y lo mismo con la recortada): arriba cambia a SOXL (verde), abajo a SOXS (roja). Entre los dos bordes se mantiene la posición.
10. Comisión: 0,2 % por cambio.
11. Lo que se dibuja alrededor del eje, por lado: dos líneas, con el mismo verde y el mismo rojo, el mismo grosor fino y el mismo trazo continuo; se distinguen por la posición. La de fuera es la banda en vigor, la que manda: hoy ±3,333 % del eje, la recortada. La de dentro es la de ±2,5 %, la banda con el rango 15 h en el piso.
12. Si el rango 15 h queda entre el piso y el tope, la banda en vigor se dibuja entre esos dos valores (de ±2,5 % a ±3,333 % del eje) y es la de fuera; la de ±2,5 % sigue de referencia. Con el rango 15 h en el piso las dos coinciden y se dibuja una sola línea.

## Qué hace, en palabras simples

Vigila la razón SOXL / SOXS contra un eje que se mueve con el rango de las últimas 15 h. La banda se dibuja a 5/3 del semirango y ahí mismo dispara: si la razón sube hasta el borde de arriba, la posición pasa a la moneda verde (SOXL); si baja hasta el de abajo, a la moneda roja (SOXS); mientras esté dentro, no cambia. Con poco movimiento (rango 15 h bajo 3 %) se apaga y mantiene lo que tenga; con mucho movimiento (rango 15 h sobre 4 %) la banda no crece más y manda la recortada de ±3,333 %.

## Qué significa cada línea y color

- Blanca: la razón SOXL / SOXS, con velas cerradas de 1 minuto.
- Dorada brillante: el eje, la raíz de (máximo × mínimo) de la razón en las últimas 15 h, con velas cerradas de 1 minuto.
- Doradas apagadas (dos): el rango 15 h, eje × e^(±semirango): el máximo y el mínimo de la razón en las 900 velas de la ventana. Su separación es el rango 15 h que manda en el piso y en el tope.
- Verde y roja de fuera: el borde de arriba y el de abajo de la banda en vigor, la que manda. Hoy, con el rango 15 h sobre el tope, son +3,333 % y −3,333 % del eje (la recortada). Cruzar el verde hacia arriba favorece a SOXL; cruzar el rojo hacia abajo, a SOXS.
- Verde y roja de dentro: la referencia de ±2,5 % del eje, que es la banda con el rango 15 h en el piso. Cuando el rango 15 h queda entre el piso y el tope, la banda en vigor baja del ±3,333 % hacia el ±2,5 % y la línea fuerte es la que manda.

La línea de fuera siempre es la banda en vigor: es donde la banda deja de crecer y donde dispara el cambio de moneda. Las dos parejas llevan el mismo verde, el mismo rojo, el mismo grosor y el mismo trazo.

La escala vertical mínima de cada gráfica es la de la banda recortada (±3,333 %); se abre solo lo necesario para que ninguna línea quede fuera.

## Resultados (historial completo)

Una sola medida, del 1-ago-2026 al 5-dic-2026, con velas de 1 minuto y comisión de 0,2 % por cambio. 1a y 2a son las dos mitades del historial, con el corte el 3-oct-2026 a las 12:00 UTC. Ojo: la medida se hizo con los parámetros anteriores del método (piso 5 %, tope 6,667 %, recorte a ±3,333 %); con los de ahora (piso 3 %, tope 4 %, banda y disparo a 5/3 del semirango) no está medida.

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

- `mercado/fondos/monitor-sox/monitor-sox.mjs`: función `metodoDoble` (banda variable de K = 5/3 del semirango, que va de ±2,5 % a ±3,333 % del eje; disparo en ese mismo borde (DISPARO = K); rango 15 h dibujada como los dos extremos del rango, eje × e^(±semirango), de 3 % a 4 % de ancho; piso 3 % y tope 4 %; banda recortada de ±3,333 % sobre el eje; por lado se dibujan dos líneas, la banda en vigor (hoy ±3,333 %) y la referencia de ±2,5 %, con el mismo color, grosor y trazo; la escala vertical mínima es la de la banda recortada y se abre solo lo necesario para que nada quede fuera). Las bandas y la línea de la razón salen de velas cerradas de 1 minuto: 900 puntos en la ventana de 15 horas y 1440 en la de 1 día. En las dos ventanas (15 horas y 1 día), cada línea de referencia se prolonga en horizontal, con su último valor vigente, hasta el extremo derecho.
- `mercado/fondos/monitor-sox/index.html`: la sección «Doble franja», única sección de método del Monitor, con dos gráficas y sin texto explicativo: «15 horas» y «1 día», bajo el título único «Doble franja». Colores: eje en dorado brillante con el rango 15 h en dorado apagado; por lado, verde y roja fuertes para la banda en vigor y verde y roja para las dos parejas, con el mismo grosor y el mismo trazo; de fuera la banda en vigor y de dentro la referencia de ±2,5 %.
- Las mismas constantes, en el mismo bloque, están en `bot-executor/executor.sh` (los dos programas de cálculo de la zona), `bot-vigia/worker.js`, `bot-vigia/vigia.mjs` y `mercado/fondos/monitor-sox/monitor-sox.mjs`. `bot-vigia/config.json` no lleva números del método: solo fuente, símbolos, ventana e historia extra.
