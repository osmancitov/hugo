#!/usr/bin/env python3
"""Estudio de la banda sobre un par de Binance.

Baja velas de un minuto, arma el eje de 900 velas y prueba anchos de banda
simetricos sobre ese eje. Responde una sola pregunta: este par, con esta
regla, tiene borde o no.

Uso:
    python3 estudio-banda.py QNTBUSDT
    python3 estudio-banda.py LITEBUSDT --desde 2026-07-29 --hasta 2026-12-18

Sin --desde arranca el 29-jul-2026, el mismo punto de los estudios del metodo.
Las horas son de Caracas (UTC-4). La friccion es la del metodo: 0,4 % por
operacion, descontada en cada ciclo. Un ciclo es: compra cuando el precio
cierra por encima de eje + banda, vende cuando cierra por debajo de eje - banda,
y no se vuelve a comprar hasta que haya cerrado antes por debajo de la banda
de abajo.

Solo usa la biblioteca estandar de Python 3.
"""

import argparse
import json
import statistics
import sys
import time
import urllib.request
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

API = "https://data-api.binance.vision/api/v3/klines"
TZ = timezone(timedelta(hours=-4))
VENTANA = 900
FRICCION = 0.004
BANDAS = [0.3, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5]
MIN_CICLOS = 20
DESDE_POR_DEFECTO = "2026-07-29"


def pedir(url, intentos=6):
    error = None
    for k in range(intentos):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.loads(r.read().decode())
        except Exception as e:  # red intermitente
            error = e
            time.sleep(0.8 + 1.2 * k)
    raise SystemExit("no pude leer %s: %s" % (url, error))


def ms(fecha):
    return int(fecha.timestamp() * 1000)


def velas(par, desde_ms, hasta_ms):
    """Velas de un minuto entre dos instantes, en paralelo de a 1000."""
    ultima = pedir("%s?symbol=%s&interval=1m&limit=1000" % (API, par))
    if not ultima:
        raise SystemExit("el par %s no tiene velas de un minuto" % par)
    fin = min(ms(hasta_ms), ultima[-1][0])
    arranques = list(range(desde_ms, fin + 1, 1000 * 60000))
    if len(arranques) > 400:
        raise SystemExit("son %d paginas; acorta el tramo con --desde" % len(arranques))

    def pagina(inicio):
        return pedir("%s?symbol=%s&interval=1m&limit=1000&startTime=%d" % (API, par, inicio))

    vistas = {}
    with ThreadPoolExecutor(20) as ex:
        for trozo in ex.map(pagina, arranques):
            for v in trozo:
                vistas[v[0]] = float(v[4])
    if not vistas:
        raise SystemExit("el par %s no devolvio velas en ese tramo" % par)
    tiempos = sorted(vistas)
    return tiempos, [vistas[t] for t in tiempos]


def eje_de(cierres):
    """Eje de cada minuto: (maximo + minimo) / 2 de las ultimas 900 velas."""
    n = len(cierres)
    eje = [0.0] * n
    maximos, minimos = deque(), deque()
    for i in range(n):
        while maximos and cierres[maximos[-1]] <= cierres[i]:
            maximos.pop()
        maximos.append(i)
        while minimos and cierres[minimos[-1]] >= cierres[i]:
            minimos.pop()
        minimos.append(i)
        fuera = i - VENTANA
        while maximos[0] <= fuera:
            maximos.popleft()
        while minimos[0] <= fuera:
            minimos.popleft()
        if i >= VENTANA - 1:
            eje[i] = (cierres[maximos[0]] + cierres[minimos[0]]) / 2.0
    return eje


def operar(cierres, eje, banda, desde_i):
    """Los resultados de cada ciclo cerrado, con la friccion ya descontada."""
    arriba = 1 + banda / 100.0
    abajo = 1 - banda / 100.0
    resultados = []
    dentro = False
    armado = True
    entrada = None
    for i in range(desde_i, len(cierres)):
        e = eje[i]
        if e <= 0:
            continue
        if not dentro:
            if cierres[i] < e * abajo:
                armado = True
            if armado and cierres[i] > e * arriba:
                entrada = cierres[i]
                dentro = True
                armado = False
        else:
            if cierres[i] < e * abajo:
                resultados.append((cierres[i] / entrada - 1) - FRICCION)
                dentro = False
    return resultados


def multiple(xs):
    c = 1.0
    for x in xs:
        c *= 1 + x
    return c


def por_ciclo(c, n):
    if n <= 0 or c <= 0:
        return 0.0
    return (c ** (1.0 / n) - 1) * 100


