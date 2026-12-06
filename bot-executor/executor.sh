#!/usr/bin/env bash
# Executor. Actualizado: 6 dic 2026, 5:31 pm
# Bot local de Osman, etapa 1 (solo lectura):
#   1) Mostrar IP   2) Saldo   3) Reporte actual   4) Monitorear
#   5) Actualizar   6) Source code   7) Sonido   0) Salir
# Solo bash, curl y openssl. Las claves se leen de archivos locales
# y nunca se imprimen.

set -u

VERSION="Actualizado: 6 dic 2026, 5:31 pm"

DIR_CLAVES="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/keys"
API="https://api.binance.com"

leer_claves() {
  API_KEY=$(cat "$DIR_CLAVES/.binance-api-key" 2>/dev/null) || API_KEY=""
  SECRET=$(cat "$DIR_CLAVES/.binance-secret-key" 2>/dev/null) || SECRET=""
  if [ -z "$API_KEY" ] || [ -z "$SECRET" ]; then
    echo "No encuentro las claves en $DIR_CLAVES"
    echo "Deben estar en .binance-api-key y .binance-secret-key dentro de esa carpeta."
    return 1
  fi
  return 0
}

ip_publica() {
  ip=$(curl -fsS --max-time 10 https://api.ipify.org 2>/dev/null) || ip=""
  if [ -n "$ip" ]; then
    echo "IP pública actual: $ip"
  else
    echo "No pude leer la IP pública (sin internet o el servicio no responde)."
  fi
}

saldo() {
  leer_claves || return
  ts=$(date +%s%3N)
  consulta="timestamp=${ts}&recvWindow=5000"
  firma=$(printf '%s' "$consulta" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
  resp=$(curl -sS --max-time 15 -H "X-MBX-APIKEY: $API_KEY" \
    "$API/sapi/v1/asset/getUserAsset?${consulta}&signature=${firma}" 2>/dev/null)
  if [ -z "$resp" ]; then
    echo "No respondió (sin internet o el servicio no responde)."
    return
  fi
  resp=$(printf '%s' "$resp" | tr '\n' ' ')
  if printf '%s' "$resp" | grep -q '"code"'; then
    msg=$(printf '%s' "$resp" | sed -n 's/.*"msg": *"\([^"]*\)".*/\1/p')
    echo "No salió el saldo: ${msg:-error desconocido}"
    echo "Si habla de permisos o IP, revisa la opción 1 y los permisos de la clave."
    return
  fi
  echo "Saldo:"
  printf '%s' "$resp" | grep -o '{[^{}]*}' \
    | sed -n 's/.*"asset":"\([^"]*\)".*"free":"\([^"]*\)".*"locked":"\([^"]*\)".*"freeze":"\([^"]*\)".*/\1 \2 \3 \4/p' \
    | awk '{
        libre = $2 + 0; bloq = $3 + $4; tot = libre + bloq
        if (tot > 0) {
          s = sprintf("%.8f", tot); sub(/0+$/, "", s); sub(/\.$/, "", s); sub(/\./, ",", s)
          linea = "  " $1 ": " s
          if (bloq > 0) {
            b = sprintf("%.8f", bloq); sub(/0+$/, "", b); sub(/\.$/, "", b); sub(/\./, ",", b)
            linea = linea " (" b " bloqueado)"
          }
          print linea; n++
        }
      }
      END { if (n == 0) print "Sin saldos." }'
}

reporte() {
  soxl=$(curl -sS --max-time 20 "https://api.htx.com/market/history/kline?symbol=soxlusdt&period=1min&size=1000" 2>/dev/null)
  soxs=$(curl -sS --max-time 20 "https://api.htx.com/market/history/kline?symbol=soxsusdt&period=1min&size=1000" 2>/dev/null)
  if ! printf '%s' "$soxl" | grep -q '"status":"ok"' || ! printf '%s' "$soxs" | grep -q '"status":"ok"'; then
    echo "No salió el reporte (la fuente no respondió o no dio velas)."
    return
  fi
  velas() { printf '%s' "$1" | tr '{' '\n' | sed -n 's/^"id":\([0-9]*\).*"close":\([0-9.eE+-]*\).*/\1 \2/p'; }
  awk 'NR==FNR { r[$1] = $2; next } ($1 in r) { print $1, log($2 / r[$1]) }' \
    <(velas "$soxs") <(velas "$soxl") | sort -n | awk '
    { lr[NR] = $2; M = NR }
    END {
      N = 900; F = 0.3625; PISO = 0.03; TOPE = 0.04; FIJO = 0.02
      if (M < N + 8) { print "Sin datos suficientes (solo " M " minutos alineados)."; exit }
      pos = 1
      for (i = N; i <= M; i++) {
        mn = 1e18; mx = -1e18
        for (j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j] }
        c = (mx + mn) / 2; h = (mx - mn) / 2
        g = exp(F * h) - exp(-F * h)
        sube = 0; baja = 0
        if (g > TOPE) { modo = "fija"; sube = (lr[i] >= c + log(1 + FIJO)); baja = (lr[i] <= c + log(1 - FIJO)) }
        else if (g >= PISO) { modo = "variable"; sube = (h > 0 && (lr[i] - c) / h >= F); baja = (h > 0 && (lr[i] - c) / h <= -F) }
        else modo = "apagado"
        if (sube) pos = 1; else if (baja) pos = -1
      }
      eje = exp(c); razon = exp(lr[M])
      estado = (g < PISO) ? "dormido" : (pos == 1 ? "verde" : "roja")
      fa = (modo == "fija") ? eje * (1 + FIJO) : exp(c + F * h)
      fb = (modo == "fija") ? eje * (1 - FIJO) : exp(c - F * h)
      coma3 = sprintf("%.3f", razon); sub(/\./, ",", coma3)
      come3 = sprintf("%.3f", eje); sub(/\./, ",", come3)
      comg = sprintf("%.2f", g * 100); sub(/\./, ",", comg)
      print (estado == "verde" ? "\360\237\237\242" : (estado == "roja" ? "\360\237\224\264" : "\360\237\222\244"))
      print ""
      print "Estado: " estado
      print "Razón: " coma3
      print "Eje: " come3
      print "Franja activa: " comg " %"
      if (estado == "verde") { d = sprintf("%.2f", (razon - fb) / fb * 100); sub(/\./, ",", d); print "Cambio de color: " d " %" }
      else if (estado == "roja") { d = sprintf("%.2f", (fa - razon) / fa * 100); sub(/\./, ",", d); print "Cambio de color: " d " %" }
      else { d = sprintf("%.2f", (PISO - g) * 100); sub(/\./, ",", d); print "Cambio de color: falta " d " % de grosor para despertar" }
    }'
}

