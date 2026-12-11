# Executor

Bot local de Osman para operar su cuenta desde su Debian. Un solo script, `executor.sh` (bash, curl y openssl, nada más). Corre con `./executor.sh`. Al abrir el menú muestra arriba el título (Executor, en color) con su versión al lado, con aire alrededor. La versión es numérica: nació en 0.01 y suma 0.01 por cada cambio del programa (v1.74 = 174 cambios). Todo lo suyo vive en esta carpeta `bot-executor/`, aislado del resto del repo. También corre en el teléfono con Termux: pasos en `TERMUX.md`; allí el aviso de vivo (notificación fija con la hora, el precio real y sus dos puestos en el ranking, «12:51 · PR +7,9 · 4º / 11º de 30») es parte del mismo programa: arranca solo y se detiene al salir. En el Automático los avisos: al entrar al 2 % y al 1 % de distancia vibra y dice el porcentaje, y al llegar el cambio vibra y dice "Cambio de tendencia". Una vuelta por minuto, pegada al :00: a los 2 segundos se piden juntas las velas y los precios, con eso se decide la zona, y el saldo se pide también en cada vuelta: el bloque lo muestra siempre y, si hay un cruce, se opera con esa misma lectura (una sola petición por vuelta). Esa consulta del saldo admite hasta 15 segundos de camino; las órdenes siguen con 5.

## Menú actual

1. IP: la IP pública actual, sin etiqueta (para los permisos de la API key).
2. Saldo: las monedas con saldo mayor a cero, de todas las billeteras.
3. Actualizar: instala la versión nueva del script. Ver abajo.
4. Comprar: igual que Vender, con el saldo en dólares. Compra a precio de mercado.
5. Vender: submenú cuál (1 Verde, 2 Rojo), submenú cuánto (1 Todo, 2 Manual), resumen y confirmación. Vende a precio de mercado, contra dólares.
6. Automático: el monitor que opera solo (etapa 3). Ver abajo. Su pantalla muestra precio y corte aproximado de cada color ("Verde: 35,07 / 33,56"; el corte es el par de precios que tendrían A LA VEZ si la razón tocara el borde: las dos se mueven en espejo, la misma proporción en sentido contrario, relación medida en las velas), R/E/P (razón, eje y el porcentaje de la razón sobre el eje), el precio real ("PR: +5,6": el cambio del precio de la ficha que se tiene desde el cierre de la vela del cruce, menos los 0,4 de fricción de la entrada, sin voltear el signo; un guion si no hay precio de cruce guardado), Monto hora, Mov. 1 h, Mov. 15 h y Prox. cambio.

## Navegación

- El prompt de todos los menús y submenús es `ejecutar:`.
- Esc en el menú principal sale del programa. Ctrl+C sale desde cualquier parte, esté donde esté.
- En los submenús de Vender y Comprar, Esc vuelve al menú anterior sin ejecutar nada: de la confirmación al monto, del monto a la moneda, de la moneda al menú principal.
- La lectura es tecla a tecla: un Esc solo se reconoce como tecla de salida y las flechas se ignoran, para no romper la elección por número.

## Vender y Comprar (etapa 2)

- Manuales, siempre a mercado. Montos: todo (toda la moneda o todo el saldo) o un monto manual en dólares.
- Antes de cualquier orden real se valida con la orden de prueba y se muestra un resumen corto (qué, cantidad, valor estimado). Solo se envía si él confirma con "y"; cualquier otra tecla cancela.
- La casa de cambio tiene un mínimo por orden; si el monto no llega, el script avisa de cuánto es el mínimo y no manda nada.
- Sin parciales ni órdenes límite por ahora (ampliable más adelante si él lo pide).
- La ejecución automática vive aparte, en la opción 6 (etapa 3).

## Automático (etapa 3)

