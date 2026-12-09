# Executor en el teléfono (Termux)

Pasos para pegar en Termux (app Termux:API instalada desde la misma tienda que Termux):

    pkg update -y && pkg install -y bash curl openssl-tool git termux-api
    git clone https://github.com/osmancitov/hugo.git
    cd hugo/bot-executor
    mkdir -p keys && chmod 700 keys

Pegar las dos claves (solo viven en el teléfono):

    nano keys/.binance-api-key
    nano keys/.binance-secret-key
    chmod 600 keys/.binance-api-key keys/.binance-secret-key

Para que el espejo del Automático llegue al canal de Slack, la llave del aviso se genera aquí mismo y no sale del teléfono. Este comando la crea y muestra su huella (la huella es lo único que se registra del lado de la nube; la llave no se copia a ningún lado):

    mkdir -p keys && openssl rand -hex 16 > keys/.aviso-clave && chmod 600 keys/.aviso-clave && sha256sum keys/.aviso-clave

Con esa huella registrada, el espejo queda andando. Sin registrar, el programa funciona igual y no manda nada.

Es la misma que el secreto `AVISO_CLAVE` del Worker del Vigía. Si el archivo no está, el programa funciona igual y solo avisa en pantalla.

Arrancar el programa (el aviso de vivo arranca solo y se detiene solo al salir):

    ./executor.sh

## Cómo confirmar que corre

- El aviso de vivo deja UNA notificación fija ("Executor · 5:41 · cc 2,40 %") que se actualiza cada minuto en silencio (suena solo la primera vez). Se ve en la pantalla de bloqueo: se despierta el teléfono y la hora debe ser la de ahora. Si la hora quedó vieja, el teléfono lo mató.
- Para que Android no lo mate con la pantalla apagada: Ajustes del teléfono, batería, Termux sin restricciones. El seguro (wakelock) lo toma solo el programa al arrancar y lo suelta al salir.
- Para que la VOZ suene con la pantalla apagada hace falta quitar la restricción de batería a TRES cosas (una sola vez, en Ajustes, batería, uso de batería por app, sin restricciones): Termux, Termux:API y el motor de voz ("Servicios de Google" o "Speech Recognition and Synthesis from Google"). La voz habla por ese motor: si Android lo congela, la notificación llega pero no se oye nada. La vibración no depende del motor, suena con solo el seguro.
- Adentro, la opción 1 (IP) confirma que hay red y qué IP pública tiene el teléfono.

## Ojo con la IP y las claves

- Con datos móviles la IP cambia. Si la clave del exchange tiene lista de IPs permitidas, hay que agregar la IP que muestra la opción 1 (o quitar la restricción, menos seguro).
- Las claves viven solo en `keys/` del teléfono, en el almacenamiento privado de Termux. Nunca al repo ni al chat. Si pierde el teléfono: desactivar la clave en el exchange.
- El aviso de vivo es parte del programa: arranca y se detiene con él, no hay nada aparte que parar.
