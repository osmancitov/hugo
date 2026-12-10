# Vigía

Bot del Observatorio para la pareja SOXL/SOXS. Primera versión: solo monitoreo y decisión. No opera.

## Qué hace

Vigila la razón SOXL/SOXS con el método Doble franja y avisa una de tres cosas:

- **Verde**: cambiar a moneda verde (SOXL).
- **Roja**: cambiar a moneda roja (SOXS).
- **Dormido**: el rango está demasiado estrecho, no hay nada que hacer.

## Método

El mismo Doble franja del monitor:

- Ventana de 15 horas con velas cerradas de 1 minuto (900): máximo y mínimo corriendo sobre esas 15 horas, para avisar en el momento del cruce.
- Eje: raíz de máximo por mínimo de la razón en la ventana.
- Banda variable a K = 5/3 del semirango (con el rango 15 h entre 3 y 4 % equivale a ±2,5 % a ±3,333 % del eje), y dispara en ese mismo borde.
- Mov. 15 h menor de 3 %: dormido.
- Mov. 15 h de 3 a 4 %: manda la banda variable (cambia cuando la razón cruza el borde de la banda).
- Mov. 15 h mayor de 4 %: manda la banda recortada de ±3,333 %.

Constantes del método, en un solo bloque (el único origen de los números; la tabla completa, con lo que significa cada una, está en `docs/metodo-sox.md`):

| Constante | Valor | De dónde sale |
|---|---|---|
| K: banda | 5/3 = 1,6667 | pone los bordes de la banda a 5/3 del semirango: ±2,5 % del eje con el rango 15 h en el piso y ±3,333 % con el rango 15 h en el tope |
| DISPARO: punto de disparo | 5/3 = 1,6667 (igual que K) | medido en el código anterior: la razón disparo/banda era 1,000 con el rango 15 h en el piso y en el tope, o sea el disparo caía en el borde de la banda |
| PISO: rango 15 h mínimo | 0,03 | por debajo, el método se apaga |
| TOPE: rango 15 h máximo | 0,04 | por encima, la banda se recorta |
| FIJO: banda recortada | K × TOPE/2 = 0,033333 | la banda con el rango 15 h en el tope: ±3,333 % del eje |


El monitor usa las mismas velas cerradas de 1 minuto sobre la misma ventana, así que los extremos salen de los mismos datos. El bot mira además el precio en curso, para avisar en el momento del cruce: puede adelantarse dentro del minuto que todavía no cierra. Es lo esperado.

Los detalles del método están en [docs/metodo-sox.md](../docs/metodo-sox.md).

## Alcance

Solo avisos. Operar por API queda para una fase posterior, cuando la decisión esté probada.

## Archivos

- `vigia.mjs`: el bot local. Lee los precios cada corrida, calcula la razón, el eje y el rango 15 h con velas cerradas de 1 minuto, y devuelve `verde`, `roja` o `dormido` en JSON, con la razón, el eje, el rango 15 h (la clave `rango 15 h` del JSON) y el último cruce visto.
- `worker.js`: el bot en la nube. Misma decisión, corriendo sola.
- `config.json`: toda la configuración de `vigia.mjs` en un solo archivo, simple de cambiar (símbolos, ventana de 15 horas e historia extra; las constantes del método no van ahí: viven en la tabla de docs/metodo-sox.md y en el bloque de arriba de vigia.mjs).

## En la nube

`worker.js` corre en Cloudflare Workers (nivel gratis), despertado cada minuto por un cron. En el canal de Slack #bot-vigia mantiene dos mensajes por estado:

- Al cambiar de estado nace un mensaje fijo con el aviso del cruce ("Cambia a verde", "Cambia a roja", "Se durmió") que nunca se edita: queda como registro del momento del cambio.
- Justo después nace el acompañante, el único que se edita cada minuto con los datos vivos.

