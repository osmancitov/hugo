# Decisiones del dueño que están en vigor

Referencia técnica de consulta. El porqué de cada pieza está en [construccion.md](construccion.md).

## Términos de este documento
- **Commit**: un cambio guardado en el historial de un repositorio, con autor, fecha y mensaje.
- **Repositorio**: carpeta de archivos con su historial de cambios, alojada en GitHub.
- **Campaña, P y C**: P es la potencia (suma de variaciones positivas entre el valor absoluto de la suma de las negativas) y C la constancia (días al alza entre días a la baja); Campaña = raíz((P² + C²) / 2).


Reglas fijadas por Osmancito (dueño del Observatorio). La referencia es el mensaje de Slack donde las dio (canal C0CAF12V656), cuando se pudo recuperar. Un texto de un archivo del repositorio que diga «decisión del usuario» es solo memoria escrita, no una autorización nueva.

## Identidad y publicación
- **Nombre visible**: «Observatorio Bursátil». «hugo» queda solo en la URL y en el nombre del repositorio. No se renombran rutas internas. (Hilo del retiro del bot, 1795609617.859149.)
- **Autoría**: norma vigente (Núcleo, commit 7d8d778 del 24-nov-2026): el autor del commit es Osmancito; el committer puede ser otro. Configuración actual de los flujos: autor y committer con la identidad de git del dueño (el correo no se publica aquí).
- **Vocabulario**: «caballo» e «hipódromo» no aparecen en la interfaz. (Indicación del dueño; el mensaje original no se recuperó al escribir esto.)

## Registro horario VIP
- **Ritmo de 15 minutos** (aprobación del dueño, Slack 25-nov 21:44, ts 1795657470.597949: «retira la espera heredada, y agrega una nueva barra de 15 minutos»): los VIP de stock y cripto se leen cada 15 minutos (`app/modulos/ritmo-vip.mjs`, `RITMO_MIN`). El canónico del día cerrado tiene 97 puntos (velas de 15 min); los canónicos con `ritmo_min` ausente son de 60 min y 25 puntos y siguen válidos. Las cuatro barras, 24 h, día, 1 hora (lectura real de unos 60 min antes, tolerancia 8 min; si no existe, queda su espacio vacío «sin datos») y 15 min (lectura de unos 15 min antes, tolerancia 6 min), se mostraban en la Superficie del día y se retiraron con ella el 29-nov-2026; nunca se comparaba 1 hora contra una lectura de 15 min. Los archivos horarios históricos no se tocan.
- **Relanzamiento del 25-nov-2026** (audios del dueño de las 21:03, 21:08, 21:11 y 21:15 en el hilo del canal C0CAF12V656): la lectura horaria masiva de stocks se retira. Solo se leen los VIP (el núcleo de 54 campañas; ambos mercados, sin ampliar cripto al catálogo de 403). Al cierre se reconstruye desde cero el día cerrado de esos VIP con velas de 1 h (25 puntos, 00:00 a 24:00 UTC), como registro nuevo y aparte del vivo. Las diarias de todos los activos siguen completas. Los valores históricos de velas se aceptan como equivalentes, con trazabilidad técnica en el texto y sin distintivo visual.

## Campaña
- **Regla de categorías** (aplica a todo el Observatorio y reemplaza las anteriores): Campaña = raíz((P²+C²)/2); gris (Rezagados) solo si Campaña < 1; desde 1, Premium con P ≥ 1 y C ≥ 1, Potentes solo P ≥ 1, Constantes solo C ≥ 1. (Mensajes 1795613335.682769, 1795613347.123219, 1795613370.142599, 1795613425.124449 y la corrección 1795614764.016559, que cambió «≤ 1» por «< 1».)
- **Campo de béisbol** en lugar de los cuadrantes: el home es el origen de la pelota, el radio es logarítmico desde la Campaña 0,1 y la cerca es la Campaña 1 (hilo 1795571592.838359 y 1795611644.429549).
- **Lista**: una sola lista ordenada por Campaña de mayor a menor, número coloreado por grupo, encabezados Código, Nombre, Tipo y Campaña, sin línea punteada en el centro del campo (hilo 1795611644.429549).
- **Selección**: elegir un activo en la lista sube al título del activo sobre el campo (1795614302.908419, 1795614934.126129).
- **Textos fuera**: conteos, fórmula y color de cada campaña (1795615151.124609); párrafo explicativo del campo (1795615394.222839).

