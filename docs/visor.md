# El visor

Referencia técnica de consulta. El porqué de cada pieza está en [construccion.md](construccion.md).

## Términos de este documento
- **UTC**: hora universal, sin cambio de horario; cada día de velas va de las 00:00 a las 23:59 UTC.
- **Vela diaria**: los precios de apertura, máximo, mínimo y cierre de un activo en un día, más su volumen.
- **Binance**: plataforma que lista activos y publica sus precios.
- **JSON**: formato de texto para guardar datos: pares nombre y valor, y listas ordenadas de valores.
- **GitHub Pages**: servicio de GitHub que publica los archivos de un repositorio como página web.
- **Carrera y puesto**: una carrera es un día de comparación; ese día se ordenan todos los activos por variación y el puesto es la posición (1 es la mejor variación).
- **Campaña, P y C**: P es la potencia (suma de variaciones positivas entre el valor absoluto de la suma de las negativas) y C la constancia (días al alza entre días a la baja); Campaña = raíz((P² + C²) / 2).
- **Iceberg**: para cada día, cuántos activos subieron (cierre igual o mayor que apertura) y cuántos bajaron.
- **Persistencia**: promedio simple de los puestos de un activo en las carreras donde participó.
- **Pre-calculado**: resultado calculado de antemano y guardado como archivo para que el visor lo lea sin calcular.
- **Mercado**: `stock` (acciones y fondos tokenizados) o `cripto` (criptomonedas).
- **Catálogo**: la lista oficial de los activos que cuentan en cada mercado.
- **Pinyin**: escritura de los sonidos del chino con letras latinas.
- **G/P**: razón entre la suma de variaciones positivas y el valor absoluto de la suma de las negativas.
- **Racha**: días seguidos con la misma dirección, alza o baja.
- **Núcleo**: activo del núcleo del último cierre: Campaña de 1 o más en al menos 35 de las 46 campañas de duración variable, de 15 a 60 días (la regla está en [decisiones.md](decisiones.md)). Dentro de la carrera de 30 días, los de Campaña de 1 o más se reparten en Premium, Potentes o Constantes; los de Campaña menor que 1 son Rezagados.
- **Relieve**: la curva 3D en la que cada activo es una cresta cuya altura es su variación contra la primera lectura del día (no es una superficie).
- **Lectura**: foto de los precios de los activos de la lista tomada en un instante, cada 15 minutos.


`index.html` contiene el HTML, el CSS y el script principal. Las vistas de rachas y el relieve están en `visor-rachas.mjs` y `visor-relieve.mjs`. Los módulos de `app/modulos/` se importan con `?v=N` en la URL (por ejemplo `visor-rachas.mjs?v=9`): al cambiar un módulo hay que subir N, porque Pages cachea unos 10 minutos y sin eso el navegador sigue con la copia vieja. Un guard de las pruebas exige esa importación versionada.

## Rutas (el enrutador está en `index.html`)
| Ruta | Vista |
|---|---|
| `#/stock/...`, `#/cripto/...` con `empresas` o `fondos` (solo stock) y `capitalizacion`, `variacion` o `indicadores` | Listas por mercado. Los enlaces a `persistencia` llevan a `variacion`. |
| `#/i/iceberg-stock/superficie` | Dirección retirada con la Superficie 3D (29-nov-2026): redirige a Mercado, donde vive el Relieve del día. |
| `#/buscar` | Búsqueda por código, nombre o lectura. |
| `/mercado/`, `/mercado/<empresas\|fondos\|cripto>/`, `/mercado/<stock\|cripto>/<código>/` | Mercado, la página principal (sección siguiente). Direcciones reales sin `#`: se generan al publicar (`app/generar-rutas-mercado.mjs`) a partir de `index.html`. |
| `/monitor/`, `/monitor/<empresas\|fondos\|cripto>/`, con `?dia=AAAA-MM-DD` para un día cerrado | Monitor en vivo (sección «Monitor»). Mismo shell que Mercado, sin recarga. |

Menú principal (30-nov-2026): Campaña (antes «Mercado»; la dirección sigue siendo `/mercado/`), Monitor, Cimiento y Constancia (`/constancia/`, ver «Constancia»). La lista de Campaña se titula «lista de campaña» (antes «la lista»).

