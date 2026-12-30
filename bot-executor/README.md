# Executor

El programa de Osman para operar su cuenta desde su Debian. Un solo script, `executor.sh`, con bash, curl y openssl. Se arranca con `./executor.sh`. Todo lo suyo vive en esta carpeta y no toca el resto del repositorio. También corre en el teléfono con Termux: los pasos están en [TERMUX.md](TERMUX.md).

La versión va al lado del título: **v2.37**. Es numérica, nació en 0.01 y suma 0.01 por cada cambio del programa.

## El menú

1. **Actualizar**: instala la versión nueva del script y deja en el canal el resultado, con la versión en la que queda.
2. **Saldo**: las monedas con saldo, de todas las billeteras, y al final, tras un renglón en blanco, los dos precios vivos (`SOXL` y `SOXS`) de la misma fuente del saldo: la marca de precio que queda en el canal junto a la hora.
3. **Comprar**: con el saldo en dólares, a precio de mercado.
4. **Vender**: cuál (verde o roja) y cuánto (todo o manual), a precio de mercado.
5. **Reporte**: el monitor que mira sin arriesgar; corre el ciclo y publica el bloque como los otros, y no manda una sola orden.
6. **Auto**: el monitor que opera solo; aguanta hasta el cruce.
7. **Auto Stop**: el mismo monitor, que al cruce vende la ficha que sale y no compra la nueva; se queda fuera hasta que se arranque en Auto.
8. **exit**: cierra el programa y, si la terminal es suya, también la ventana.

El prompt de todos los menús es `ejecutar:`. Esc sale del menú principal y, en los submenús de comprar y vender, vuelve al anterior sin ejecutar nada. Ctrl+C sale desde cualquier parte. **exit** cierra el programa y la ventana de la terminal, pero solo cuando esa terminal es suya: si el programa lo lanzó un script, con nohup o quedó en segundo plano, cierra solo el programa y no toca la terminal. La lectura es tecla a tecla: un Esc solo se reconoce como salida y las flechas se ignoran.

## Comprar y vender

Siempre a mercado y siempre manuales. Montos: todo o una cantidad en dólares. Antes de cualquier orden real se valida con la orden de prueba y se muestra un resumen corto; solo se envía si él confirma con «y», y cualquier otra tecla cancela. Si el monto no llega al mínimo de la casa, el script dice cuál es el mínimo y no manda nada. Cada operación queda con su registro en el canal: lo comprado o vendido, el precio de verdad de la operación, la hora y los saldos.

## El automático

Se enciende desde la opción 5, la 6 o la 7 y corre hasta que él lo para, hasta llegar al tope de cambios o hasta que una orden falla tres veces seguidas.

**Las tres formas.** Hacen la misma vuelta y publican el mismo bloque. **Reporte** (opción 5) no opera: no manda una sola orden a la casa ni toca estado de posición; sirve para mirar sin arriesgar, y el cruce solo queda dicho en pantalla y en el registro. Las otras dos, en cada cruce, venden lo que haya del color saliente (si la cantidad redondeada pasa el mínimo), con los mismos topes y los mismos reintentos. **Auto** (opción 6) compra el nuevo con todo y la posición aguanta hasta el cruce, como el ciclo que miden el Monitor y el Vigía. **Auto Stop** (opción 7) vende y no compra: se queda fuera del ciclo nuevo y no vuelve a entrar hasta que se arranque el programa en Auto. Deja su marca en `keys/.fuera`, un archivo suyo que no toca los otros estados, y esa marca solo anota `· fuera` la línea del cruce. El estado del parte no sale de la marca sino del saldo real de cada vuelta: con la ficha del ciclo por encima del mínimo operable cuenta como dentro y el renglón `PR/max` muestra sus números; sin esa ficha dice `PR/max: fuera`, porque la PR de un ciclo que no tiene no es suya; y si la lectura de saldos falla, el renglón deja el guion y no afirma ni dentro ni fuera. El título de pantalla muestra `Executor v2.37`; el bloque empieza con el emoji solo, una línea en blanco y los datos desde la fecha y la hora. Los renglones van juntos dentro de cada grupo; solo se deja una línea en blanco entre grupos. Al final, después del saldo y una línea en blanco, va `Executor v2.37 · <modo>`.

**La vuelta.** Una por minuto, pegada al :00. A los dos segundos se piden juntas las velas y los precios. El rango sigue siendo de 900 velas cerradas de 1 minuto. Se guardan en `keys/.velas-SOXLBUSDT` y `keys/.velas-SOXSBUSDT` los cierres que permiten reproducir la misma página de hasta 1.000 velas. Normalmente se pide solo el nuevo cierre por par y, si ya llegó, la vela abierta, que indica el largo de la página pero no entra en la cuenta. Si hay un hueco, el archivo no sirve, o la vela sigue atrasada, se vuelve a la página completa y a los mismos reintentos. Si aun así no llega la vela, esa vuelta no decide ni opera.

