# Executor

Bot local de Osman para operar su cuenta desde su Debian. Un solo script, `executor.sh` (bash, curl y openssl, nada más). Corre con `./executor.sh`. Al abrir el menú muestra arriba el título (Executor, en color) con su versión al lado, con aire alrededor. La versión es numérica: nació en 0.01 y suma 0.01 por cada cambio del programa (v0.93 = 93 cambios). Todo lo suyo vive en esta carpeta `bot-executor/`, aislado del resto del repo. También corre en el teléfono con Termux: pasos en `TERMUX.md`; allí el aviso de vivo (notificación fija con la hora y la distancia al cambio de color) es parte del mismo programa: arranca solo y se detiene al salir. Las opciones 11 y 12 son pruebas de vibrar y hablar (necesitan la app Termux:API), para confirmar que el teléfono las soporta antes de usarlas en los avisos. En el Automático los avisos ya viven (v0.91): vibra al entrar al 2 % y al 1 % de distancia, y al llegar el cambio vibra y dice "llegó el verde" o "llegó el rojo"; además, de estreno, dice en voz alta cada entero que el porcentaje cruza, hacia arriba o hacia abajo (solo el número, sin repetir el mismo entero seguido, temporal hasta que él lo ajuste). Las lecturas del ciclo (velas, saldos y precios) van en paralelo en el cambio de minuto, para que el disparo caiga lo más pegado posible al :00.

## Menú actual

1. IP: solo la IP pública actual, sin etiqueta (para los permisos de la API key).
2. Saldo: las monedas con saldo mayor a cero, de todas las billeteras.
3. Reporte: solo el reporte, sin texto extra ni esperas (las consultas salen en paralelo) y vuelve al menú. El reporte es la zona del semáforo (Zona: verde, roja o dormido), los precios de las monedas (Verde y Rojo), la razón con su eje y franja, el Cambio color y el estimado Cc. verde / Cc. rojo (el par de precios que tendrían A LA VEZ si la razón tocara el borde: las dos se mueven en espejo, la misma proporción en sentido contrario, relación medida en las velas; usa el mismo borde de la línea Cambio color).
4. Monitorear: el mismo reporte en pantalla viva. Ver abajo.
5. Actualizar: instala la versión nueva del script. Ver abajo.
6. Sonido: beep de prueba (para futuras alarmas).
7. Vender: submenú cuál (1 Verde, 2 Rojo), submenú cuánto (1 Todo, 2 Manual), resumen y confirmación. Vende a precio de mercado, contra dólares.
8. Comprar: igual que Vender, con el saldo en dólares. Compra a precio de mercado.
9. Precios: solo los precios verde y rojo del momento (misma consulta del reporte; si falla, dice "no disponible").
10. Automático: el monitor que opera solo (etapa 3). Ver abajo.

## Navegación

- El prompt de todos los menús y submenús es `ejecutar:`.
- Esc en el menú principal sale del programa. Ctrl+C sale desde cualquier parte, esté donde esté.
- En los submenús de Vender y Comprar, Esc vuelve al menú anterior sin ejecutar nada: de la confirmación al monto, del monto a la moneda, de la moneda al menú principal.
- La lectura es tecla a tecla: un Esc solo se reconoce como tecla de salida y las flechas se ignoran, para no romper la elección por número.

## Monitorear

- El mismo reporte de la opción 3, en pantalla viva, refrescado en el segundo 00 de cada minuto.
- Una barra de texto de 20 caracteres arranca vacía y se llena hasta el próximo refresco.
- El cursor se esconde mientras corre y se restaura siempre al salir (Ctrl+C o cualquier otra salida, incluso si el proceso muere).
- Ctrl+C vuelve al menú principal.

## Vender y Comprar (etapa 2)

- Manuales, siempre a mercado. Montos: todo (toda la moneda o todo el saldo) o un monto manual en dólares.
- Antes de cualquier orden real se valida con la orden de prueba y se muestra un resumen corto (qué, cantidad, valor estimado). Solo se envía si él confirma con "y"; cualquier otra tecla cancela.
- La casa de cambio tiene un mínimo por orden; si el monto no llega, el script avisa de cuánto es el mínimo y no manda nada.
- Sin parciales ni órdenes límite por ahora (ampliable más adelante si él lo pide).
- La ejecución automática vive aparte, en la opción 10 (etapa 3).

## Automático (etapa 3)

