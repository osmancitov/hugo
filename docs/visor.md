# El visor

Lo que se ve y cómo se llega a cada cosa. El porqué de cada pieza está en [construccion.md](construccion.md).

`index.html` trae el HTML, los estilos y el script principal; `visor-rachas.mjs` y `visor-relieve.mjs` traen dos vistas. Los módulos de `app/modulos/` se cargan con `?v=` y la huella del archivo la escribe `app/sellar-versiones.mjs` al publicar, así que el navegador nunca se queda con la copia vieja.

## Direcciones y menú

El menú principal tiene dos entradas: **Mercado** y **Exec**.

```
/mercado/                                        los tres grupos: Empresas, Fondos, Cripto
/mercado/<grupo>/                                la cadena de análisis del grupo
/mercado/<grupo>/<rama>/<modo>/                  una lista
/mercado/<grupo>/<rama>/<modo>/<código>/         la misma lista con un activo elegido
/mercado/<grupo>/todas/                          el catálogo entero del grupo
/mercado/fondos/monitor-sox/                     el Monitor SOX
/mercado/mareas/                                 Mareas
/exec/                                           Exec
```

Las direcciones son reales, sin `#`: se generan al publicar desde `index.html` (`app/generar-rutas-mercado.mjs`), así que abrir una directo o recargar funciona. Moverse entre vistas no recarga la página.

En cada nivel queda encendido el botón elegido y las opciones nuevas salen una fila más abajo: Mercado, grupo, análisis (Campaña, Potencia, Constancia o Todas) y modo (Líderes o Medianos; Todas no tiene ese nivel).

## Mercado

Es la entrada del visor. De arriba abajo:

1. Los botones de grupo y el reloj: la hora local de quien mira y, al lado, el estado de la Bolsa de Nueva York, con el calendario en el título.
2. **la lista**: los activos del grupo elegido. Elegir uno lo marca en todas las vistas de abajo. Las flechas → y ← recorren la lista en su orden visible, de forma circular y sin mover la página.
3. **Relieve del día**: la curva 3D de los activos de la lista.
4. **Campaña**: el campo de béisbol del activo elegido, con su nombre y el enlace a su ficha.
5. **Horizontes de campaña**: la Campaña de cada activo según la duración de la campaña, de 60 días a 15, con cierre en el último día cerrado.
6. **Horizontes de potencia y constancia**: las dos por duración, de 60 a 15 días. Un triángulo marca la duración sin bajas.
7. **Variación diaria**: una curva por activo en la ventana de 30 días. El activo elegido lleva además su canal, con el máximo y el mínimo de cada día y relleno entre ellos.
8. **Ficha del activo**: código, nombre y enlaces externos. Aparece sin empujar el resto de la página.

La selección es siempre el **núcleo** del último cierre: la lista de activos que aguanta en las 46 campañas de 15 a 60 días. Un activo con Campaña menor que 1 en la ventana de 30 días puede estar en el núcleo, y uno Premium de esa ventana puede no estarlo. Si el núcleo no carga, la página muestra el error, nunca una lista vieja.

**La frontera de la Campaña** es 1. Separa a los rezagados de los demás; dentro de los que pasan, el grupo lo deciden P y C por separado (`grupoDe` en `campana-carrera.mjs`).

**El relieve del día** son crestas con pared, contorno dorado en cero, rotación libre con imán al plano y zoom con pellizco. El tiempo se recorre con dos flechas verticales: la de arriba avanza y, desde la última lectura, vuelve a la primera; la de abajo va al contrario. La altura de cada punto es su variación contra la primera lectura del día. El color va de negro en cero a verde o rojo según el signo, y el mayor valor absoluto fija el brillo de los dos lados. Elegir un punto elige el activo en toda la página. Si un activo no tiene lectura de ese día, un aviso lo dice y su ficha se abre igual.

**El día cerrado**: si el día visible ya cerró, el relieve usa el registro canónico cuando existe y el vivo cuando no. Mercado no tiene selector de día, así que el canónico se ve en la ventana de 00:00 a 01:00 UTC.

## Las seis listas

Mercado tiene tres análisis y cada uno dos listas: **Líderes** y **Medianos**. Con los tres grupos salen seis listas.

