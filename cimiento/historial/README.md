# Proyecto Cimiento

Aprender el oficio y construir las herramientas. Proyecto cerrado el 7-dic-2026: su saldo pasó al proyecto Exec y este registro no crece más.

`movimientos.json` guarda el registro y sus datos. `generar.mjs` produce `index.html` y `historial.md`, y Pages lo ejecuta antes de empaquetar. La vista omite horas y pendientes por decisión del dueño, sin borrar esos datos de la fuente.

`ventanas.mjs` calcula el saldo realizado acumulando los movimientos cerrados hasta cada fecha de corte: un día, siete días y un mes calendario hacia atrás. No valora posiciones abiertas. Si no hay movimiento en un corte, conserva el saldo acumulado hasta ese día. Los porcentajes se redondean al entero, no las operaciones. Las cifras aproximadas siguen marcadas en los datos y se indican una vez en la vista.

La ilustración es `recorrido.jpg`, sin recorte y comprimida al 75 %; es también la imagen de la página. Las barras representan el 100 % del capital de cada movimiento, con un segmento a la derecha para el porcentaje: rojo las pérdidas, verde las ganancias, y el Inicio en verde completo. Un movimiento sin porcentaje registrado no recibe una barra calculada a partir del precio.

Pruebas: `node --test pruebas/historial.mjs`, desde la raíz del repositorio.

## Cantidades

Cada operación con precios lleva `cantidad` y `cantidad_origen`. En la página, Compra y Venta muestran arriba la operación (cantidad × precio) y abajo su monto en dólares. Las cantidades de AVGO y GLWB las informó el dueño; la de GME sale de lo invertido entre el precio de compra; las anteriores son derivadas, saldo anterior entre precio de compra. NVIDIA no tiene precios y no lleva cantidad.

## Añadir una operación

Ya no se añaden: el proyecto está cerrado. El procedimiento quedó en `registrar.mjs` y `operacion.mjs`, con el saldo final y el precio de compra como datos de entrada.