## Visor
- **Sentido de las flechas del tiempo del Relieve** (audio del dueño, 26-nov-2026, Slack ts 1795709023.745469): la flecha de arriba avanza en el tiempo (desde la última lectura vuelve directamente a la primera y sigue avanzando) y la de abajo recorre el sentido contrario; el ciclo recorre solo lecturas y la vista completa del día, la vista al entrar, queda fuera de ese ciclo.
- **Zoom inicial del Relieve** (audio del dueño, 26-nov-2026, Slack ts 1795710919.236659): el Relieve de Mercado abre con el zoom máximo, aunque la etiqueta de la hora quede momentáneamente fuera. Se conserva la lectura más reciente seleccionada.
- **Todas las gráficas con trazado lo muestran al entrar en pantalla** (audios del dueño, 26-nov-2026, Slack ts 1795711952.496959 y 1795711986.078999): el graficador común espera a que la gráfica entre en pantalla solo cuando se le pide (alEntrar, que usa Balance del día; las demás vistas no cambian), y «Evolución», «Potencia y constancia» y «Variación diaria» comparten una sola función (`trazadoAlEntrar`) que traza sus líneas una vez, en 1 s, al entrar. Con movimiento reducido no se anima. Las cuatro barras y el Relieve no tenían animación y no se les añadió ninguna. El batazo de Campaña (la bola del campo) se juega al entrar el campo en pantalla, una vez por selección (audio ts 1795712129.593319); elegir en la lista ya no sube al campo ni mueve la vista.

- **Canal de máximos y mínimos en Variación diaria** (audio del dueño, 29-nov-2026, Slack ts 1795946469.169299; aprobación «Sí, y sí», ts 1795947899.435769): el activo elegido dibuja, junto a su curva de cierre, otras dos con el máximo y el mínimo de cada día (grosor variable según el rango de la jornada); las demás curvas quedan intactas y el eje muestra el canal completo. Los colores se ajustan después.
- **Retirada de la Superficie 3D** (audio del dueño, 29-nov-2026, Slack ts 1795980285.420519): la Superficie 3D quedó obsoleta frente al Relieve del día y se retiró del visor, las rutas, las pruebas y los documentos, incluidos sus selectores de Grupo y Ventana (30/60/90) y las cuatro barras con sus tablas «Ver tabla», que solo se alcanzaban desde ella. La dirección `#/i/iceberg-stock/superficie` redirige a Mercado. El Relieve del día sigue en Mercado con su denominación correcta: «no es una superficie, es una curva 3D». El módulo del visor pasa a `visor-relieve.mjs` y el generador `app/generar-pagina-superficie.mjs` (con `superficie-og.jpg`) sale del flujo de Pages.
- **Retirada de las ventanas de 60 y 90 días de la Campaña** (audio del dueño, 29-nov-2026, Slack ts 1795985301.840689): la selección VIP es el núcleo de 54 campañas de duración variable desde el 27-nov y las carreras de 60 y 90 días quedaron sin ningún lector; se retiran su generación diaria, sus archivos (diarios, series y balances) y sus referencias. La carrera de 30 días se conserva como capa de consulta: alimenta lo que se dibuja en el Relieve del día, el bloque Campaña de Mercado y el Balance del mes del Monitor.

## Nombres
- **Activos en caracteres chinos** llevan lectura latina y significado breve entre paréntesis, en todo el Observatorio y su ficha (1795614378.152739, 1795614410.613859, 1795614503.994839). Los significados son traducciones literales, no oficiales.

## Forma de trabajar
- Una sola cosa para todos, modular: se reutiliza el código compartido y no se duplican reglas.
- Antes de publicar se corre la suite completa; todas deben pasar; cualquier prueba roja debe investigarse.
- La primera diaria tras un cambio en el cálculo de las categorías se comprueba al día siguiente, sin lanzar una corrida manual como sustituto.
- No se relajan guards para esconder duplicación.

## Constancia y renombres (30-nov-2026)
- Audios del dueño del 30-nov-2026 (hilo 1796035779.353439, canal C0CAF12V656; δ confirmado en 1796036558.661009): nueva pestaña **Constancia**, clon de Campaña con otra selección: VIP de constancia = en al menos el 75 % (35) de las 46 campañas de 15 a 60 días, la constancia queda a |C - 1| <= 0,15 de 1, por arriba o por abajo (los constantes y callados, no los que están en el foco). El botón **Mercado** pasa a **Campaña** y el título «Activos VIP» a «VIP de campaña». Las demás gráficas siguen la selección; el campo de béisbol de Constancia se mide en constancia y no corta. Queda abierto «el temita de potencia y constancia». Detalle en [visor.md](visor.md).

