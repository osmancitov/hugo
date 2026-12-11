# Executor

El programa de Osman para operar su cuenta desde su Debian. Un solo script, `executor.sh`, con bash, curl y openssl. Se arranca con `./executor.sh`. Todo lo suyo vive en esta carpeta y no toca el resto del repositorio. También corre en el teléfono con Termux: los pasos están en [TERMUX.md](TERMUX.md).

La versión va al lado del título: **v1.75**. Es numérica, nació en 0.01 y suma 0.01 por cada cambio del programa.

## El menú

1. **IP**: la IP pública actual, para los permisos de la clave.
2. **Saldo**: las monedas con saldo, de todas las billeteras.
3. **Actualizar**: instala la versión nueva del script.
4. **Comprar**: con el saldo en dólares, a precio de mercado.
5. **Vender**: cuál (verde o roja) y cuánto (todo o manual), a precio de mercado.
6. **Automático**: el monitor que opera solo.

El prompt de todos los menús es `ejecutar:`. Esc sale del menú principal y, en los submenús de comprar y vender, vuelve al anterior sin ejecutar nada. Ctrl+C sale desde cualquier parte. La lectura es tecla a tecla: un Esc solo se reconoce como salida y las flechas se ignoran.

## Comprar y vender

Siempre a mercado y siempre manuales. Montos: todo o una cantidad en dólares. Antes de cualquier orden real se valida con la orden de prueba y se muestra un resumen corto; solo se envía si él confirma con «y», y cualquier otra tecla cancela. Si el monto no llega al mínimo de la casa, el script dice cuál es el mínimo y no manda nada.

## El automático

Se enciende desde la opción 6 y corre hasta que él lo para, hasta llegar al tope de cambios o hasta que una orden falla tres veces seguidas.

**La vuelta.** Una por minuto, pegada al :00. A los dos segundos se piden juntas las velas y los precios, y con eso se decide la zona. La vela del minuto en curso no entra: el rango de 15 h son las últimas 900 velas cerradas. Si la última vela que llega es la anterior, espera y vuelve a pedir hasta cinco veces; si se agotan, avisa al canal una vez cada 30 minutos y esa vuelta no decide ni opera. El saldo se lee en cada vuelta, con hasta 15 segundos de camino; las órdenes siguen con 5.

**La pantalla** es el bloque del método, el mismo del Vigía: emoji de la zona, hora de la vela que decidió, la PR con sus dos puestos, el tiempo en la zona con su puesto, los dos precios en la línea L / S, la razón, el R/E, lo negociado en la hora, los dos movimientos, el próximo cambio y el saldo. La forma exacta está en [docs/metodo-sox.md](../docs/metodo-sox.md). Debajo queda el tope de seguridad, que corre por dentro sin mostrarse.

**En un cruce** vende lo que haya del color saliente y compra el nuevo con todo el saldo. La compra valida la lectura igual que la venta: si el USDT no alcanza o la venta aún no se refleja, espera cinco segundos y relee, hasta tres veces, antes de decir que no hay con qué comprar. Si está dormido no opera; si solo tiene dólares, solo compra; si no hay nada que convertir, no hace nada.

**Los topes y las fallas.** Seis cambios en 15 horas, con venta y compra contando como uno; al llegar, para y avisa. Una orden fallida se reintenta y, a la tercera falla seguida, para y avisa con notificación, sonido y anotación. Antes de reintentar relee saldos, para no operar dos veces si la orden pasó y la respuesta se perdió. Los errores de saldo insuficiente o de mínimo no son falla: se narran como un paso normal.

**Cuando la clave o la IP dejan de pasar**, la pantalla dice «Cambió la IP» y debajo la IP nueva, lista para pegar en la administración de la clave. Avisa una sola vez y corto. Solo cuenta el rechazo real de la casa: un error transitorio es «Saldo: no disponible», con el motivo debajo, y desaparece en cuanto una lectura sale bien. La IP se lee siempre que se pueda, salvo cuando el motivo es la IP misma.

## El espejo en Slack

El programa arma el mismo bloque de la pantalla y lo manda por la ruta `/aviso` del Worker del Vigía, que solo publica o edita. Mientras corre mantiene un mensaje vivo que se refresca cuando la pantalla se redibuja. En un cruce y al cambiar la IP manda el bloque como mensaje propio y suelta el vivo, de modo que el canal queda estado, evento, estado, evento.

La llave del aviso vive en `keys/.aviso-clave`, se genera en el aparato y de ahí no sale; del lado de la nube solo queda su huella. Sin llave registrada no manda nada y no estorba.

## Actualizar

Pregunta a la API de GitHub cuál es el commit más reciente del archivo y baja el contenido fijado a ese commit. Revisa la sintaxis antes de instalar; si viene con errores, no la instala. Si el contenido es igual al local, solo muestra la marca de la copia. Si instala, deja la anterior en `registros/executor.sh.respaldo` y se reinicia solo con la versión nueva.

## Claves

Viven solo en `keys/`, junto al script: `.binance-api-key`, `.binance-secret-key` y `.aviso-clave`. Nunca se imprimen, nunca entran al repositorio y nunca van al chat. La clave de la casa de cambio lleva permisos de lectura y de operar al contado, nunca de retiro.

## Registros

`saldos.txt` y `tiempos.txt` viven en `registros/`, en el aparato y nunca en el repositorio. Cada cambio queda anotado con sus saldos de antes y de después, y cada lectura fallida con el código y el mensaje exactos de la casa, la hora y el desfase del reloj. `tiempos.txt` guarda las consultas que pasan de dos segundos y las que fallan, con las últimas 50 líneas.

## Etapas

1. Solo lectura: IP, saldo y actualizar.
2. Vender y comprar manuales.
3. Ejecución automática al cruce de la banda.

## Estilo

Textos cortos y etiquetas de una palabra. Sin emojis, salvo el círculo del reporte. Sin la palabra «Binance» en la salida. Decimales con coma y hora en 12 horas. Los submenús con la misma forma del menú principal.

## La regla de oro

Cada cambio al Executor necesita la autorización de Osman.
