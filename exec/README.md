# Proyecto Exec

La moneda verde, la moneda roja y el registro de cada cambio. Un fondo que opera entre SOXL y SOXS.

`movimientos.json` guarda el registro y sus datos. `generar.mjs` produce `index.html`, `exec.md` y `participacion.json` (la serie de saldos, un punto por movimiento con su hora), y Pages lo ejecuta antes de empaquetar. La vista omite horas y pendientes por decisión del dueño, sin borrar esos datos de la fuente.

`ventanas.mjs` calcula el saldo realizado acumulando los movimientos cerrados hasta cada fecha de corte: un día, siete días y un mes calendario hacia atrás. No valora posiciones abiertas. Si no hay movimiento en un corte, conserva el saldo acumulado hasta ese día. Los porcentajes se redondean al entero, no las operaciones.

Las tres ventanas se calculan **al abrir la página, contra la fecha de hoy**, no contra el último asiento: el día es hoy contra ayer, la semana contra el saldo de hace siete días y el mes contra el de hace un mes calendario. El mismo `ventanas.mjs` corre en el navegador con la fecha de hoy, y la página trae ya escritas las ventanas del último asiento por si el navegador no ejecuta el guion. Por eso la página no se regenera cada día: solo cuando hay un movimiento nuevo.

La ilustración es `recorrido.jpg`, sin recorte y comprimida al 75 %; es también la imagen de la página. Las barras históricas representan el 100 % del capital de cada movimiento, con un segmento a la derecha para el porcentaje: rojo las pérdidas, verde las ganancias, y el Inicio en verde completo.

Pruebas: `node --test pruebas/historial.mjs pruebas/exec-ventanas.mjs pruebas/exec-registro.mjs`, desde la raíz del repositorio.

## Asentar un cambio

La operación registrada es la de la moneda que se deja: el precio de compra es el de la entrada, guardado en `registros/posiciones/binance-spot`, y el precio de venta se calcula para que cuadre con el saldo avisado, con la comisión incluida.

```
node exec/registrar.mjs --activo SOXL --mercado stock --compra 42.52 --saldo-final 161 \
  --fecha AAAA-MM-DD --hora-compra HH:MM --hora-venta HH:MM
```

Con `--solo-mostrar` no escribe. El cálculo está en `operacion.mjs`.

Cuando la salida no fue por cruce, el asiento lo dice: `--tipo manual` (o `parcial`, `abortado`) y `--nota "..."` quedan en el registro, y la vista los muestra con su etiqueta y la nota. Una operación por aviso, desde el último saldo del registro. Después se actualiza `registros/posiciones/binance-spot` con la moneda nueva: su precio de entrada y la cantidad.

## El registro viene del Trade History

La fuente es el Trade History de Binance, en captura. La unidad es la **operación, no la ejecución**: las filas del mismo par y del mismo segundo son pedazos de una sola orden y van como un solo asiento, con la cantidad y el USDT de todas sus ejecuciones guardados en `ejecuciones`. El saldo después de cada operación es la **wallet en USDT después de la venta**, incluido el USDT que la compra no gastó; el cambio es ese saldo menos el anterior. Las comisiones van en BNB, fuera del USDT. Entran todas las operaciones, también las que cierran en pérdida: el historial es el registro, no la racha.

La cadena arranca del USDT exacto del cierre del 9-dic (`188,0141028`, de su `saldos.txt`; el asiento lo muestra como 188,01) y termina en 198,08, el saldo que avisa Executor.

## Movimientos pequeños

Además de las operaciones completas se asientan los movimientos pequeños: una venta o compra parcial, un ciclo abortado y una salida manual. Cada uno es un asiento más del registro, con su fecha, su hora, su cambio y el saldo de la wallet después; así las ventanas y la futura gráfica de participación cuentan con todos los puntos, no solo con las operaciones grandes. La vista los muestra con su etiqueta (Parcial, Ciclo abortado, Salida manual) y sin precios de compra y venta.

Osmancito los manda **una línea por movimiento**:

```
12 dic 14:20 · saldo 191,40 · vendí la mitad del verde
```

fecha y hora · saldo de la wallet después del movimiento · qué pasó (la nota es opcional). El saldo es el único dato que no se puede deducir; el cambio y el porcentaje salen de él y del último saldo asentado.

```
node exec/movimiento.mjs --tipo parcial --saldo-final 191.40 --fecha 2026-12-12 --hora 14:20 \
  --nota "vendí la mitad del verde" [--activo SOXL --mercado stock] [--solo-mostrar]
```

`--tipo` es `parcial`, `abortado` o `manual`. Con `--solo-mostrar` no escribe. Después se publica y se verifica en vivo, igual que una operación completa.

## Asentar con Instinct

Osmancito escribe en Slack «Asentar Exec» y adjunta su `registros/saldos.txt`. Con eso basta: del archivo salen el saldo final, las cantidades y los precios efectivos de entrada y salida, verificados contra las velas del momento. No se le pregunta nada, salvo que algo no se pueda deducir.

1. Deduce la operación del `saldos.txt`: saldo final, cantidades y precios efectivos, verificados contra las velas del momento.
2. La asienta con `registrar.mjs`, como arriba.
3. Actualiza `registros/posiciones/binance-spot`. Si un dato no se puede deducir, la moneda queda abierta y se completa al asentar su cierre en el próximo cambio.
4. Publica, verifica la página en vivo y responde con captura.

Reglas: solo se asientan operaciones completas, con entrada y salida; la moneda recién comprada queda abierta hasta su cierre. Solo se pregunta algo cuando no se puede deducir de sus saldos. La página muestra precios y saldos con dos decimales. Cada operación muestra el monto una sola vez: arriba la cuenta de la compra y la de la venta, y debajo una línea con el saldo inicial a la izquierda y el final a la derecha.
