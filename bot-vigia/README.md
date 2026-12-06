# Vigía

Bot del Observatorio para la pareja SOXL/SOXS. Primera versión: solo monitoreo y decisión. No opera.

## Qué hace

Vigila la razón SOXL/SOXS con el método Doble franja y avisa una de tres cosas:

- **Verde**: cambiar a moneda verde (SOXL).
- **Roja**: cambiar a moneda roja (SOXS).
- **Dormido**: el rango está demasiado estrecho, no hay nada que hacer.

## Método

El mismo Doble franja del monitor:

- Ventana de 15 horas, medida con un dato por minuto (no velas de 15 minutos): máximo y mínimo corriendo sobre esas 15 horas, para avisar en el momento del cruce.
- Eje: raíz de máximo por mínimo de la razón en la ventana.
- Franja variable al 36,25 % del semirrango.
- Grosor menor de 3 %: dormido.
- Grosor de 3 a 4 %: manda la franja variable (cambia cuando la razón la cruza).
- Grosor mayor de 4 %: manda la franja fija de ±2 %.

Con datos por minuto los extremos pueden diferir un poco de los que muestra el monitor (que usa velas de 15 minutos): un pico dentro de una vela entra en la cuenta del bot aunque la vela cierre lejos. Es lo esperado.

Los detalles del método están en [docs/metodo-sox.md](../docs/metodo-sox.md).

## Alcance

Solo avisos. Operar por API queda para una fase posterior, cuando la decisión esté probada.

## Archivos

- `vigia.mjs`: el bot. Lee los precios cada corrida, calcula la razón, el eje y las franjas de 15 horas con un dato por minuto, y devuelve `verde`, `roja` o `dormido` en JSON, con la razón, el eje, el grosor y el último cruce visto.
- `config.json`: toda la configuración en un solo archivo, simple de cambiar (símbolos, ventana de 15 horas, franja 36,25 %, piso 3 %, tope 4 %, franja fija ±2 %).

## Cómo correr

```
node vigia.mjs
```

Node 18 o superior, sin dependencias y sin claves. Está pensado para correr en la nube (no en casa): cualquier servicio que lo ejecute cada minuto basta. No guarda estado entre corridas.

## Independencia

Vigía es independiente del Observatorio: sus datos, su flujo y su ejecución son propios. Todo lo suyo vive en esta carpeta, no lee ni modifica archivos, flujos de publicación, pruebas, datos ni cronogramas existentes, y nada de lo suyo los retrasa.
