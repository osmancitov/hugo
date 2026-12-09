# Método de estudio SOXL / SOXS

Método vigente desde el 6-dic-2026, fijado por el dueño. Es un estudio sobre una sola historia (1-ago a 5-dic-2026); no es una predicción. Se muestra en el Monitor SOX, sección «Doble franja», solo con las gráficas (la página no lleva texto explicativo; la explicación completa es este documento). No cambia las señales ni las lecturas del resto del Monitor.

## La regla

1. Razón = SOXL / SOXS, con velas cerradas de 1 minuto.
2. Ventana de 15 h (900 velas de 1 minuto). Se toma el máximo y el mínimo de la razón (en logaritmo).
3. Eje = raíz de (máx × mín).
4. Franja variable: eje ± 36,25 % del semi-rango. Su grosor es el ancho relativo al eje: (borde alto − borde bajo) / eje.
5. Piso de grosor 3 % (±1,5 % por lado): si el grosor es menor, el método se apaga y mantiene la posición.
6. Tope 4 % (±2 % por lado): si el grosor es mayor, la franja se recorta a una franja fija de ±2 % del eje (eje × 1,02 y eje × 0,98).
7. Entre 3 y 4 % de grosor manda la franja variable (cae entre ±1,5 y ±2 %).
8. La razón sobre el borde alto cambia a SOXL (verde); bajo el borde bajo, a SOXS (roja). Dentro de la franja se mantiene la posición.
9. Comisión: 0,2 % por cambio.
10. Líneas de activación: grosor 3 % equivale a un rango de 15 h de ~8,3 % del eje, o sea máx y mín a ±4,15 % del eje. El monitor dibuja esas dos líneas.
11. Líneas de tope: grosor 4 % equivale a un rango de 15 h de ~11 % del eje, o sea máx y mín a ±5,5 % del eje. El monitor dibuja esas dos líneas: donde el rango llega al tope y la franja deja de crecer.

## Qué hace, en palabras simples

Vigila la razón SOXL / SOXS contra un eje que se mueve con el rango de las últimas 15 h. Si la razón cruza el borde de arriba de la franja que manda, la posición pasa a la moneda verde (SOXL); si cruza el borde de abajo, pasa a la moneda roja (SOXS); mientras esté dentro, no cambia. Con poco movimiento (grosor bajo 3 %) se apaga y mantiene lo que tenga; con mucho movimiento (grosor sobre 4 %) la franja no crece más y manda la fija de ±2 %.

## Qué significa cada línea y color

- Blanca: la razón SOXL / SOXS, con velas cerradas de 1 minuto.
- Dorada brillante: el eje, la raíz de (máximo × mínimo) de la razón en las últimas 15 h, con velas cerradas de 1 minuto.
- Doradas apagadas (dos): la franja variable, eje ± 36,25 % del semi-rango de 15 h. Cuando el grosor está entre 3 y 4 %, estos bordes son los que mandan.
- Verdes (cuatro, en dos parejas con los mismos tonos): la pareja interna son los bordes fijos sobre el eje, +1,5 % (verde vivo) y +2 % (verde puro); la pareja externa son la línea de activación a +4,15 % (verde vivo) y la línea de tope a +5,5 % (verde puro). Zona de la moneda verde: cruzarlas hacia arriba favorece a SOXL.
- Rojas (cuatro, en dos parejas con los mismos tonos): lo mismo por debajo del eje, −1,5 % y −2 % por dentro, activación a −4,15 % y tope a −5,5 % por fuera. Zona de la moneda roja: cruzarlas hacia abajo favorece a SOXS.

La activación marca el rango de 15 h de ~8,3 %, justo donde el grosor llega al piso de 3 %: si el máximo y el mínimo de la ventana tocaran esas líneas, el método estaría en el borde de apagarse. El tope marca el rango de ~11 %, donde el grosor llega a 4 % y la franja deja de crecer.

La escala vertical mínima de cada gráfica es la de las líneas de tope; se abre solo lo necesario para que ninguna línea quede fuera.

## Resultados (historial completo)

Dos medidas de la misma historia, del 1-ago-2026 al 5-dic-2026, con comisión 0,2 %. 1a y 2a son las dos mitades del historial, con el corte en el 3-oct-2026.

### Estudio original, con velas de 15 minutos

Es el estudio que fijó los parámetros, medido con velas de 15 minutos cuando el método se afinó.

| Fricción | Total | 1a | 2a | Cambios |
|---|---|---|---|---|
| Sin retraso, sin desliz | +474,6 % | +42,3 | +303,8 | 164 |
| Sin retraso, desliz 0,2 % | +313,5 % | +23,4 | +235,1 | 164 |
| 1 vela de retraso, sin desliz | +190,0 % | +21,0 | +139,6 | 164 |
| 1 vela de retraso, desliz 0,2 % | +108,7 % | +5,2 | +98,4 | 164 |
| 1 vela de retraso, desliz 0,3 % | +77,0 % | −2,0 | +80,5 | 164 |