monitoreo() {
  alto=""
  trap 'alto=1' INT
  while [ -z "$alto" ]; do
    clear
    date '+Hora: %-I:%M:%S %P'
    echo
    reporte
    sleep 60
  done
  trap - INT
}

actualizar() {
  url="https://raw.githubusercontent.com/osmancitov/hugo/refs/heads/main/bot-executor/executor.sh"
  tmp=$(mktemp)
  if ! curl -fsS --max-time 20 "$url" -o "$tmp" 2>/dev/null; then
    echo "No pude descargar la versión nueva."
    rm -f "$tmp"
    return
  fi
  if ! bash -n "$tmp" 2>/dev/null; then
    echo "La versión nueva vino con errores, no la instalé."
    rm -f "$tmp"
    return
  fi
  yo="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
  vnueva=$(sed -n 's/^VERSION="\(.*\)"$/\1/p' "$tmp")
  if cmp -s "$tmp" "$yo"; then
    echo "Ya tienes la última versión ($VERSION)."
    rm -f "$tmp"
    return
  fi
  echo "Versión actual: ${VERSION:-sin número}"
  echo "Versión nueva: ${vnueva:-sin número}"
  cp "$yo" "$yo.respaldo"
  mv "$tmp" "$yo"
  chmod +x "$yo"
  echo "Actualizado. La versión anterior quedó en executor.sh.respaldo"
}

fuente() {
  echo "https://raw.githubusercontent.com/osmancitov/hugo/refs/heads/main/bot-executor/executor.sh"
}

sonido() {
  printf '\a'
  if command -v paplay >/dev/null 2>&1; then
    paplay /usr/share/sounds/freedesktop/stereo/bell.oga 2>/dev/null
  fi
  echo "Si no oíste nada, la terminal o el sistema no tienen sonido activado."
}

while true; do
  echo
  echo "  $VERSION"
  echo "  1) Mostrar IP"
  echo "  2) Saldo"
  echo "  3) Reporte actual"
  echo "  4) Monitorear"
  echo "  5) Actualizar"
  echo "  6) Source code"
  echo "  7) Sonido"
  echo "  0) Salir"
  echo
  printf "executor: "
  read -r eleccion || break
  case "$eleccion" in
    1) echo; ip_publica ;;
    2) echo; saldo ;;
    3) echo; reporte ;;
    4) monitoreo ;;
    5) echo; actualizar ;;
    6) echo; fuente ;;
    7) echo; sonido ;;
    0) break ;;
    *) echo "Opción no válida." ;;
  esac
done
