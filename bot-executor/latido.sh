#!/usr/bin/env bash
# Latido del Executor en el teléfono (Termux). Actualiza UNA notificación fija
# cada minuto con la hora: al despertar el teléfono se ve de un vistazo que
# sigue vivo, aunque la pantalla haya estado apagada. Necesita la app
# Termux:API. Parar: pkill -f latido.sh
set -u
if ! command -v termux-notification >/dev/null 2>&1; then
  echo "Falta termux-notification: instala la app Termux:API y 'pkg install termux-api'."
  exit 1
fi
while true; do
  termux-notification --id executor-latido --title "Executor" \
    --content "vivo · $(date '+%-I:%M %p' | tr 'APM' 'apm')" \
    --ongoing --alert-once >/dev/null 2>&1
  sleep 60
done
