#!/usr/bin/env bash
# Executor v1.06
# Bot local de Osman. Etapa 1 (lectura), etapa 2 (compra/venta manual:
#   primero orden de prueba y confirmación), etapa 3 (Automático: en cada
#   cruce nuevo de la franja vende lo que haya del color saliente (si la
#   cantidad redondeada pasa el mínimo; si no, se salta sin error) y
#   compra el nuevo con todo. Tope 6 cambios en 15 h; orden fallida se
#   reintenta y a la tercera falla seguida para y avisa).
#   Menú: 1) IP  2) Saldo  3) Reporte  4) Actualizar  5) Precios
#         6) Comprar  7) Vender  8) Automático
#   (Esc o Ctrl+C para salir)
# Solo bash, curl y openssl. Las claves se leen de archivos locales
# y nunca se imprimen.

set -u

VERSION="v1.06"

DIR_BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIR_CLAVES="$DIR_BASE/keys"
API="https://api.binance.com"

LATIDO_PID=""
LATIDO_V=1

latido() {
  # el aviso de vivo: corre como hijo en segundo plano del mismo Executor
  pidf="$DIR_CLAVES/.latido.pid"
  pidv=$(awk '{print $1}' "$pidf" 2>/dev/null)
  if [ -n "$pidv" ] && kill -0 "$pidv" 2>/dev/null; then
    exit 0
  fi
  echo "$BASHPID $LATIDO_V" > "$pidf"
  trap 'rm -f "$pidf"; command -v termux-notification-remove >/dev/null 2>&1 && termux-notification-remove executor-latido >/dev/null 2>&1' EXIT
  ccf="$DIR_CLAVES/.cc"
  ccfv="$DIR_CLAVES/.cc.vigia"
  while true; do
    # con el Automático encendido, él actualiza el aviso con su número fresco;
    # aquí solo se postea cuando nadie está mirando la pantalla
    if [ ! -f "$DIR_CLAVES/.monitoreando" ]; then
      hora=$(date '+%-I:%M')
      cc=""
      if [ -f "$ccf" ] && [ "$(date -r "$ccf" +%H%M 2>/dev/null)" = "$(date +%H%M)" ]; then
        cc=$(cat "$ccf" 2>/dev/null)
      fi
      [ -z "$cc" ] && [ -f "$ccfv" ] && cc=$(cat "$ccfv" 2>/dev/null)
      if [ -n "$cc" ]; then
        termux-notification --id executor-latido --title "Executor" \
          --content "$hora · cc $cc" \
          --ongoing --alert-once >/dev/null 2>&1
      else
        termux-notification --id executor-latido --title "Executor" \
          --content "$hora" \
          --ongoing --alert-once >/dev/null 2>&1
      fi
    fi
    # respaldo del Vigía para cuando nadie está mirando; en segundo plano para
    # no frenar el latido; si no hay dato, queda la anterior
    (
      d=$(curl -fsS --max-time 10 "https://vigia.osmanvielma.workers.dev/" 2>/dev/null | sed -n 's/.*"distancia": *\([0-9][0-9.]*\).*/\1/p' | head -1)
      [ -n "$d" ] && awk -v d="$d" 'BEGIN { printf "%.2f %%", d }' | tr '.' ',' > "$ccfv.tmp" && mv "$ccfv.tmp" "$ccfv"
    ) &
    # duerme hasta el próximo cambio de minuto: la hora mostrada nunca va atrás
    sleep $((60 - 10#$(date +%S)))
  done
}

tomar_wakelock() {
  # solo teléfono: que Android no mate el programa con la pantalla apagada
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock >/dev/null 2>&1
  return 0
}
soltar_wakelock() {
  command -v termux-wake-unlock >/dev/null 2>&1 && termux-wake-unlock >/dev/null 2>&1
  return 0
}

arrancar_latido() {
  # el aviso de vivo vive dentro del Executor: el archivo viejo se borra siempre
  rm -f "$DIR_BASE/latido.sh" "$DIR_CLAVES/.monitoreando"
  command -v termux-notification >/dev/null 2>&1 || return 0
  # migración: detiene un aviso viejo (del archivo latido.sh o de una versión
  # anterior del programa) para que este arranque use el código de ahora
  pidv=""
  verv=""
  [ -f "$DIR_CLAVES/.latido.pid" ] && read pidv verv < "$DIR_CLAVES/.latido.pid"
  if [ -n "$pidv" ] && kill -0 "$pidv" 2>/dev/null; then
    if tr '\0' ' ' < "/proc/$pidv/cmdline" 2>/dev/null | grep -q 'latido\.sh' || [ "$verv" != "$LATIDO_V" ]; then
      kill "$pidv" 2>/dev/null
      rm -f "$DIR_CLAVES/.latido.pid"
    fi
  fi
  latido &
  LATIDO_PID=$!
}
parar_latido() {
  if [ -n "$LATIDO_PID" ]; then kill "$LATIDO_PID" 2>/dev/null; LATIDO_PID=""; fi
  pidf="$DIR_CLAVES/.latido.pid"
  if [ -f "$pidf" ]; then kill "$(awk '{print $1}' "$pidf" 2>/dev/null)" 2>/dev/null; rm -f "$pidf"; fi
  # sin la notificación no queda rastro del "vivo" cuando el programa ya no corre
  if command -v termux-notification-remove >/dev/null 2>&1; then
    termux-notification-remove executor-latido >/dev/null 2>&1
  fi
  return 0
}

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
    echo "$ip"
  else
    echo "No pude leer la IP pública (sin internet o el servicio no responde)."
  fi
}

activos() {
  ts=$(date +%s%3N)
  consulta="timestamp=${ts}&recvWindow=5000"
  firma=$(printf '%s' "$consulta" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
  curl -sS --max-time 15 -H "X-MBX-APIKEY: $API_KEY" \
    "$API/sapi/v1/asset/getUserAsset?${consulta}&signature=${firma}" 2>/dev/null | tr '\n' ' '
}

saldo() {
  leer_claves || return
  resp=$(activos)
  if [ -z "$resp" ]; then
    echo "No respondió (sin internet o el servicio no responde)."
    return
  fi
  if printf '%s' "$resp" | grep -q '"code"'; then
    msg=$(printf '%s' "$resp" | sed -n 's/.*"msg": *"\([^"]*\)".*/\1/p')
    if es_ip_permiso "$msg"; then
      mostrar_ip_nueva
    else
      echo "Falló."
    fi
    [ -n "$msg" ] && printf "  \033[2m%s\033[0m\n" "$msg"
    return
  fi
  cuerpo=$(printf '%s' "$resp" | grep -o '{[^{}]*}' \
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
      END { if (n == 0) print "Sin saldos." }')
  echo "Saldo:"
  printf '%s\n' "$cuerpo"
  anotar "Saldo manual" "Saldo:
$cuerpo"
}

reporte() {
  hora=$(date '+Hora: %-I:%M:%S %P')
  tmpd=$(mktemp -d)
  curl -sS --max-time 20 "https://api.htx.com/market/history/kline?symbol=soxlusdt&period=1min&size=1000" -o "$tmpd/soxl" 2>/dev/null & p1=$!
  curl -sS --max-time 20 "https://api.htx.com/market/history/kline?symbol=soxsusdt&period=1min&size=1000" -o "$tmpd/soxs" 2>/dev/null & p2=$!
  ( buscar_precios; printf '%s\n%s\n' "$pv" "$pr" > "$tmpd/precios" ) & p3=$!
  # esperar solo estas tres: el latido también es hijo y un wait pelado no soltaría nunca
  wait "$p1" "$p2" "$p3"
  soxl=$(cat "$tmpd/soxl" 2>/dev/null)
  soxs=$(cat "$tmpd/soxs" 2>/dev/null)
  pv=$(sed -n '1p' "$tmpd/precios" 2>/dev/null)
  pr=$(sed -n '2p' "$tmpd/precios" 2>/dev/null)
  rm -rf "$tmpd"
  if ! printf '%s' "$soxl" | grep -q '"status":"ok"' || ! printf '%s' "$soxs" | grep -q '"status":"ok"'; then
    echo "No salió el reporte (la fuente no respondió o no dio velas)."
    return
  fi
  velas() { printf '%s' "$1" | tr '{' '\n' | sed -n 's/^"id":\([0-9]*\).*"close":\([0-9.eE+-]*\).*/\1 \2/p'; }
  salida=$(awk 'NR==FNR { r[$1] = $2; next } ($1 in r) { print $1, log($2 / r[$1]) }' \
    <(velas "$soxs") <(velas "$soxl") | sort -n | awk -v pv="$pv" -v pr="$pr" -v hora="$hora" '
    function fmts(x) { if (x == "") return ""; v = sprintf("%.8f", x); sub(/0+$/, "", v); sub(/\.$/, "", v); sub(/\./, ",", v); return v }
    function ndec(x,  t, p) { t = fmts(x); p = index(t, ","); return p ? length(t) - p : 0 }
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
      coma3 = sprintf("%.2f", razon); sub(/\./, ",", coma3)
      come3 = sprintf("%.2f", eje); sub(/\./, ",", come3)
      comg = sprintf("%.2f", g * 100); sub(/\./, ",", comg)
      print (estado == "verde" ? "\360\237\237\242" : (estado == "roja" ? "\360\237\224\264" : "\360\237\222\244"))
      print ""
      print hora
      print "Zona: " estado
      if (pv == "") pvf = ""; else { pvf = sprintf("%.2f", pv); sub(/\./, ",", pvf) }
      if (pr == "") prf = ""; else { prf = sprintf("%.2f", pr); sub(/\./, ",", prf) }
      print "Verde: " (pvf == "" ? "no disponible" : pvf)
      print "Rojo: " (prf == "" ? "no disponible" : prf)
      print "Razón: " coma3
      print "Eje: " come3
      print "Franja activa: " comg " %"
      if (estado == "verde") { d = sprintf("%.2f", (razon - fb) / fb * 100); sub(/\./, ",", d); print "\033[33mCambio color: " d " %\033[0m" }
      else if (estado == "roja") { d = sprintf("%.2f", (fa - razon) / fa * 100); sub(/\./, ",", d); print "\033[33mCambio color: " d " %\033[0m" }
      else { d = sprintf("%.2f", (PISO - g) * 100); sub(/\./, ",", d); print "\033[33mCambio color: falta " d " % de grosor para despertar\033[0m" }
      borde = (pos == 1) ? fb : fa
      if (pv == "" || pr == "") { print "Cc. verde: no disponible"; print "Cc. rojo: no disponible" }
      else {
        u = sqrt(borde / (pv / pr))
        ccv = sprintf("%.2f", pv * u); sub(/\./, ",", ccv)
        ccr = sprintf("%.2f", pr / u); sub(/\./, ",", ccr)
        print "Cc. verde: " ccv; print "Cc. rojo: " ccr
      }
      print ""
    }')
  printf '%s\n' "$salida"
  # consultado a mano (opción 3): queda anotado
  if [ "${1:-}" = "manual" ]; then
    esc=$(printf '\033')
    anotar "Reporte manual" "$(printf '%s' "$salida" | sed "s/${esc}\[[0-9;]*m//g")"
  fi
  # el mismo número para el aviso de vivo: queda en keys/.cc con la hora del minuto
  dcc=$(printf '%s\n' "$salida" | sed -n 's/.*Cambio color: \([0-9][0-9,]*\) %.*/\1/p' | head -1)
  [ -n "$dcc" ] && printf '%s %%' "$dcc" > "$DIR_CLAVES/.cc"
  # este mismo cálculo actualiza el aviso: pantalla y notificación saltan
  # al mismo tiempo, en el cambio de minuto
  if command -v termux-notification >/dev/null 2>&1; then
    if [ -n "$dcc" ]; then
      termux-notification --id executor-latido --title "Executor" \
        --content "$(date '+%-I:%M') · cc $dcc %" --ongoing --alert-once >/dev/null 2>&1
    else
      termux-notification --id executor-latido --title "Executor" \
        --content "$(date '+%-I:%M')" --ongoing --alert-once >/dev/null 2>&1
    fi
  fi
}

buscar_precios() {
  pv=""; pr=""
  local res
  res=$(curl -sS --max-time 15 "https://data-api.binance.vision/api/v3/ticker/price?symbols=%5B%22SOXLBUSDT%22%2C%22SOXSBUSDT%22%5D" 2>/dev/null)
  pv=$(printf '%s' "$res" | tr '{' '\n' | sed -n 's/.*"symbol":"SOXLBUSDT".*"price":"\([^"]*\)".*/\1/p')
  pr=$(printf '%s' "$res" | tr '{' '\n' | sed -n 's/.*"symbol":"SOXSBUSDT".*"price":"\([^"]*\)".*/\1/p')
}

mostrar_precios() {
  if [ -n "$pv" ]; then echo "Verde: $(fmt2 "$pv")"; else echo "Verde: no disponible"; fi
  if [ -n "$pr" ]; then echo "Rojo: $(fmt2 "$pr")"; else echo "Rojo: no disponible"; fi
}

precio_de() {
  curl -sS --max-time 15 "https://data-api.binance.vision/api/v3/ticker/price?symbol=$1" 2>/dev/null \
    | sed -n 's/.*"price":"\([^"]*\)".*/\1/p'
}

reglas_de() {
  curl -sS --max-time 15 "https://data-api.binance.vision/api/v3/exchangeInfo?symbol=$1" 2>/dev/null
}

orden() {
  ts=$(date +%s%3N)
  consulta="$2&timestamp=${ts}&recvWindow=5000"
  firma=$(printf '%s' "$consulta" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
  curl -sS --max-time 15 -X POST -H "X-MBX-APIKEY: $API_KEY" \
    "$API/api/v3/$1?${consulta}&signature=${firma}" 2>/dev/null | tr '\n' ' '
}

fmt() {
  awk -v x="$1" 'BEGIN { s = sprintf("%.8f", x); sub(/0+$/, "", s); sub(/\.$/, "", s); sub(/\./, ",", s); print s }'
}

libre_de() {
  printf '%s' "$1" | grep -o '{[^{}]*}' | sed -n "s/.*\"asset\":\"$2\".*\"free\":\"\([^\"]*\)\".*/\1/p"
}

# anota una entrada en saldos.txt: lo más reciente queda arriba
anotar() {
  logf="$DIR_BASE/saldos.txt"
  logt="$DIR_BASE/.saldos.tmp"
  { printf '%s · %s\n' "$(date '+%Y-%m-%d %-I:%M %P')" "$1"
    printf '%s\n\n' "$2"
    [ ! -f "$logf" ] || cat "$logf"
  } > "$logt" && mv -f "$logt" "$logf"
}

# la comisión cobrada, con la moneda en que la cobraron (la respuesta la trae)
mostrar_comision() {
  com=$(printf '%s' "$1" | grep -o '"commission":"[^"]*"' | cut -d'"' -f4 | awk '{ s += $1 } END { printf "%.8f", s }')
  coma=$(printf '%s' "$1" | sed -n 's/.*"commissionAsset":"\([^"]*\)".*/\1/p')
  if [ -n "$coma" ] && awk -v c="${com:-0}" 'BEGIN { exit !(c > 0) }'; then
    echo "Comisión: $(fmt "$com") $coma."
  fi
}

# tras una operación: libres de antes y después, con la diferencia;
# lo mismo queda anotado en keys/operaciones.txt (solo agrega líneas)
# $1 = respuesta de saldos leída al entrar (antes), $2 = Venta o Compra
dif_saldos() {
  resp2=$(activos)
  if [ -z "$resp2" ] || printf '%s' "$resp2" | grep -q '"code"'; then
    echo "No pude leer los saldos de después."
    return
  fi
  lineas="Saldos:"
  for a in SOXLB SOXSB USDT BNB; do
    case $a in SOXLB) n=Verde;; SOXSB) n=Rojo;; *) n=$a;; esac
    b=$(libre_de "$1" "$a"); b=${b:-0}
    d=$(libre_de "$resp2" "$a"); d=${d:-0}
    # BNB solo aparece si hay algo que contar
    [ "$a" = "BNB" ] && ! awk -v b="$b" -v d="$d" 'BEGIN { exit !(b > 0 || d > 0) }' && continue
    df=$(awk -v b="$b" -v d="$d" 'BEGIN {
      f = d - b
      s = sprintf("%.8f", f); sub(/0+$/, "", s); sub(/\.$/, "", s); sub(/\./, ",", s)
      if (f >= 0) s = "+" s
      print s
    }')
    lineas="$lineas
  $n: $(fmt "$b") -> $(fmt "$d") ($df)"
  done
  printf '%s\n' "$lineas"
  anotar "$2" "$lineas"
}

# ¿falla de clave, IP o permiso? (el aviso -2015 cubre las tres cosas)
es_ip_permiso() {
  printf '%s' "$1" | grep -qi 'permission\|not authorized\|nauthorized\|invalid api\|api-key\|restricted'
}

# la IP cambió (o la clave ya no pasa): aviso calmado con la IP nueva
mostrar_ip_nueva() {
  local ipn
  ipn=$(curl -sS --max-time 10 https://api.ipify.org 2>/dev/null)
  aprender_ip "${ipn:-}" mala
  echo "Cambió la IP"
  echo "${ipn:-sin lectura de IP}"
}

error_api() {
  msg=$(printf '%s' "$1" | sed -n 's/.*"msg": *"\([^"]*\)".*/\1/p')
  if es_ip_permiso "$msg"; then
    mostrar_ip_nueva
  elif printf '%s' "$msg" | grep -qi 'insufficient'; then
    echo "No te alcanza."
  elif printf '%s' "$msg" | grep -qi 'notional\|filter failure\|lot_size'; then
    echo "Queda por debajo del mínimo."
  else
    echo "Falló."
  fi
  # el texto original de la API, tal cual, debajo del aviso breve
  [ -n "$msg" ] && printf "  \033[2m%s\033[0m\n" "$msg"
}

# ¿error de "nada que convertir"? saldo insuficiente, bajo el mínimo o paso:
# no es falla, no cuenta para las 3 seguidas ni para el monitor
error_salvable() {
  printf '%s' "$1" | grep -qi 'insufficient\|filter failure\|min_notional\|lot_size'
}

# Lee una línea tecla a tecla. Devuelve 0 con la línea en REPLY, 2 si se pulsó
# Esc solo (vuelve al menú anterior), 1 si se cerró la entrada. Ctrl+C sale
# del programa como siempre (sin trampa).
leer_opcion() {
  local c c2 linea=""
  while :; do
    IFS= read -rsn 1 c || return 1
    if [ -z "$c" ]; then REPLY="$linea"; echo; return 0; fi
    if [ "$c" = $'\e' ]; then
      if IFS= read -rsn 1 -t 0.05 c2; then continue; fi
      REPLY=""; return 2
    fi
    # retroceso (DEL o BS): borra la última tecla, en la línea y en pantalla
    if [ "$c" = $'\x7f' ] || [ "$c" = $'\x08' ]; then
      if [ -n "$linea" ]; then linea="${linea%?}"; printf '\b \b'; fi
      continue
    fi
    linea="$linea$c"
    printf '%s' "$c"
  done
}

vender() {
  leer_claves || return
  resp=$(activos)
  if [ -z "$resp" ]; then echo "No respondió (sin internet o el servicio no responde)."; return; fi
  if printf '%s' "$resp" | grep -q '"code"'; then error_api "$resp"; return; fi
  while :; do
    echo
    echo "  1) Verde"
    echo "  2) Rojo"
    echo
    printf "ejecutar: "
    leer_opcion; rc=$?
    if [ $rc -eq 2 ]; then echo; return; fi
    if [ $rc -ne 0 ]; then return; fi
    cual=$REPLY
    case "$cual" in
      1) moneda="SOXLB" ;;
      2) moneda="SOXSB" ;;
      *) echo "No pasó nada."; return ;;
    esac
    free=$(libre_de "$resp" "$moneda")
    if ! awk -v f="${free:-0}" 'BEGIN { exit !(f > 0) }'; then echo "No tienes esa moneda para vender."; return; fi
    while :; do
      echo
      echo "  1) Todo"
      echo "  2) Manual"
      echo
      printf "ejecutar: "
      leer_opcion; rc=$?
      if [ $rc -eq 2 ]; then echo; break; fi
      if [ $rc -ne 0 ]; then return; fi
      cuanto=$REPLY
      case "$cuanto" in
        1|2) ;;
        *) echo "No pasó nada."; return ;;
      esac
      par="${moneda}USDT"; nombre="${moneda%B}"
      info=$(reglas_de "$par")
      step=$(printf '%s' "$info" | grep -o '"stepSize":"[^"]*"' | head -1 | cut -d'"' -f4)
      mnot=$(printf '%s' "$info" | sed -n 's/.*"minNotional":"\([^"]*\)".*/\1/p')
      if [ -z "$step" ] || [ -z "$mnot" ]; then echo "No pude leer las reglas del par."; return; fi
      p=$(precio_de "$par")
      if [ -z "$p" ]; then echo "No pude leer el precio."; return; fi
      if [ "$cuanto" = "1" ]; then
        qty=$(awk -v f="$free" -v s="$step" 'BEGIN { printf "%.8f", int(f / s) * s }')
      else
        printf "USDT: "
        leer_opcion; rc=$?
        if [ $rc -eq 2 ]; then echo; continue; fi
        if [ $rc -ne 0 ]; then return; fi
        mtxt=$(printf '%s' "$REPLY" | tr ',' '.')
        if ! printf '%s' "$mtxt" | grep -qE '^[0-9]+(\.[0-9]+)?$'; then echo "No pasó nada."; return; fi
        if ! awk -v m="$mtxt" -v mn="$mnot" 'BEGIN { exit !(m >= mn) }'; then
          echo "El mínimo es $(fmt "$mnot") USDT."
          continue
        fi
        # hacia abajo al paso, como en Todo: nunca vende más de lo que tiene;
        # si queda por debajo del mínimo, el chequeo de abajo avisa y no manda nada
        qty=$(awk -v f="$free" -v s="$step" -v p="$p" -v m="$mtxt" 'BEGIN { q = int((m / p) / s) * s; if (q > f) q = -1; printf "%.8f", q }')
        if ! awk -v q="$qty" 'BEGIN { exit !(q > 0) }'; then echo "No te alcanza."; continue; fi
      fi
      if ! awk -v q="$qty" -v p="$p" -v m="$mnot" 'BEGIN { exit !(q > 0 && q * p >= m) }'; then
        echo "Muy poco para vender (el mínimo es $(fmt "$mnot") USDT)."
        return
      fi
      prueba=$(orden "order/test" "symbol=${par}&side=SELL&type=MARKET&quantity=${qty}")
      if [ -z "$prueba" ]; then echo "No respondió (sin internet o el servicio no responde)."; return; fi
      if printf '%s' "$prueba" | grep -q '"code"'; then error_api "$prueba"; return; fi
      echo "Vender: $(fmt "$qty") $nombre a precio de ahora (~$(fmt "$(awk -v q="$qty" -v p="$p" 'BEGIN { print q * p }')") USDT)."
      printf "¿Confirmas? (y/n): "
      leer_opcion; rc=$?
      if [ $rc -eq 2 ]; then echo; continue; fi
      if [ $rc -ne 0 ]; then return; fi
      conf=$REPLY
      if [ "$conf" != "y" ]; then echo "No pasó nada."; return; fi
      r=$(orden "order" "symbol=${par}&side=SELL&type=MARKET&quantity=${qty}")
      if [ -z "$r" ]; then echo "No respondió (sin internet o el servicio no responde)."; return; fi
      if printf '%s' "$r" | grep -q '"code"'; then error_api "$r"; return; fi
      eq=$(printf '%s' "$r" | sed -n 's/.*"executedQty":"\([^"]*\)".*/\1/p')
      cq=$(printf '%s' "$r" | sed -n 's/.*"cummulativeQuoteQty":"\([^"]*\)".*/\1/p')
      echo "Vendido: $(fmt "${eq:-$qty}") $nombre por $(fmt "${cq:-0}") USDT."
      mostrar_comision "$r"
      # al vender Todo puede quedar un resto menor al paso: muy poco para vender
      if [ "$cuanto" = "1" ]; then
        polvo=$(awk -v f="$free" -v q="${eq:-$qty}" 'BEGIN { printf "%.8f", f - q }')
        if awk -v d="$polvo" 'BEGIN { exit !(d > 0) }'; then
          echo "Queda un resto de $(fmt "$polvo") $nombre: muy poco para vender."
        fi
      fi
      dif_saldos "$resp" "Venta"
      return
    done
  done
}