Variación (stocks empresas, fondos y cripto): el selector tiene cinco órdenes, G/P, Día, Oscilación, Rango diario y Variación acumulada, sin selector de dirección y sin cuadro de filtro propio (queda la búsqueda global). La racha se ve como columna de datos. Debajo del selector solo se lee «27 de agosto → 24 de noviembre • N de M activos» (sin año; N = activos comparables, M = todos los de la lista). Un aviso de fuente aparece únicamente si el archivo del día falta o está atrasado.

## Campaña
Cada día cerrado se clasifica a cada activo que tenga todas las velas de la ventana de 30 días. Esta carrera es una capa de consulta: la leen lo que se dibuja en el Relieve del día (los activos de la lista del núcleo clasificados en ella), el bloque Campaña de Mercado (lista, campo, evolución, variación diaria y horizontes) y el Balance del mes del Monitor. La selección (la lista «la lista» de Mercado, el relieve, los horizontes y la variación) no sale de estas carreras: sale del núcleo de 46 campañas de 15 a 60 días (`registros/nucleo/<mercado>/actual_nucleo`), y un Rezagado a 30 días puede estar en el núcleo. Si el núcleo no carga, la página muestra el error, nunca una lista vieja.
- **Potencia P** y **constancia C**: calculadas desde los días al alza y a la baja de la ventana. Constancia = días al alza / días a la baja; potencia = suma de variaciones positivas / valor absoluto de la suma de las negativas (`campana-carrera.mjs`, líneas `potencia = pos / Math.abs(neg)` y `constancia = dp / dn`).
- **Campaña** = raíz((P² + C²) / 2). Vale 1 con P = 1 y C = 1.
- **Grupo** (única fuente: `grupoDe` en `campana-carrera.mjs`):
  - Campaña menor que 1: **Rezagados** (gris).
  - Campaña de 1 o más: **Premium** si P ≥ 1 y C ≥ 1; **Potentes** si solo P ≥ 1; **Constantes** si solo C ≥ 1. Con Campaña ≥ 1 siempre se cumple al menos una de las dos.
- Cada archivo diario guarda el grupo; el visor, la leyenda y los colores lo leen de ahí, no recalculan.
- **Orden** de la lista «la lista» de Mercado: Av. de mayor a menor y, a igual Av., por Campaña (`campana-orden.mjs`). Columnas: Código, Nombre, Av. y Campaña. Av. = apariciones en las campañas de la regla del núcleo (46; 54 hasta el cierre del 29-nov) por unidad: 1 si es perfecto, si no dos decimales sin el cero de la izquierda (.89). El número de la Campaña se pinta con el color del grupo del activo en la ventana de 30 días (gris para Rezagados).
- **Campo de béisbol**: el home es el origen de la pelota (no un valor). La distancia es la Campaña con radio logarítmico desde 0,1: ρ = log2(r / 0,1). Anillos en 0,25, 0,5, 1 y 2; la cerca verde es la Campaña 1. Potencia a la izquierda (amarillo), constancia a la derecha (azul), Premium al centro (verde), Rezagados en gris. Al elegir un activo se anima la pelota con la misma función que usan las demás gráficas (`trazadoAnimado`).
- **Selección desde la lista**: la vista no se mueve (decisión del dueño, audio 26-nov-2026 12:54: sin saltos, las animaciones salen al deslizar). El batazo del campo espera a que el campo entre en pantalla y se juega una vez por selección; si se elige algo fuera de vista, se muestra al llegar. El visor no usa `scrollIntoView` (un guard de las pruebas lo prohíbe).
- La Campaña no lleva textos explicativos; solo «Último día cerrado…».

