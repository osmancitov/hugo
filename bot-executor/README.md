# Executor

El programa de Osman para operar su cuenta desde su Debian. Un solo script, `executor.sh`, con bash, curl y openssl. Se arranca con `./executor.sh`. Todo lo suyo vive en esta carpeta y no toca el resto del repositorio. También corre en el teléfono con Termux: los pasos están en [TERMUX.md](TERMUX.md).

La versión va al lado del título: **v2.12**. Es numérica, nació en 0.01 y suma 0.01 por cada cambio del programa.

## El menú

1. **Actualizar**: instala la versión nueva del script y deja en el canal el resultado, con la versión en la que queda.
2. **Saldo**: primero la IP pública actual, para los permisos de la clave, después las monedas con saldo, de todas las billeteras, y al final, tras un renglón en blanco, los dos precios vivos (`SOXL` y `SOXS`) de la misma fuente del saldo: la marca de precio que queda en el canal junto a la hora.
3. **Comprar**: con el saldo en dólares, a precio de mercado.
4. **Vender**: cuál (verde o roja) y cuánto (todo o manual), a precio de mercado.
5. **Automático**: el monitor que opera solo.

El prompt de todos los menús es `ejecutar:`. Esc sale del menú principal y, en los submenús de comprar y vender, vuelve al anterior sin ejecutar nada. Ctrl+C sale desde cualquier parte. La lectura es tecla a tecla: un Esc solo se reconoce como salida y las flechas se ignoran.

## Comprar y vender

Siempre a mercado y siempre manuales. Montos: todo o una cantidad en dólares. Antes de cualquier orden real se valida con la orden de prueba y se muestra un resumen corto; solo se envía si él confirma con «y», y cualquier otra tecla cancela. Si el monto no llega al mínimo de la casa, el script dice cuál es el mínimo y no manda nada. Cada operación queda con su registro en el canal: lo comprado o vendido, el precio de verdad de la operación, la hora y los saldos.

## El automático

Se enciende desde la opción 5 y corre hasta que él lo para, hasta llegar al tope de cambios o hasta que una orden falla tres veces seguidas.

**La vuelta.** Una por minuto, pegada al :00. A los dos segundos se piden juntas las velas y los precios, y con eso se decide la zona. La vela del minuto en curso no entra: el rango de 15 h son las últimas 900 velas cerradas. Si la última vela que llega es la anterior, espera y vuelve a pedir hasta cinco veces; si se agotan, avisa al canal una vez cada 30 minutos y esa vuelta no decide ni opera. El saldo se lee en cada vuelta, con hasta 15 segundos de camino; las órdenes siguen con 5.

**El número del ciclo** sale de la tabla horneada más los cruces que llegaron después de su último punto: la misma cuenta que el monitor y la página, sin ramas. No se copia el contador del Vigía, que va un paso por detrás de los cruces que él mismo ya lista (15-dic-2026: el Executor decía 160 cuando el cruce que abría el 161 ya existía). Si la tabla no está o el Vigía no responde, usa el contador del Vigía tal cual; y si tampoco, el último número bueno que guardó, para no dejar nunca el renglón vacío.

**La pantalla** es el bloque del método, el mismo del Vigía: emoji de la zona, hora de la vela que decidió, la PR con sus dos puestos, el tiempo en la zona con su puesto, los dos precios en la línea L / S, la razón, el R/E, lo negociado en la hora, los dos movimientos, el próximo cambio y el saldo. La forma exacta está en [docs/metodo-sox.md](../docs/metodo-sox.md). Debajo queda el tope de seguridad, que corre por dentro sin mostrarse. Cuando el cruce queda más atrás que las 16 h de velas de la vuelta, la PR sale igual: el historial largo trae el precio de la ficha en la vela del cruce.

**En un cruce** vende lo que haya del color saliente y compra el nuevo con todo el saldo. El reporte va con títulos secos y el detalle sangrado debajo, uno por bloque: `Vendiendo rojo:` con lo vendido y la comisión, `Saldos:` con verde, rojo, USDT y BNB, un renglón en blanco, `Comprando verde:` igual que la venta, y al final `Estado actual:` con el verde, el rojo y la línea de alineación, cada uno en su renglón, más el `Holding`. La compra valida la lectura igual que la venta: si el USDT no alcanza o la venta aún no se refleja, espera cinco segundos y relee, hasta tres veces, antes de decir que no hay con qué comprar. El ciclo se mantiene hasta un cruce al color contrario; si solo tiene dólares, solo compra; si no hay nada que convertir, no hace nada.

**Los topes y las fallas.** Seis cambios en 15 horas, con venta y compra contando como uno; al llegar, para y avisa. Una orden fallida se reintenta y, a la tercera falla seguida, para y avisa con notificación, sonido y anotación. Antes de reintentar relee saldos, para no operar dos veces si la orden pasó y la respuesta se perdió. Los errores de saldo insuficiente o de mínimo no son falla: se narran como un paso normal.

**Cuando la clave o la IP dejan de pasar**, la pantalla muestra el mensaje de la casa tal cual llega, sin aviso propio de que la IP cambió, y debajo la IP actual, lista para pegar en la administración de la clave. El saldo se vuelve a pedir en cada vuelta: cuando una lectura sale bien, el aviso desaparece solo. Lo mismo en comprar, vender y el automático.

## El espejo en Slack

El programa arma el mismo bloque de la pantalla y lo publica él mismo en el canal del Executor, con el token de su bot: `chat.postMessage` para el mensaje nuevo y `chat.update` para el vivo. Mientras corre mantiene un mensaje vivo que se edita cuando la pantalla se redibuja. En un cruce, y en cada operación a mano, manda el bloque como mensaje propio y suelta el vivo, de modo que el canal queda estado, evento, estado.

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
3. Ejecución automática al cruce de la banda.

## Estilo

Textos cortos y etiquetas de una palabra. Sin emojis, salvo el círculo del reporte. Sin la palabra «Binance» en la salida. Decimales con coma y hora en 12 horas. Los submenús con la misma forma del menú principal.

## La regla de oro

Cada cambio al Executor necesita la autorización de Osman.