comprar() {
  leer_claves || return
  resp=$(activos)
  if [ -z "$resp" ]; then echo "No respondió (sin internet o el servicio no responde)."; return; fi
  if printf '%s' "$resp" | grep -q '"code"'; then error_api "$resp"; return; fi
  usdt=$(libre_de "$resp" USDT)
  while :; do
    echo
    echo "  1) Verde"
    echo "  2) Rojo"
    echo
    printf "ejecutar: "
    leer_opcion; rc=$?
    if [ $rc -eq 2 ]; then echo; return; fi
    if [ $rc -ne 0 ]; then return; fi
    cual=$REPLY
    case "$cual" in
      1) moneda="SOXLB" ;;
      2) moneda="SOXSB" ;;
      *) echo "No pasó nada."; return ;;
    esac
    while :; do
      echo
      echo "  1) Todo"
      echo "  2) Manual"
      echo
      printf "ejecutar: "
      leer_opcion; rc=$?
      if [ $rc -eq 2 ]; then echo; break; fi
      if [ $rc -ne 0 ]; then return; fi
      cuanto=$REPLY
      par="${moneda}USDT"; nombre="${moneda%B}"
      info=$(reglas_de "$par")
      mnot=$(printf '%s' "$info" | sed -n 's/.*"minNotional":"\([^"]*\)".*/\1/p')
      if [ -z "$mnot" ]; then echo "No pude leer las reglas del par."; return; fi
      case "$cuanto" in
        1) monto=$(awk -v u="${usdt:-0}" 'BEGIN { printf "%.2f", int(u * 100) / 100 }') ;;
        2)
          printf "USDT: "
          leer_opcion; rc=$?
          if [ $rc -eq 2 ]; then echo; continue; fi
          if [ $rc -ne 0 ]; then return; fi
          mtxt=$(printf '%s' "$REPLY" | tr ',' '.')
          if ! printf '%s' "$mtxt" | grep -qE '^[0-9]+(\.[0-9]+)?$'; then echo "No pasó nada."; return; fi
          monto=$(awk -v m="$mtxt" 'BEGIN { printf "%.2f", int(m * 100) / 100 }')
          if ! awk -v mnt="$monto" -v u="${usdt:-0}" 'BEGIN { exit !(mnt > 0 && mnt <= u) }'; then echo "No te alcanza."; continue; fi
          ;;
        *) echo "No pasó nada."; return ;;
      esac
      if ! awk -v mnt="$monto" -v m="$mnot" 'BEGIN { exit !(mnt >= m) }'; then
        echo "El mínimo es $(fmt "$mnot") USDT."
        continue
      fi
      prueba=$(orden "order/test" "symbol=${par}&side=BUY&type=MARKET&quoteOrderQty=${monto}")
      if [ -z "$prueba" ]; then echo "No respondió (sin internet o el servicio no responde)."; return; fi
      if printf '%s' "$prueba" | grep -q '"code"'; then error_api "$prueba"; return; fi
      p=$(precio_de "$par")
      if [ -z "$p" ]; then echo "No pude leer el precio."; return; fi
      if [ "$cuanto" = "1" ]; then detalle="todo el saldo, "; else detalle=""; fi
      echo "Comprar: $nombre con $(fmt "$monto") USDT (${detalle}~$(fmt "$(awk -v m="$monto" -v p="$p" 'BEGIN { print m / p }')") $nombre ahora)."
      printf "¿Confirmas? (y/n): "
      leer_opcion; rc=$?
      if [ $rc -eq 2 ]; then echo; continue; fi
      if [ $rc -ne 0 ]; then return; fi
      conf=$REPLY
      if [ "$conf" != "y" ]; then echo "No pasó nada."; return; fi
      r=$(orden "order" "symbol=${par}&side=BUY&type=MARKET&quoteOrderQty=${monto}")
      if [ -z "$r" ]; then echo "No respondió (sin internet o el servicio no responde)."; return; fi
      if printf '%s' "$r" | grep -q '"code"'; then error_api "$r"; return; fi
      eq=$(printf '%s' "$r" | sed -n 's/.*"executedQty":"\([^"]*\)".*/\1/p')
      cq=$(printf '%s' "$r" | sed -n 's/.*"cummulativeQuoteQty":"\([^"]*\)".*/\1/p')
      echo "Comprado: $(fmt "${eq:-0}") $nombre por $(fmt "${cq:-$monto}") USDT."
      mostrar_comision "$r"
      dif_saldos "$resp" "Compra"
      return
    done
  done
}


