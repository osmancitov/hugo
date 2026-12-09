# Proyecto Exec

La moneda verde, la moneda roja y el registro de cada cambio.

`movimientos.json` conserva el registro y sus datos conocidos. `generar.mjs` produce `index.html` y `exec.md`; la publicación de Pages lo ejecuta antes de empaquetar. La vista omite horas y pendientes por decisión de Osmancito, sin borrar esos datos de la fuente.

`ventanas.mjs` calcula el saldo realizado acumulando movimientos cerrados hasta cada fecha de corte. No valora posiciones abiertas. Usa el último cierre registrado como extremo: un día, siete días y un mes calendario hacia atrás. Si no hay movimiento en un corte, conserva el saldo realizado acumulado hasta ese día. Los porcentajes se redondean al entero, no las operaciones. El día actual incluye todos sus cierres.

La ilustración es `recorrido.jpg`, sin recorte ni redimensionamiento y comprimida al 75 %. Es también la imagen de preview de la página.

Pruebas: `node --test pruebas/historial.mjs`, desde la raíz del repositorio.

Las barras históricas completas representan el 100% del capital de cada movimiento. La base amarilla lleva a la derecha un segmento del porcentaje registrado: rojo para pérdidas y verde para ganancias. Inicio usa verde completo.

Para asentar un cambio de moneda: el aviso llega como «cambio de verde a rojo, saldo: N» (o de rojo a verde). La operación registrada es la de la moneda que se deja: el precio de compra es el de la entrada (guardado en `registros/posiciones/binance-spot`) y el precio de venta se calcula para que cuadre con el saldo avisado, con la comisión ya incluida. `node exec/registrar.mjs --activo SOXL --mercado stock --compra 42.52 --saldo-final 161 --fecha AAAA-MM-DD --hora-compra HH:MM --hora-venta HH:MM` (con `--solo-mostrar` no escribe). El cálculo está en `operacion.mjs`. Una operación por aviso, desde el último saldo del registro. Después se actualiza `registros/posiciones/binance-spot` con la moneda nueva: su precio de entrada y la cantidad.

## Asentar con Instinct

Para asentar, Osmancito escribe en su Slack con Instinct «Asentar Exec» y adjunta su `registros/saldos.txt`. Con eso basta: del archivo salen el saldo final, las cantidades y los precios efectivos de entrada y salida, que se verifican contra las velas del momento; no se le pregunta nada, salvo que algo no se pueda deducir (acordado el 8-dic-2026, por lo menos una vez al día). Quien recibe ese mensaje lee este README y sigue este procedimiento:

1. Deduce la operación del `saldos.txt`: saldo final, cantidades y precios efectivos de entrada y salida, verificados contra las velas del momento.
2. Asienta la operación con `node exec/registrar.mjs` (saldo del archivo), como en «Para asentar un cambio de moneda».
3. Actualiza `registros/posiciones/binance-spot` con la moneda nueva. Si un dato no se puede deducir, la moneda queda abierta y se completa al asentar su cierre en el próximo cambio.
4. Publica, verifica la página en vivo y responde con captura.

Reglas:

- Solo se asientan operaciones completas: con entrada y salida. La moneda recién comprada queda abierta hasta su cierre en el próximo cambio.
- Solo se le pregunta algo cuando no se puede deducir de sus saldos.
- La página muestra precios y saldos con dos decimales (32,80 y 161,64).
- Cada operación muestra el monto una sola vez: arriba la cuenta de la compra y la de la venta (cantidad × precio), y debajo una sola línea con el saldo inicial a la izquierda y el saldo final a la derecha. El Inicio conserva su saldo.