- Autorizada 7 dic 2026 como prototipo inicial. Se enciende desde la opción 6 y corre hasta que él la para (Esc o Ctrl+C), hasta llegar al tope o hasta que una orden falla 3 veces seguidas. Su pantalla ("Executor") muestra el reporte completo (cuánto lleva en el color actual ("En verde: N h / -1,2": el tiempo, contado hacia atrás en las velas de 1 minuto, y pegado la distancia recorrida desde el cruce, que es el cambio de la razón desde el valor que tenía al cruzar, con signo y un decimal y sin fricción; "más de N h" si el color es más viejo que lo alcanzado), precio y corte aproximado de cada color ("Verde: 35,07 / 33,56", "Rojo: 49,82 / 52,22"), razón, eje y el porcentaje de la razón sobre el eje juntos ("R/E/P: 0,71 / 0,65 / +9,2"), el precio real en su propio renglón, justo debajo de la hora y encima del tiempo en la zona ("PR: +5,6 · 4º / 11º de 30": el puesto de cierre y el de máximo entre los últimos 30 cruces, primero el de cierre; el cambio del precio de la ficha que se tiene desde el cierre de la vela del cruce, menos los 0,4 de fricción de la entrada, sin voltear el signo; arranca en -0,4 en el cruce y, sin precio de cruce guardado, va un guion), monto y movimiento de la última hora ("Monto hora: $1,6 M" y "Mov. 1 h: 2,4 %": lo negociado en la última hora y el ancho del rango de esa hora relativo al eje, (máximo − mínimo) × 100 en logaritmo, la misma medida del rango de 15 h), rango 15 h ("Mov. 15 h: 9,1 %": el ancho del rango de 15 h sobre el eje, que es lo que decide el piso y el tope) y próximo cambio ("Prox. cambio: 8,5 %"), todo en bloques separados por líneas en blanco), el saldo en dólares ("Saldo: 166,04 / 0,27 / 0,04": verde, roja y USDT, en ese orden); el tope de seguridad (6 cambios en 15 h) corre por dentro sin mostrarse, y debajo queda una línea en blanco de aire encima de la barra de progreso de la espera. Si la clave o la IP dejan de pasar, la pantalla muestra con calma "Cambió la IP" y debajo la IP nueva lista para pegar en la administración de la clave (avisa una sola vez, corto; lo mismo en Saldo, Vender y Comprar, con el texto original de la API debajo, en tenue). Solo cuenta el rechazo real de la casa (clave, IP o permiso): un error transitorio de la API es lectura caída ("Saldo: no disponible"), no cambio de IP, y antes de avisar se confirma con un segundo intento a los 3 segundos: si se recupera, no hay aviso. La última lectura de saldo fallida se recuerda y el bloque la muestra en cada refresco en dos líneas cortas, "Saldo: no disponible" y debajo el motivo, y debajo la IP leída siempre que se haya podido leer , salvo cuando el motivo es la IP misma: "190.97.240.99" cuando la casa responde -2015 y la IP leída no es la última con la que se leyó bien, "clave rechazada (-2015)" cuando la IP es la misma, "sin respuesta" cuando no llegó nada (sin IP, porque sin internet tampoco se puede leer), "la casa (-1234)" con el código que venga, o "sin lista" y "sin precios" cuando la respuesta no trae la lista o no deja valorarla. Desaparece sin dejar rastro en cuanto una lectura sale bien; el texto completo de la casa sigue quedando en saldos.txt. Cuando la lectura sale bien, el saldo va en una sola línea, "Saldo: 166,04 / 0,27 / 0,04", con verde, roja y USDT en ese orden; la línea del fallo, "Saldo: no disponible", es la única que no pasa de 24 caracteres. Toda lectura fallida queda anotada en registros/saldos.txt con el código y el mensaje exactos de la casa, la hora y el desfase del reloj local contra la hora de la casa; cuando la causa no se conoce, la pantalla muestra el mensaje original de la casa (código y texto, en tenue) debajo del aviso. Los avisos del monitor van con una línea en blanco antes y después. El bloque de la pantalla sale además al canal de Slack por la ruta /aviso del Worker del Vigía (ver Espejo en Slack). Cada consulta (velas, saldos, precios, IP, aviso, Vigía) va cronometrada: las que pasan de 2 s y las que fallan quedan en registros/tiempos.txt (hora, consulta, milisegundos y código de falla si viene; solo las últimas 50 líneas), sin cambiar tolerancias ni la velocidad de lectura, un cruce que llega con la lectura caída se descarta (la pantalla dice "Cruce a roja perdido: sin lectura de saldos." y queda anotado en registros/saldos.txt) y espera el siguiente cruce; y lleva en keys/.ips el registro de las IP que funcionan: aprende las nuevas y saca las que dejaron de funcionar. No hay lectura dentro del minuto: el bloque se redibuja una vez por minuto, con la hora de la vela que decidió (no la del reloj) y, cuando hay algo que decir, la conclusión de esa vuelta ("Conclusión: la zona cambió a roja.", "Conclusión: dormido, sin operar.", "Conclusión: sin vela nueva, no se decide."); si no pasó nada, el bloque cierra en "Prox. cambio", sin conclusión ni línea en blanco suelta.
- Constantes del método, en un solo bloque (el único origen de los números; la tabla completa, con lo que significa cada una, está en `docs/metodo-sox.md`):

