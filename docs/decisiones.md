# Decisiones del dueño que están en vigor

Reglas fijadas por Osmancito, con la fecha en que las fijó. Lo que diga «decisión del usuario» en un comentario del código es memoria escrita, no una autorización nueva.

## Identidad y publicación

- **Nombre visible**: «Observatorio Bursátil». «hugo» queda solo en la URL y en el nombre del repositorio; las rutas internas no se renombran.
- **Autoría de los commits**: el autor y el committer son Osmancito con su correo personal.
- **Vocabulario**: «caballo» e «hipódromo» no aparecen en la interfaz.

## El método y el monitor (11-dic-2026)

- **La banda y el disparo son ±4 % del eje** (FIJO = 0,04), fijos: no dependen del rango de 15 horas. Con rango de 15 h bajo 3 % el método se apaga y mantiene la posición.
- **El bloque** lleva la razón en su renglón, debajo el porcentaje sobre el eje (R/E) y, en su propio renglón bajo la hora, la PR con sus dos puestos entre los últimos 30 cruces, sin el total.
- **Los dos precios en una línea**, con el rótulo L / S, sin el corte aproximado al próximo cruce.
- **El tiempo en la zona** lleva el rótulo «Tiempo» y el puesto de su duración; el color ya lo dice el emoji.

## El Executor (17-dic-2026)

- **La Salida vende el ciclo antes del cruce** (v2.16, 17-dic-2026, commit 58836c4d1): el nivel es el PR máximo del ciclo menos el 4 % de (100 + PR máximo), o sea `prmax − 0,04 × (100 + prmax)`. Si el PR de una vela cerrada lo toca o baja, el Auto Stop vende a mercado la ficha que tiene y no compra otra; la reentrada es el cruce siguiente. Una sola venta por ciclo.
- **El cruce manda sobre la Salida**: si la misma vela cruza de color, se ejecuta el cruce normal y no se manda una venta de salida aparte.
- **Dos salidas, la que llegue primero**: en el Auto Stop, vende la Salida si el PR toca su nivel (el máximo del ciclo menos el 4 % de 100 + máximo), y vende en el cruce si la razón toca el borde de la banda.
- **La C mide el cruce, no lo dispara**: el cruce se detecta sobre la razón tocando el borde de la banda, no comparando el PR contra la C. La C es esa distancia al cruce puesta en puntos de PR, y se mueve cada minuto con el PR y con la banda.
- **El 4 de la Salida no es el 4 de la banda**: la banda es ±4 % de la razón sobre el eje y no se mueve; la Salida es el 4 % del precio máximo llevado a puntos de PR, y por eso crece con la PR.

## El Executor en dos formas (21-dic-2026)

Los nombres y la regla de salida de este apartado son los de entonces. Desde v2.28 el que aguanta hasta el cruce se llama **Auto**, el nombre **Auto Stop** pasó al modo nuevo, y la Salida ya no vende: se muestra en el parte y nada más (ver «El Executor en tres modos» abajo). Lo demás sigue siendo cierto.

- **Dos automáticos en el menú**: 5) **Automático**, el que aguanta hasta el cruce, y 6) **Auto Stop**, el que sale en S con trailing; exit queda en la 7. Es el mismo programa: una sola función, con el modo como dato.
- **Las dos formas hacen lo mismo en el ciclo**: al cruce venden el color saliente y compran el nuevo con todo, con el mismo tope de 6 cambios en 15 h y los mismos reintentos. Nada más cambia entre una y otra.
- **El Auto Stop lleva la Salida**: el nivel S = prmax − 0,04 × (100 + prmax) persigue el máximo del ciclo y vende el 4 % del precio máximo abajo, antes del cruce.
- **El Automático no tiene esa salida**: no calcula el nivel S ni vende antes de tiempo; la posición aguanta hasta el cruce, como el ciclo que miden el Monitor y el Vigía. El renglón S/C del parte muestra la S con un guion.
- **El parte dice el modo**: la primera línea del bloque, en pantalla y en Slack, dice Automático o Auto Stop, el que esté corriendo.

