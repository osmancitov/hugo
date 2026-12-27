# Vigía

El bot del Observatorio para la pareja SOXL / SOXS. Vigila y decide; no opera. Todo lo suyo vive en esta carpeta y no lee ni modifica nada del resto del repositorio.

## Qué hace

Calcula la zona del método cada minuto y avisa cuando cambia de color:

- **Verde**: cambiar a la moneda verde (SOXL).
- **Roja**: cambiar a la moneda roja (SOXS).
El ciclo queda abierto hasta que la razón cruza al otro lado.

## El método

Usa la misma razón y banda que el Monitor SOX: razón SOXL / SOXS con velas cerradas de 1 minuto, ventana de 15 horas, eje en la raíz de (máximo × mínimo), y banda fija de ±4 % del eje que es también el disparo. El ciclo queda abierto hasta que la razón cruza al otro lado, por estrecho que esté el rango.

La regla completa, las constantes y lo que significa cada renglón del bloque están en [docs/metodo-sox.md](../docs/metodo-sox.md). Las constantes se repiten en `vigia.mjs` y en `worker.js`.

El Monitor usa las mismas velas cerradas de la misma ventana, así que los extremos salen de los mismos datos. El Vigía mira además el precio en curso para avisar en el momento del cruce, así que puede adelantarse dentro del minuto que todavía no cierra.

## Archivos

- `vigia.mjs`: el bot local. Lee los precios, calcula la razón, el eje y el rango de 15 h, y devuelve `verde` o `roja` en JSON, con la razón, el eje, el rango y el último cruce visto.
- `worker.js`: el bot en la nube, con la misma decisión.
- `config.json`: la configuración del local en un solo archivo (fuente, símbolos, ventana y la historia extra que necesita para ver el último cruce). Las constantes del método no van aquí.

## En la nube

`worker.js` corre en Cloudflare Workers, despertado cada minuto por un cron. En el canal que fija la constante `CANAL` de `worker.js` mantiene dos mensajes por estado:

- Al cambiar de estado nace un mensaje fijo con el aviso del cruce, que nunca se edita: queda como registro del momento. Lleva el bloque entero y, al final, la divisoria y el ciclo que empieza, igual que el del Executor.
- Justo después nace el acompañante, el único que se edita cada minuto con los datos vivos.

Los dos usan el mismo bloque que el Executor, salvo una línea: no muestran la línea del saldo: el Vigía no consulta saldos. La hora es la de la última vela leída, la que decide, y lleva `atrasada` cuando esa vela no es la del minuto en curso. Si la tabla de los 30 cruces está disponible, la PR lleva sus dos puestos y sale la línea `V`: el movimiento de la hora contra el conjunto (la mediana de todas las horas de los últimos 14 días) y contra su clase (esa misma hora y ese mismo tipo de día). La duración se muestra sin puesto.

El tiempo en la zona se cuenta con los minutos seguidos en el mismo estado, leídos hacia atrás en las velas; esas velas alcanzan para unos cien minutos y, si el cruce quedó más atrás, se usa la hora del último cambio, que se guarda al cambiar de zona.

**Aviso de cercanía**: cuando la distancia al próximo cambio baja de 2 puntos de PR suelta un mensaje nuevo, y otro al bajar de 1. Cada aviso sale una vez por acercamiento y se rearma cuando la distancia vuelve a pasar de 3 puntos o cuando cambia el color. Son cuatro líneas: el emoji naranja solo, la fecha y la hora de la vela, el cambio que se aproxima con la flecha (`Verde → Rojo`), y debajo el PR de ahora, el PR en el piso y la distancia en por ciento, los tres números separados por barras.

**Aviso de nivel de PR**: cuando el ciclo alcanza 5, 10 y 15 puntos de PR sale un mensaje nuevo por nivel, con su emoji: amarillo el 5, azul el 10 y violeta el 15. Uno por nivel y por ciclo, y no se repite si el PR oscila alrededor del nivel; al cambiar de color se rearma. Si el PR salta de golpe a un nivel alto, se anuncia el más alto alcanzado. Lleva la hora, la zona y el ciclo en su línea, y debajo el PR.

El estado vivo (estado, mensaje a editar y hora del último cambio) vive en un almacén de la nube (Workers KV). No hay claves en el código ni en el repositorio: el token del bot de Slack y el del Executor viven como secretos de la nube.

Las velas del método son de Binance (`SOXLBUSDT` y `SOXSBUSDT`, velas cerradas de 1 minuto), la misma fuente del Monitor y del Executor, y el bot local las lee de ahí. Binance bloquea las direcciones de la nube (403), así que `worker.js` lee la misma pareja y la misma ventana en HTX, con precios equivalentes (hueco mediano 0,06 %, p90 0,15 %). La página del worker devuelve el estado actual en JSON sin avisar a nadie.

## La ruta /aviso

Es el tubo del Executor. El Executor arma su bloque y lo manda con `POST /aviso` y `{"marca": "nuevo" | "refresco" | "corte", "texto": "..."}`. Aquí no se formatea ni se decide nada:

- `nuevo`: publica un mensaje y se queda con él como mensaje vivo.
- `refresco`: edita el mensaje vivo guardado; si ya no existe, publica uno nuevo.
- `corte`: publica el texto como mensaje propio y suelta el mensaje vivo.

Publica en el canal del Executor, no en el del Vigía, y firma con el token del Executor, para que el mensaje aparezca con su nombre y solo él pueda editarlo. La llave va en la cabecera `x-aviso-clave` y se comprueba contra su huella, que vive como secreto de la nube; puede haber varias, una por aparato. Sin huella válida responde 503 y no publica nada. No toca la decisión ni el estado del Vigía.

## Cómo correr local

```
node vigia.mjs
```

Node 18 o superior, sin dependencias y sin claves. No guarda estado entre corridas.