- Autorizada 7 dic 2026 como prototipo inicial. Se enciende desde la opción 10 y corre hasta que él la para (Esc o Ctrl+C), hasta llegar al tope o hasta que una orden falla 3 veces seguidas. Su pantalla ("Ejecutor automático") muestra el reporte completo (zona, precios, razón, eje, franja activa, cambio color, Cc. verde/rojo), los saldos en dólares (verde, roja, USDT) y los cambios del día ("Cambios: n (24 h)"; el tope de seguridad por dentro sigue siendo 6 en 15 h). Si la clave o la IP dejan de pasar, la pantalla muestra con calma "Cambió la IP" y debajo la IP nueva lista para pegar en la administración de la clave (avisa una sola vez; lo mismo en Saldo, Vender y Comprar, con el texto original de la API debajo, en tenue), un cruce que llega con la lectura caída se descarta (avisa con calma que se perdió ese cruce y que él decide si convierte a mano, y lo anota en saldos.txt) y espera el siguiente cruce; y lleva en keys/.ips el registro de las IP que funcionan: aprende las nuevas y saca las que dejaron de funcionar. Cerca del borde lee más seguido (v0.87): cada 20 s a 2 % o menos, cada 10 s a 1 % o menos y cada 1 s a 0,3 % o menos, con una línea discreta "Lectura rápida: cada N s"; la razón viva sale del precio público y el cruce se confirma con las velas de 1 minuto antes de ejecutar; si la fuente de precios falla o la vela no confirma, vuelve al ritmo de 1 minuto. Dormido siempre lee 1 vez por minuto.
- Cada minuto calcula la zona del semáforo con las velas del minuto (la misma cuenta del Reporte y del Vigía) y lee los saldos reales de la cuenta.
- Solo opera en un cruce nuevo de la señal: vende lo que haya del color saliente y compra el nuevo con todo el saldo. Si está dormido, no opera. Si solo tiene dólares, solo compra. Si en un cruce no hay nada que convertir, no hace nada.
- El mínimo por orden (5 dólares) se chequea sobre la cantidad YA redondeada a la baja: si queda por debajo, la venta se salta sin error ni parada ("bajo el mínimo: no se vende") y el próximo cruce funciona normal.
- Si hay saldos en las dos monedas al encenderse, avisa "saldos mixtos" (sin parar) y alinea en el primer cruce. La pantalla muestra siempre los dos saldos y los dólares, en su valor en dólares.
- Cada cruce cuenta sus pasos en pantalla y en saldos.txt: qué vendió (o por qué no), qué compró (o por qué no), el estado actual (porcentaje por color y si quedó alineado con la zona) y los saldos con cantidades de monedas. Los errores de saldo insuficiente o bajo el mínimo no son falla: se narran como paso normal y no cuentan para las 3 fallas seguidas; las fallas reales (red, API, firma) sí.
- Tope de 6 cambios en 15 h (venta + compra cuentan como 1): al llegar, para y avisa. Las marcas se guardan en `keys/.monitor-cambios`, que se poda solo.
- Orden fallida: reintenta; a la tercera falla seguida para y avisa. El aviso es lo más importante: notificación con sonido, beeps y anotación en saldos.txt. Antes de reintentar relee saldos: si la orden pasó pero la respuesta se perdió, no opera dos veces.
- Cada cambio hecho también avisa y queda anotado en saldos.txt con sus saldos de antes y después.
- Idea pendiente (suya, 7 dic, NO construida): la señal sigue en velas de 1 minuto; lecturas más rápidas solo afinarían el instante del disparo cuando la razón se acerca al borde. Anotada para estudiar otro día; también la de ventanas más cortas para mercado agitado.

## Actualizar (opción 5)

- El enlace raw de GitHub guarda caché de la rama main unos 5 minutos e ignora lo que se le agregue a la URL, así que "bajar lo último" podía traer una versión vieja. Por eso el script primero pregunta a la API de GitHub cuál es el commit exacto más reciente del archivo y baja el raw fijado a ese commit, que no cambia nunca.
- Revisa la sintaxis de la versión nueva antes de instalarla; si viene con errores, no la instala.
- Si el contenido es igual al de la copia local, solo muestra la marca de la copia y no toca nada.
- Si instala, deja la versión anterior en `executor.sh.respaldo` (en silencio), muestra solo la marca de la versión nueva (una línea) y el programa se reinicia solo con esa versión. Antes seguía andando la vieja en memoria hasta salir y volver a entrar; esa fue la causa de que una vez "no se vieran los cambios" después de actualizar.
- El encabezado del script lleva la marca `Actualizado: ...` (hora UTC-4 del commit); se sube con cada cambio y sirve para saber si la copia local es la última.

## Claves

Viven solo en `keys/` junto al script en su Debian (`keys/.binance-api-key` y `keys/.binance-secret-key`). Nunca se imprimen, nunca entran al repo (`.gitignore`) ni al chat. La API key con permisos de lectura y trading, nunca de retiro. Si Vender o Comprar responde que la clave no tiene permiso para operar, hay que activarle trading (spot) en la casa de cambio, nunca retiro.

## Etapas

- Etapa 1 (hecha): solo lectura. IP, saldo, reporte, monitoreo, actualizar y sonido.
- Etapa 2 (autorizada 6 dic 2026, "funciones adicionales, manuales con autorización primero"): Vender y Comprar manuales, como se describe arriba.
- Etapa 3 (autorizada 7 dic 2026, prototipo inicial): ejecución automática al cruce de la franja. Ver la sección Automático.

## Estilo acordado (fijado por él)

- Textos cortos. Etiquetas de menú de una palabra (IP, Reporte, Precios).
- Prompt `ejecutar:`. Sin frases de pregunta en los menús.
- Sin emojis en la salida, salvo el círculo del reporte (verde, rojo o dormido).
- Sin la palabra "Binance" en la salida.
- `Cambio color` (sin "de"), `Verde` y `Rojo`.
- Decimales con coma. Hora en 12 horas (6:45 pm).
- Los submenús tienen el mismo formato del menú principal: lista vertical numerada, aire arriba y abajo.

## Regla de oro

Cada cambio al Executor necesita la autorización de Osman.