## El Executor en tres modos (v2.28, 29-dic-2026)

- **Tres modos en el menú, uno detrás del otro**: 5) **Reporte**, 6) **Auto** y 7) **Auto Stop**; Vender queda en la 4 y exit en la 8. Es el mismo programa: una sola función, con el modo como dato.
- **Reporte** es nuevo: corre el ciclo y publica el bloque igual que los otros, y no compra ni vende nada. No manda una sola orden a la casa y no deja marca de venta ni de compra: no toca `.fuera` ni `.monitor-cambios`. El número de ciclo y los topes siguen su curso. El cruce queda dicho en pantalla y anotado en `saldos.txt` como «(reporte)».
- **Auto** es el Automático de siempre: vende el color saliente y compra el nuevo con todo en cada cruce, y aguanta hasta el cruce.
- **Auto Stop** es nuevo: en el cruce que abre ciclo nuevo vende la ficha que sale y **no compra** la del ciclo nuevo. Se queda fuera y no vuelve a entrar hasta que se arranque el programa en Auto. Una sola venta; mientras está fuera no compra nada en los cruces siguientes.
- **La marca de fuera es un archivo propio**, `keys/.fuera`, y no toca los otros estados (`cruces.json`, `.zona`, `.monitor-cambios`). Desde v2.37 esa marca ya no decide el renglón `PR/max`: solo anota `· fuera` la línea del cruce; el estado del parte sale del saldo real (ver abajo).
- **La S ya no vende**: el nivel `S = prmax − 0,04 × (100 + prmax)` se calcula y se muestra en los tres modos, y no dispara ninguna venta. Se retiró del programa la venta por Salida y su estado `keys/.salida-suelo`; un archivo viejo de ese estado se ignora. Sin PR máximo del ciclo el renglón dice `sin máximo`.
- **El título del parte dice el modo**: en v2.29, el bloque abría en pantalla y en Slack con `Executor v2.29 · <modo>` (Reporte, Auto o Auto Stop), y debajo iban el emoji y los datos.
- **Un solo nombre por modo**: `nombre_modo()` en `executor.sh` es el único sitio donde viven los tres rótulos.

## Título de pantalla y bloque (v2.30, 29-dic-2026)

- El título de pantalla conserva `Executor v2.30`, sin el modo.
- El bloque empieza con el emoji solo, una línea en blanco y los datos desde la fecha y la hora. Después del saldo y otra línea en blanco, cierra con `Executor v2.30 · <modo>` (Reporte, Auto o Auto Stop). El mismo bloque va a Slack.

## El aviso de IP no autorizada (v2.33; formato del parte ajustado en v2.34)