# --- Automático (etapa 3): cambio completo de moneda al cruce de la franja ---

# la zona del semáforo con las velas del minuto (la misma cuenta del reporte):
# imprime "zona grosor razón eje borde cambio_color"; nada si no responde
zona_actual() {
  local tmpd p1 p2 soxl soxs
  tmpd=$(mktemp -d)
  curl -sS --max-time 20 "https://api.htx.com/market/history/kline?symbol=soxlusdt&period=1min&size=1000" -o "$tmpd/soxl" 2>/dev/null & p1=$!
  curl -sS --max-time 20 "https://api.htx.com/market/history/kline?symbol=soxsusdt&period=1min&size=1000" -o "$tmpd/soxs" 2>/dev/null & p2=$!
  wait "$p1" "$p2"
  soxl=$(cat "$tmpd/soxl" 2>/dev/null)
  soxs=$(cat "$tmpd/soxs" 2>/dev/null)
  rm -rf "$tmpd"
  printf '%s' "$soxl" | grep -q '"status":"ok"' || return 1
  printf '%s' "$soxs" | grep -q '"status":"ok"' || return 1
  velas_z() { printf '%s' "$1" | tr '{' '\n' | sed -n 's/^"id":\([0-9]*\).*"close":\([0-9.eE+-]*\).*/\1 \2/p'; }
  awk 'NR==FNR { r[$1] = $2; next } ($1 in r) { print $1, log($2 / r[$1]) }' \
    <(velas_z "$soxs") <(velas_z "$soxl") | sort -n | awk '
    { lr[NR] = $2; M = NR }
    END {
      N = 900; F = 0.3625; PISO = 0.03; TOPE = 0.04; FIJO = 0.02
      if (M < N + 8) exit 1
      pos = 1
      for (i = N; i <= M; i++) {
        mn = 1e18; mx = -1e18
        for (j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j] }
        c = (mx + mn) / 2; h = (mx - mn) / 2
        g = exp(F * h) - exp(-F * h)
        sube = 0; baja = 0
        if (g > TOPE) { sube = (lr[i] >= c + log(1 + FIJO)); baja = (lr[i] <= c + log(1 - FIJO)) }
        else if (g >= PISO) { sube = (h > 0 && (lr[i] - c) / h >= F); baja = (h > 0 && (lr[i] - c) / h <= -F) }
        if (sube) pos = 1; else if (baja) pos = -1
      }
      estado = (g < PISO) ? "dormido" : (pos == 1 ? "verde" : "roja")
      eje = exp(c); razon = exp(lr[M])
      fa = (g > TOPE) ? eje * (1 + FIJO) : exp(c + F * h)
      fb = (g > TOPE) ? eje * (1 - FIJO) : exp(c - F * h)
      if (estado == "verde") dcc = (razon - fb) / fb * 100
      else if (estado == "roja") dcc = (fa - razon) / fa * 100
      else dcc = (PISO - g) * 100
      borde = (pos == 1) ? fb : fa
      printf "%s %.4f %.6f %.6f %.6f %.4f\n", estado, g * 100, razon, eje, borde, dcc
    }'
}

