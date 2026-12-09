#!/bin/bash
# medir-vela.sh · mide en qué segundo queda disponible la vela de 1 minuto
# recién cerrada. Va aparte del Executor: no lo toca, no lee nada de él y no
# manda órdenes.
#
# Uso:   ./medir-vela.sh          (10 minutos)
#        ./medir-vela.sh 3        (3 minutos)
#
# Cada segundo pide las velas de 1 minuto (limit=2), toma la última CERRADA y
# anota la hora local de la petición y el open time que devolvió. Al final
# saca, minuto por minuto, a qué segundo apareció la vela nueva, y señala los
# minutos que tardaron más de lo normal.
#
# El registro completo queda en registros/medir-vela-<fecha>.txt junto al
# script (o en la carpeta que diga REGISTRO=/ruta). No entra al repo.
#
# Se puede cambiar la casa y el par: HOST=... SYM=...
set -u
MINUTOS="${1:-10}"
SYM="${SYM:-SOXLBUSDT}"
HOST="${HOST:-https://data-api.binance.vision}"
DIR="${REGISTRO:-$(cd "$(dirname "$0")" && pwd)/registros}"
mkdir -p "$DIR" || { echo "No pude crear $DIR"; exit 1; }
LOG="$DIR/medir-vela-$(date '+%Y-%m-%d').txt"

hora_de() { date -d "@$1" '+%H:%M:%S'; }
minuto_de() { date -d "@$1" '+%H:%M'; }

{
  echo "# medición de la vela de 1 minuto · $SYM · $HOST"
  echo "# arranca $(date '+%Y-%m-%d %H:%M:%S') · $MINUTOS minutos"
  echo "# columnas: hora local de la petición · open time de la última cerrada · hora de esa vela · desfase desde que cerró · ida y vuelta de la petición"
} >> "$LOG"
echo "Midiendo $MINUTOS minutos. Registro en $LOG"

fin=$(( $(date +%s) + MINUTOS * 60 ))
minuto_anunciado=""
while [ "$(date +%s)" -lt "$fin" ]; do
  ms=$(date +%s%3N)
  falta=$(( 1000 - (ms % 1000) ))
  sleep "$(awk -v m="$falta" 'BEGIN { printf "%.3f", m / 1000 }')"
  t0=$(date +%s%3N)
  resp=$(curl -sS --max-time 5 "$HOST/api/v3/klines?symbol=$SYM&interval=1m&limit=2" 2>/dev/null)
  t1=$(date +%s%3N)
  if [ -z "$resp" ]; then
    printf '%s  sin respuesta  viaje=%sms\n' "$(hora_de $((t0 / 1000)))" "$((t1 - t0))" >> "$LOG"
    continue
  fi
  cerrada=$(printf '%s' "$resp" | tr '[' '\n' | sed -n 's/^\([0-9]\{13\}\),.*/\1/p' \
    | awk -v now="$t0" '$1 + 60000 <= now { c = $1 } END { print c }')
  if [ -z "$cerrada" ]; then
    printf '%s  vela sin leer  viaje=%sms\n' "$(hora_de $((t0 / 1000)))" "$((t1 - t0))" >> "$LOG"
    continue
  fi
  desfase=$(awk -v t="$t0" -v c="$cerrada" 'BEGIN { printf "%.1f", (t - c - 60000) / 1000 }')
  printf '%s  open=%s  %s  desfase=%ss  viaje=%sms\n' \
    "$(hora_de $((t0 / 1000)))" "$cerrada" "$(minuto_de $((cerrada / 1000)))" "$desfase" "$((t1 - t0))" >> "$LOG"
  if [ "$(minuto_de $((cerrada / 1000)))" != "$minuto_anunciado" ]; then
    minuto_anunciado=$(minuto_de $((cerrada / 1000)))
    echo "  vela de las $minuto_anunciado vista a los $desfase s de cerrar"
  fi
done

echo "" >> "$LOG"
echo "# resumen" >> "$LOG"
awk '
  / open=/ {
    o = $2; sub(/open=/, "", o)
    d = $4; sub(/desfase=/, "", d); sub(/s$/, "", d)
    hh = $3
    if (!(o in visto)) { visto[o] = 1; n++; orden[n] = o; hora[o] = hh; desf[o] = d + 0 }
    else if (d + 0 < desf[o]) { desf[o] = d + 0 }
  }
  END {
    if (n == 0) { print "# sin datos"; exit }
    # la primera vela del registro ya estaba cerrada al arrancar: no cuenta
    ini = 2; if (n < 2) ini = 1
    m = 0
    for (i = ini; i <= n; i++) { m++; v[m] = desf[orden[i]]; mm[m] = hora[orden[i]] }
    for (i = 2; i <= m; i++) { x = v[i]; y = mm[i]; j = i - 1
      while (j >= 1 && v[j] > x) { v[j + 1] = v[j]; mm[j + 1] = mm[j]; j-- }
      v[j + 1] = x; mm[j + 1] = y }
    if (m == 0) { print "# sin minutos completos"; exit }
    med = (m % 2) ? v[(m + 1) / 2] : (v[m / 2] + v[m / 2 + 1]) / 2
    printf "# minutos medidos: %d, de %s a %s\n", m, mm[1], mm[m]
    printf "# la vela nueva apareció a los: mediana %.1f s · mínimo %.1f s · máximo %.1f s\n", med, v[1], v[m]
    lento = ""
    for (i = 1; i <= m; i++) if (v[i] > med + 2) lento = lento sprintf("%s (%.1f s) ", mm[i], v[i])
    if (lento == "") print "# ningún minuto tardó más de lo normal (más de la mediana + 2 s)"
    else printf "# minutos más lentos que la mediana + 2 s: %s\n", lento
    printf "# detalle: "
    for (i = 1; i <= m; i++) printf "%s=%.1f ", mm[i], v[i]
    printf "\n"
  }' "$LOG" | tee -a "$LOG"
