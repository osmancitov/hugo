# Executor

Bot local de Osman para operar su cuenta desde su Debian. Un solo script, `executor.sh` (bash, curl y openssl, nada más). Corre con `./executor.sh`.

## Menú actual

1. Mostrar IP: la IP pública actual, para los permisos de la API key.
2. Saldo: las monedas con saldo mayor a cero, de todas las billeteras.
3. Reporte actual: la misma lectura y el mismo cálculo que hace el Vigía, en el instante.
4. Monitorear: repite el reporte cada 60 segundos con la pantalla limpia y la hora, hasta Ctrl+C.
5. Actualizar: baja el script del repo y reemplaza el local.
6. Sonido: beep de prueba (para futuras alarmas).
0. Salir.

## Etapas

- Etapa 1 (hecha): solo lectura. IP, saldo, reporte, monitoreo, actualizar y sonido.
- Etapa 2 (no autorizada): compra y venta con confirmación. Solo cuando Osman diga "dale".
- Etapa 3 (idea, solo si él quiere): ejecución automática siguiendo al Vigía.

## Claves

Viven solo en `keys/` junto al script en su Debian (`keys/.binance-api-key` y `keys/.binance-secret-key`). Nunca se imprimen, nunca entran al repo (`.gitignore`) ni al chat. La API key con permisos de lectura y trading, nunca de retiro.

## Actualizar y la marca de tiempo

La opción 5 baja el script desde el enlace raw del repo, revisa su sintaxis antes de instalarlo, deja la versión anterior en `executor.sh.respaldo` y muestra la marca anterior y la nueva. El encabezado del script lleva la marca `Actualizado: ...` (hora UTC-4 del commit); se sube con cada cambio y sirve para saber si la copia local es la última.

## Estilo acordado

Textos cortos, sin la palabra "Binance" en la salida, prompt `executor:`, `Cambio color` (sin "de"), decimales con coma.

## Regla de oro

Cada cambio al Executor necesita la autorización de Osman.
