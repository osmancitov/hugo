#!/usr/bin/env bash
# Latido del Executor en el teléfono (Termux). Actualiza UNA notificación fija
# cada minuto con la hora: al despertar el teléfono se ve de un vistazo que
# sigue vivo, aunque la pantalla haya estado apagada. Necesita la app
# Termux:API. Parar: pkill -f latido.sh (al parar quita su notificación)
set -u
DIR_BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PIDF="$DIR_BASE/keys/.latido.pid"
# Sin duplicados: si ya hay un latido vivo, esta copia se va en silencio.
if [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF" 2>/dev/null)" 2>/dev/null; then
  exit 0
fi
echo $$ > "$PIDF"
trap 'rm -f "$PIDF"; command -v termux-notification-remove >/dev/null 2>&1 && termux-notification-remove executor-latido >/dev/null 2>&1' EXIT
if ! command -v termux-notification >/dev/null 2>&1; then
  echo "Falta termux-notification: instala la app Termux:API y 'pkg install termux-api'."
  exit 1
fi
CCF="$DIR_BASE/keys/.cc"
while true; do
  hora=$(date '+%-I:%M')
  cc=""
  [ -f "$CCF" ] && cc=$(cat "$CCF" 2>/dev/null)
  if [ -n "$cc" ]; then
    termux-notification --id executor-latido --title "Executor" \
      --content "vivo · $hora · cc $cc" \
      --ongoing --alert-once >/dev/null 2>&1
  else
    termux-notification --id executor-latido --title "Executor" \
      --content "vivo · $hora" \
      --ongoing --alert-once >/dev/null 2>&1
  fi
  # distancia al cambio de color (la misma del Vigía) para el minuto siguiente;
  # en segundo plano para no frenar el latido; si no hay dato, queda la anterior
  (
    d=$(curl -fsS --max-time 10 "https://vigia.osmanvielma.workers.dev/" 2>/dev/null | sed -n 's/.*"distancia": *\([0-9][0-9.]*\).*/\1/p' | head -1)
    [ -n "$d" ] && awk -v d="$d" 'BEGIN { printf "%.1f %%", d }' | tr '.' ',' > "$CCF.tmp" && mv "$CCF.tmp" "$CCF"
  ) &
  # duerme hasta el próximo cambio de minuto: la hora mostrada nunca va atrás
  sleep $((60 - 10#$(date +%S)))
done