## Nombres con lectura latina
Dos activos de cripto tienen nombre en caracteres chinos: `币安人生` y `牛来`. Se anotan en `app/modulos/activos-curados.json` con `lectura` (pinyin) y `traduccion` (traducción literal breve, no oficial), y la pasada de catálogo los copia a `registros/catalogo/cripto` (campos en `CAMPOS_CURADOS` de `catalogo.mjs`). El formato visible sale de una función, `parentesisLectura` en `app/modulos/lectura-latina.mjs`: «币安人生 (Bì'ān Rénshēng, Vida Binance)». Se usa en las listas, Campaña, Variación, títulos y ficha. En el punto elegido del campo va solo el código para que no se corte. Para añadir un nombre así: anotar `lectura` y `traduccion` en el JSON curado y regenerar el catálogo.

## Otras vistas
- **Iceberg** (indicador «Iceberg 2D»): por día cerrado UTC, activos en alza y a la baja (barra verde y roja). Ventana de 90 días en `registros/pre-calculado/<mercado>/iceberg-90d` (la vela plana cuenta como verde).
- **Persistencia**: promedio simple de los puestos de cada activo en las carreras donde participó (una carrera por fecha UTC con velas cerradas). No tiene vista propia; el cálculo lo usa la Campaña. Los enlaces `#/…/persistencia` llevan a Variación.
- **Variación y rachas**: razón G/P y racha por activo desde sus velas diarias (`visor-rachas-datos.mjs`).
- **Día cerrado en Mercado**: si el día visible ya cerró, el Relieve usa el registro canónico (97 puntos de 15 min, o 25 si es heredado, 00:00 a 24:00 UTC) cuando existe; si no, el vivo. Mercado no tiene selector de día, así que el canónico se ve en la ventana 00:00-01:00 UTC (hasta la segunda lectura del día nuevo). Los activos de la lista de ese registro son los del núcleo vigente al cierre (46 campañas de duración variable, de 15 a 60 días).
- **Capitalización**: lista por capitalización con fichas curadas.

## Nombre visible
«Observatorio Bursátil» en `<title>`, `og:title`, `<h1>` y el alt del avatar. El visor no usa las palabras «caballo» ni «hipódromo».

## Mercado (la página principal)
Es la entrada del visor. Dirección `/mercado/`: muestra tres botones, Empresas, Fondos y Cripto. Elegir uno lleva a `/mercado/<grupo>/`; con un activo elegido, `/mercado/<stock|cripto>/<código>/` (el grupo se deduce del activo). Moverse entre estas vistas no recarga la página (History API); abrir una dirección directo o recargar funciona porque cada una existe como entrada generada con respuesta 200. El periodo es siempre 30 días. El menú principal tiene dos entradas: Mercado y Cimiento.

**Orden de la página**, de arriba abajo:
1. Botones de grupo, y debajo el reloj: «Hora actual» en amarillo y la hora local de quien mira en blanco, con el indicador corto de la Bolsa de Nueva York.
2. **la lista**: lista de los activos de la lista del grupo elegido. Elegir uno de la lista lo marca en todas las vistas de abajo. Las flechas → y ← eligen el siguiente y el anterior en el orden visible de la lista (circular, sin mover la página); no actúan al escribir en un campo ni con Ctrl, Cmd, Alt o Mayús.
3. **Relieve del día**: la curva 3D de los activos de la lista.
4. **Campaña**: campo de béisbol del activo elegido, con su nombre y enlace a su ficha.
5. **Horizontes de campaña**: Campaña de cada activo del núcleo según la duración de la campaña, de 60 a la duración mínima de la regla del núcleo (15; 7 en los cierres hasta el 29-nov), con cierre en el último día cerrado. Escala predeterminada de 0,5 a 4 (logarítmica, con el 1 como referencia); lo que sale de ella se recorta al marco. Al elegir un activo, la escala se amplía lo justo para mostrar su curva completa; al soltarlo, vuelve a la predeterminada.
6. **Horizontes de potencia y constancia**: potencia y constancia por duración, de 60 a la duración mínima de la regla del núcleo (15; 7 en los cierres hasta el 29-nov). Un triángulo marca la duración sin bajas (valor no finito). Misma escala predeterminada de 0,5 a 4; al elegir un activo se ajusta a sus dos curvas y al soltarlo vuelve.
7. **Variación diaria**: variación de los activos de la lista en la ventana. Una curva por activo (cierre contra apertura de cada vela diaria). El activo elegido lleva además su canal: dos curvas finas con el máximo y el mínimo de cada día, contra la misma apertura (`(máximo/apertura − 1)` y `(mínimo/apertura − 1)`, de las mismas velas de `registros/velas-24h/`), con relleno tenue entre ellas; el eje parte de la escala predeterminada de −10 % a +10 % y, al elegir el activo, se ensancha para mostrar su curva y su canal completos, sin cortar sus extremos aunque sean desmesurados (decisión del dueño, 1795947899.435769, y audio 29-nov-2026); al soltarlo vuelve a ±10 %. Lo que cae fuera del marco se recorta y lleva marca de borde con su porcentaje real. La regla del eje sube de paso (5, 10, 25, 50 %) para no pasar de unas 12 líneas. Las demás curvas no cambian. Los colores del canal siguen el grupo del activo.
8. **Ficha del activo**, al final: código y nombre, una línea amarilla debajo y los enlaces externos (por ejemplo Gobierno, Stock Analysis, TipRanks, TradingView, Binance y Oficial, según el activo). Aparece y desaparece sin empujar el resto de la página. Sin activo elegido no hay ficha. Una ficha de un activo del catálogo que no está en la lista actual se abre igual y lleva un aviso «no está entre los activos de la lista actuales».

Los títulos «la lista» y «Relieve del día» van en blanco y grandes; «Campaña», «Horizontes de campaña», «Horizontes de potencia y constancia» y «Variación diaria» van en dorado y pequeños.

- **Núcleo**: el núcleo del último cierre (`registros/nucleo/<mercado>/actual_nucleo`), dentro del grupo elegido (empresas, fondos o cripto): activos con Campaña de 1 o más en al menos 35 de las 46 campañas de duración variable, de 15 a 60 días. No es la clasificación de una ventana: un Rezagado de la carrera de 30 días puede estar en la lista si está en el núcleo, y un Premium de esa misma carrera puede no serlo.
- **Frontera de la Campaña**: Campaña 1 (raíz((P²+C²)/2) = 1). En cada carrera de ventana esa línea separa Rezagados de Premium, Potentes y Constantes, y en el campo de béisbol la cerca (radio 1) es esa misma frontera. Esa línea no separa Premium de Potentes o Constantes: eso lo deciden P y C por separado (`grupoDe` en `campana-carrera.mjs`). Un activo puede tener P ≥ 1 o C ≥ 1 y ser Rezagado si su Campaña es menor que 1. La condición de la lista de Mercado es otra: estar en el núcleo (Campaña de 1 o más en al menos 35 de las 46 campañas de 15 a 60 días).
- **Relieve del día**: crestas con pared, contorno dorado en cero, rotación libre con imán al plano, marcas fijas cada 10 puntos, zoom con pellizco y rueda. Sin selector de grupo, sin franja y sin leyenda de colores. El tiempo se recorre con dos flechas verticales: la de arriba avanza en el tiempo y, desde la última lectura, vuelve directamente a la primera (00:00 UTC) para seguir avanzando; la de abajo recorre el sentido contrario (desde la primera vuelve a la última). El ciclo recorre solo lecturas: la vista completa del día es la vista al entrar y queda fuera del ciclo de las flechas. Mantener una flecha pulsada recorre diez lecturas por segundo. Muestra la hora de la lectura junto al punto elegido, no un rango arriba. La altura de cada punto es su variación contra la primera lectura del día. **Color**: negro en cero, verde para positivos y rojo para negativos. El mayor valor absoluto del relieve (positivo o negativo) fija el brillo máximo en los dos signos, sin piso mínimo; el lado con menos recorrido queda más apagado. Se recalcula con cada lectura nueva (`topeAltura` y `colorAltura` en `visor-relieve.mjs`). Si todo el relieve vale cero, el tope es 1 para no dividir por cero. Elegir un punto elige el activo en toda la página, y tocar el vacío suelta la selección. Si un activo no tiene lectura horaria (por ejemplo, un cripto fuera del registro), un aviso lo dice y su ficha y su Campaña se consultan igual. Abre con el zoom máximo (2×) para ocupar el espacio de la gráfica; con ese acercamiento la etiqueta de la hora puede quedar momentáneamente fuera, pero la lectura más reciente sigue seleccionada.
- **Animación de entrada**: Horizontes y Variación diaria se dibujan una sola vez, en 1 s, cuando entran en pantalla; con movimiento reducido aparecen completos. El Relieve no tiene trazado.
- **Datos que alimentan la página**: `nucleo/<mercado>/actual_nucleo` (la lista y su Av.), `serie_carrera-30d` (P y C por día), los días `_carrera-30d`, `intradia` y su canónico. La hora del Observatorio es UTC. El registro horario de cripto empieza el 26-nov-2026 a las 00:00 UTC.
- **Estabilidad al cargar**: los bloques superiores reservan su alto (el último medido, o una proporción del ancho) para que el Relieve no salte mientras llegan los datos (`index.html`, `vistaMercado`).
- **Reloj**: el reloj de la página es la hora local de quien mira y solo aparece en la página del grupo, no en la portada ni en la elección de grupo.
- **Calendario NYSE**: cada vista de Mercado muestra junto al reloj un texto corto con el estado de la bolsa (abierta, cerrada, sesión corta); el texto largo y el enlace al calendario están en su título (tooltip). La hora se muestra en UTC-4 fijo (`app/modulos/bolsa-nyse.mjs`). El 26-nov-2026 no hay sesión y el 27-nov cierra a las 13:00 ET; la ausencia de vela del 26 es legítima, sin imputar ceros. Fuente: https://www.nyse.com/trade/hours-calendars

## Constancia
Pestaña de exploración (decisión del dueño, audios del 30-nov-2026, canal C0CAF12V656; δ = 0,15 confirmado en el mensaje 1796036558.661009). Es un clon de la vista Campaña en `/constancia/`, `/constancia/<empresas|fondos|cripto>/` y `/constancia/<stock|cripto>/<código>/` (misma página y mismo código, con `enConstancia()`; las entradas las genera `app/generar-rutas-mercado.mjs`). Cambia solo la selección y lo que depende de ella:
- **lista de constancia**: mismas 46 campañas (15 a 60 días) y mismo 75 % (35 de 46) que el núcleo, pero un activo «aparece» en una campaña si su constancia (días al alza / días a la baja) está cerca de 1, por arriba o por abajo: |constancia - 1| <= δ, con δ = 0,15 (`CONSTANCIA_DELTA` en `nucleo-regla.mjs`, el único sitio). Se buscan los constantes y callados, no los extremos. Sin días a la baja no hay constancia finita y no cuenta.
- **Datos**: `registros/constancia/<mercado>/<AAMMDD>_constancia` y `actual_constancia`, con la misma forma que el núcleo (`nucleo`, `activos[{codigo, apariciones, evaluables, desvio}]`, `regla`); módulo `app/modulos/constancia.mjs`, paso diario `.github/constancia-diaria.mjs` tras el núcleo. No toca `registros/nucleo` ni nada emitido.
- **Lista «lista de constancia»**: Av. de mayor a menor y, a igual Av., el más cerca de 1; la columna es la Constancia de la ventana de 30 días.
- **Campo de béisbol**: la distancia del batazo es la constancia (la cerca es la constancia 1), la dirección sigue siendo el balance entre P y C, y no se corta a los de arriba de 1 (la leyenda cuenta también a los Rezagados). Queda pendiente, dicho por el dueño, «el temita de potencia y constancia»: el campo también grafica potencia y los cercanos a 1 la incluyen.
- Horizontes de campaña, Horizontes de potencia y constancia y Variación diaria quedan como en Campaña: siguen la selección de arriba.
- **Relieve**: el registro horario solo lee los activos de la lista del núcleo de campaña, así que en Constancia el relieve dibuja solo los lista de constancia que también tienen lecturas; el aviso lista los que no.

## Pruebas
`node --test pruebas/*.mjs` (unos 75 s, sin red). Cualquier prueba roja debe investigarse.

## Monitor
`/monitor/` y `/monitor/<empresas|fondos|cripto>/` se abren sin recargar desde el router de `index.html`; la lógica vive en `app/monitor.mjs` (`entrar`/`salir`). `monitor/index.html` no se versiona: lo genera `app/generar-rutas-mercado.mjs` al publicar. Sin grupo elegido no hay contenido, ni título ni marcador. La cabecera es breve: título, estado de la conexión («en vivo», «último dato ahora») y la fecha y hora legibles de la última actualización (mes en letras, hora en el huso de quien mira, sin etiquetas ni explicaciones). Monitor no muestra el estado de la Bolsa de Nueva York. Elegido un grupo (Empresas, Fondos o Cripto), de arriba abajo:
1. **Balance del mes**: evolución de los activos de la lista del grupo en los últimos 30 días (`vistaBalanceGrupo`). Se calcula en el visor desde la carrera de 30 días y las velas diarias guardadas, siguiendo al conjunto núcleo del grupo; no lee un archivo pre-calculado. Una vela sin cambio cuenta como «igual», ni alza ni baja. Reserva su alto según el ancho (`altoBalance`) para no empujar el contenido al cargar.
2. **Selector de día cerrado**: campo «Día cerrado» (desde 2026-09-30) y botón «En vivo». Con un día elegido se retiran la cabecera de conexión, el Balance del mes, la tabla en vivo y las barras, y bajo el selector quedan solo las listas guardadas de ese día (`registros/historial-monitor/`, la lista calculada al cierre del día anterior y el rendimiento de la vela diaria del día): Activo con enlace a su ficha, Av., Cierre y la variación del Día. Un día cerrado también se puede abrir directo con `?dia=AAAA-MM-DD`.
3. **Tabla en vivo**: los activos del grupo (precio del WebSocket de Binance, repintado cada 5 s), ordenados por su variación, en las columnas Activo (con enlace a su ficha), Actual y Hoy (la variación desde 00:00 UTC). El cero se muestra «0.00 %» en gris y sin triángulo, solo presentación: la igualdad que cuentan las barras sigue siendo la del precio exacto. Sin dato, «—». La tabla y las barras aparecen juntas cuando llegan los datos.
4. **Cinco barras en vivo**: 24 horas, 1 hora, 15 min, 5 min y 1 min. Cada barra cuenta cuántos activos del grupo están por encima (verde), igual (gris) o por debajo (rojo) de su referencia, y se repinta con cada lectura de 5 s. Si falta la referencia de un activo, la barra anota «sin dato: n». Cada barra lleva un «Ver tabla» plegable con los datos de su ventana: activo enlazado, su precio de referencia (columna «Hace 24 h», «Hace 1 hora», etc.) y la Variación; las tablas abiertas siguen abiertas al repintar.
   - **1 min, 5 min y 15 min**: cada activo tiene un buffer de precios (`barras-vivas.mjs`, retención de 20 min) que se siembra al conectar con velas de 1 s de Binance (hasta 1000, unos 16,6 min) y se alimenta con el WebSocket. La referencia es el último precio en o antes de «ahora − N min», sin mirar hacia adelante. Un punto repetido se actualiza, uno atrasado se descarta y la siembra no pisa lo recibido en vivo. Al reconectar se vuelve a sembrar.
   - **1 hora y 24 horas**: referencia = vela de 1 s en el instante exacto, renovada cada 60 s.

## Monitor · Posiciones

Cuarto botón del Monitor (`/monitor/posiciones/`), junto a Empresas, Fondos y Cripto. Muestra solo las compras del dueño en Binance Spot del 30-nov-2026 (GLWB, AMDB, AVGOB, GMEB; Cimiento no tiene posición abierta), con el cambio contra el precio de compra y la ganancia en USDT (sin comisiones), repintado cada 5 s como el Monitor. Vive en `app/posiciones.mjs`, lee `registros/posiciones/binance-spot` y el precio llega directo desde Binance al navegador (WebSocket, con respaldo REST): no depende de ninguna máquina local. Reutiliza los estilos del Monitor (`estilosMonitor`). Pedido por el dueño en Slack, hilo 1796038328.193899.

Relieve de posiciones (pedido del dueño, Slack 1796039567.098099): debajo de la tabla, el mismo relieve de Mercado graficando las 4 posiciones. La primera lectura es la compra, así que la altura de cada cresta es el cambio contra el precio de compra. Las demás franjas salen de velas de 1 min de Binance (hasta 150) y la última es el precio vivo; se rearma cada minuto. No toca el registro horario.

Relieve de Posiciones, ajuste (Slack 1796040825.047619): abre con dos toques de zoom out (zoom 1,35 en vez de 2; Mercado sigue en 2) y cada curva lleva su nombre al inicio (opciones `zoomInicial` y `rotulosCurvas` de `montarSuperficie`).

## Mercado: ramas y listas (30-nov-2026)
Menú principal: Mercado, Monitor y Cimiento. Mercado ofrece tres ramas (Campaña, Potencia, Constancia) y cada rama dos listas, Líderes y Medianos (nombres del dueño); cada lista tiene Empresas, Fondos y Cripto. Son 6 listas; las 46 campañas (15 a 60 días, 35 de 46 = 75 %) y el cierre son los de siempre.
- **Valor de la ventana**: Campaña = raíz((P² + C²) / 2); Potencia = P (suma de variaciones positivas entre el valor absoluto de la suma de las negativas); Constancia = C (días al alza entre días a la baja).
- **Líderes**: el valor es 1 o más (mientras más arriba, mejor). Sin bajas y con alzas cuenta como sin límite.
- **Medianos**: el valor está cerca de 1, a no más de 0,15 por arriba o por abajo (`CONSTANCIA_DELTA`, banda confirmada en 1796036558.661009). El más mediano es el más cercano a 1. Sin bajas no cuenta; ventana toda plana no cuenta.
- **Datos**: Campaña Líderes = `registros/nucleo/` (el núcleo de siempre); Constancia Medianos = `registros/constancia/` (la antigua Constancia); las otras cuatro en `registros/listas/<clave>/<mercado>/` (`.github/listas-diaria.mjs`, módulo `listas.mjs`).
- **Direcciones**: `/mercado/` (ramas), `/mercado/<rama>/` (listas); `/mercado/<grupo>/` sigue siendo Campaña Líderes y `/constancia/<grupo>/` Constancia Medianos; las otras: `/campana-medianos/`, `/potencia/`, `/potencia-medianos/`, `/constancia-lideres/`.
- Pendiente: el audio dice «promedio simple de los porcentajes de ganancia» para Potencia; hoy Potencia es la P de siempre (suma de alzas / suma de bajas). Por confirmar.

## Monitor por lista (30-nov-2026)
El Monitor tiene el mismo menú que Mercado: `/monitor/` (Campaña, Potencia, Constancia y Posiciones), `/monitor/<rama>/` (Líderes, Medianos), `/monitor/<rama>/<modo>/<grupo>/` (Empresas, Fondos, Cripto). La lista elegida (`listaDeRuta` en `nucleo-regla.mjs`) decide los activos: `app/monitor.mjs` lee su archivo con `archivoActualLista` y el balance sigue la misma lista. Refresca cada 5 s. Las direcciones de antes (`/monitor/<grupo>/`) entran a Campaña Líderes. El día cerrado (historial de jornadas) solo existe para Campaña Líderes: en las otras listas la barra de fecha no se muestra.

## Una página por lista (30-nov-2026)
La página de cada lista (`/mercado/…`, `/potencia/…`, etc.; `/monitor/<rama>/<modo>/<grupo>/` lleva a ella) junta Mercado y Monitor, de arriba abajo: tabla «Líderes de potencia» (o la que sea), ficha del activo elegido (nombre y enlaces), Monitor en vivo (balance y barras, refresco 5 s; `app/monitor.mjs` con la lista elegida), Campaña (campo, horizontes y variación diaria) y, al último, el Relieve del día (se rearma cada minuto). Todos los relieves (Mercado, día cerrado del Monitor y Posiciones) usan `opcionesRelieve` de `index.html`: zoom inicial 1,35 (dos toques de zoom out), nombre de cada curva al inicio y `vista` (giro, inclinación, altura y zoom), que el rearmado no reinicia. Sin predicciones.

## Día cerrado en las seis listas

La barra «Día cerrado» sirve en las seis listas. Campaña Líderes guarda su historial en `registros/historial-monitor/<mercado>/` (desde el 30-sep-2026); las otras cinco, en `registros/historial-monitor/<lista>/<mercado>/`, desde el 30-nov-2026 (las listas se recalculan con las velas guardadas hasta el cierre anterior, procedencia «reconstruido»). El paso diario `.github/historial-monitor.mjs` agrega la jornada cerrada de cada lista y mercado. Hasta que cierre la primera jornada de una lista, su selector de fecha queda desactivado («Historial no disponible»).

## Menú

Mercado ofrece Campaña, Potencia y Constancia (cada una con Líderes y Medianos, y estos con Empresas, Fondos y Cripto). Cimiento ofrece Posiciones (`/cimiento/posiciones/`) e Historial (la página de Cimiento, `/cuenta/`). En cada nivel queda encendido el botón elegido, y las opciones nuevas salen una fila más abajo. Ya no hay botón Monitor: cada lista trae su monitor, y las direcciones `/monitor/…` redirigen a Mercado, a la página de la lista o a Posiciones.