# minutos que la señal lleva en el color actual ($1 = verde|roja), contados
# hacia atrás en el historial de velas de 1 minuto (se piden páginas hacia
# atrás si el color viene de lejos; tope 11 páginas, unos 7 días). Imprime
# "minutos tope": tope=1 si el color es más viejo que lo alcanzado.
minutos_en_color() {
  local zona="$1"
  [ "$zona" = "verde" ] || [ "$zona" = "roja" ] || return 1
  local tmpd fin pag=0 antes despues n tot primero res=""
  tmpd=$(mktemp -d) || return 1
  fin=$(( $(date +%s) * 1000 ))
  : > "$tmpd/l"; : > "$tmpd/s"
  while [ "$pag" -lt 11 ]; do
    antes=$(wc -l < "$tmpd/l")
    curl -sS --max-time 20 "https://data-api.binance.vision/api/v3/klines?symbol=SOXLBUSDT&interval=1m&limit=1000&endTime=$((fin - 1))" 2>/dev/null \
      | tr '[' '\n' | sed -n 's/^\([0-9][0-9]*\),"[0-9.]*","[0-9.]*","[0-9.]*","\([0-9.]*\)".*/\1 \2/p' >> "$tmpd/l"
    curl -sS --max-time 20 "https://data-api.binance.vision/api/v3/klines?symbol=SOXSBUSDT&interval=1m&limit=1000&endTime=$((fin - 1))" 2>/dev/null \
      | tr '[' '\n' | sed -n 's/^\([0-9][0-9]*\),"[0-9.]*","[0-9.]*","[0-9.]*","\([0-9.]*\)".*/\1 \2/p' >> "$tmpd/s"
    despues=$(wc -l < "$tmpd/l")
    # las páginas llegan de atrás hacia adelante: ordenar por minuto
    sort -n -o "$tmpd/l" "$tmpd/l"; sort -n -o "$tmpd/s" "$tmpd/s"
    res=$(awk -v zona="$zona" '
      NR == FNR { r[$1] = $2; next }
      ($1 in r) { M++; lr[M] = log($2 / r[$1]) }
      END {
        N = 900; F = 0.3625; PISO = 0.03; TOPE = 0.04; FIJO = 0.02
        if (M < N + 1) exit
        pos = 1
        for (i = N; i <= M; i++) {
          mn = lr[i - N + 1]; mx = mn
          for (j = i - N + 2; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j] }
          c = (mx + mn) / 2; h = (mx - mn) / 2
          g = exp(F * h) - exp(-F * h); sube = 0; baja = 0
          if (g > TOPE) { sube = (lr[i] >= c + log(1 + FIJO)); baja = (lr[i] <= c + log(1 - FIJO)) }
          else if (g >= PISO) { sube = (h > 0 && (lr[i] - c) / h >= F); baja = (h > 0 && (lr[i] - c) / h <= -F) }
          if (sube) pos = 1; else if (baja) pos = -1
          est[i] = (g < PISO) ? "dormido" : (pos == 1 ? "verde" : "roja")
        }
        n = 0
        for (i = M; i >= N; i--) { if (est[i] == zona) n++; else break }
        printf "%d %d", n, M - N + 1
      }' "$tmpd/s" "$tmpd/l")
    [ -n "$res" ] || break
    n=${res% *}; tot=${res#* }
    [ "$n" -lt "$tot" ] && break
    [ "$despues" -gt "$antes" ] || break
    primero=$(head -n 1 "$tmpd/l" | cut -d' ' -f1)
    [ -n "$primero" ] || break
    fin=$primero
    pag=$((pag + 1))
  done
  rm -rf "$tmpd"
  [ -n "$res" ] || return 1
  n=${res% *}; tot=${res#* }
  [ "$n" -ge 1 ] || return 1
  if [ "$n" -lt "$tot" ]; then printf '%s 0\n' "$n"; else printf '%s 1\n' "$n"; fi
}

# valores en dólares de lo que tiene: imprime "verde roja usdt"; falla si
# no pudo leer precios. $1 = respuesta de activos ya leída
valores() {
  local fv fr u pv pr
  fv=$(libre_de "$1" SOXLB); fv=${fv:-0}
  fr=$(libre_de "$1" SOXSB); fr=${fr:-0}
  u=$(libre_de "$1" USDT); u=${u:-0}
  pv=$(precio_de SOXLBUSDT)
  pr=$(precio_de SOXSBUSDT)
  if [ -z "$pv" ] || [ -z "$pr" ]; then return 1; fi
  awk -v fv="$fv" -v fr="$fr" -v u="$u" -v pv="$pv" -v pr="$pr" 'BEGIN { printf "%.2f %.2f %.2f\n", fv * pv, fr * pr, u }'
}

# número con dos decimales y coma, para montos en pantalla
fmt2() {
  awk -v x="$1" 'BEGIN { s = sprintf("%.2f", x); sub(/\./, ",", s); print s }'
}

# clasifica la respuesta de la lectura de saldos: ok (lista de activos),
# clave (la API respondió con rechazo de clave, IP o permiso) o caida
# (sin respuesta: red caída)
estado_lectura() {
  if printf '%s' "$1" | grep -q '"asset"'; then echo ok
  elif printf '%s' "$1" | grep -q '"code"'; then echo clave
  else echo caida; fi
}

# la IP pública con la que salimos a internet
ip_publica() {
  curl -sS --max-time 10 https://api.ipify.org 2>/dev/null
}

# registro de IP del programa (keys/.ips): con $2 = ok aprende la IP,
# con $2 = mala la saca del registro
aprender_ip() {
  local f="$DIR_CLAVES/.ips"
  [ -n "$1" ] || return
  touch "$f"
  if [ "$2" = "ok" ]; then
    grep -qx "$1" "$f" || printf '%s\n' "$1" >> "$f"
  else
    grep -xv "$1" "$f" > "$f.tmp" || true
    mv -f "$f.tmp" "$f"
  fi
}

# lee los activos, clasifica la lectura y aprende o limpia la IP.
# Deja RESP_ACT con la respuesta y ESTADO_LECTURA con ok|clave|caida;
# con clave deja IP_NUEVA con la IP actual, lista para agregar en la clave.
leer_saldos() {
  RESP_ACT=$(activos)
  ESTADO_LECTURA=$(estado_lectura "$RESP_ACT")
  case "$ESTADO_LECTURA" in
    ok) aprender_ip "$(ip_publica)" ok ;;
    clave) IP_NUEVA=$(ip_publica); aprender_ip "$IP_NUEVA" mala ;;
  esac
}

