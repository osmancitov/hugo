# Flujos de GitHub Actions

Los cuatro flujos de `.github/workflows/`, lo que ejecuta cada uno y cómo comprobar que corrió. Todos usan Node 22 y ejecutores `ubuntu-latest`.

## Quién los dispara

- **Diaria** (`actualizacion-diaria.yml`) y **lectura** (`lectura-horaria.yml`): solo `workflow_dispatch`. Los despacha un reloj externo, un Google Apps Script que no vive en este repositorio. El registro de corridas muestra el despacho a las 00:05 UTC y cada 15 minutos. Una corrida despachada por el reloj y una lanzada a mano no se distinguen en GitHub: las dos son `workflow_dispatch`.
- **Visor** (`pages.yml`): cada push a `main` que no sea solo una lectura intradiaria, y también a mano.
- **Tabla de cruces** (`tabla-cruces.yml`): horario propio dentro de GitHub, `17 9 * * *`, las 09:17 UTC (05:17 de Caracas), y a mano.

## 1. Puesta al día diaria

`actualizacion-diaria.yml`. Permisos de escritura, concurrencia `actualizacion-diaria` sin cancelar, máximo 75 minutos. Nueve pasos, cada uno con su commit:

1. `.github/actualizacion-diaria.mjs`: ingiere las velas que faltan y corre la pasada de publicación (indicadores, catálogo, pre-cálculos e inventario). Si la ingesta no llega al día cerrado objetivo, sale con error y no publica; la corrida siguiente lo retoma.
2. `.github/nucleo-diario.mjs`: el núcleo del último cierre.
3. `.github/constancia-diaria.mjs`: la lista de constancia.
4. `.github/listas-diaria.mjs`: Campaña Medianos, Potencia Líderes, Potencia Medianos y Constancia Líderes.
5. `.github/todos-diaria.mjs`: la serie diaria de los «Todos» de cada grupo.
6. `.github/historial-monitor.mjs`: la jornada cerrada en el historial del Monitor.
7. `.github/campana-diaria.mjs`: la carrera de 30 días, su serie y su balance.
8. `.github/canonico-diario.mjs`: el día cerrado de los activos de la lista, en el registro canónico.
9. `.github/publicar-visor.mjs`: pide Pages, espera el resultado y, si falla o no termina, pide una corrida nueva.

Es idempotente: un día ya cubierto no produce cambios ni commits, y si hubo noches sin correr alcanza los días pendientes.

## 2. Lectura de cada 15 minutos

`lectura-horaria.yml`. Permisos de escritura, concurrencia `lectura-horaria` sin cancelar, máximo 29 minutos. Dos trabajos independientes: stocks y cripto. Si el de cripto falla, el de stocks no se entera.

- Restaura de la caché la cola y la pausa (`.estado-intradia`), corre `.github/lectura-horaria.mjs` y publica solo si hubo cambios: hasta cinco intentos de `fetch`, `reset --hard origin/main`, recombinación de la cola, commit y push.
- Mensajes de commit: «Guardar lectura horaria de las HH:MM UTC desde Actions» y «Guardar lectura horaria de cripto de las HH:MM UTC desde Actions».
- `confirmar-horaria.mjs` da por enviada solo la versión exacta que quedó en el commit. Si el push no cabe, la cola espera en la caché para la corrida siguiente.
- Toma la lectura en su cuarto de hora y guarda el instante real. Si el repositorio ya trae una lectura de ese intervalo, no toma otra. La entrada manual `intrahora` fuerza una lectura ya, y es solo para una prueba autorizada.

## 3. Visor

`pages.yml`. Permisos de lectura, Pages y token; concurrencia `pages` sin cancelar. En orden:

1. `node cimiento/historial/generar.mjs`, `node exec/generar.mjs`, `node app/generar-colores-iceberg.mjs` y `node app/generar-rutas-mercado.mjs`: los derivados.
2. `node --test pruebas/estructura-sitio.mjs`: si la estructura del sitio no cumple, no se publica.
3. `node app/sellar-versiones.mjs`: escribe detrás de cada `?v=` la huella del archivo, para que el navegador no se quede con la copia vieja.
4. Configura Pages, empaqueta la raíz del repositorio y despliega. Si el despliegue falla, espera 20 segundos y reintenta una vez.

Por eso todo lo que está en la raíz, incluida `docs/`, queda público.

## 4. Tabla de cruces

`tabla-cruces.yml`. Corre una vez al día y deja `mercado/fondos/monitor-sox/tabla-cruces.json` con los 30 cruces cerrados del método: fecha, zona, PR máxima, PR final y duración. El Vigía y el Executor la leen de la página y la guardan. Al lado deja `curvas-pr.json`, la PR de cada ciclo minuto a minuto (un punto cada 5 minutos) para la gráfica de curvas encadenadas del monitor; la página la pide una sola vez. Si ninguno de los dos archivos cambió, no hay commit.

## Protección de la rama `main`

Protegida contra force-push y contra borrado. No exige pull request ni comprobaciones y no se aplica a administradores. El push normal está permitido.

## Cómo comprobar que corrió

- **Cada 15 minutos**: un commit «Guardar lectura horaria…» que toca solo `registros/intradia/stock/`.
- **Diaria**: tras las 00:05 UTC, los commits de la pasada, el núcleo, la constancia, las listas, los «Todos», el historial, la Campaña y el canónico, y una corrida de Pages en `success`.
- **Tabla**: `tabla-cruces.json` y `curvas-pr.json` con la fecha del día.
- **Falla**: pestaña Actions; relanzar a mano. La diaria es idempotente y la lectura retoma su cola.
- **En vivo**: abrir `https://osmancitov.github.io/hugo/?v=<sha7>` con el SHA del último commit.

## Configuración

- Repositorio público, Pages con fuente «GitHub Actions», y permiso de escritura del `GITHUB_TOKEN` para Actions.
- No hay otros secretos: los flujos usan `GITHUB_TOKEN`.
- Los commits se firman con el autor Osmancito y su correo personal; el committer puede ser otro.
