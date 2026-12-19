#!/usr/bin/env python3
"""Ranking de pares de Binance por recorrido de la ventana.

Ordena los pares tokenizados de mayor a menor recorrido, entendido como el
recorrido mediano de 15 horas: el mismo criterio del estudio de banda, que mide
cuanto se mueve el precio dentro de la ventana de 900 velas de un minuto.

Para que corra rapido, el recorrido se mide con velas de 15 minutos: 60 velas
seguidas son 15 horas exactas y su maximo y su minimo son los mismos que los de
las 900 velas de un minuto. La unica diferencia con la medida fina es que las
ventanas caen cada 15 minutos y no cada minuto; en NVDA da 2,2 % contra 2,13 %
medido con velas de un minuto.

Uso:
    python3 ranking-recorrido.py
    python3 ranking-recorrido.py --top 20
    python3 ranking-recorrido.py --desde 2026-07-29 --todos

La primera corrida tarda unos minutos porque baja las velas de todos los pares.
Deja el resultado en un archivo de cache, asi que las siguientes son instantaneas.
Solo usa la biblioteca estandar de Python 3.
"""

import argparse
import json
import os
import statistics
import sys
import time
import urllib.request
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

API = "https://data-api.binance.vision/api/v3"
TZ = timezone(timedelta(hours=-4))
DESDE_POR_DEFECTO = "2026-07-29"
CACHE = os.path.join(os.path.expanduser("~"), ".cache", "ranking-recorrido.json")
TOKEN_DESDE = datetime(2026, 1, 1, tzinfo=TZ)   # los tokenizados nacieron en 2026
VELAS_VENTANA = 60                              # 60 velas de 15 min = 15 horas


def pedir(url, intentos=5):
    error = None
    for k in range(intentos):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.loads(r.read().decode())
        except Exception as e:
            error = e
            time.sleep(0.6 + 1.0 * k)
    raise RuntimeError("%s: %s" % (url, error))


def ms(fecha):
    return int(fecha.timestamp() * 1000)


def candidatos():
    """Pares con el activo base terminado en B: ahi viven los tokenizados."""
    info = pedir(API + "/exchangeInfo")
    return sorted(s["symbol"] for s in info["symbols"]
                  if s["quoteAsset"] == "USDT" and s["baseAsset"].endswith("B"))


def velas15(par, desde_ms):
    """Velas de 15 minutos desde un instante hasta ahora, con su primer instante."""
    primera = pedir("%s/klines?symbol=%s&interval=15m&limit=1000&startTime=%d" % (API, par, desde_ms))
    if not primera:
        return None
    fin = pedir("%s/klines?symbol=%s&interval=15m&limit=1" % (API, par))
    if not fin:
        return None
    ultimo = fin[-1][0]
    arranques = list(range(desde_ms, ultimo + 1, 1000 * 15 * 60000))
    piezas = [primera]
    for s in arranques[1:]:
        trozo = pedir("%s/klines?symbol=%s&interval=15m&limit=1000&startTime=%d" % (API, par, s))
        if trozo:
            piezas.append(trozo)
    vistas = {}
    for trozo in piezas:
        for v in trozo:
            vistas[v[0]] = (float(v[2]), float(v[3]))
    tiempos = sorted(vistas)
    return tiempos, [vistas[t] for t in tiempos]