# marcas de cambios: $1 = ventana en segundos (54000 = 15 h para el tope,
# 86400 = 24 h para la pantalla); imprime cuántas hay dentro de la ventana.
# El archivo se poda a 24 h para no crecer sin freno.
contar_cambios() {
  local f="$DIR_CLAVES/.monitor-cambios"
  [ -f "$f" ] || { echo 0; return; }
  awk -v a="$(date +%s)" '$1 > a - 86400' "$f" > "$f.tmp" && mv -f "$f.tmp" "$f"
  awk -v a="$(date +%s)" -v w="$1" 'BEGIN { n = 0 } $1 > a - w { n++ } END { print n }' "$f"
}

# dice un paso del cruce en pantalla y lo acumula para el registro
decir() {
  printf '%s\n' "$1"
  CRUCE_LOG="${CRUCE_LOG:-}${1}
"
}

# el aviso importante: notificación con sonido, beeps y queda anotado
avisar() {
  printf '%s\n' "$1"
  if command -v termux-notification >/dev/null 2>&1; then
    termux-notification --id executor-aviso --title "Executor" --content "$1" \
      --priority high --sound >/dev/null 2>&1
  fi
  printf '\a'; sleep 1; printf '\a'; sleep 1; printf '\a'
  anotar "Automático" "$1"
}

