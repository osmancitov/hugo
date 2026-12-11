# Proyecto Exec

La moneda verde, la moneda roja y el registro de cada cambio. Un fondo que opera entre SOXL y SOXS.

`movimientos.json` guarda el registro y sus datos. `generar.mjs` produce `index.html` y `exec.md`, y Pages lo ejecuta antes de empaquetar. La vista omite horas y pendientes por decisión del dueño, sin borrar esos datos de la fuente.

`ventanas.mjs` calcula el saldo realizado acumulando los movimientos cerrados hasta cada fecha de corte: un día, siete días y un mes calendario hacia atrás. No valora posiciones abiertas. Si no hay movimiento en un corte, conserva el saldo acumulado hasta ese día. Los porcentajes se redondean al entero, no las operaciones.

La ilustración es `recorrido.jpg`, sin recorte y comprimida al 75 %; es también la imagen de la página. Las barras históricas representan el 100 % del capital de cada movimiento, con un segmento a la derecha para el porcentaje: rojo las pérdidas, verde las ganancias, y el Inicio en verde completo.

Pruebas: `node --test pruebas/historial.mjs`, desde la raíz del repositorio.

## Asentar un cambio

La operación registrada es la de la moneda que se deja: el precio de compra es el de la entrada, guardado en `registros/posiciones/binance-spot`, y el precio de venta se calcula para que cuadre con el saldo avisado, con la comisión incluida.

```
node exec/registrar.mjs --activo SOXL --mercado stock --compra 42.52 --saldo-final 161 \
  --fecha AAAA-MM-DD --hora-compra HH:MM --hora-venta HH:MM
```

Con `--solo-mostrar` no escribe. El cálculo está en `operacion.mjs`. Una operación por aviso, desde el último saldo del registro. Después se actualiza `registros/posiciones/binance-spot` con la moneda nueva: su precio de entrada y la cantidad.

## Asentar con Instinct

Osmancito escribe en Slack «Asentar Exec» y adjunta su `registros/saldos.txt`. Con eso basta: del archivo salen el saldo final, las cantidades y los precios efectivos de entrada y salida, verificados contra las velas del momento. No se le pregunta nada, salvo que algo no se pueda deducir.

1. Deduce la operación del `saldos.txt`: saldo final, cantidades y precios efectivos, verificados contra las velas del momento.
2. La asienta con `registrar.mjs`, como arriba.
3. Actualiza `registros/posiciones/binance-spot`. Si un dato no se puede deducir, la moneda queda abierta y se completa al asentar su cierre en el próximo cambio.
4. Publica, verifica la página en vivo y responde con captura.

Reglas: solo se asientan operaciones completas, con entrada y salida; la moneda recién comprada queda abierta hasta su cierre. Solo se pregunta algo cuando no se puede deducir de sus saldos. La página muestra precios y saldos con dos decimales. Cada operación muestra el monto una sola vez: arriba la cuenta de la compra y la de la venta, y debajo una línea con el saldo inicial a la izquierda y el final a la derecha.