def mide(par, desde):
    """Recorrido mediano de 15 horas y el instante de la primera vela del par."""
    desde_ms = ms(desde - timedelta(hours=15))
    traido = velas15(par, desde_ms)
    if not traido:
        return None
    tiempos, velas = traido
    if len(velas) < VELAS_VENTANA:
        return None
    altos = deque()
    bajos = deque()
    rangos = []
    for i, (alto, bajo) in enumerate(velas):
        while altos and velas[altos[-1]][0] <= alto:
            altos.pop()
        altos.append(i)
        while bajos and velas[bajos[-1]][1] >= bajo:
            bajos.pop()
        bajos.append(i)
        fuera = i - VELAS_VENTANA
        while altos[0] <= fuera:
            altos.popleft()
        while bajos[0] <= fuera:
            bajos.popleft()
        if i >= VELAS_VENTANA - 1:
            a = velas[altos[0]][0]
            b = velas[bajos[0]][1]
            if b > 0:
                rangos.append(a / b - 1)
    if not rangos:
        return None
    cabecera = pedir("%s/klines?symbol=%s&interval=15m&limit=1&startTime=0" % (API, par))
    inicio = cabecera[0][0] if cabecera else tiempos[0]
    return {"recorrido": statistics.median(rangos), "primera": inicio}


def main():
    ap = argparse.ArgumentParser(description="Ranking de pares por recorrido de 15 horas.")
    ap.add_argument("--desde", default=DESDE_POR_DEFECTO, help="arranque de la ventana, YYYY-MM-DD")
    ap.add_argument("--top", type=int, default=15, help="cuantos puestos imprime (0 = todos)")
    ap.add_argument("--todos", action="store_true", help="no descarta los pares que no son tokenizados")
    ap.add_argument("--sin-cache", action="store_true", help="vuelve a bajar todo")
    args = ap.parse_args()

    desde = datetime.strptime(args.desde, "%Y-%m-%d").replace(tzinfo=TZ)
    cache = {}
    if os.path.exists(CACHE) and not args.sin_cache:
        try:
            cache = json.load(open(CACHE))
        except Exception:
            cache = {}

    pares = candidatos()
    print("Pares con activo base terminado en B: %d" % len(pares))
    print("Bajando velas de 15 minutos; la primera vez tarda unos minutos.")
    print()

    datos = {par: cache[par] for par in pares if par in cache}
    pendientes = [par for par in pares if par not in cache]
    print("En cache: %d | por bajar: %d" % (len(datos), len(pendientes)), flush=True)

    def trae(par):
        try:
            return par, mide(par, desde)
        except Exception as e:
            print("  %s: %s" % (par, e), flush=True)
            return par, None

    with ThreadPoolExecutor(10) as ex:
        for k, (par, d) in enumerate(ex.map(trae, pendientes), 1):
            datos[par] = d
            cache[par] = d
            if k % 20 == 0:
                print("  %d de %d" % (k, len(pendientes)), flush=True)
                os.makedirs(os.path.dirname(CACHE), exist_ok=True)
                json.dump(cache, open(CACHE, "w"))

    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump(cache, open(CACHE, "w"))

    tokens = 0
    con = []
    sin_ventana = []
    for par, d in datos.items():
        if not d:
            continue
        if not args.todos and d["primera"] and d["primera"] >= ms(TOKEN_DESDE):
            tokens += 1
        elif not args.todos:
            continue
        else:
            tokens += 1
        if d["primera"] and d["primera"] > ms(desde) + 24 * 3600 * 1000:
            sin_ventana.append(par)
            continue
        con.append((par, d["recorrido"], d["primera"]))

    con.sort(key=lambda x: -x[1])
    print()
    print("RANKING POR RECORRIDO DE 15 HORAS (ventana desde %s)" % args.desde)
    print("puesto  par           recorrido  desde")
    limite = len(con) if args.top <= 0 else min(args.top, len(con))
    for i, (par, r, primera) in enumerate(con[:limite], 1):
        print("%5d   %-12s  %6.2f %%   %s" % (
            i, par, 100 * r,
            datetime.fromtimestamp(primera / 1000, TZ).strftime("%d-%b-%Y") if primera else "?"))
    print()
    print("Pares examinados: %d | tokenizados: %d | con ventana: %d | sin ventana: %d" % (
        len(datos), tokens, len(con), len(sin_ventana)))
    if sin_ventana:
        print("Sin ventana: %s" % ", ".join(sorted(sin_ventana)))


if __name__ == "__main__":
    main()
