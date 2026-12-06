#!/usr/bin/env python3
"""Executor: bot local de Osman para su cuenta de Binance.

Etapa 1 (solo lectura):
  1) ver el saldo de Binance
  2) ver la IP pública actual (para los permisos de la API key)

Solo librería estándar de Python 3. Las claves se leen de archivos locales,
nunca se imprimen ni se muestran.
"""

import hashlib
import hmac
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

# Dónde viven las claves. Se puede cambiar con la variable EXECUTOR_KEYS.
CLAVES = Path(os.environ.get("EXECUTOR_KEYS", Path.home() / "executor" / "keys"))
API = "https://api.binance.com"


def leer_claves():
    """Devuelve (api_key, secret) leídos de los archivos ocultos, o None."""
    try:
        api_key = (CLAVES / ".binance-api-key").read_text().strip()
        secret = (CLAVES / ".binance-secret-key").read_text().strip()
    except OSError:
        return None
    if not api_key or not secret:
        return None
    return api_key, secret


def coma(numero):
    """Número corto con coma decimal, sin ceros de relleno."""
    texto = f"{numero:.8f}".rstrip("0").rstrip(".")
    return texto.replace(".", ",") if texto else "0"


def firmado(camino, api_key, secret):
    """GET firmado a la API de Binance. Devuelve (datos, error)."""
    consulta = f"timestamp={int(time.time() * 1000)}&recvWindow=5000"
    firma = hmac.new(secret.encode(), consulta.encode(), hashlib.sha256).hexdigest()
    url = f"{API}{camino}?{consulta}&signature={firma}"
    req = urllib.request.Request(url, headers={"X-MBX-APIKEY": api_key})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.load(r), None
    except urllib.error.HTTPError as e:
        try:
            detalle = json.load(e)
            msg = detalle.get("msg", str(e))
        except Exception:
            msg = str(e)
        return None, msg
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
        return None, str(e)


def saldo():
    claves = leer_claves()
    if not claves:
        print(f"No encuentro las claves en {CLAVES}")
        print("Deben estar en .binance-api-key y .binance-secret-key dentro de esa carpeta.")
        return
    datos, error = firmado("/api/v3/account", *claves)
    if error:
        print(f"Binance no respondió el saldo: {error}")
        print("Si habla de permisos o IP, revisa la opción 2 y los permisos de la clave.")
        return
    lineas = []
    for b in datos.get("balances", []):
        libre = float(b["free"])
        bloqueado = float(b["locked"])
        if libre > 0 or bloqueado > 0:
            linea = f"{b['asset']}: {coma(libre + bloqueado)}"
            if bloqueado > 0:
                linea += f" ({coma(bloqueado)} bloqueado)"
            lineas.append(linea)
    if not lineas:
        print("La cuenta está en cero.")
    else:
        print(f"Saldo ({len(lineas)} monedas):")
        for linea in lineas:
            print(" ", linea)


def ip_publica():
    try:
        with urllib.request.urlopen("https://api.ipify.org", timeout=10) as r:
            print(f"IP pública actual: {r.read().decode().strip()}")
    except (urllib.error.URLError, TimeoutError):
        print("No pude leer la IP pública (sin internet o el servicio no responde).")


OPCIONES = [
    ("IP pública actual", ip_publica),
    ("Saldo de Binance", saldo),
]


def main():
    while True:
        print()
        for i, (nombre, _) in enumerate(OPCIONES, 1):
            print(f"  {i}) {nombre}")
        print("  0) Salir")
        eleccion = input("Elige: ").strip()
        if eleccion == "0":
            return
        try:
            indice = int(eleccion) - 1
        except ValueError:
            indice = -1
        if 0 <= indice < len(OPCIONES):
            print()
            OPCIONES[indice][1]()
        else:
            print("Opción no válida.")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print()
        sys.exit(0)