# un cruce a un color: vende lo que haya del color saliente y compra el
# color nuevo con todo el saldo, contando cada paso en pantalla y en el
# registro. La venta solo va si la cantidad YA redondeada a la baja vale el
# mínimo o más; saldo insuficiente o bajo el mínimo NO es falla: se salta
# sin error ni parada y no cuenta para las 3 seguidas. Las fallas reales
# (red, API, firma) se reintentan y a la tercera seguida devuelve 1 (quien
# llama para y avisa). Antes de reintentar relee saldos: si la orden pasó
# pero la respuesta se perdió, no opera dos veces.
# Deja HECHO_CAMBIO=1 si ejecutó al menos una orden.
ejecutar_cambio() {
  local destino="$1"
  local mon_o mon_d nom_o nom_d par resp free step mnot p qty r fallas eq cq info monto usdt fd pd
  local coml ds vals2 vv rv uu fv2 fr2 fu2 pctv est otro alin
  HECHO_CAMBIO=0
  case "$destino" in
    verde) mon_d=SOXLB; mon_o=SOXSB; nom_d=verde; nom_o=rojo ;;
    roja)  mon_d=SOXSB; mon_o=SOXLB; nom_d=rojo; nom_o=verde ;;
    *) return 1 ;;
  esac
  # --- venta del color saliente ---
  par="${mon_o}USDT"
  resp=$(activos)
  if [ "$(estado_lectura "$resp")" != "ok" ]; then
    decir "La lectura de saldos está caída: no opero hasta que vuelva."
    return 2
  fi
  free=$(libre_de "$resp" "$mon_o"); free=${free:-0}
  p=$(precio_de "$par")
  if ! awk -v f="$free" 'BEGIN { exit !(f > 0) }'; then
    decir "Vendiendo todo el $nom_o: no hay nada que vender."
  elif ! awk -v f="$free" -v p="${p:-0}" 'BEGIN { exit !(f * p >= 5) }'; then
    decir "Vendiendo todo el $nom_o: $(fmt2 "$(awk -v f="$free" -v p="${p:-0}" 'BEGIN { print f * p }')") bajo el mínimo, no se vende."
  else
    fallas=0
    while :; do
      info=$(reglas_de "$par")
      step=$(printf '%s' "$info" | grep -o '"stepSize":"[^"]*"' | head -1 | cut -d'"' -f4)
      mnot=$(printf '%s' "$info" | sed -n 's/.*"minNotional":"\([^"]*\)".*/\1/p')
      if [ -z "$step" ] || [ -z "$mnot" ] || [ -z "$p" ]; then
        fallas=$((fallas + 1))
      else
        qty=$(awk -v f="$free" -v s="$step" 'BEGIN { printf "%.8f", int(f / s) * s }')
        # el mínimo se chequea sobre el valor YA redondeado a la baja
        if ! awk -v q="$qty" -v p="$p" -v m="$mnot" 'BEGIN { exit !(q > 0 && q * p >= m) }'; then
          decir "Vendiendo todo el $nom_o: $(fmt2 "$(awk -v q="$qty" -v p="$p" 'BEGIN { print q * p }')") bajo el mínimo, no se vende."
          break
        fi
        r=$(orden "order" "symbol=${par}&side=SELL&type=MARKET&quantity=${qty}")
        if [ -n "$r" ] && ! printf '%s' "$r" | grep -q '"code"'; then
          eq=$(printf '%s' "$r" | sed -n 's/.*"executedQty":"\([^"]*\)".*/\1/p')
          cq=$(printf '%s' "$r" | sed -n 's/.*"cummulativeQuoteQty":"\([^"]*\)".*/\1/p')
          decir "Vendiendo todo el $nom_o: vendido $(fmt "${eq:-$qty}") por $(fmt "${cq:-0}") USDT."
          coml=$(mostrar_comision "$r"); [ -n "$coml" ] && decir "$coml"
          ds=$(dif_saldos "$resp" "Venta"); [ -n "$ds" ] && decir "$ds"
          HECHO_CAMBIO=1
          break
        fi
        # saldo insuficiente o bajo el mínimo: no es falla, se salta la venta
        if [ -n "$r" ] && error_salvable "$r"; then
          decir "Vendiendo todo el $nom_o: bajo el mínimo, no se vende."
          break
        fi
        fallas=$((fallas + 1))
      fi
      if [ "$fallas" -ge 3 ]; then
        decir "La venta falló 3 veces seguidas."
        return 1
      fi
      decir "La venta no salió; intento de nuevo ($fallas de 3)."
      sleep 10
      resp=$(activos)
      free=$(libre_de "$resp" "$mon_o"); free=${free:-0}
      p=$(precio_de "$par")
      # por si la orden pasó y la respuesta se perdió
      if ! awk -v f="$free" -v p="${p:-0}" 'BEGIN { exit !(f * p >= 5) }'; then
        decir "Vendiendo todo el $nom_o: vendido (la respuesta se perdió)."
        HECHO_CAMBIO=1
        break
      fi
    done
  fi
  # --- compra del color nuevo con todo el saldo ---
  par="${mon_d}USDT"
  resp=$(activos)
  usdt=$(libre_de "$resp" USDT); usdt=${usdt:-0}
  monto=$(awk -v u="$usdt" 'BEGIN { printf "%.2f", int(u * 100) / 100 }')
  info=$(reglas_de "$par")
  mnot=$(printf '%s' "$info" | sed -n 's/.*"minNotional":"\([^"]*\)".*/\1/p')
  if ! awk -v u="$usdt" -v m="${mnot:-5}" 'BEGIN { exit !(m != "" && u >= m) }'; then
    decir "Comprando todo el $nom_d: no hay con qué comprar."
  else
    fallas=0
    while :; do
      r=$(orden "order" "symbol=${par}&side=BUY&type=MARKET&quoteOrderQty=${monto}")
      if [ -n "$r" ] && ! printf '%s' "$r" | grep -q '"code"'; then
        eq=$(printf '%s' "$r" | sed -n 's/.*"executedQty":"\([^"]*\)".*/\1/p')
        cq=$(printf '%s' "$r" | sed -n 's/.*"cummulativeQuoteQty":"\([^"]*\)".*/\1/p')
        decir "Comprando todo el $nom_d: comprado $(fmt "${eq:-0}") por $(fmt "${cq:-$monto}") USDT."
        coml=$(mostrar_comision "$r"); [ -n "$coml" ] && decir "$coml"
        ds=$(dif_saldos "$resp" "Compra"); [ -n "$ds" ] && decir "$ds"
        HECHO_CAMBIO=1
        break
      fi
      # saldo insuficiente o bajo el mínimo: no es falla, se salta la compra
      if [ -n "$r" ] && error_salvable "$r"; then
        decir "Comprando todo el $nom_d: no hay con qué comprar."
        break
      fi
      fallas=$((fallas + 1))
      if [ "$fallas" -ge 3 ]; then
        decir "La compra falló 3 veces seguidas."
        return 1
      fi
      decir "La compra no salió; intento de nuevo ($fallas de 3)."
      sleep 10
      resp=$(activos)
      usdt=$(libre_de "$resp" USDT); usdt=${usdt:-0}
      fd=$(libre_de "$resp" "$mon_d"); fd=${fd:-0}
      pd=$(precio_de "$par")
      # por si la orden pasó y la respuesta se perdió: el saldo se movió
      if awk -v f="$fd" -v p="${pd:-0}" -v u="$usdt" -v m="$mnot" 'BEGIN { exit !(f * p >= m && u < m) }'; then
        decir "Comprando todo el $nom_d: ya lo tengo, la orden anterior sí pasó."
        HECHO_CAMBIO=1
        break
      fi
      monto=$(awk -v u="$usdt" 'BEGIN { printf "%.2f", int(u * 100) / 100 }')
      if ! awk -v mnt="$monto" -v m="$mnot" 'BEGIN { exit !(mnt >= m) }'; then
        decir "Comprando todo el $nom_d: no hay con qué comprar."
        break
      fi
    done
  fi
  # --- estado final del cruce ---
  resp=$(activos)
  vals2=$(valores "$resp") || vals2=""
  if [ -n "$vals2" ]; then
    vv=$(printf '%s' "$vals2" | awk '{print $1}')
    rv=$(printf '%s' "$vals2" | awk '{print $2}')
    uu=$(printf '%s' "$vals2" | awk '{print $3}')
    fv2=$(libre_de "$resp" SOXLB); fr2=$(libre_de "$resp" SOXSB); fu2=$(libre_de "$resp" USDT)
    pctv=$(awk -v v="$vv" -v r="$rv" 'BEGIN { t = v + r; if (t <= 0) print -1; else printf "%.0f", v / t * 100 }')
    if [ "$pctv" = "-1" ]; then
      decir "Estado actual: todo en USDT."
    else
      if [ "$pctv" = "100" ]; then est="100 % verde"
      elif [ "$pctv" = "0" ]; then est="100 % roja"
      else est="$pctv % verde, $((100 - pctv)) % roja"
      fi
      if [ "$destino" = "verde" ]; then otro="$rv"; else otro="$vv"; fi
      alin=""
      awk -v x="$otro" 'BEGIN { exit !(x < 5) }' && alin=", alineado con la zona $destino"
      decir "Estado actual: $est$alin."
    fi
    decir "Saldos: $(fmt "${fv2:-0}") verde · $(fmt "${fr2:-0}") roja · $(fmt "${fu2:-0}") USDT"
  fi
  return 0
}

