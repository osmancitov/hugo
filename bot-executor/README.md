# Executor

Bot local de Osman para operar su cuenta desde su Debian. Un solo script, `executor.sh` (bash, curl y openssl, nada más). Corre con `./executor.sh`.

## Menú actual

1. IP: solo la IP pública actual, sin etiqueta (para los permisos de la API key).
2. Saldo: las monedas con saldo mayor a cero, de todas las billeteras.
3. Reporte: solo el reporte, sin texto extra ni esperas (las consultas salen en paralelo) y vuelve al menú. El reporte es el estado del semáforo (verde, rojo o dormido), los precios de las monedas (P. verde y P. rojo) y la razón con su eje y franja.
4. Monitorear: el mismo reporte en pantalla viva, refrescado en el segundo 00 de cada minuto, con una barra de texto de 20 caracteres que arranca vacía y se llena hasta el próximo refresco. El cursor se esconde mientras corre y se restaura siempre al salir (Ctrl+C u otra salida).
5. Actualizar: busca la versión nueva por el commit exacto (sin caché de por medio) y la instala si el contenido es distinto; al actualizar muestra solo la marca de la versión nueva (una línea) y el programa se reinicia solo con esa versión (antes seguía andando la vieja hasta salir y volver a entrar); si no hay nada nuevo muestra la marca de la copia. La anterior queda de respaldo, en silencio.
6. Sonido: beep de prueba (para futuras alarmas).
7. Vender: pregunta cuál (1 Verde, 2 Rojo) y cuánto (1 Todo, 2 Cinco dólares), y vende a precio de mercado, contra dólares.
8. Comprar: pregunta cuál (1 Verde, 2 Rojo) y cuánto (1 Todo el saldo, 2 Cinco dólares), y compra a precio de mercado.
9. Precios: solo los precios verde y rojo del momento (misma consulta del reporte; si falla, dice "no disponible").

En el menú principal, Esc sale del programa (Ctrl+C también, esté donde esté). En los submenús de Vender y Comprar, Esc vuelve al menú anterior (de monto a moneda, de moneda al principal, de la confirmación a monto) sin ejecutar nada.

## Etapas

- Etapa 1 (hecha): solo lectura. IP, saldo, reporte, monitoreo, actualizar y sonido.
- Etapa 2 (autorizada 6 dic 2026, "funciones adicionales, manuales con autorización primero"): Vender y Comprar manuales, siempre a mercado y por el todo (toda la moneda o todo el saldo). Antes de cualquier orden real se valida con la orden de prueba y se muestra un resumen corto (qué, cantidad, valor estimado); solo se envía si él confirma con "y" (cualquier otra tecla cancela). Sin parciales ni órdenes límite por ahora (ampliable más adelante si él lo pide).
- Etapa 3 (idea, NO autorizada): ejecución automática siguiendo al Vigía. Solo si él quiere.

## Claves

Viven solo en `keys/` junto al script en su Debian (`keys/.binance-api-key` y `keys/.binance-secret-key`). Nunca se imprimen, nunca entran al repo (`.gitignore`) ni al chat. La API key con permisos de lectura y trading, nunca de retiro. Si Vender o Comprar responde que la clave no tiene permiso para operar, hay que activarle trading (spot) en la casa de cambio, nunca retiro.

## Actualizar y la marca de tiempo

La opción 5 baja el script desde el enlace raw del repo, revisa su sintaxis antes de instalarlo, deja la versión anterior en `executor.sh.respaldo` (en silencio) y muestra solo la marca de la versión nueva. El encabezado del script lleva la marca `Actualizado: ...` (hora UTC-4 del commit); se sube con cada cambio y sirve para saber si la copia local es la última.

## Estilo acordado

Textos cortos, sin la palabra "Binance" en la salida, prompt `ejecutar:`, `Cambio color` (sin "de"), decimales con coma.

## Regla de oro

Cada cambio al Executor necesita la autorización de Osman.