| Análisis | Valor de cada campaña de la regla (46 campañas, de 15 a 60 días) | Líderes | Medianos |
|---|---|---|---|
| Campaña | raíz((P² + C²) / 2) | el núcleo | `registros/listas/campana-medianos/` |
| Potencia | P | `registros/listas/potencia-lideres/` | `registros/listas/potencia-medianos/` |
| Constancia | C | `registros/listas/constancia-lideres/` | `registros/constancia/` |

- **Líderes**: el valor es 1 o más; cuanto más arriba, mejor. Una ventana sin bajas cuenta como sin límite.
- **Medianos**: el valor está a menos de 0,15 de 1, por arriba o por abajo. El más mediano es el más cercano a 1. Una ventana sin bajas no cuenta y una ventana toda plana tampoco.
- **Orden de la lista**: las apariciones en las campañas de la regla, de mayor a menor, y a igualdad por Campaña. La columna Av. es 1 si el activo aparece en todas.
- El número de la Campaña se pinta con el color de su grupo: gris rezagados, y los otros tres según P y C.
- **Historial**: cada lista guarda sus jornadas cerradas en `registros/historial-monitor/` y el selector «Día» las abre. Hasta que cierre la primera jornada de una lista, el selector está desactivado.

## Constancia

La lista de constancia usa las mismas 46 campañas y el mismo 75 % que el núcleo, pero un activo aparece en una campaña si su constancia queda a menos de 0,15 de 1. Busca los constantes y callados, no los extremos. El campo de béisbol mide la constancia y no corta a los de arriba de 1. El relieve solo dibuja los activos de esa lista que tienen lectura guardada, y un aviso lista los que no.

## Todas

El último eslabón de la cadena: todo el catálogo del grupo, no los activos de una rama. Su nombre sigue al grupo: «Todas» las empresas, «Todos» los fondos y los cripto. Es una página de lista más, con sus mismas secciones, y no lleva «Ranking actual» porque sin criterio de orden no hay ranking. En esta página una sola conexión trae todos los precios.

## El activo «Todos»

Cada lista tiene un activo más, el promedio simple de las variaciones diarias de sus miembros: una cartera de pesos iguales rebalanceada cada día. Sale en la primera fila del ranking y de la tabla en vivo, como curva blanca en la variación diaria y en los horizontes, y como punto blanco en el campo de béisbol. No lleva Av. ni canal de máximo y mínimo.

## El monitor en vivo de cada lista

Vive dentro de la página de la lista, sin botón propio (`app/monitor.mjs`). Refresca cada 5 segundos.

- **Encabezado**: estado de la conexión, selector «Día» y reloj. Con hoy elegido se ve el vivo; con otro día, solo las listas guardadas de ese día.
- **Tabla en vivo**: precio actual y variación desde las 00:00 UTC, ordenada por variación. El cero se muestra en gris y sin triángulo.
- **Balance del mes**: la evolución de los activos de la lista en los últimos 30 días, desde las velas guardadas.
- **Barras**: 24 horas, 1 hora, 15, 5 y 1 minuto. Cada barra cuenta cuántos activos están por encima, igual o por debajo de su referencia. Las de 1, 5 y 15 minutos usan un búfer de precios alimentado por el WebSocket; las de 1 y 24 horas comparan contra la vela del instante exacto.

## Nombres con lectura latina

Los activos de cripto con nombre en caracteres chinos llevan `lectura` (pinyin) y `traduccion` en `app/modulos/activos-curados.json`, y el catálogo los copia. El formato visible sale de una sola función, `parentesisLectura` en `app/modulos/lectura-latina.mjs`: «币安人生 (Bì'ān Rénshēng, Vida Binance)». Se usa en las listas, la Campaña, la variación, los títulos y la ficha.

## Las otras dos páginas

- **Monitor SOX** (`/mercado/fondos/monitor-sox/`): el par SOXL / SOXS con el método de la banda. Sus secciones y su regla están en [metodo-sox.md](metodo-sox.md).
- **Mareas** (`/mercado/mareas/`): el sector de semiconductores como contexto. Su alcance está en [mision.md](mision.md).

## El nombre y los textos

El título visible es «Observatorio Bursátil» en el `<title>`, en `og:title`, en el `<h1>` y en el alt del avatar. Las palabras «caballo» e «hipódromo» no aparecen.

## Pruebas

`node --test pruebas/*.mjs` desde la raíz, sin red, en algo más de un minuto.