Referencias con las mismas fricciones (1 vela de retraso, desliz 0,2 %): sin piso ni tope −24,8 %; piso 3 % sin tope +75,0 %; franja fija ±1,75 % con piso 3 % +68,2 %.

### El método tal como corre hoy, con velas de 1 minuto

Medido con los mismos cálculos y los mismos parámetros que el estudio de 15 minutos, sin recalibrar: la ventana de 15 h son 900 velas de 1 minuto, y la franja, el piso y el tope son los afinados con velas de quince. Es la medida del método tal como corre hoy, no una puesta a punto: los valores de un minuto todavía no están calibrados.

| Fricción | Total | 1a | 2a | Cambios |
|---|---|---|---|---|
| Sin retraso, sin desliz | +170,1 % | +16,0 | +132,9 | 250 |
| Sin retraso, desliz 0,2 % | +63,6 % | −5,3 | +72,7 | 250 |
| 1 vela de retraso, sin desliz | +113,3 % | +12,2 | +90,1 | 250 |
| 1 vela de retraso, desliz 0,2 % | +29,2 % | −8,4 | +41,0 | 250 |
| 1 vela de retraso, desliz 0,3 % | +0,5 % | −17,2 | +21,4 | 250 |

Con velas de un minuto, una vela de retraso es un minuto; con el mismo retraso en tiempo (15 velas) las tres filas de retraso dan +56,1 % sin desliz, −5,5 % con 0,2 % y −26,5 % con 0,3 %.

Referencias con las mismas fricciones (1 vela de retraso, desliz 0,2 %): sin piso ni tope −5,0 %; piso 3 % sin tope +70,9 %; franja fija ±1,75 % con piso 3 % +17,1 %.

La tabla de un minuto sale de un cálculo que, corrido también con velas de quince, da +459,6 % / +305,1 / +193,2 / +112,3 / +80,6 y 161 cambios, entre 1 % y 4 % por debajo de la tabla publicada de 15 minutos, que se midió con su propio código; por eso las dos tablas no se restan como si fueran la misma vara.

## Aviso

- Una sola historia y muchas combinaciones probadas: el riesgo de sobreajuste es alto.
- El beneficio se concentra en la 2a mitad.
- El resultado depende de ejecutar en la vela que dispara: con 1 vela de retraso, el estudio de 15 minutos baja a menos de la mitad (+474,6 % a +190,0 %) y la medida de un minuto baja a dos tercios (+170,1 % a +113,3 %).
- El sobrepaso medio de la banda en la vela que dispara es 1,7 % del eje en el estudio de 15 minutos, así que allí el disparo no es fino; con velas de un minuto es 0,64 %, más fino pero más frecuente: 250 cambios contra 161.

## Lo que se probó y no funcionó

Suavizado, filtro de pendiente, salida a efectivo, cambio de ventana adaptable y una sola moneda. Ventana de 12 h con franja de 40 %: era la regla anterior de estudio. La ventana de 15 h es la zona estable.

## El nombre y el otro método

El método de este documento se llama «Doble franja» y es la sección de abajo del Monitor SOX. El método clásico de las gráficas de arriba (SOXL y SOXS en espejo) se llama «Espejo». Nombres fijados por el dueño el 6-dic-2026, sin la palabra «método».

## Dónde vive

- `mercado/fondos/monitor-sox/monitor-sox.mjs`: función `metodoDoble` (piso 3 % y tope 4 %, con las dos franjas fijas, la franja variable de 36,25 %, las líneas de activación a ±4,15 % y las líneas de tope a ±5,5 % del eje dibujados; la escala vertical mínima es la de las líneas de tope y se abre solo lo necesario para que nada quede fuera). Las bandas y la línea de la razón salen de velas cerradas de 1 minuto: 900 puntos en la ventana de 15 horas y 1440 en la de 1 día. En las dos ventanas (15 horas y 1 día), cada línea de referencia se prolonga en horizontal, con su último valor vigente, hasta el extremo derecho.
- `mercado/fondos/monitor-sox/index.html`: la sección «Doble franja», única sección de método del Monitor, con dos gráficas y sin texto explicativo: «15 horas» y «1 día», bajo el título único «Doble franja». Colores (6-dic-2026): eje en dorado brillante con la franja variable en dorado apagado; dos parejas verde-rojo con los mismos tonos, la interna (fijas ±1,5 en verde vivo / rojo vivo y ±2 en verde puro / rojo puro) y la externa (activación a ±4,15 % y tope a ±5,5 %, mismos colores).