## VIP núcleo: campañas de 15 a 60 días (30-nov-2026)
- Decisión del dueño (audios del 30-nov-2026, hilo 1796033774.270749 del canal C0CAF12V656): las campañas cortas de 7 a 14 días pesaban demasiado y dejaban entrar como VIP a los activos con alza reciente. El rango pasa de 7 a 60 a **15 a 60 días**: 46 campañas (60 - 15 + 1), mínimo 35 (75 %), denominador fijo 46. Los demás elementos de la regla no cambian.
- Rige desde el núcleo con cierre 2026-11-29. Ese cierre ya estaba guardado con 7 a 60; el 2026-11-30 (6:3x UTC-4) el dueño pidió ver el listado nuevo ya y autorizó reescribirlo (mensaje de audio 1796034805.694059 del hilo 1796033774.270749, canal C0CAF12V656, recibido por el agente principal). Los cierres 2026-11-26 a 2026-11-28 conservan 7 a 60 (54 campañas, mínimo 41) sin tocar; la regla se elige por el cierre de cada archivo (`reglaDe`).
- Versión vieja del cierre 29-nov conservada para reproducir: `registros/nucleo/<mercado>/previas/261129_nucleo_regla-7-60` (generada 2026-11-30T00:07Z). El archivo nuevo trae el campo `reemplaza` con el motivo, la regla anterior y el núcleo anterior. No se tocaron las proyecciones 1, 2 y 3 ni lo emitido antes de este cambio: se calcularon con el núcleo viejo.
- Efecto en el cierre 29-nov: stock 15 a 16 (sale DRAM; entran AVGO y GME); cripto 14 a 14 (sale PARTI; entra KITE).
- El criterio del dueño es la proporción (75 % de las campañas, audio 1796035036.117779); 35 y 41 son derivados (`MINIMO = ceil(PORCENTAJE * TOTAL / 100)`). Ningún sitio los usa como número fijo.
- Un solo lugar para el rango: `app/modulos/nucleo-regla.mjs`. Lo leen `nucleo.mjs`, `historial-monitor.mjs`, el Monitor y, por el campo `regla` de `actual_nucleo`, la lista de Mercado (Av.) y el balance. Cambiar el rango se hace ahí, con una fecha de cierre desde la que rige.

## VIP núcleo 54 campañas, de 7 a 60 días (27-nov-2026)
- El VIP de Mercado (acciones, fondos y cripto) es el núcleo: activos con Campaña >= 1 en al menos el 75 % (41) de las 54 campañas de 7 a 60 días que terminan en el último día cerrado. Denominador fijo de 54, sin suavizado y sin conteos 1/1.
- Ventana sin días a la baja: cuenta como VIP (límite a infinito) y queda anotada en `sin_bajas`. Ventana toda plana: indefinida, no cuenta.
- Si el núcleo falta, no sirve o tiene 2 o más días de atraso, el cálculo y la página fallan a la vista.
- Hueco de ZM de las 00:00 UTC del 27-nov-2026: se completó una vez con la vela de 15 min de Binance (línea técnica `# Origen tecnico` en esa lectura); no hay regla permanente.

## Botón Posiciones en el Monitor (30-nov-2026)

El dueño quiere seguir en la página las 4 compras de Binance Spot (antes lo hacía un vigilante en una máquina Debian). Decisión: un cuarto botón «Posiciones» en el Monitor, con datos en `registros/posiciones/binance-spot` y precio en vivo desde Binance en el navegador. Solo las 4 compras; sin comisiones. Fuente: Slack, hilo 1796038328.193899.
- Mercado con tres ramas y seis listas (audios del dueño, 30-nov-2026, hilo 1796035779.353439): Líderes (valor de 1 o más) y Medianos (cerca de 1, banda 0,15) para Campaña, Potencia y Constancia. Criterio y nombres fijados por el dueño; ver `visor.md`.
- Proyecciones de los VIP (1, 2 y 3) quitadas del Monitor, del flujo diario y del código el 30-nov-2026, a pedido del dueño (difícil darles seguimiento); se retomarán más adelante. Los archivos ya guardados en `registros/proyecciones/` quedan sin uso.