# el bucle del Automático: cada minuto muestra el reporte completo (horas en el
# color, precios con el corte, R/E, franja activa, cambio color) más los saldos;
# y lee la zona y los saldos reales para decidir.
# Solo opera en un cruce nuevo de la señal: vende lo que haya del color
# saliente (si la cantidad redondeada pasa el mínimo) y compra el nuevo con
# todo. Si hay saldos mixtos al encenderse, avisa y alinea en el primer
# cruce. Tope de 6 cambios en 15 h: al llegar, para y avisa. Orden fallida:
# reintenta y a la tercera falla seguida para y avisa. Esc o Ctrl+C paran.
automatico() {
  leer_claves || return
  local alto="" zona="" zona_prev="" grosor="" razon="" eje="" borde="" dcc="" dcc_prev="" ndv=0 ndr=0 ccs ccv ccr sz sz2 zona2="" vivo="" cad=60 fin=0 vals vv rv uu conv ncambios disparo espera paso i tecla tecla2 primera=1 noti rc=0 IP_AVISADA=""
  local flip_pend="" lm="" hh="" lleva_base=0 lleva_tope=0 lleva_ts=0 lleva_zona=""
  local ESTADO_LECTURA="" RESP_ACT="" IP_NUEVA=""
  # en teléfono sin el seguro de pantalla apagada, la voz y la vibración
  # pueden no sonar: se avisa una vez, con calma
  if { command -v termux-tts-speak >/dev/null 2>&1 || command -v termux-vibrate >/dev/null 2>&1; } \
     && ! command -v termux-wake-lock >/dev/null 2>&1; then
    echo "Ojo: sin el seguro de pantalla apagada la voz puede no sonar. Revisa TERMUX.md."
  fi
  : > "$DIR_CLAVES/.monitoreando"
  printf '\033[?25l'
  trap 'printf "\033[?25h"' EXIT
  trap 'alto=1' INT
  while [ -z "$alto" ]; do
    clear
    echo
    printf '  \033[1;36mExecutor\033[0m  \033[2m%s\033[0m\n' "$VERSION"
    echo
    # todo a la vez en el :00: velas, saldos y precios en paralelo, para que
    # la lectura (y el disparo) caiga lo más pegado posible al cambio de minuto
    tmpd=$(mktemp -d)
    ( zona_actual > "$tmpd/zona" 2>/dev/null ) & pz=$!
    ( leer_saldos
      printf '%s\n%s\n' "$ESTADO_LECTURA" "$RESP_ACT" > "$tmpd/lect"
      printf '%s\n' "$IP_NUEVA" > "$tmpd/ipn" ) & pl=$!
    ( buscar_precios; printf '%s\n%s\n' "$pv" "$pr" > "$tmpd/pp" ) & pp=$!
    wait "$pz" "$pl" "$pp"
    sz=$(cat "$tmpd/zona" 2>/dev/null)
    ESTADO_LECTURA=$(sed -n '1p' "$tmpd/lect" 2>/dev/null)
    RESP_ACT=$(sed -n '2p' "$tmpd/lect" 2>/dev/null)
    IP_NUEVA=$(cat "$tmpd/ipn" 2>/dev/null)
    pv=$(sed -n '1p' "$tmpd/pp" 2>/dev/null)
    pr=$(sed -n '2p' "$tmpd/pp" 2>/dev/null)
    rm -rf "$tmpd"
    # si la fuente no respondió (pasa con datos móviles), un segundo intento
    # antes de declarar la zona no disponible
    if [ -z "$sz" ]; then sleep 3; sz=$(zona_actual) || sz=""; fi
    zona=$(printf '%s' "$sz" | awk '{print $1}')
    ncambios=$(contar_cambios 54000)
    if [ -z "$zona" ]; then
      echo "Zona: no disponible (la fuente no respondió)."
    else
      grosor=$(printf '%s' "$sz" | awk '{print $2}')
      razon=$(printf '%s' "$sz" | awk '{print $3}')
      eje=$(printf '%s' "$sz" | awk '{print $4}')
      borde=$(printf '%s' "$sz" | awk '{print $5}')
      dcc=$(printf '%s' "$sz" | awk '{print $6}')
      # ritmo de lectura según la distancia al borde (v0.87): lejos, una
      # lectura por minuto; pegado al borde, lectura fina de la razón viva
      cad=60
      if [ "$zona" = "verde" ] || [ "$zona" = "roja" ]; then
        if awk -v x="$dcc" 'BEGIN { exit !(x <= 0.3) }'; then cad=1
        elif awk -v x="$dcc" 'BEGIN { exit !(x <= 1) }'; then cad=10
        elif awk -v x="$dcc" 'BEGIN { exit !(x <= 2) }'; then cad=20
        fi
      fi
      # horas que lleva en el color actual (v0.98): en un cruce nuevo el
      # color acaba de empezar (0, sin pedir datos, para no frenar el
      # disparo); si no, se cuenta hacia atrás en las velas de 1 minuto,
      # a lo sumo una vez cada 30 min
      flip_pend=""
      [ "$zona" != "dormido" ] && [ -z "$primera" ] && [ "$zona" != "$zona_prev" ] && flip_pend=1
      if [ -n "$flip_pend" ]; then
        lleva_base=0; lleva_tope=0; lleva_ts=$(date +%s); lleva_zona=$zona
      elif [ "$zona" = "verde" ] || [ "$zona" = "roja" ]; then
        if [ "$zona" != "$lleva_zona" ] || [ $(( $(date +%s) - lleva_ts )) -ge 1800 ]; then
          lm=$(minutos_en_color "$zona")
          if [ -n "$lm" ]; then
            lleva_base=${lm% *}; lleva_tope=${lm#* }
            lleva_ts=$(date +%s); lleva_zona=$zona
          fi
        fi
      else
        lleva_zona=""
      fi
      case "$zona" in
        verde) printf '\360\237\237\242\n' ;;
        roja)  printf '\360\237\224\264\n' ;;
        *)     printf '\360\237\222\244\n' ;;
      esac
      echo
      echo "Hora: $(date '+%-I:%M:%S %P')"
      if [ -n "$lleva_zona" ] && [ "$lleva_zona" = "$zona" ]; then
        hh=$(awk -v m="$((lleva_base + ($(date +%s) - lleva_ts) / 60))" 'BEGIN { s = sprintf("%.1f", m / 60); sub(/\.0$/, "", s); gsub(/\./, ",", s); print s }')
        if [ "$lleva_tope" = "1" ]; then
          echo "En $zona: más de $hh h"
        else
          echo "En $zona: $hh h"
        fi
      fi
      # precio y corte aproximado por color (v1.05): "Verde: 35,07 / 33,56"
      ccv=""; ccr=""
      if [ -n "$pv" ] && [ -n "$pr" ]; then
        ccs=$(awk -v b="$borde" -v pv="$pv" -v pr="$pr" 'BEGIN { u = sqrt(b / (pv / pr)); printf "%.2f %.2f", pv * u, pr / u }')
        ccv=$(printf '%s' "$ccs" | awk '{print $1}' | tr '.' ',')
        ccr=$(printf '%s' "$ccs" | awk '{print $2}' | tr '.' ',')
      fi
      if [ -n "$pv" ]; then echo "Verde: $(fmt2 "$pv")${ccv:+ / $ccv}"; else echo "Verde: no disponible"; fi
      if [ -n "$pr" ]; then echo "Rojo: $(fmt2 "$pr")${ccr:+ / $ccr}"; else echo "Rojo: no disponible"; fi
      echo "R/E: $(fmt2 "$razon") / $(fmt2 "$eje")"
      echo "Franja activa: $(fmt2 "$grosor") %"
      if [ "$zona" = "dormido" ]; then
        echo "Cambio color: falta $(fmt2 "$dcc") % de grosor para despertar"
      else
        echo "Cambio color: $(fmt2 "$dcc") %"
      fi
      echo
      vals=""
      [ "$ESTADO_LECTURA" = "ok" ] && vals=$(valores "$RESP_ACT") || vals="${vals:-}"
      if [ -n "$vals" ]; then
        vv=$(printf '%s' "$vals" | awk '{print $1}')
        rv=$(printf '%s' "$vals" | awk '{print $2}')
        uu=$(printf '%s' "$vals" | awk '{print $3}')
        echo "Saldo: verde $(fmt2 "$vv") · roja $(fmt2 "$rv") · USDT $(fmt2 "$uu")"
        if [ -n "$primera" ] && awk -v v="$vv" -v r="$rv" 'BEGIN { exit !(v >= 5 && r >= 5) }'; then
          avisar "Saldos mixtos: alinearé en el próximo cruce."
        fi
      elif [ "$ESTADO_LECTURA" = "clave" ]; then
        vv=""; rv=""; uu=""
        echo "Cambió la IP"
        echo "${IP_NUEVA:-sin lectura de IP}"
        if [ "$IP_AVISADA" != "${IP_NUEVA:-x}" ]; then
          avisar "Cambió la IP: ${IP_NUEVA:-sin lectura}. Agrégala en la administración de la clave."
          IP_AVISADA="${IP_NUEVA:-x}"
        fi
      else
        vv=""; rv=""; uu=""
        echo "Saldo: no disponible"
      fi
      [ "$ESTADO_LECTURA" = "clave" ] || IP_AVISADA=""
      [ "$cad" -lt 60 ] && printf '  \033[2mLectura rápida: cada %s s\033[0m\n' "$cad"
      [ -z "$primera" ] && avisos_distancia "$dcc_prev" "$dcc"
      # DISPARADOR (decidido por Osman): solo en un cruce nuevo de la señal.
      # Ya no hay posición declarada: en el cruce se vende lo que haya del
      # color saliente (si pasa el mínimo) y se compra el nuevo con todo.
      disparo=""
      [ "$zona" != "dormido" ] && [ -z "$primera" ] && [ "$zona" != "$zona_prev" ] && disparo=1
      if [ -n "$disparo" ]; then
        echo
        vibrar_aviso
        hablar_aviso "Cambio de tendencia"
        # ¿hay algo que convertir? si no, el cruce no cuesta nada ni cuenta
        conv=""
        if [ -z "$vals" ]; then
          conv=1
        elif [ "$zona" = "verde" ] && awk -v x="$rv" 'BEGIN { exit !(x >= 5) }'; then
          conv=1
        elif [ "$zona" = "roja" ] && awk -v x="$vv" 'BEGIN { exit !(x >= 5) }'; then
          conv=1
        elif awk -v x="$uu" 'BEGIN { exit !(x >= 5) }'; then
          conv=1
        fi
        if [ -n "$conv" ] && [ "$ncambios" -ge 6 ]; then
          avisar "Tope de 6 cambios en 15 h. Automático parado."
          alto=1
        elif [ "$ESTADO_LECTURA" != "ok" ]; then
          # cruce con la lectura caída: se DESCARTA (decidido por Osman).
          # Se avisa con calma, se anota y se espera el siguiente cruce.
          echo "Cruce a $zona perdido: sin lectura de saldos."
          avisar "Se perdió un cruce a $zona: la lectura de saldos estaba caída. Tú decides si conviertes a mano; yo espero el siguiente cruce."
          zona_prev="$zona"
        else
          echo "Cruce a $zona."
          echo
          CRUCE_LOG=""
          ejecutar_cambio "$zona"; rc=$?
          if [ "$rc" = 0 ]; then
            [ -n "$CRUCE_LOG" ] && anotar "Cruce a $zona" "$CRUCE_LOG"
            if [ "$HECHO_CAMBIO" = "1" ]; then
              date +%s >> "$DIR_CLAVES/.monitor-cambios"
              ncambios=$(contar_cambios 54000)
              echo
              avisar "Cambio hecho a $zona ($ncambios de 6 en 15 h)."
              if [ "$ncambios" -ge 6 ]; then
                avisar "Tope de 6 cambios en 15 h. Automático parado."
                alto=1
              fi
            fi
          elif [ "$rc" = 2 ]; then
            echo
            [ -n "$CRUCE_LOG" ] && anotar "Cruce a $zona (sin lectura)" "$CRUCE_LOG"
          else
            echo
            [ -n "$CRUCE_LOG" ] && anotar "Cruce a $zona (falló)" "$CRUCE_LOG"
            avisar "Una orden falló 3 veces seguidas. Automático parado."
            alto=1
          fi
        fi
      fi
    fi
    if [ -n "$zona" ]; then zona_prev="$zona"; dcc_prev="$dcc"; [ "$ESTADO_LECTURA" = "ok" ] && primera=""; fi
    echo
    if command -v termux-notification >/dev/null 2>&1; then
      if [ -n "$dcc" ] && [ "$zona" != "dormido" ]; then
        noti="$(date '+%-I:%M') · auto · cc $(fmt2 "$dcc") %"
      else
        noti="$(date '+%-I:%M') · auto"
      fi
      termux-notification --id executor-latido --title "Executor" \
        --content "$noti" --ongoing --alert-once >/dev/null 2>&1
    fi
    [ -n "$alto" ] && break
    espera=$(( (60 - $(date +'%-S')) % 60 ))
    if [ "$espera" -gt 0 ]; then
      if [ "$cad" -ge 60 ]; then
        paso=$(awk -v e="$espera" 'BEGIN { printf "%.3f", e / 20 }')
        i=0
        while [ -z "$alto" ] && [ "$i" -lt 20 ]; do
          printf '\r  ['
          printf '%*s' "$i" '' | tr ' ' '#'
          printf '%*s' "$((20 - i))" '' | tr ' ' '-'
          printf ']'
          i=$((i + 1))
          if IFS= read -rsn 1 -t "$paso" tecla; then
            if [ "$tecla" = $'\e' ] && ! IFS= read -rsn 1 -t 0.05 tecla2; then alto=1; fi
          fi
        done
        printf '\n'
      else
        # lectura fina: cada $cad segundos se compara la razón viva (precios
        # públicos) con el borde; si cruza, se confirma con las velas y se
        # vuelve al bucle para ejecutar. Si la fuente de precios falla o la
        # vela no confirma, se degrada al ritmo de 1 minuto hasta la próxima
        # lectura completa.
        fin=$(( $(date +%s) + espera ))
        while [ -z "$alto" ]; do
          [ "$(date +%s)" -ge "$fin" ] && break
          if IFS= read -rsn 1 -t "$cad" tecla; then
            if [ "$tecla" = $'\e' ] && ! IFS= read -rsn 1 -t 0.05 tecla2; then alto=1; break; fi
          fi
          [ "$(date +%s)" -ge "$fin" ] && break
          buscar_precios
          if [ -z "$pv" ] || [ -z "$pr" ]; then cad=60; continue; fi
          vivo=""
          if [ "$zona" = "verde" ] && awk -v a="$pv" -v b="$pr" -v x="$borde" 'BEGIN { exit !(a / b <= x) }'; then vivo=1; fi
          if [ "$zona" = "roja" ] && awk -v a="$pv" -v b="$pr" -v x="$borde" 'BEGIN { exit !(a / b >= x) }'; then vivo=1; fi
          if [ -n "$vivo" ]; then
            sz2=$(zona_actual) || sz2=""
            zona2=$(printf '%s' "$sz2" | awk '{print $1}')
            if [ -n "$zona2" ] && [ "$zona2" != "dormido" ] && [ "$zona2" != "$zona" ]; then
              printf '\n'
              break
            fi
            cad=60
          fi
        done
      fi
    fi
  done
  rm -f "$DIR_CLAVES/.monitoreando"
  trap - INT
  trap 'parar_latido; soltar_wakelock' EXIT
  printf '\033[?25h'
  echo "Automático parado."
}