**Lecturas.** Una vuelta con saldo disponible y sin cruce hace seis consultas: dos de velas, dos de precio (una por ficha y por separado), una del saldo y una de `cruces.json` para el número de ciclo. Para valorar el saldo se usan los mismos precios que muestra L/S. Si falla uno se vuelve a pedir solo ese precio; en un cruce se conservan las lecturas separadas justo antes de decidir si se opera. El programa no consulta ni agrega la IP pública al parte. La lectura del saldo y las comprobaciones de la operación siguen siendo las mismas.

**El número de ciclo y `t`.** El número se toma de `cruces.json` en cada vuelta; si el color local no coincide con el último publicado, el Executor le suma uno. Si falla la lectura usa lo que guardó. El historial largo que reconstruye `t` y el precio del cruce se sigue pidiendo al entrar, al cumplirse 30 minutos desde la última lectura larga válida o en la primera vuelta sin un cruce nuevo después de un cruce. No se cambia ese ritmo porque podría cambiar el número que muestra el parte.

**La pantalla.** Muestra la zona, la hora de la vela, el número del ciclo, G, PR/max, C/S (Cruce / Salida), M/Q (movimiento / monto), V (el movimiento de la hora contra sus dos normas), Rank, T, L/S y saldo. El renglón `PR/max` sale del saldo real de la vuelta (v2.37): la ficha del ciclo por encima del mínimo operable (5 USDT) cuenta como dentro y el renglón lleva sus números; sin esa ficha dice `fuera`; si la lectura de saldos falla, deja el guion. El máximo es el mayor cierre dentro del ciclo de la ficha; queda en `keys/.prmax` con el minuto del cruce. Se limpia al cambiar de ciclo. Un archivo viejo que solo identifica el color no se toma como máximo del ciclo nuevo. La forma exacta está en [docs/metodo-sox.md](../docs/metodo-sox.md).

**En un cruce** vende lo que haya del color saliente y compra el nuevo con todo el saldo. El reporte va con títulos secos y el detalle sangrado debajo, uno por bloque: `Vendiendo rojo:` con lo vendido y la comisión, `Saldos:` con verde, rojo, USDT y BNB, un renglón en blanco, `Comprando verde:` igual que la venta, y al final `Estado actual:` con el verde, el rojo y la línea de alineación, cada uno en su renglón, más el `Holding`. La compra valida la lectura igual que la venta: si el USDT no alcanza o la venta aún no se refleja, espera cinco segundos y relee, hasta tres veces, antes de decir que no hay con qué comprar. El ciclo se mantiene hasta un cruce al color contrario; si solo tiene dólares, solo compra; si no hay nada que convertir, no hace nada.

**La S del renglón C/S.** Es el PR máximo del ciclo menos el 4 % de (100 + PR máximo): el 4 % del precio máximo, en puntos de PR. Se calcula y se muestra en los tres modos, y no dispara ninguna venta en ninguno: es un número del parte, no una orden. Sin PR máximo del ciclo (el cruce no se alcanza a identificar) el renglón dice `sin máximo` en vez de dejar el hueco. Compara los valores del parte, que ya llevan el descuento de entrada de 0,4 puntos; no lo descuenta de nuevo.

**La C.** Es la distancia al cruce en la escala del PR y se mueve cada minuto: no se compara con el PR, porque el cruce se detecta en la razón tocando el borde de la banda. Aplica el desplazamiento estimado de la ficha desde el precio actual y lo expresa respecto del precio de entrada: `PR + (100 + PR + 0,4) × d`, con `d` en fracción (por ejemplo, `−0,099` para `−9,9 %`). Supone que ambas fichas se mueven el mismo porcentaje en sentidos opuestos.

Si instalas el Executor en más de un aparato, ejecuta el modo en uno solo por cuenta.

**Los topes y las fallas.** Seis cambios en 15 horas, con venta y compra contando como uno; al llegar, para y avisa. Una orden fallida se reintenta y, a la tercera falla seguida, para y avisa con notificación, sonido y anotación. Antes de reintentar relee saldos, para no operar dos veces si la orden pasó y la respuesta se perdió. Los errores de saldo insuficiente o de mínimo no son falla: se narran como un paso normal.

**Cuando falla la lectura de saldo**, el parte dice `Saldo: no disponible`, deja una línea en blanco y muestra solo el mensaje de Binance, tal como llega, sin anteponer el código (`Invalid API-key, IP, or permissions for action.`). Si la respuesta trae texto pero no un mensaje de Binance, conserva ese texto; si no hubo respuesta, indica `sin respuesta`. Los errores de órdenes siguen mostrando el mensaje de la API sin traducirlo.

