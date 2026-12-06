# Executor

Bot local de Osman para su cuenta de Binance. Corre en su Debian, no en la nube. Todo lo suyo vive en esta carpeta.

## Etapa 1: solo lectura

Al ejecutarlo muestra un menú:

- **1) IP pública actual**: la IP con la que sale a internet, para configurar los permisos de la API key en Binance.
- **2) Saldo de Binance**: las monedas con saldo, una por línea (y lo bloqueado entre paréntesis).
- **0) Salir**.

Comprar y vender llegan en la etapa 2, cuando él lo pida.

## Claves

El programa lee las claves de archivos locales y nunca las muestra:

- `executor/keys/.binance-api-key`
- `executor/keys/.binance-secret-key`

Por defecto las busca en la carpeta `executor/keys/` de su home. Si están en otro lado, se indica con la variable `EXECUTOR_KEYS`:

```
EXECUTOR_KEYS=/ruta/a/executor/keys python3 executor.py
```

Las claves nunca entran al repo (`.gitignore` incluye `keys/`).

## Cómo correrlo

```
cd hugo/bot-executor
python3 executor.py
```

Python 3, sin dependencias: solo la librería estándar.

## Independencia

Executor es independiente del Observatorio y de los otros bots: no lee ni modifica archivos, flujos ni datos de nadie más.
