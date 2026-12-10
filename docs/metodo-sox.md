# Método de estudio SOXL / SOXS

Método vigente, fijado por el dueño. Es un estudio sobre una sola historia (1-ago a 5-dic-2026); no es una predicción. Se muestra en el Monitor SOX, sección «Doble franja», solo con las gráficas (la página no lleva texto explicativo; la explicación completa es este documento). No cambia las señales ni las lecturas del resto del Monitor.

## Las constantes

En un solo bloque, sin literales sueltos por el archivo. K va en decimal con su origen; PISO va declarado, y TOPE y FIJO salen de él. Esta tabla es el único origen de los números; los programas la repiten idéntica donde no pueden compartirla (el Executor en bash, el Vigía local, el Worker de la nube y la página).

| Constante | Valor | De dónde sale |
|---|---|---|
| K: franja | 5/3 = 1,6667 | 3/5 y 5/3 son las proporciones del dueño; pone los bordes de la franja a 5/3 del semirango: ±2,5 % del eje con el cauce en el piso y ±3,333 % con el cauce en el tope. |
| DISPARO: punto de disparo | 0,60417 × K = 1,00695 | el 0,60417 es del método anterior, sin origen documentado; escalado 5/3 queda en 1,00695 del semirango, o sea al 60,417 % del borde de la franja: ±1,510 % del eje con el cauce en el piso y ±2,014 % con el cauce en el tope. |
| PISO: cauce mínimo | 0,03 | por debajo, el método se apaga. |
| TOPE: cauce máximo | 0,04 | por encima, la franja se recorta. |
| FIJO: franja recortada | TOPE/2 = 0,02 | la mitad del tope por lado: ±2 % del eje. |

El cauce es el ancho del rango de 15 h sobre el eje (cauce = 2 × semirango, con el semirango en logaritmo), así que PISO y TOPE se leen directo sobre el rango: con el cauce en 3 % el semirango es 1,5 % y la franja queda en ±2,5 %; con el cauce en 4 % el semirango es 2 % y la franja queda en ±3,333 %. El punto de disparo se mide igual, sobre el semirango: cae al 60,417 % de ese borde.

## La regla

1. Razón = SOXL / SOXS, con velas cerradas de 1 minuto.
2. Ventana de 15 h (900 velas de 1 minuto). Se toma el máximo y el mínimo de la razón (en logaritmo) y con ellos el semirango: (máximo − mínimo) / 2.
3. Eje = raíz de (máx × mín).
4. Franja variable: eje × (1 ± K × semirango), con K = 5/3. Con el cauce entre 3 % y 4 %, que es cuando el método opera, va de ±2,5 % a ±3,333 % del eje.
4b. Punto de disparo: eje × (1 ± DISPARO × semirango), con DISPARO = 0,60417 × K = 1,00695. Va al 60,417 % del borde de la franja: de ±1,510 % a ±2,014 % del eje en la zona en que el método opera.
5. Cauce: el ancho del rango de 15 h relativo al eje (2 × semirango). Es la medida que manda en el piso y en el tope: el método opera entre 3 % y 4 %. En el bloque del Executor y del Vigía sale como «Cauce: X %».
6. Piso: si el cauce baja de 3 %, el método se apaga y mantiene la posición.
7. Tope: si el cauce pasa de 4 %, la franja no crece más y se recorta a ±2 % del eje (eje × 1,02 y eje × 0,98).
8. Entre 3 % y 4 % de cauce manda la franja variable (que en esa zona va de ±2,5 % a ±3,333 % del eje).
9. La razón toca el punto de disparo de la franja que manda (±1,510 % del eje con el cauce en el piso, ±2,014 % con el cauce en el tope; con la recortada, el borde mismo, ±2 %): arriba cambia a SOXL (verde), abajo a SOXS (roja). Entre los dos puntos de disparo se mantiene la posición.
10. Comisión: 0,2 % por cambio.
11. Líneas de activación: donde el cauce llega al piso de 3 %, el rango de 15 h mide 3 % del eje; el monitor dibuja esas dos líneas a ±1,5 % del eje.
12. Líneas de tope: donde el cauce llega al tope de 4 %, el rango de 15 h mide 4 % del eje; el monitor dibuja esas dos líneas a ±2 % del eje. Es donde el rango llega al tope y la franja deja de crecer.

## Qué hace, en palabras simples