Los dos usan el mismo bloque del mensaje vivo del Executor: bloques separados por una línea en blanco, la hora de la última vela leída, la que decide (`9:16 pm`, sin nada delante, con ` atrasada` si esa vela no es la del minuto en curso), el tiempo en la zona (`En verde: 5,6 h`), el precio y el corte de cambio de cada color en la misma línea (`Verde: 34,57 / 32,62`), la razón y el eje (`R/E: 0,69 / 0,62`), lo negociado en la hora (`Monto hora: $83 mil`), el recorrido de la razón en esa hora (`Mov. 1 h: 2,6 %`), el rango 15 h y el próximo cambio. Todo sale de las velas de un minuto que ya se bajan, sin otra consulta. La única línea que no va es la del saldo: el Vigía no consulta saldos.

El tiempo en la zona se cuenta como en el Executor, con los minutos seguidos en el mismo estado leídos hacia atrás en las velas; esas velas alcanzan para unos 100 minutos, y si el cruce quedó más atrás se usa la hora del último cambio, que se guarda al cambiar de zona.

- Aviso de cercanía al cambio de color: cuando la distancia al próximo cambio baja de 2 % suelta un mensaje NUEVO (el emoji de advertencia solo en su línea, una línea en blanco, la hora de la última vela leída, la misma de los reportes, y debajo una sola línea "Prox. cambio: 1,0 %", con la misma abreviatura del bloque vivo), y otro al bajar de 1 %. Cada aviso sale una sola vez por acercamiento: se rearma cuando la distancia vuelve a pasar de 3 % o cuando cambia el color. En dormido no aplica y no avisa. El nivel del aviso vive en el mismo almacén de la nube.

Al siguiente cambio, el acompañante anterior queda como está y nacen un nuevo par. El estado vivo (estado, mensaje a editar y hora del último cambio) se guarda en un almacén de la nube (Workers KV).

Sin claves en el código ni en este repo: el token del bot de Slack vive como secreto de la nube (`SLACK_TOKEN`), y el del bot del Executor en otro (`EXECUTOR_TOKEN`).

## La ruta /aviso

Es un tubo para el Executor. El Executor arma el bloque de texto igual que lo muestra en su pantalla y lo manda con `POST /aviso` en `{"marca": "corte" | "nuevo" | "refresco", "texto": "..."}`. Aquí no se formatea ni se decide nada: con `"nuevo"` publica un mensaje y se queda con él como mensaje vivo; con `"refresco"` edita el mensaje vivo que tiene guardado (su identificador vive en el mismo almacén de la nube) y, si ya no existe, publica uno nuevo y se queda con ese; con `"corte"` publica el texto como mensaje propio y suelta el mensaje vivo, así que el refresco siguiente abre uno nuevo. Es lo que usa el Executor para que un cruce o un cambio de IP quede en el canal como registro. Publica en el canal del Executor (`C0CPUD7B8N9`), no en el del Vigía.

El aviso sale firmado por el bot del Executor: esta ruta usa `EXECUTOR_TOKEN` y no el token del Vigía, así que el mensaje aparece con su nombre y su cara y solo él puede editarlo. Si `EXECUTOR_TOKEN` no está configurado, firma con `SLACK_TOKEN` como antes.

La llave va en la cabecera `x-aviso-clave` y se comprueba contra su huella sha256, que vive como secreto de la nube (`AVISO_HUELLA`). Puede llevar varias huellas separadas por comas, una por aparato que corra el Executor, y basta con que una coincida. La llave misma no se guarda en ningún lado: se genera en el aparato y de ahí no sale. Sin ninguna huella válida la ruta responde 503 y no publica nada.

No toca la decisión ni el estado del Vigía, y si el Executor deja de usarla el Vigía sigue igual.

La fuente de precios de `vigia.mjs` bloquea las IPs de la nube, así que `worker.js` lee la misma pareja en un espejo con precios equivalentes (diferencia menor al 0,1 %, verificada en vivo).

Prueba manual: la página del worker devuelve el estado actual en JSON sin avisar a nadie.

## Cómo correr local

```
node vigia.mjs
```

Node 18 o superior, sin dependencias y sin claves. No guarda estado entre corridas.

## Independencia

Vigía es independiente del Observatorio: sus datos, su flujo y su ejecución son propios. Todo lo suyo vive en esta carpeta, no lee ni modifica archivos, flujos de publicación, pruebas, datos ni cronogramas existentes, y nada de lo suyo los retrasa.
