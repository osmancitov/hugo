#!/usr/bin/env bash
# Executor: bot local de Osman para su cuenta de Binance.
# Etapa 1 (solo lectura):
#   1) IP pública actual (para los permisos de la API key)
#   2) Saldo de Binance
# Solo bash, curl y openssl. Las claves se leen de archivos locales
# y nunca se imprimen.

set -u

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
    "$API/api/v3/account?${consulta}&signature=${firma}" 2>/dev/null)
  if [ -z "$resp" ]; then
    echo "Binance no respondió (sin internet o el servicio no responde)."
    return
  fi
  resp=$(printf '%s' "$resp" | tr '\n' ' ')
  if printf '%s' "$resp" | grep -q '"code"'; then
    msg=$(printf '%s' "$resp" | sed -n 's/.*"msg": *"\([^"]*\)".*/\1/p')
    echo "Binance no respondió el saldo: ${msg:-error desconocido}"
    echo "Si habla de permisos o IP, revisa la opción 1 y los permisos de la clave."
    return
  fi
  echo "Saldo:"
  printf '%s' "$resp" | sed 's/": */"/g; s/: *"/:"/g' \
    | grep -o '{"asset":"[^"]*","free":"[^"]*","locked":"[^"]*"}' \
    | sed 's/{"asset":"\([^"]*\)","free":"\([^"]*\)","locked":"\([^"]*\)"}/\1 \2 \3/' \
    | awk '{
        libre = $2 + 0; bloq = $3 + 0; tot = libre + bloq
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
      END { if (n == 0) print "La cuenta está en cero." }'
}

while true; do
  echo
  echo "  1) IP pública actual"
  echo "  2) Saldo de Binance"
  echo "  0) Salir"
  printf "Elige: "
  read -r eleccion || break
  case "$eleccion" in
    1) echo; ip_publica ;;
    2) echo; saldo ;;
    0) break ;;
    *) echo "Opción no válida." ;;
  esac
done
