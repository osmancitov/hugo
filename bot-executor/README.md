# Executor

Bot local de Osman para Binance. Un solo script, `executor.sh`, que corre en su Debian.

Menú: **1)** IP pública actual (para los permisos de la API key), **2)** saldo de Binance, **0)** salir.

Las claves se leen de `keys/.binance-api-key` y `keys/.binance-secret-key` (junto al script), nunca se imprimen y nunca entran al repo (`.gitignore`).

Correr: `./executor.sh` (bash, curl y openssl, nada más).
