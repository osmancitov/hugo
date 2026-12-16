[Lobby](https://github.com/osmancitov/osmancitov.github.io/blob/main/README.md) · [Destilería](https://github.com/osmancitov/destileria/blob/main/README.md) · [Taller](https://github.com/osmancitov/taller/blob/main/README.md) · [Journal](https://github.com/osmancitov/journal/blob/main/README.md) · [Capilla](https://github.com/osmancitov/capilla/blob/main/README.md) · [Sala de máquinas](https://github.com/osmancitov/maquinas/blob/main/README.md) · [Social](https://github.com/osmancitov/social/blob/main/README.md) · [Tesorería](https://github.com/osmancitov/tesoreria/blob/main/README.md) · **Observatorio Bursátil**

# Observatorio Bursátil

Un sitio para consultar datos y desarrollar ideas con las que aprender a operar en bolsa. Cada día ordena cientos de activos por rendimiento y constancia, y durante el día sigue a los que importan. El nombre «hugo» queda solo en la URL y en el nombre de este repositorio.

## Documentación

- [docs/mision.md](docs/mision.md): para qué existe el Observatorio y el criterio de cada cambio.
- [docs/construccion.md](docs/construccion.md): la explicación principal, de cero y en orden. Empieza aquí.
- [docs/arquitectura.md](docs/arquitectura.md): el mapa del repositorio y el papel de cada módulo.
- [docs/datos.md](docs/datos.md): cada carpeta de `registros/`, su formato, quién la escribe y quién la lee.
- [docs/flujos-github.md](docs/flujos-github.md): los cuatro flujos de Actions y cómo comprobar que corrieron.
- [docs/visor.md](docs/visor.md): direcciones, pantallas, las seis listas y el monitor en vivo.
- [docs/metodo-sox.md](docs/metodo-sox.md): el método SOXL / SOXS, con sus constantes, sus resultados y sus estudios.
- [docs/decisiones.md](docs/decisiones.md): las reglas del dueño que están en vigor, con su fecha.
- [docs/estructura-del-sitio.md](docs/estructura-del-sitio.md): la regla de orden del sitio y la comprobación que la vigila.
- [docs/reconstruir.md](docs/reconstruir.md): los pasos para levantar un Observatorio nuevo desde cero.
- [bot-executor/README.md](bot-executor/README.md): el Executor, el programa que opera la cuenta.
- [bot-vigia/README.md](bot-vigia/README.md): el Vigía, el que avisa los cambios de zona.

## Proyectos personales

[Exec](https://osmancitov.github.io/hugo/exec/): la moneda verde, la moneda roja y el registro de cada cambio. El proyecto Cimiento quedó cerrado el 7-dic-2026 y sigue publicado en [su historial](https://osmancitov.github.io/hugo/cimiento/historial/).

## Contenido

- `index.html` y `visor-*.mjs`: el visor.
- `app/`: los módulos que comparten el visor y los flujos.
- `.github/`: los flujos de Actions y los programas que ejecutan.
- `registros/`: todos los datos publicados.
- `mercado/`: las páginas de Mercado.
- `docs/`: esta documentación.

## Fuera del repositorio

Claves, `node_modules/` y los registros locales del Executor. Nunca se publican.

## Pruebas

`node app/generar-rutas-mercado.mjs` y después `node --test pruebas/*.mjs`, sin red, en algo más de un minuto. Son 548 pruebas. La primera orden genera `app/observatorio.mjs`, que no se versiona y que una de las pruebas revisa.
