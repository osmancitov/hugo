# Reconstruir el Observatorio desde cero

Los pasos para levantar uno nuevo, o recuperar este, sin depender de ninguna conversación. Cada paso dice qué comprobar.

## Qué hace falta

- Una cuenta de GitHub con un repositorio público.
- Node 22 para trabajar en local.
- Una forma de despachar `workflow_dispatch` por reloj, para la diaria y la lectura de cada 15 minutos. La de este repositorio es un Google Apps Script que no vive en el repositorio. La alternativa dentro de GitHub es añadir `schedule` a esos dos flujos.
- Ningún secreto propio: los flujos usan `GITHUB_TOKEN`.

## Pasos

1. **Copia el repositorio completo**, incluida `registros/`: es el historial publicado y las velas pasadas no se vuelven a pedir.
2. **Ajusta el nombre del repositorio** en `HUGO_GITHUB` de `actualizacion-diaria.yml`, en las rutas `raw.githubusercontent.com/<usuario>/<repo>/main/...` de `index.html` y en los scripts de `.github/` que construyen direcciones del repositorio.
3. **Activa Pages** con fuente «GitHub Actions» y permite que Actions escriba en el repositorio.
4. **Comprueba las pruebas** en local: `node --test pruebas/*.mjs`.
5. **Primera publicación**: un push a `main`. Pages genera los derivados, comprueba la estructura y publica. Abre `https://<usuario>.github.io/<repo>/?v=<sha7>` y comprueba el encabezado «Observatorio Bursátil».
6. **Lectura**: lanza `lectura-horaria.yml` a mano una vez y comprueba que sube un commit «Guardar lectura horaria…» que toca solo `registros/intradia/stock/`.
7. **Diaria**: lanza `actualizacion-diaria.yml`. Debe dejar los commits de la pasada, el núcleo, la constancia, las listas, los «Todos», el historial del Monitor, la Campaña y el canónico, y una corrida de Pages en `success`.
8. **Automatiza**: despacha la lectura una vez por cuarto de hora y la diaria entre las 00:05 y las 00:14 UTC. Las dos son seguras de repetir.
9. **Verifica la primera diaria automática**: al día siguiente, los archivos nuevos de `registros/categorias/` traen el `grupo` de la regla vigente y el sitio muestra el último día cerrado.

## Si hay que empezar sin historial

- El piso es el 1-ago-2026. Cambiarlo exige revisar `registro-motor`, `inventario-dias`, `campana-*` y las pruebas.
- Sin `velas-24h`, la ingesta reconstruye mes a mes hacia atrás hasta el piso. Puede tardar y toca los límites de la fuente; el motor guarda su avance y retoma.
- El catálogo se regenera desde las velas con `activos-info.mjs` y `activos-curados.json`. Sin entrada curada, un activo aparece con su código y el nombre que dé el cotejo con Binance.

## Qué no tocar sin pensar

- Los módulos que importan los flujos: `barra-movil`, `ciclo-diario`, `intradia-*`, `registro-*`, `sincronizar-registros`, `velas`, `indicadores`, `pre-calculado`, `catalogo`, `campana-*`, `nucleo`, `historial-monitor`, `ritmo-lectura`. Antes de renombrar o borrar uno, busca sus importaciones en `.github/*.mjs` y en `index.html`.
- `grupoDe` en `campana-carrera.mjs`: es la única regla de categorías. Cambiarla obliga a regrupar los archivos diarios y a actualizar su encabezado.
- Los registros históricos: no se reescriben. Los derivados salen de ellos.
- La identidad de los commits: autor Osmancito con su correo personal.