| Constante | Valor | De dónde sale |
|---|---|---|
| K: proporción | 5/3 = 1,6667 | con ella y el tope salía el tamaño de la banda (la cuenta vieja, ±3,333 %) |
| TOPE: rango 15 h máximo | 0,04 | el rango 15 h con el que se fijó aquella banda (la cuenta vieja) |
| FIJO: banda y disparo | 0,04 | ±4 % del eje, 8 % de borde a borde: la única banda y el único disparo; no depende del rango 15 h. Fijado directo el 11-dic-2026 |
| PISO: rango 15 h mínimo | 0,03 | por debajo, el método se apaga |

- Cada minuto calcula la zona del semáforo con las velas cerradas de 1 minuto (la misma cuenta del Vigía): la vela del minuto en curso no entra en la cuenta, así que el rango 15 h son las últimas 900 velas cerradas y la razón que decide es el cierre de la última cerrada. No decide con una vela vieja: si la última vela que llega es la del minuto anterior, espera y vuelve a pedir, hasta 5 intentos; si se agotan, avisa al canal (una vez cada 30 minutos) y esa vuelta no decide ni opera. Los saldos reales de la cuenta se leen al encender y en cada cruce, antes de vender.
- Solo opera en un cruce nuevo de la señal: vende lo que haya del color saliente y compra el nuevo con todo el saldo. La compra valida la lectura igual que la venta: si el USDT no alcanza o la venta aún no se refleja en el saldo, espera 5 segundos y relee, hasta 3 lecturas (avisa solo "Actualizando saldo"), antes de decir que no hay con qué comprar. Si está dormido, no opera. Si solo tiene dólares, solo compra. Si en un cruce no hay nada que convertir, no hace nada.
- El mínimo por orden (5 dólares) se chequea sobre la cantidad YA redondeada a la baja: si queda por debajo, la venta se salta sin error ni parada ("bajo el mínimo: no se vende") y el próximo cruce funciona normal.
- Si hay saldos en las dos monedas al encenderse, avisa "saldos mixtos" (sin parar) y alinea en el primer cruce. La pantalla muestra siempre los dos saldos y los dólares, en su valor en dólares.
- Cada cruce cuenta sus pasos en pantalla y en registros/saldos.txt: qué vendió (o por qué no), qué compró (o por qué no), el estado actual (porcentaje de verde y roja sobre el total de las tres cosas, en entero, sin mostrar el USDT; si no hay monedas sale 0 % y 0 %; y si quedó alineado con la zona) y los saldos con cantidades de monedas. Los errores de saldo insuficiente o bajo el mínimo no son falla: se narran como paso normal y no cuentan para las 3 fallas seguidas; las fallas reales (red, API, firma) sí.
- Tope de 6 cambios en 15 h (venta + compra cuentan como 1): al llegar, para y avisa. Las marcas se guardan en `keys/.monitor-cambios`, que se poda solo.
- Orden fallida: reintenta; a la tercera falla seguida para y avisa. El aviso es lo más importante: notificación con sonido, beeps y anotación en registros/saldos.txt. Antes de reintentar relee saldos: si la orden pasó pero la respuesta se perdió, no opera dos veces.
- Cada cambio hecho también avisa y queda anotado en registros/saldos.txt con sus saldos de antes y después.
- Idea pendiente (suya, 7 dic, NO construida): la señal sigue en velas de 1 minuto; lecturas más rápidas solo afinarían el instante del disparo cuando la razón se acerca al borde. Anotada para estudiar otro día; también la de ventanas más cortas para mercado agitado.

