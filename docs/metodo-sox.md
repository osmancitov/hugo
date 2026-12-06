# Método de estudio SOXL / SOXS

Método vigente desde el 6-dic-2026, fijado por el dueño. Es un estudio sobre una sola historia (1-ago a 5-dic-2026); no es una predicción. Se muestra en el Monitor SOX, sección «Dos franjas: ±1,5 % y ±2 %». No cambia las señales ni las lecturas del resto del Monitor.

## La regla

1. Razón = SOXL / SOXS, con velas cerradas de 15 min.
2. Ventana de 15 h (60 velas). Se toma el máximo y el mínimo de la razón (en logaritmo).
3. Eje = raíz de (máx × mín).
4. Franja variable: eje ± 36,25 % del semi-rango. Su grosor es el ancho relativo al eje: (borde alto − borde bajo) / eje.
5. Piso de grosor 3 % (±1,5 % por lado): si el grosor es menor, el método se apaga y mantiene la posición.
6. Tope 4 % (±2 % por lado): si el grosor es mayor, la franja se recorta a una franja fija de ±2 % del eje (eje × 1,02 y eje × 0,98).
7. Entre 3 y 4 % de grosor manda la franja variable (cae entre ±1,5 y ±2 %).
8. La razón sobre el borde alto cambia a SOXL (verde); bajo el borde bajo, a SOXS (roja). Dentro de la franja se mantiene la posición.
9. Comisión: 0,2 % por cambio.
10. Líneas de activación: grosor 3 % equivale a un rango de 15 h de ~8,3 % del eje, o sea máx y mín a ±4,15 % del eje. El monitor dibuja esas dos líneas.

## Resultados (historial completo)

Estudio desde el 1-ago-2026, 15 min, comisión 0,2 %. 1a y 2a son las dos mitades del historial.

| Fricción | Total | 1a | 2a | Cambios |
|---|---|---|---|---|
| Sin retraso, sin desliz | +474,6 % | +42,3 | +303,8 | 164 |
| Sin retraso, desliz 0,2 % | +313,5 % | +23,4 | +235,1 | 164 |
| 1 vela de retraso, sin desliz | +190,0 % | +21,0 | +139,6 | 164 |
| 1 vela de retraso, desliz 0,2 % | +108,7 % | +5,2 | +98,4 | 164 |
| 1 vela de retraso, desliz 0,3 % | +77,0 % | −2,0 | +80,5 | 164 |

Referencias con las mismas fricciones (1 vela de retraso, desliz 0,2 %): sin piso ni tope −24,8 %; piso 3 % sin tope +75,0 %; franja fija ±1,75 % con piso 3 % +68,2 %.

## Aviso

- Una sola historia y muchas combinaciones probadas: el riesgo de sobreajuste es alto.
- El beneficio se concentra en la 2a mitad.
- El resultado depende de ejecutar en la vela que dispara: con 1 vela de retraso baja a menos de la mitad.
- El sobrepaso medio de la banda en la vela que dispara es 1,7 % del eje, así que el disparo no es fino.

## Lo que se probó y no funcionó

Suavizado, filtro de pendiente, salida a efectivo, cambio de ventana adaptable y una sola moneda. Ventana de 12 h con franja de 40 %: era la regla anterior de estudio. La ventana de 15 h es la zona estable.

## Dónde vive

- `mercado/fondos/monitor-sox/monitor-sox.mjs`: función `metodoDoble` (piso 3 % y tope 4 %, con las dos franjas, el rango de 15 h, la franja variable de 36,25 % y las líneas de activación a ±4,15 % del eje dibujados; escala vertical mínima de ±5 % del eje).
- `mercado/fondos/monitor-sox/index.html`: la sección «Dos franjas: ±1,5 % y ±2 %», única sección de método del Monitor (6-dic-2026: se quitaron la franja de 36,25 % sola, el piso 3 % sin tope y el mes en franjas de color).