def main():
    ap = argparse.ArgumentParser(description="Estudio de la banda sobre un par de Binance.")
    ap.add_argument("par", nargs="?", help="par de Binance, por ejemplo QNTBUSDT")
    ap.add_argument("--desde", default=DESDE_POR_DEFECTO, help="fecha de arranque, YYYY-MM-DD (por defecto %s)" % DESDE_POR_DEFECTO)
    ap.add_argument("--hasta", default=None, help="fecha de cierre, YYYY-MM-DD (por defecto ahora)")
    args = ap.parse_args()

    par = (args.par or input("Par de Binance (por ejemplo QNTBUSDT): ")).strip().upper()
    if not par:
        raise SystemExit("falta el par")

    desde = datetime.strptime(args.desde, "%Y-%m-%d").replace(tzinfo=TZ)
    hasta = datetime.strptime(args.hasta, "%Y-%m-%d").replace(tzinfo=TZ) + timedelta(days=1) if args.hasta else datetime.now(TZ)

    # 900 velas de calentamiento para que el eje exista desde el primer minuto pedido
    tiempos, cierres = velas(par, ms(desde - timedelta(minutes=VENTANA)), hasta)
    eje = eje_de(cierres)
    desde_i = next((i for i, t in enumerate(tiempos) if t >= ms(desde) and i >= VENTANA - 1), None)
    if desde_i is None:
        raise SystemExit("no hay velas suficientes despues del %s para armar el eje" % args.desde)

    print("PAR: %s" % par)
    print("VENTANA: %s a %s (%d velas de un minuto, friccion %.1f %% por operacion)" % (
        datetime.fromtimestamp(tiempos[desde_i] / 1000, TZ).strftime("%d-%b-%Y %H:%M"),
        datetime.fromtimestamp(tiempos[-1] / 1000, TZ).strftime("%d-%b-%Y %H:%M"),
        len(tiempos) - desde_i, FRICCION * 100))
    print()

    tabla = []
    for banda in BANDAS:
        r = operar(cierres, eje, banda, desde_i)
        if not r:
            continue
        c = multiple(r)
        ganan = sum(1 for x in r if x > 0)
        tabla.append((banda, len(r), 100.0 * ganan / len(r), por_ciclo(c, len(r)), c))

    print("BARRIDO DE BANDA")
    print("banda   ciclos  acierto  por ciclo  multiple")
    for banda, n, acierto, pc, c in tabla:
        print("%5.2f%%  %5d    %3.0f%%    %+6.2f%%    x%.2f" % (banda, n, acierto, pc, c))
    print()

    validas = [t for t in tabla if t[1] >= MIN_CICLOS]
    if not validas:
        print("Ninguna banda llega a %d ciclos: no hay nada que medir." % MIN_CICLOS)
        return
    mejor = max(validas, key=lambda t: t[4])
    banda = mejor[0]
    print("MEJOR BANDA CON %d CICLOS O MAS: %.2f %%" % (MIN_CICLOS, banda))
    print()

    r = operar(cierres, eje, banda, desde_i)
    ganan = [x for x in r if x > 0]
    pierden = [x for x in r if x <= 0]
    c = multiple(r)
    print("CON LA BANDA %.2f %%" % banda)
    print("ciclos %d: ganan %d, pierden %d" % (len(r), len(ganan), len(pierden)))
    print("ganadas: media %+.2f%% | perdidas: media %+.2f%% | mediana del ciclo %+.2f%%" % (
        100 * statistics.mean(ganan), 100 * statistics.mean(pierden), 100 * statistics.median(r)))
    print("multiple x%.2f | %+.2f%% por ciclo" % (c, por_ciclo(c, len(r))))
    print()

    orden = sorted(r, reverse=True)
    print("CONCENTRACION")
    print("las tres mejores: %s" % ", ".join("%+.1f%%" % (100 * x) for x in orden[:3]))
    print("sin la mejor x%.2f | sin dos x%.2f | sin tres x%.2f" % (
        multiple(orden[1:]), multiple(orden[2:]), multiple(orden[3:])))
    print()

    sin_tres = multiple(orden[3:])
    if sin_tres >= 1:
        print("VEREDICTO: se sostiene. Sin las tres mejores operaciones el multiple sigue en x%.2f." % sin_tres)
    else:
        print("VEREDICTO: depende de la cola. Sin las tres mejores operaciones el multiple cae a x%.2f." % sin_tres)


if __name__ == "__main__":
    main()