## Espejo en Slack

En el Automático, el programa arma el mismo bloque que muestra en pantalla y lo manda por la ruta `/aviso` del Worker del Vigía, que solo publica o edita: no formatea nada. Mientras corre mantiene UN mensaje vivo que se refresca cuando la pantalla se redibuja (una vez por minuto). En un cruce y al cambiar la IP manda el aviso de corte: ese bloque se publica como mensaje propio y el mensaje vivo se suelta, de modo que el refresco siguiente abre uno nuevo. El canal queda estado, evento, estado, evento: cada evento con la foto de cómo estaba justo antes. La llave del aviso vive en `keys/.aviso-clave`, se genera en el aparato y de ahí no sale: del lado de la nube solo queda su huella. Sin llave, o sin huella registrada, no manda nada y no estorba. Cuando el Automático se para, el mensaje vivo se queda con el último dato.

## Actualizar (opción 3)

- Para bajar lo último, el script primero pregunta a la API de GitHub cuál es el commit exacto más reciente del archivo y baja el raw fijado a ese commit, que no cambia nunca.
- Revisa la sintaxis de la versión nueva antes de instalarla; si viene con errores, no la instala.
- Si el contenido es igual al de la copia local, solo muestra la marca de la copia y no toca nada.
- Si instala, deja la versión anterior en `registros/executor.sh.respaldo` (un solo archivo, se sobrescribe, en silencio), muestra solo la marca de la versión nueva (una línea) y el programa se reinicia solo con esa versión.
- La versión al lado del título (v1.74) sirve para saber si la copia local es la última.

## Claves

Viven solo en `keys/` junto al script en su Debian (`keys/.binance-api-key` y `keys/.binance-secret-key`, y `keys/.aviso-clave` para el espejo por Slack, que se genera en el aparato y de ahí no sale). Nunca se imprimen, nunca entran al repo (`.gitignore`) ni al chat. La API key con permisos de lectura y trading, nunca de retiro. Si Vender o Comprar responde que la clave no tiene permiso para operar, hay que activarle trading (spot) en la casa de cambio, nunca retiro.

## Registros

`saldos.txt` y `tiempos.txt` viven a la vista en la carpeta `registros/` (la crea el programa si falta), solo en el aparato (nunca entran al repo). El saldos.txt viejo se mueve a mano a la carpeta; si no, el registro nuevo arranca vacío.

## Etapas

- Etapa 1 (hecha): solo lectura. IP, saldo y actualizar.
- Etapa 2 (autorizada 6 dic 2026, "funciones adicionales, manuales con autorización primero"): Vender y Comprar manuales, como se describe arriba.
- Etapa 3 (autorizada 7 dic 2026, prototipo inicial): ejecución automática al cruce de la banda. Ver la sección Automático.

## Estilo acordado (fijado por él)

- Textos cortos. Etiquetas de menú de una palabra (IP, Saldo, Comprar).
- Prompt `ejecutar:`. Sin frases de pregunta en los menús.
- Sin emojis en la salida, salvo el círculo del reporte (verde, rojo o dormido).
- Sin la palabra "Binance" en la salida.
- `Prox. cambio` (con punto), `Verde` y `Rojo`.
- Decimales con coma. Hora en 12 horas (6:45 pm).
- Los submenús tienen el mismo formato del menú principal: lista vertical numerada, aire arriba y abajo.

## Regla de oro

Cada cambio al Executor necesita la autorización de Osman.
