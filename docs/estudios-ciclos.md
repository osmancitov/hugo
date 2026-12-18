# Estudios de los ciclos SOX (18-dic-2026)

Todos los números de esta tanda salen de un solo archivo publicado: `mercado/fondos/monitor-sox/curvas-todas.json`. Trae, por cada ciclo desde el cero del 23-jun-2026, su instante de apertura, la zona, el precio de entrada (`p0`), la duración en minutos y la serie de PR minuto a minuto. Lo hornea `.github/tabla-cruces.mjs` con velas de 1 minuto de Binance (`SOXLBUSDT` y `SOXSBUSDT`), ventana de 900 velas, banda fija del 4 % y 0,4 de fricción. Se rehace solo, una vez al día, así que el archivo siempre está a un día de distancia como mucho.

El resultado de un ciclo es el último punto de su serie de PR. El ciclo 164 cerró el 18-dic-2026 a la 1:26 de Caracas y en el archivo todavía figura abierto: su resultado final es 29,13, valorado con el cierre de SOXL en la vela del cruce (40,93 contra un `p0` de 31,60). Con eso, la muestra son 164 ciclos cerrados que suman 214,61 puntos.

Los 8 grandes, por resultado: 37,48 · 36,26 · 29,30 · 29,13 · 28,71 · 28,66 · 21,50 · 18,96, que juntos suman 230,00. Los otros 156 suman −15,39.

Cómo se repite cada estudio, siempre sobre esa misma lista:

- **Resultado y grandes**: sumar el último punto de cada ciclo; los ocho mayores son los grandes.
- **Barrido de duración**: quedarse con los ciclos cuya duración supera el umbral y sumar sus resultados. Con 0 h son los 164 (214,61); con 18 h quedan 73 y 501,33, que es el máximo del barrido.
- **Entrada tardía por tiempo**: entrar en el minuto T y salir al cierre. El precio de entrada es el PR de ese minuto y el resultado se valora como (1 + (PR_fin + 0,4)/100) / (1 + (PR_T + 0,4)/100) − 1, menos 0,4 de fricción.
- **Entrada por nivel**: entrar en el primer minuto en que el PR alcanza X puntos y salir al cierre, con la misma valoración. Los ciclos que nunca llegan a X no se operan.
- **Salidas por hora**: entrar al arranque y salir en la hora N si el PR está por debajo del arranque (regla A) o si no ha subido X puntos desde él (regla B). Si la condición no se cumple en ese minuto, se aguanta hasta el cierre.

Los guiones con los que se hicieron las cuentas eran programas sueltos de Python fuera del repositorio y no quedaron versionados. Lo que hay que conservar es el método de arriba y el archivo de datos, que se mantiene solo.