Vigila la razón SOXL / SOXS contra un eje que se mueve con el rango de las últimas 15 h. La franja se dibuja a 5/3 del semirango y el disparo va un poco más adentro, al 60,417 % de ese borde: si la razón sube hasta el punto de disparo de arriba, la posición pasa a la moneda verde (SOXL); si baja hasta el de abajo, a la moneda roja (SOXS); mientras esté entre los dos, no cambia. Con poco movimiento (cauce bajo 3 %) se apaga y mantiene lo que tenga; con mucho movimiento (cauce sobre 4 %) la franja no crece más y manda la recortada de ±2 %.

## Qué significa cada línea y color

- Blanca: la razón SOXL / SOXS, con velas cerradas de 1 minuto.
- Dorada brillante: el eje, la raíz de (máximo × mínimo) de la razón en las últimas 15 h, con velas cerradas de 1 minuto.
- Doradas apagadas (dos): la franja variable, eje × (1 ± K × semirango) con K = 5/3; con el cauce entre 3 % y 4 % va de ±2,5 % a ±3,333 % del eje. El disparo no está en ese borde sino al 60,417 % de él.
- Verdes (cuatro, en dos parejas con los mismos tonos): la pareja interna son los dos bordes de la franja llevados al eje, +2,5 % (verde vivo, la franja con el cauce en el piso) y +3,333 % (verde puro, la franja con el cauce en el tope); la pareja externa son la línea de activación a +1,5 % (verde vivo, el semirango con el cauce en el piso) y la línea de tope a +2 % (verde puro, el semirango con el cauce en el tope). Zona de la moneda verde: cruzarlas hacia arriba favorece a SOXL.
- Rojas (cuatro, en dos parejas con los mismos tonos): lo mismo por debajo del eje, −2,5 % y −3,333 % por dentro, activación a −1,5 % y tope a −2 % por fuera. Zona de la moneda roja: cruzarlas hacia abajo favorece a SOXS.

La activación marca el semirango de 1,5 %, justo donde el cauce llega al piso de 3 %: si el máximo y el mínimo de la ventana tocaran esas líneas, el método estaría en el borde de apagarse. El tope marca el semirango de 2 %, donde el cauce llega a 4 % y la franja deja de crecer.

La escala vertical mínima de cada gráfica es la de las líneas de tope; se abre solo lo necesario para que ninguna línea quede fuera.

## Resultados (historial completo)

Una sola medida, del 1-ago-2026 al 5-dic-2026, con velas de 1 minuto y comisión de 0,2 % por cambio. 1a y 2a son las dos mitades del historial, con el corte el 3-oct-2026 a las 12:00 UTC. Ojo: la medida se hizo con los parámetros anteriores del método (piso 5 %, tope 6,667 %, recorte a ±3,333 %); con los de ahora (piso 3 %, tope 4 %, franja a 5/3 del semirango y disparo al 60,417 % de ese borde) no está medida.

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

- `mercado/fondos/monitor-sox/monitor-sox.mjs`: función `metodoDoble` (franja variable de K = 5/3 del semirango, que va de ±2,5 % a ±3,333 % del eje; disparo a DISPARO = 0,60417 × K del semirango, al 60,417 % del borde de la franja; cauce, el ancho del rango, de 3 % a 4 %; piso 3 % y tope 4 %; franja recortada de ±2 % sobre el eje; líneas de activación a ±1,5 % y líneas de tope a ±2 % del eje dibujadas; la escala vertical mínima es la de las líneas de tope y se abre solo lo necesario para que nada quede fuera). Las bandas y la línea de la razón salen de velas cerradas de 1 minuto: 900 puntos en la ventana de 15 horas y 1440 en la de 1 día. En las dos ventanas (15 horas y 1 día), cada línea de referencia se prolonga en horizontal, con su último valor vigente, hasta el extremo derecho.
- `mercado/fondos/monitor-sox/index.html`: la sección «Doble franja», única sección de método del Monitor, con dos gráficas y sin texto explicativo: «15 horas» y «1 día», bajo el título único «Doble franja». Colores: eje en dorado brillante con la franja variable en dorado apagado; dos parejas verde-rojo con los mismos tonos, la interna (±2,5 en verde vivo / rojo vivo y ±3,333 en verde puro / rojo puro) y la externa (activación a ±1,5 % y tope a ±2 %, mismos colores).
- Las mismas constantes, en el mismo bloque, están en `bot-executor/executor.sh` (los dos programas de cálculo de la zona), `bot-vigia/worker.js`, `bot-vigia/vigia.mjs` y `mercado/fondos/monitor-sox/monitor-sox.mjs`. `bot-vigia/config.json` no lleva números del método: solo fuente, símbolos, ventana e historia extra.