bajar_repo() {
  # $1 ruta en el repo, $2 destino; prueba API con sha fijado, luego el sitio
  # publicado (fresco con cada push) y de último la rama raw (caché de minutos)
  sha=$(curl -fsS --max-time 20 "https://api.github.com/repos/osmancitov/hugo/commits?path=$1&per_page=1" 2>/dev/null | sed -n 's/.*"sha": "\([0-9a-f]\{40\}\)".*/\1/p' | head -1)
  if [ -n "$sha" ]; then
    curl -fsS --max-time 20 "https://raw.githubusercontent.com/osmancitov/hugo/$sha/$1" -o "$2" 2>/dev/null && return 0
  fi
  curl -fsS --max-time 20 -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "https://osmancitov.github.io/hugo/$1?sello=$(date +%s)" -o "$2" 2>/dev/null && return 0
  curl -fsS --max-time 20 -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "https://raw.githubusercontent.com/osmancitov/hugo/refs/heads/main/$1?sello=$(date +%s)" -o "$2" 2>/dev/null
}

actualizar() {
  yo="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
  tmp=$(mktemp "${yo}.XXXXXX") || { echo "No pude escribir en la carpeta del Executor (permisos)."; return; }
  if ! bajar_repo "bot-executor/executor.sh" "$tmp"; then
    echo "No pude descargar la versión nueva (revisa la conexión)."
    rm -f "$tmp"
    return
  fi
  if ! bash -n "$tmp" 2>/dev/null; then
    echo "La versión nueva vino con errores, no la instalé."
    rm -f "$tmp"
    return
  fi
  if cmp -s "$tmp" "$yo"; then
    echo "Ya tienes la última versión ($VERSION)."
    rm -f "$tmp"
    return
  fi
  vnueva=$(sed -n 's/^VERSION="\(.*\)"$/\1/p' "$tmp")
  chmod +x "$tmp"
  cp "$yo" "$yo.respaldo" 2>/dev/null
  if ! mv -f "$tmp" "$yo" 2>/dev/null; then
    echo "Descargué la ${vnueva:-versión nueva} pero no pude reemplazar el archivo (permisos)."
    rm -f "$tmp"
    return
  fi
  echo "Actualizado a ${vnueva:-la versión nueva}."
  EXECUTOR_RECIEN_ACTUALIZADO=1 exec "$yo"
}




# avisos del Automático (v0.91): vibración y voz sin estorbar la lectura;
# si el teléfono no las soporta, no hacen nada y no estorban
vibrar_aviso() {
  command -v termux-vibrate >/dev/null 2>&1 || return 0
  termux-vibrate -d 400 >/dev/null 2>&1
}

hablar_aviso() {
  command -v termux-tts-speak >/dev/null 2>&1 || return 0
  # refuerza el seguro por si algo lo soltó: la voz depende de que Android
  # no congele el proceso con la pantalla apagada
  termux-wake-lock >/dev/null 2>&1
  ( termux-tts-speak "$1" >/dev/null 2>&1 & )
}

# avisos por la distancia al cambio de color (v0.95): al entrar al 2 % y al
# 1 % vibra y dice el porcentaje; al llegar (cruce) vibra y dice "Cambio de
# tendencia" (eso vive en el disparador)
avisos_distancia() {
  local a="$1" b="$2"
  [ -n "$a" ] && [ -n "$b" ] || return 0
  if awk -v a="$a" -v b="$b" 'BEGIN { exit !(a > 2 && b <= 2) }'; then
    vibrar_aviso
    hablar_aviso "2 por ciento"
  fi
  if awk -v a="$a" -v b="$b" 'BEGIN { exit !(a > 1 && b <= 1) }'; then
    vibrar_aviso
    hablar_aviso "1 por ciento"
  fi
}

tomar_wakelock
arrancar_latido
trap 'parar_latido; soltar_wakelock' EXIT

[ -n "${EXECUTOR_RECIEN_ACTUALIZADO:-}" ] || clear

while true; do
  echo
  printf '  \033[1;36mExecutor\033[0m  \033[2m%s\033[0m\n' "$VERSION"
  echo
  echo "  1) IP"
  echo "  2) Saldo"
  echo "  3) Reporte"
  echo "  4) Actualizar"
  echo "  5) Precios"
  echo "  6) Comprar"
  echo "  7) Vender"
  echo "  8) Automático"
  echo
  printf "ejecutar: "
  leer_opcion; rc=$?
  if [ $rc -eq 2 ]; then clear; break; fi
  if [ $rc -ne 0 ]; then break; fi
  eleccion=$REPLY
  case "$eleccion" in
    1) echo; ip_publica ;;
    2) echo; saldo ;;
    3) echo; reporte "manual" ;;
    4) echo; actualizar ;;
    5) echo; buscar_precios; mostrar_precios ;;
    6) echo; comprar ;;
    7) echo; vender ;;
    8) automatico ;;
    0) break ;;
    *) echo "Opción no válida." ;;
  esac
done
