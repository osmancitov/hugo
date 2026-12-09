# Método de estudio SOXL / SOXS

Método vigente, fijado por el dueño. Es un estudio sobre una sola historia (1-ago a 5-dic-2026); no es una predicción. Se muestra en el Monitor SOX, sección «Doble franja», solo con las gráficas (la página no lleva texto explicativo; la explicación completa es este documento). No cambia las señales ni las lecturas del resto del Monitor.

## La regla

1. Razón = SOXL / SOXS, con velas cerradas de 1 minuto.
2. Ventana de 15 h (900 velas de 1 minuto). Se toma el máximo y el mínimo de la razón (en logaritmo) y con ellos el semi-rango: (máximo − mínimo) / 2.
3. Eje = raíz de (máx × mín).
4. Franja variable: eje ± 60,417 % del semi-rango de la ventana (en logaritmo, eje × exp(±0,604167 × semi-rango)). Con el grosor entre 3 % y 4 %, que es cuando el método opera, va de ±2,5 % a ±3,333 % del eje.
5. Grosor: el ancho relativo al eje de una franja de referencia a 36,25 % del semi-rango: (borde alto − borde bajo) / eje con esos bordes. Es la medida que manda en el piso y en el tope: el método opera entre 3 % y 4 %.
6. Piso: si el grosor baja de 3 %, el método se apaga y mantiene la posición.
7. Tope: si el grosor pasa de 4 %, la franja no crece más y se recorta a ±3,333 % del eje (eje × 1,033333 y eje × 0,966667).
8. Entre 3 y 4 % de grosor manda la franja variable (que en esa franja de rangos va de ±2,5 % a ±3,333 %).
9. La razón sobre el borde alto de la franja que manda cambia a SOXL (verde); bajo el borde bajo, a SOXS (roja). Dentro de la franja se mantiene la posición.
10. Comisión: 0,2 % por cambio.
11. Líneas de activación: grosor 3 % equivale a un rango de 15 h de ~8,3 % del eje, o sea máx y mín a ±4,15 % del eje. El monitor dibuja esas dos líneas.
12. Líneas de tope: grosor 4 % equivale a un rango de 15 h de ~11 % del eje, o sea máx y mín a ±5,5 % del eje. El monitor dibuja esas dos líneas: donde el rango llega al tope y la franja deja de crecer.

## Qué hace, en palabras simples

Vigila la razón SOXL / SOXS contra un eje que se mueve con el rango de las últimas 15 h. Si la razón cruza el borde de arriba de la franja que manda, la posición pasa a la moneda verde (SOXL); si cruza el borde de abajo, pasa a la moneda roja (SOXS); mientras esté dentro, no cambia. Con poco movimiento (grosor bajo 3 %) se apaga y mantiene lo que tenga; con mucho movimiento (grosor sobre 4 %) la franja no crece más y manda la recortada de ±3,333 %.

## Qué significa cada línea y color

- Blanca: la razón SOXL / SOXS, con velas cerradas de 1 minuto.
- Dorada brillante: el eje, la raíz de (máximo × mínimo) de la razón en las últimas 15 h, con velas cerradas de 1 minuto.
- Doradas apagadas (dos): la franja variable, eje ± 60,417 % del semi-rango de 15 h; con el grosor entre 3 y 4 % va de ±2,5 % a ±3,333 % del eje, y en esa zona estos bordes son los que mandan.
- Verdes (cuatro, en dos parejas con los mismos tonos): la pareja interna son los dos bordes de la franja llevados al eje, +2,5 % (verde vivo, la franja con el grosor en el piso) y +3,333 % (verde puro, la franja recortada con el grosor en el tope); la pareja externa son la línea de activación a +4,15 % (verde vivo) y la línea de tope a +5,5 % (verde puro). Zona de la moneda verde: cruzarlas hacia arriba favorece a SOXL.
- Rojas (cuatro, en dos parejas con los mismos tonos): lo mismo por debajo del eje, −2,5 % y −3,333 % por dentro, activación a −4,15 % y tope a −5,5 % por fuera. Zona de la moneda roja: cruzarlas hacia abajo favorece a SOXS.

La activación marca el rango de 15 h de ~8,3 %, justo donde el grosor llega al piso de 3 %: si el máximo y el mínimo de la ventana tocaran esas líneas, el método estaría en el borde de apagarse. El tope marca el rango de ~11 %, donde el grosor llega a 4 % y la franja deja de crecer.

La escala vertical mínima de cada gráfica es la de las líneas de tope; se abre solo lo necesario para que ninguna línea quede fuera.

## Resultados (historial completo)

Una sola medida, del 1-ago-2026 al 5-dic-2026, con velas de 1 minuto y comisión de 0,2 % por cambio. 1a y 2a son las dos mitades del historial, con el corte el 3-oct-2026 a las 12:00 UTC. Los parámetros son los de este documento: disparo variable a 60,417 % del semi-rango, recorte a ±3,333 %, piso 3 % y tope 4 %.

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

- `mercado/fondos/monitor-sox/monitor-sox.mjs`: función `metodoDoble` (franja variable de 60,417 % del semi-rango, que va de ±2,5 % a ±3,333 % del eje; grosor de 3 a 4 % con el 36,25 % del semi-rango; piso 3 % y tope 4 %; franja recortada de ±3,333 % sobre el eje; líneas de activación a ±4,15 % y líneas de tope a ±5,5 % del eje dibujadas; la escala vertical mínima es la de las líneas de tope y se abre solo lo necesario para que nada quede fuera). Las bandas y la línea de la razón salen de velas cerradas de 1 minuto: 900 puntos en la ventana de 15 horas y 1440 en la de 1 día. En las dos ventanas (15 horas y 1 día), cada línea de referencia se prolonga en horizontal, con su último valor vigente, hasta el extremo derecho.
- `mercado/fondos/monitor-sox/index.html`: la sección «Doble franja», única sección de método del Monitor, con dos gráficas y sin texto explicativo: «15 horas» y «1 día», bajo el título único «Doble franja». Colores: eje en dorado brillante con la franja variable en dorado apagado; dos parejas verde-rojo con los mismos tonos, la interna (±2,5 en verde vivo / rojo vivo y ±3,333 en verde puro / rojo puro) y la externa (activación a ±4,15 % y tope a ±5,5 %, mismos colores).