- **El caso**: el código `-2015` de Binance reúne rechazos por clave API inválida, IP no permitida o permisos insuficientes; el mensaje no separa esas causas.
- **Detección**: se decide por el código `-2015`, no por el texto del mensaje ni por que aparezca `request ip`. El aviso solicita revisar la IP, pero no afirma que sea la única causa. `-2014` (formato de clave inválido) y `-1022` (firma inválida) no lo disparan. Fuente: [errores de Binance Spot](https://developers.binance.com/en/docs/products/spot/errors).
- **Error de saldo en el parte**: el código sigue clasificando el rechazo, pero el bloque muestra solo el mensaje de Binance, sin anteponer el código. `IP verificar` va después del mensaje, separado por una línea en blanco. Los mensajes y bloques del parte se separan de la misma forma.
- **La frase es `IP verificar`**, elegida por él: empieza por IP para reconocerla de un golpe y no usa la palabra «cambio», que ya significa cambio de zona o de cruce. «Autorizar» le sonaba a orden.
- **En los tres sitios**: `IP verificar` aparece en el parte después del mensaje de Binance, separado por una línea en blanco; también sale como mensaje propio en Slack y con voz, con el mismo motor de la alerta del cruce.
- **Aviso inmediato y repetido**: no se hace una segunda lectura para confirmar; cada vez que falla una vuelta se da el aviso, sin esperar. No se guarda hora de aviso ni se limita la repetición.
- **Al recuperarse**: una línea `IP verificada` en el parte, sin voz ni mensaje propio.

## El Executor en v2.35: formato y mensaje vivo

- El reporte recupera las funciones `suma()` y `decir()` de la v2.33, tomadas del commit histórico. Los renglones de cada grupo quedan juntos; la línea en blanco se usa entre grupos, no entre cada renglón.
- En la falla de saldo `-2015`, el bloque conserva el mensaje de Binance y añade una línea en blanco antes de `IP verificar`. No se publica un mensaje aparte por IP ni se suelta el mensaje vivo. La voz queda como estaba y `IP verificada` sigue siendo una sola línea al recuperarse, sin voz ni mensaje propio.
- El refresco normal sigue usando `chat.update` sobre el mensaje vivo. El corte real del cruce conserva su mensaje propio y su liberación del vivo.

## El estado de posición en el parte (v2.37, 30-dic-2026; se quitó en v2.38)

- **El estado sale del saldo real, no de la marca `.fuera`**: en cada refresco, si la ficha del ciclo está por encima del mínimo operable (5 USDT) cuenta como dentro y el renglón `PR/max` muestra sus números; si no hay esa ficha, dice `PR/max: fuera`. Así una compra a mano deja de convivir con un «fuera» viejo.
- **Si la lectura de saldos falla, el parte no afirma ni dentro ni fuera**: el renglón deja el guion y el aviso queda sin PR, como cuando no hay número que dar.
- **No cambia la operación**: la compra, la venta y el momento del cruce siguen igual, y la marca `keys/.fuera` se sigue escribiendo en el cruce de Auto Stop para anotar la línea del ciclo nuevo.
- **Una sola lectura por vuelta**: la lectura de saldos se adelanta dentro de la misma vuelta y el cruce sigue usando esa misma lectura, sin pedir otra.

## El Auto Sell y el estado de fuera que se va (v2.38, 30-dic-2026)

- **La opción 7 se llama Auto Sell**: menú, pie del bloque y README dicen `Auto Sell`. Es la misma operación automática, sin comprar: en cada cruce intenta vender lo que haya y se acaba ahí. La clave interna del modo sigue siendo `auto_stop`.
- **Se va el estado de fuera**: ni la marca `keys/.fuera`, ni su escritura, ni su lectura, ni la nota `· fuera` de la línea del cruce, ni el estado de posición que la v2.37 calculaba desde el saldo. El renglón `PR/max` vuelve a mostrar sus números del ciclo y, sin el dato, el guion.
- **Sin criterios nuevos**: el saldo se sigue leyendo para lo mismo de siempre (el renglón del bloque y cuánto vender en el cruce), con la consideración de no vender por debajo de 5 USDT y el mínimo por orden del par. La detección del cruce, la compra de los otros modos, el formato por bloques, la voz y el Worker no se tocan.

## La volatilidad en el parte (27-dic-2026)

- **Un renglón nuevo, `V`, debajo de `M/Q`**, en el Vigía y en el Executor, con los mismos números en los dos: `V: 0,3× · 1,0×`.
- **La medida es el rango de la hora**, el mismo número de la `M` del parte: el ancho del rango de la razón en las últimas 60 velas cerradas, en por ciento del eje. Cada bot compara su propia hora contra la misma norma publicada: no hay una tabla por casa.
- **Dos normas en la misma línea, en este orden**: primero la del conjunto (la mediana de todas las horas de los últimos 14 días), que dice si el mercado está muerto o movido; después la de su clase (esa misma hora y ese mismo tipo de día), que dice si esta hora es normal para su clase. Ninguna de las dos sola: la de la clase lee 1,0× un domingo tranquilo y no dice nada; la del conjunto no distingue un martes normal de un domingo normal.
- **Se escribe como cociente**, sin unidades: `V: 0,3× · 1,0×`. Sin tabla el renglón no sale; sin una de las dos normas, esa mitad va con un guion.
- **Las dos normas se publican** en `tabla-cruces.json`, en los bloques `volatilidadConjunto` y `volatilidadClase`, que hornea el trabajo diario con las velas que ya baja. Los bots no piden una consulta más.
- **El tamaño de la posición no se toca**: la volatilidad no escala la posición en esta versión.

## El registro vivo (25-nov-2026)

- **Una lectura cada 15 minutos** de los activos de la lista, en stock y en cripto, con el instante real de cada consulta.
- **Solo los activos de la lista**: el núcleo de 46 campañas. No se lee el catálogo entero.
- **El día cerrado se reconstruye aparte**, con velas de 15 minutos: 97 puntos de 00:00 a 24:00 UTC.

## La Campaña

- **Regla de categorías**: Campaña = raíz((P² + C²) / 2). Rezagados solo con Campaña menor que 1; desde 1, Premium con P ≥ 1 y C ≥ 1, Potentes solo con P ≥ 1, Constantes solo con C ≥ 1.
- **Campo de béisbol** en lugar de cuadrantes: el home es el origen, el radio es logarítmico desde la Campaña 0,1 y la cerca es la Campaña 1.
- **La lista**: ordenada por Campaña de mayor a menor, con el número coloreado por grupo y las columnas Código, Nombre, Av. y Campaña.
- **Sin textos explicativos**: fuera los conteos, la fórmula, el color de cada campaña y el párrafo del campo.

## El núcleo (30-nov-2026)

- **Campañas de 15 a 60 días**: 46 campañas, mínimo 35 (75 %), denominador fijo. Las campañas cortas de 7 a 14 días dejaban entrar activos con alza reciente. Rige desde el cierre del 2026-11-29.
- **El criterio es la proporción**, no un número fijo: 35 y 41 son derivados de 75 %.
- **Un solo sitio para el rango**: `app/modulos/nucleo-regla.mjs`.

## Las seis listas (30-nov-2026)

- Mercado con tres análisis, Campaña, Potencia y Constancia, y dos listas en cada uno: **Líderes** (valor de 1 o más) y **Medianos** (a menos de 0,15 de 1).
- **Constancia**: nueva lista con el mismo 75 % de las 46 campañas, pero por cercanía de la constancia a 1.
- **Nombres del menú**: el análisis antes que el modo.

## El visor

- **Flechas del relieve** (26-nov-2026): la de arriba avanza en el tiempo y, desde la última lectura, vuelve a la primera; la de abajo va al contrario. El ciclo recorre solo lecturas.
- **Zoom inicial del relieve** (26-nov-2026): abre con el zoom máximo, aunque la etiqueta de la hora quede fuera un momento.
- **Las gráficas se trazan al entrar en pantalla** (26-nov-2026), una vez y en un segundo; con movimiento reducido aparecen completas. El batazo del campo se juega al entrar el campo en pantalla, una vez por selección.
- **Canal de máximos y mínimos en Variación diaria** (29-nov-2026): el activo elegido dibuja el máximo y el mínimo de cada día, y el eje se ensancha para mostrar su canal completo.

## Nombres

- **Los activos en caracteres chinos** llevan lectura latina y significado breve entre paréntesis, en todo el Observatorio y en su ficha. Los significados son traducciones literales, no oficiales.

## Posiciones y Exec

- **Asentar Exec** (8-dic-2026): el dueño escribe «Asentar Exec» en Slack con su `registros/saldos.txt` y con eso se asienta la operación. Solo se le pregunta algo cuando no se puede deducir de sus saldos.

## Forma de trabajar

- Una sola cosa para todos y modular: se reutiliza el código compartido y no se duplican reglas.
- Antes de publicar se corre la suite completa; cualquier prueba roja se investiga.
- La primera diaria tras un cambio en el cálculo se comprueba al día siguiente, sin lanzar una corrida manual como sustituto.
- No se relajan los guards para esconder duplicación.