**El rechazo -2015 tiene su propio aviso** (desde v2.33; formato del parte ajustado en v2.34). Binance usa `-2015` para rechazos por clave API, IP o permisos, con un mensaje que no permite separar esas causas. Por eso, ante cualquier `-2015`, el parte muestra solo el mensaje de Binance, luego una línea en blanco y después `IP verificar`. La voz sigue como estaba; la frase queda dentro del reporte que se edita, no como mensaje propio ni como corte del vivo. Es un aviso para revisar la IP, no una confirmación de que esa sea la única causa. `-2014` (formato de clave inválido) y `-1022` (firma inválida) no disparan el aviso. No cuenta como falla de orden ni detiene el programa; el cruce de ese minuto se pierde como cuando no hay lectura. Cuando la lectura vuelve, el parte dice `IP verificada` una vez, sin voz ni mensaje propio. Fuente: [errores de Binance Spot](https://developers.binance.com/en/docs/products/spot/errors).

## El espejo en Slack

El título de pantalla sigue mostrando `Executor v2.37`. El bloque de Slack empieza con el emoji solo, en su propia línea, una línea en blanco y luego los datos desde la fecha y la hora. Los renglones van juntos dentro de cada grupo; solo se deja una línea en blanco entre grupos. Después del saldo y otra línea en blanco, cierra con `Executor v2.37 · <modo>`. El programa arma el mismo bloque que muestra en pantalla y lo publica él mismo en el canal del Executor, con el token de su bot: `chat.postMessage` para el mensaje nuevo y `chat.update` para el vivo. Mientras corre mantiene un mensaje vivo que se edita cuando la pantalla se redibuja. En un cruce, y en cada operación a mano, manda el bloque como mensaje propio y suelta el vivo, de modo que el canal queda estado, evento, estado. El aviso de IP queda dentro del bloque normal, que se sigue editando en vivo.

El token vive en `keys/.slack-token`, se lee de ahí y nunca se imprime ni entra al repo; su ruta se puede cambiar con la variable `EXECUTOR_SLACK_TOKEN_FILE`. El id del mensaje vivo se guarda al lado, en `keys/.slack-ts`: con ese id edita el mismo mensaje y, si el archivo falta o Slack responde que el mensaje ya no existe, publica uno nuevo y guarda el suyo.

Sin token el programa funciona igual: el parte sigue saliendo por la ruta `/aviso` del Worker del Vigía, como antes, y en pantalla avisa una vez que falta el token. La llave de ese camino, si se usa, vive en `keys/.aviso-clave`, se genera en el aparato y de ahí no sale; del lado de la nube solo queda su huella.

Las operaciones a mano también dejan su registro. Al pedir el saldo va al canal el mismo texto de la pantalla, con su hora. Al comprar o vender va lo que se hizo: cuánto, a qué precio, a qué hora, la comisión y los saldos de antes y de después. Si la operación no se hizo, va el motivo tal cual lo dio la casa.

## Actualizar

Pregunta a la API de GitHub cuál es el commit más reciente del archivo y baja el contenido fijado a ese commit. Revisa la sintaxis antes de instalar; si viene con errores, no la instala. Si el contenido es igual al local, solo muestra la marca de la copia. Si instala, deja la anterior en `registros/executor.sh.respaldo` y se reinicia solo con la versión nueva. Las cuatro salidas (ya está al día, no pude bajar, vino con errores, quedó instalada) dejan su mensaje en el canal con la hora. El aviso de vivo de la versión anterior se apaga y arranca el nuevo, para que la notificación salga con el código de ahora.

## Claves

Viven solo en `keys/`, junto al script: `.binance-api-key`, `.binance-secret-key`, `.slack-token` y, si se usa el camino del Vigía, `.aviso-clave`. Nunca se imprimen, nunca entran al repositorio y nunca van al chat. La clave de la casa de cambio lleva permisos de lectura y de operar al contado, nunca de retiro. El token de Slack es el del bot del Executor: sirve para publicar y editar en su canal; si se pierde el aparato, se revoca y se hace otro.

## Registros

`saldos.txt` y `tiempos.txt` viven en `registros/`, en el aparato y nunca en el repositorio. Cada cambio queda anotado con sus saldos de antes y de después, y cada lectura fallida con el código y el mensaje exactos de la casa, la hora y el desfase del reloj. `tiempos.txt` guarda las consultas que pasan de dos segundos y las que fallan, con las últimas 50 líneas.

## Etapas

1. Solo lectura: saldo y actualizar.
2. Vender y comprar manuales.
3. Ejecución automática al cruce de la banda, en tres modos: Reporte, Auto y Auto Stop.

## Estilo

Textos cortos y etiquetas de una palabra. Sin emojis, salvo el círculo del reporte. Sin la palabra «Binance» en la salida. Decimales con coma y hora en 12 horas. Los submenús con la misma forma del menú principal.

## La regla de oro

Cada cambio al Executor necesita la autorización de Osman.
