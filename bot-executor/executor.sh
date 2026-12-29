#!/usr/bin/env bash
# Executor v2.31
# Bot local de Osman. Etapa 1 (lectura), etapa 2 (compra/venta manual:
#   primero orden de prueba y confirmación), etapa 3 (tres modos que operan
#   solos, v2.28: Reporte, Auto y Auto Stop. Reporte publica el mismo bloque y
#   no opera: no manda una sola orden ni toca estado de posición. En cada cruce
#   nuevo de la banda Auto y Auto Stop venden lo que haya del color saliente (si
#   la cantidad redondeada pasa el mínimo; si no, se salta sin error). Auto
#   compra la ficha nueva con todo y aguanta hasta el cruce. Auto Stop vende y
#   NO compra: se queda fuera y no vuelve a entrar hasta que se arranque en
#   Auto. La S del parte (el 4 % del máximo del ciclo) se calcula y se muestra
#   en los tres modos, y no dispara ninguna venta. Tope 6 cambios en 15 h;
#   orden fallida se reintenta y a la tercera falla seguida para y avisa).
#   Menú: 1) Actualizar  2) Saldo  3) Comprar  4) Vender  5) Reporte
#   6) Auto  7) Auto Stop  8) exit: cierra el programa y, si la terminal es suya,
#   la ventana
#   (Esc o Ctrl+C para salir)
#   Una vuelta por minuto, pegada al :00: a los 2 s se leen las velas y los
#   precios, se decide la zona, y el saldo se lee también en cada vuelta: el
#   bloque lo muestra siempre, y si hay cruce se opera con esa misma lectura.
#   No hay lectura dentro del minuto. La última lectura de saldo fallida se
#   recuerda y el bloque la muestra en cada refresco, con su motivo y desde
#   cuándo, hasta que una salga bien.
#   Espejo: el modo que corre manda a Slack el mismo bloque que muestra en
#   pantalla, directo con el token de su bot (chat.postMessage y
#   chat.update). Mientras corre refresca un solo mensaje vivo; en un cruce
#   manda el aviso de corte: ese bloque queda como mensaje propio y el
#   mensaje vivo se suelta, así que el refresco siguiente abre uno nuevo.
#   Sin token en el aparato, el mismo bloque sigue saliendo por /aviso del
#   Worker del Vigía.
#   IP no autorizada (v2.31): si la casa rechaza la petición porque la IP de
#   ahora no está en la clave (-2015 con "request ip" en el mensaje), sale la
#   frase corta "IP verificar" en el parte, como mensaje propio en Slack y con
#   la misma voz de la alerta del cruce. Una vez por caída y un recordatorio
#   cada 6 h; no cuenta como falla de orden ni entra en el tope de 3. Cuando la
#   lectura vuelve, el parte lo dice en una línea, sin voz ni mensaje propio.
# Solo bash, curl y openssl. Las claves se leen de archivos locales
# y nunca se imprimen.

set -u

VERSION="v2.31"

DIR_BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIR_CLAVES="$DIR_BASE/keys"
DIR_REGISTROS="$DIR_BASE/registros"

# los registros viven visibles en registros/ (la carpeta se crea si falta)
mkdir -p "$DIR_REGISTROS"
API="https://api.binance.com"
# espejo: la ruta del Worker del Vigía, que publica o edita el mensaje en Slack
AVISO_URL="https://vigia.osmanvielma.workers.dev/aviso"

# Slack directo (17-dic-2026): el parte sale del propio aparato, con el token
# del bot del Executor, sin pasar por la nube. El token vive en un archivo
# local (ruta cambiable con EXECUTOR_SLACK_TOKEN_FILE) y nunca se imprime ni
# entra al repo; el id del mensaje vivo se guarda al lado, en .slack-ts.
SLACK_CANAL="${EXECUTOR_SLACK_CANAL:-C0CPUD7B8N9}"
SLACK_TOKEN_FILE="${EXECUTOR_SLACK_TOKEN_FILE:-$DIR_CLAVES/.slack-token}"
SLACK_TS_FILE="$(dirname "$SLACK_TOKEN_FILE")/.slack-ts"
SLACK_API="https://slack.com/api"
SLACK_TOKEN=""
SLACK_TS=""
SLACK_TS_MEM=""
SLACK_TOKEN_VISTO=""
SLACK_FALLO_MSG=""
SLACK_FALLO_TS=0

NL=$'\n'

LATIDO_PID=""
# la versión del aviso de vivo: al subirla, el programa mata el aviso que
# quedó de una versión anterior y arranca el suyo (12-dic-2026: el aviso
# viejo se quedaba y la notificación seguía sin la PR)
LATIDO_V=4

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
  # El aviso de vivo lo lleva el modo que corre y solo mientras corre: con el
  # ciclo parado no hay notificación (14-dic-2026, decisión del dueño: nada de avisos con el
  # ciclo parado, ni de cruce viejo ni de estado). Aquí solo se mata el aviso que dejó una
  # versión anterior y se borra el que quedó puesto en la pantalla.
  rm -f "$DIR_BASE/latido.sh"
  pidf="$DIR_CLAVES/.latido.pid"
  pidv=$(awk '{print $1}' "$pidf" 2>/dev/null)
  if [ -n "$pidv" ] && kill -0 "$pidv" 2>/dev/null; then kill "$pidv" 2>/dev/null; fi
  rm -f "$pidf" "$DIR_CLAVES/.monitoreando"
  command -v termux-notification-remove >/dev/null 2>&1 && termux-notification-remove executor-latido >/dev/null 2>&1
  return 0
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

activos() {
  ts=$(date +%s%3N)
  consulta="timestamp=${ts}&recvWindow=15000"
  firma=$(printf '%s' "$consulta" | openssl dgst -sha256 -hmac "$SECRET" -hex | sed 's/^.* //')
  mide saldos curl -sS --max-time 15 -H "X-MBX-APIKEY: $API_KEY" \
    "$API/sapi/v1/asset/getUserAsset?${consulta}&signature=${firma}"
  printf '%s' "$RESP_T" | tr '\n' ' '
}

saldo() {
  local msg precios
  leer_claves || return
  resp=$(activos)
  if [ -z "$resp" ]; then
    msg="No respondió (sin internet o el servicio no responde)."
    printf '%s\n' "$msg"
    aviso_manual "Saldo" "$msg"
    return
  fi
  if printf '%s' "$resp" | grep -q '"code"'; then
    # (v2.31) el rechazo por IP tiene su propio aviso, además del de Saldo
    es_ip_no_autorizada "$resp" && aviso_ip
    msg=$(error_api "$resp")
    printf '%s\n' "$msg"
    aviso_manual "Saldo" "$msg"
    return
  fi
  cuerpo=$(printf '%s' "$resp" | grep -o '{[^{}]*}' \
    | sed -n 's/.*"asset":"\([^"]*\)".*"free":"\([^"]*\)".*"locked":"\([^"]*\)".*"freeze":"\([^"]*\)".*/\1 \2 \3 \4/p' \
    | awk '{
        libre = $2 + 0; bloq = $3 + $4; tot = libre + bloq
        if (tot > 0) {
          # el BNB va en milésimas con dos decimales (14-dic-2026, pedido del dueño:
          # 0,00669042 pasa a 6,69 mBNB)
          if ($1 == "BNB") {
            s = sprintf("%.2f", tot * 1000); sub(/\./, ",", s)
            linea = "  " $1 ": " s " mBNB"
            if (bloq > 0) {
              b = sprintf("%.2f", bloq * 1000); sub(/\./, ",", b)
              linea = linea " (" b " mBNB bloqueado)"
            }
          } else {
            s = sprintf("%.8f", tot); sub(/0+$/, "", s); sub(/\.$/, "", s); sub(/\./, ",", s)
            linea = "  " $1 ": " s
            if (bloq > 0) {
              b = sprintf("%.8f", bloq); sub(/0+$/, "", b); sub(/\.$/, "", b); sub(/\./, ",", b)
              linea = linea " (" b " bloqueado)"
            }
          }
          print linea; n++
        }
      }
      END { if (n == 0) print "Sin saldos." }')
  echo "Saldo:"
  printf '%s\n' "$cuerpo"
  # la marca de precio (14-dic-2026, pedido del dueño): los dos precios vivos,
  # de la misma fuente que el saldo, para que el registro los guarde junto a la
  # hora del renglón de arriba
  buscar_precios
  precios=$( { [ -n "$pv" ] && printf 'SOXL: %s\n' "$(fmt2 "$pv")"; [ -n "$pr" ] && printf 'SOXS: %s\n' "$(fmt2 "$pr")"; } )
  if [ -n "$precios" ]; then
    echo
    printf '%s\n' "$precios"
    cuerpo="$cuerpo

$precios"
  fi
  anotar "Saldo manual" "Saldo:
$cuerpo"
  aviso_manual "Saldo" "Saldo:
$cuerpo"
}


buscar_precios() {
  pv=$(precio_de SOXLBUSDT)
  pr=$(precio_de SOXSBUSDT)
}


precio_de() {
  mide precio curl -sS --max-time 15 "https://data-api.binance.vision/api/v3/ticker/price?symbol=$1"
  printf '%s' "$RESP_T" | sed -n 's/.*"price":"\([^"]*\)".*/\1/p'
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

# numero con dos decimales y coma, para los saldos del cierre (14-dic-2026)
dos() {
  awk -v x="$1" 'BEGIN { s = sprintf("%.2f", x); sub(/\./, ",", s); print s }'
}

libre_de() {
  printf '%s' "$1" | grep -o '{[^{}]*}' | sed -n "s/.*\"asset\":\"$2\".*\"free\":\"\([^\"]*\)\".*/\1/p"
}

# la palabra que se lee en los mensajes: el ciclo es verde o rojo (18-dic-2026, pedido del dueño);
# el valor interno sigue siendo verde/roja, que es lo que comparan las reglas.
palabra_ciclo() { case "$1" in roja) printf 'rojo' ;; *) printf '%s' "$1" ;; esac; }

# anota una entrada en registros/saldos.txt: lo más reciente queda arriba
anotar() {
  logf="$DIR_REGISTROS/saldos.txt"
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
    # el BNB es un número diminuto: se enseña en milésimas con dos decimales
    # (14-dic-2026, pedido del dueño: 0,00032133 pasa a 0,32 mBNB)
    if [ "$coma" = "BNB" ]; then
      echo "Comisión: $(awk -v x="$com" 'BEGIN { s = sprintf("%.2f", x * 1000); sub(/\./, ",", s); print s }') mBNB."
    else
      echo "Comisión: $(fmt "$com") $coma."
    fi
  fi
}

# tras una operación: libres de antes y después, con la diferencia;
# lo mismo queda anotado en keys/operaciones.txt (solo agrega líneas)
# $1 = respuesta de saldos leída al entrar (antes), $2 = Venta o Compra
dif_saldos() {
  resp2=$(activos)
  # la lectura de despues puede llegar antes que el llenado: Binance devuelve el
  # estado anterior si se pregunta en el mismo segundo, y la resta salia en +0
  # (14-dic-2026: la compra de 5,473 fichas salio con el verde en +0). Se reintenta
  # mientras venga identica a la de antes, hasta tres veces.
  local intento=0
  while [ "$intento" -lt 3 ] && { [ -z "$resp2" ] || printf '%s' "$resp2" | grep -q '"code"' || [ "$resp2" = "$1" ]; }; do
    intento=$((intento + 1))
    sleep 2
    resp2=$(activos)
  done
  if [ -z "$resp2" ] || printf '%s' "$resp2" | grep -q '"code"'; then
    echo "No pude leer los saldos de después."
    return
  fi
  lineas="
Saldos:"
  for a in SOXLB SOXSB USDT BNB; do
    case $a in SOXLB) n=Verde;; SOXSB) n=Rojo;; *) n=$a;; esac
    b=$(libre_de "$1" "$a"); b=${b:-0}
    d=$(libre_de "$resp2" "$a"); d=${d:-0}
    # BNB solo aparece si hay algo que contar
    [ "$a" = "BNB" ] && ! awk -v b="$b" -v d="$d" 'BEGIN { exit !(b > 0 || d > 0) }' && continue
    # dos decimales en las tres columnas; el BNB va en milesimas (14-dic-2026,
    # pedido del dueno: 0,00 -> 5,47 (+5,47))
    if [ "$a" = "BNB" ]; then
      linea=$(awk -v b="$b" -v d="$d" 'BEGIN { printf "  BNB: %.2f -> %.2f mBNB (%+.2f)", b * 1000, d * 1000, (d - b) * 1000 }')
    else
      linea=$(awk -v b="$b" -v d="$d" -v n="$n" 'BEGIN { printf "  %s: %.2f -> %.2f (%+.2f)", n, b, d, d - b }')
    fi
    lineas="$lineas
$(printf '%s' "$linea" | tr '.' ',')"
  done
  printf '%s\n' "$lineas"
  anotar "$2" "$lineas"
}

# El mensaje de la API se muestra tal cual, también si trae comillas o barras.
mensaje_api() {
  printf '%s' "$1" | awk '
    match($0, /"msg"[[:space:]]*:[[:space:]]*"/) {
      resto = substr($0, RSTART + RLENGTH)
      for (i = 1; i <= length(resto); i++) {
        c = substr(resto, i, 1)
        if (c == "\"") { printf "%s", out; exit }
        if (c == "\\") {
          c = substr(resto, ++i, 1)
          if (c == "n") c = "\n"
          else if (c == "r") c = "\r"
          else if (c == "t") c = "\t"
          else if (c == "u") { c = "\\" substr(resto, i, 5); i += 4 }
        }
        out = out c
      }
    }'
}

error_api() {
  local msg
  msg=$(mensaje_api "$1")
  printf '%s\n' "${msg:-Falló.}"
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
  if [ -z "$resp" ]; then
    msg="No respondió (sin internet o el servicio no responde)."
    echo "$msg"; aviso_fallo "Venta" "$msg"; return
  fi
  if printf '%s' "$resp" | grep -q '"code"'; then
    es_ip_no_autorizada "$resp" && aviso_ip
    err=$(error_api "$resp"); printf '%s\n' "$err"; aviso_fallo "Venta" "$err"; return
  fi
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
      if [ -z "$prueba" ]; then
        msg="No respondió (sin internet o el servicio no responde)."
        echo "$msg"; aviso_fallo "Venta" "$msg"; return
      fi
      if printf '%s' "$prueba" | grep -q '"code"'; then
        err=$(error_api "$prueba"); printf '%s\n' "$err"; aviso_fallo "Venta" "$err"; return
      fi
      echo "Vender: $(fmt "$qty") $nombre a precio de ahora (~$(fmt "$(awk -v q="$qty" -v p="$p" 'BEGIN { print q * p }')") USDT)."
      printf "¿Confirmas? (y/n): "
      leer_opcion; rc=$?
      if [ $rc -eq 2 ]; then echo; continue; fi
      if [ $rc -ne 0 ]; then return; fi
      conf=$REPLY
      if [ "$conf" != "y" ]; then echo "No pasó nada."; return; fi
      r=$(orden "order" "symbol=${par}&side=SELL&type=MARKET&quantity=${qty}")
      if [ -z "$r" ]; then
        msg="No respondió (sin internet o el servicio no responde)."
        echo "$msg"; aviso_fallo "Venta" "$msg"; return
      fi
      if printf '%s' "$r" | grep -q '"code"'; then
        es_ip_no_autorizada "$r" && aviso_ip
        err=$(error_api "$r"); printf '%s\n' "$err"; aviso_fallo "Venta" "$err"; return
      fi
      eq=$(printf '%s' "$r" | sed -n 's/.*"executedQty":"\([^"]*\)".*/\1/p')
      cq=$(printf '%s' "$r" | sed -n 's/.*"cummulativeQuoteQty":"\([^"]*\)".*/\1/p')
      # el precio de verdad de la operación: lo cobrado entre lo vendido
      p_ef=$(awk -v c="${cq:-0}" -v q="${eq:-$qty}" 'BEGIN { if (q > 0) printf "%.8f", c / q }')
      polvo_msg=""
      # al vender Todo puede quedar un resto menor al paso: muy poco para vender
      if [ "$cuanto" = "1" ]; then
        polvo=$(awk -v f="$free" -v q="${eq:-$qty}" 'BEGIN { printf "%.8f", f - q }')
        awk -v d="$polvo" 'BEGIN { exit !(d > 0) }' \
          && polvo_msg="Queda un resto de $(fmt "$polvo") $nombre: muy poco para vender."
      fi
      cuerpo=$( { printf 'Vendido: %s %s a %s por %s USDT.\n' "$(fmt "${eq:-$qty}")" "$nombre" "$(fmt "$p_ef")" "$(fmt "${cq:-0}")"
                  mostrar_comision "$r"
                  [ -n "$polvo_msg" ] && printf '%s\n' "$polvo_msg"
                  dif_saldos "$resp" "Venta"; } )
      printf '%s\n' "$cuerpo"
      aviso_manual "Venta" "$cuerpo"
      return
    done
  done
}

comprar() {
  leer_claves || return
  resp=$(activos)
  if [ -z "$resp" ]; then
    msg="No respondió (sin internet o el servicio no responde)."
    echo "$msg"; aviso_fallo "Compra" "$msg"; return
  fi
  if printf '%s' "$resp" | grep -q '"code"'; then
    es_ip_no_autorizada "$resp" && aviso_ip
    err=$(error_api "$resp"); printf '%s\n' "$err"; aviso_fallo "Compra" "$err"; return
  fi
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
      if [ -z "$prueba" ]; then
        msg="No respondió (sin internet o el servicio no responde)."
        echo "$msg"; aviso_fallo "Compra" "$msg"; return
      fi
      if printf '%s' "$prueba" | grep -q '"code"'; then
        err=$(error_api "$prueba"); printf '%s\n' "$err"; aviso_fallo "Compra" "$err"; return
      fi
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
      if [ -z "$r" ]; then
        msg="No respondió (sin internet o el servicio no responde)."
        echo "$msg"; aviso_fallo "Compra" "$msg"; return
      fi
      if printf '%s' "$r" | grep -q '"code"'; then
        es_ip_no_autorizada "$r" && aviso_ip
        err=$(error_api "$r"); printf '%s\n' "$err"; aviso_fallo "Compra" "$err"; return
      fi
      eq=$(printf '%s' "$r" | sed -n 's/.*"executedQty":"\([^"]*\)".*/\1/p')
      cq=$(printf '%s' "$r" | sed -n 's/.*"cummulativeQuoteQty":"\([^"]*\)".*/\1/p')
      # el precio de verdad de la operación: lo gastado entre lo comprado
      p_ef=$(awk -v c="${cq:-$monto}" -v q="${eq:-0}" 'BEGIN { if (q > 0) printf "%.8f", c / q }')
      cuerpo=$( { printf 'Comprado: %s %s a %s por %s USDT.\n' "$(fmt "${eq:-0}")" "$nombre" "$(fmt "$p_ef")" "$(fmt "${cq:-$monto}")"
                  mostrar_comision "$r"
                  dif_saldos "$resp" "Compra"; } )
      printf '%s\n' "$cuerpo"
      aviso_manual "Compra" "$cuerpo"
      return
    done
  done
}


# --- Los tres modos (etapa 3): cambio de moneda al cruce de la banda ---
# Tres formas (v2.28, pedido del dueño): Reporte mira y publica sin operar; Auto
# aguanta hasta el cruce; Auto Stop vende al cruce y no compra, y se queda fuera
# hasta que se arranque en Auto. La S es información en los tres.

# la zona del semáforo con las velas del minuto (la misma cuenta del monitor):
# imprime "zona distancia razón eje borde cambio_color movimiento_1h monto_1h";
# nada si no responde. Las velas son de Binance (SOXLBUSDT y SOXSBUSDT, velas
# cerradas de 1 minuto), la misma fuente del Monitor y del Vigía desde el
# 14-dic-2026: así las tres pantallas dan el mismo número en el mismo minuto.
# Antes venían de HTX, que solo entrega 2 000 velas y no alcanza para el
# recorrido, y daba otro número que la gráfica.
# El movimiento es el ancho del rango de la última hora
# relativo al eje ((máximo − mínimo) × 100 en logaritmo, igual que el rango de
# 15 h); el monto es lo negociado en esa hora, en dólares (el volumen en
# dólares de cada vela, el octavo campo de la vela de Binance).
# Campos de la serie que requiere el parte: segundo de apertura, cierre y volumen cotizado.
velas_z() { tr '[' '\n' | awk -F',' 'NF >= 8 && $1 ~ /^[0-9]+$/ { c = $5; v = $8; gsub(/"/, "", c); gsub(/"/, "", v); print int($1 / 1000), c, v }'; }

# Reproduce la última página de v2.12 con cierres en disco y el hueco desde el
# último cierre. La vela abierta solo indica si la página trae 999 o 1.000 cierres.
# Si falta un minuto, el archivo no cuadra o cambia el minuto en la consulta,
# se pide la página normal. No se usa el caché como sustituto de una consulta fallida.
velas_cortas() {
  local sim="$1" tmp="$2" minuto="$3" f eje_ultimo limite cache_tmp completa="${4:-}"
  local url="https://data-api.binance.vision/api/v3/klines?symbol=$sim&interval=1m"
  f="$DIR_CLAVES/.velas-$sim"
  if [ -z "$completa" ] && [ -r "$f" ]; then
    eje_ultimo=$(awk -v m="$minuto" '
      NF != 3 || $1 !~ /^[0-9]+$/ || $1 % 60 || $2 !~ /^[0-9]+([.][0-9]+)?$/ || $2 <= 0 || $3 !~ /^[0-9]+([.][0-9]+)?$/ { fallo = 1 }
      NR > 1 && $1 != t + 60 { fallo = 1 } { t = $1 }
      END { if (!fallo && NR >= 999 && NR <= 1000 && t < m) print t }
    ' "$f")
    if [ -n "$eje_ultimo" ]; then
      limite=$(( (minuto - eje_ultimo) / 60 ))
      if [ "$limite" -lt 1000 ] && curl -sS --max-time 20 "$url&limit=$limite&startTime=$(( (eje_ultimo + 60) * 1000 ))&endTime=$(( (minuto + 60) * 1000 - 1 ))" -o "$tmp.json" 2>/dev/null && grep -q '^\[\[' "$tmp.json"; then
        velas_z < "$tmp.json" > "$tmp.delta"
        if [ "$(( $(date +%s) / 60 * 60 ))" = "$minuto" ] && awk -v t="$eje_ultimo" -v m="$minuto" '
          NF != 3 || $1 != t + 60 || $1 > m || $2 !~ /^[0-9]+([.][0-9]+)?$/ || $2 <= 0 || $3 !~ /^[0-9]+([.][0-9]+)?$/ { fallo = 1 }
          { t = $1 } END { exit !(NR && !fallo && t >= m - 60) }
        ' "$tmp.delta"; then
          cat "$f" "$tmp.delta" | tail -n 1000 > "$tmp"
          if [ "$(wc -l < "$tmp")" -ge 1000 ]; then
            cache_tmp=$(mktemp "$f.XXXXXX") || cache_tmp=""
            if [ -n "$cache_tmp" ]; then
              awk -v m="$minuto" '$1 < m' "$tmp" > "$cache_tmp" && mv -f "$cache_tmp" "$f"
              rm -f "$cache_tmp"
            fi
            return 0
          fi
        fi
      fi
    fi
  fi
  : > "$tmp"
  curl -sS --max-time 20 "$url&limit=1000" -o "$tmp.json" 2>/dev/null || return 1
  grep -q '^\[\[' "$tmp.json" || return 1
  velas_z < "$tmp.json" > "$tmp"
  cache_tmp=$(mktemp "$f.XXXXXX") || cache_tmp=""
  if [ -n "$cache_tmp" ]; then
    awk -v m="$minuto" '$1 < m' "$tmp" > "$cache_tmp" && mv -f "$cache_tmp" "$f"
    rm -f "$cache_tmp"
  fi
}

zona_actual() {
  local tmpd p1 p2 t0 dt st suf minuto color_previo="${1:-}" completa="${2:-}"
  tmpd=$(mktemp -d) || return 1
  t0=$(date +%s%3N)
  minuto=$(( t0 / 60000 * 60 ))
  velas_cortas SOXLBUSDT "$tmpd/soxl" "$minuto" "$completa" & p1=$!
  velas_cortas SOXSBUSDT "$tmpd/soxs" "$minuto" "$completa" & p2=$!
  st=1
  wait "$p1" || st=""
  wait "$p2" || st=""
  dt=$(( $(date +%s%3N) - t0 ))
  if [ "$dt" -gt 2000 ] || [ -z "$st" ]; then
    suf=""
    [ -n "$st" ] || suf=" | fallo"
    anotar_tiempo "velas | $dt ms$suf"
  fi
  if [ -z "$st" ]; then rm -rf "$tmpd"; return 1; fi
  # solo velas cerradas: la última de la lista es la del minuto en curso y no
  # entra en la cuenta (el rango 15 h se arma con velas cerradas).
  # Constantes del metodo, en un solo sitio (banda fija desde el 10-dic-2026, pedido del dueño):
  #   FIJO = 0,04: la banda fija y el unico disparo, ±4 % del eje (8 % de borde a borde),
  #   fijada directa el 11-dic-2026.
  #   Verde arriba (SOXL) y roja abajo (SOXS).
  awk -v now="$(date +%s)" 'NR==FNR { r[$1] = $2; v[$1] = $3; next } ($1 in r) && ($1 + 60 <= now) { print $1, log($2 / r[$1]), $3 + v[$1], $2, r[$1] }' \
    "$tmpd/soxs" "$tmpd/soxl" | sort -n | awk -v previo="$color_previo" '
    { vid[NR] = $1; lr[NR] = $2; mo[NR] = $3; px[NR] = $4; ps[NR] = $5; M = NR }
    END {
      N = 900; FIJO = 0.04
      if (M < N + 8) exit 1
      # Si la ventana corta no muestra un cruce, conserva el color previo.
      pos = (previo == "roja") ? -1 : 1; ic = 0
      for (i = N; i <= M; i++) {
        mn = 1e18; mx = -1e18
        for (j = i - N + 1; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j] }
        c = (mx + mn) / 2; h = (mx - mn) / 2
        g = 2 * h
        sube = (lr[i] >= c + log(1 + FIJO)); baja = (lr[i] <= c + log(1 - FIJO))
        antes = pos
        if (sube) pos = 1; else if (baja) pos = -1
        if (pos != antes) ic = i
      }
      estado = (pos == 1 ? "verde" : "roja")
      eje = exp(c); razon = exp(lr[M])
      fa = eje * (1 + FIJO)
      fb = eje * (1 - FIJO)
      dcc = (pos == 1) ? (razon - fb) / fb * 100 : (fa - razon) / fa * 100
      borde = (pos == 1) ? fb : fa
      # piso en PR (16-dic-2026, pedido del dueño): los puntos de PR que se mueve la ficha que se tiene
      # si la razón toca su borde, repartiendo igual entre las dos. Con f = borde / razón, cada ficha se
      # mueve (f - 1) / (f + 1); para la ficha que se tiene, el signo lo pone el lado.
      # va siempre en negativo (16-dic-2026, pedido del dueño): la banda del otro lado siempre está contra
      # la ficha que se tiene, así que el PR baja en los dos lados del eje
      f = borde / razon
      pp = (f - 1) / (f + 1) * 100
      piso = (pp < 0 ? pp : -pp)
      mn1 = 1e18; mx1 = -1e18; s1 = 0
      for (j = M - 59; j <= M; j++) { if (lr[j] < mn1) mn1 = lr[j]; if (lr[j] > mx1) mx1 = lr[j]; s1 += mo[j] }
      efi = (mx1 - mn1) * 100
      # décimo campo: la razón en la vela del último cambio de color, 0 si el
      # cambio quedó más atrás que el historial que se bajó
      rc = (ic > 0) ? exp(lr[ic]) : 0
      # precio de la ficha que se tiene en la vela del cruce y en la última vela
      # cerrada, de esta misma serie (la misma fuente que la gráfica del monitor);
      # 0 en el cruce si el cambio quedó más atrás que el historial que se bajó
      pc = (ic > 0) ? (pos == 1 ? px[ic] : ps[ic]) : 0
      pa = (pos == 1) ? px[M] : ps[M]
      tc = (ic > 0) ? vid[ic] : 0
      # campo 15 (17-dic-2026, pedido del dueño): el precio más alto de la ficha que se tiene desde la
      # vela del cruce, o desde el principio de la ventana si el cruce quedó más atrás. Con esto el
      # máximo del ciclo se ve en cada pasada, sin esperar la lectura larga.
      mi = (ic > 0 ? ic : N); mxp = 0
      for (i = mi; i <= M; i++) { v = (pos == 1 ? px[i] : ps[i]); if (v > mxp) mxp = v }
      printf "%s %.4f %.6f %.6f %.6f %.4f %.2f %.0f %s %.6f %.6f %.6f %s %.2f %.6f %s\n", estado, g * 100, razon, eje, borde, dcc, efi, s1, vid[M], rc, pc, pa, tc, piso, mxp, vid[mi]
    }'
  local rc=$?
  rm -rf "$tmpd"
  return "$rc"
}

# minutos que la señal lleva en el color actual ($1 = verde|roja), contados
# hacia atrás en el historial de velas de 1 minuto (se piden páginas hacia
# atrás si el color viene de lejos; tope 11 páginas, unos 7 días). Imprime
# "minutos tope razón_cruce precio_cruce": tope=1 si el color es más viejo que lo
# alcanzado, la razón en la vela del cruce y el precio de la ficha que se tiene en
# esa vela (0 si no se alcanza a ver).
minutos_en_color() {
  local zona="$1"
  [ "$zona" = "verde" ] || [ "$zona" = "roja" ] || return 1
  local tmpd fin pag=0 antes despues n tot primero res="" rc="" pc=""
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
      ($1 in r) { M++; lr[M] = log($2 / r[$1]); px[M] = $2; ps[M] = r[$1]; tim[M] = $1 }
      END {
        N = 900; FIJO = 0.04
        if (M < N + 1) exit
        pos = 1
        for (i = N; i <= M; i++) {
          mn = lr[i - N + 1]; mx = mn
          for (j = i - N + 2; j <= i; j++) { if (lr[j] < mn) mn = lr[j]; if (lr[j] > mx) mx = lr[j] }
          c = (mx + mn) / 2; h = (mx - mn) / 2
          sube = (lr[i] >= c + log(1 + FIJO)); baja = (lr[i] <= c + log(1 - FIJO))
          if (sube) pos = 1; else if (baja) pos = -1
          est[i] = (pos == 1 ? "verde" : "roja")
        }
        n = 0
        for (i = M; i >= N; i--) { if (est[i] == zona) n++; else break }
        # tercer campo: la razón en la vela del cruce a esta zona (0 si el
        # historial bajado no alcanza a verlo); cuarto: el precio de la ficha que
        # se tiene en esa vela, igual 0 si no se alcanza a ver
        rc = (n < M - N + 1) ? exp(lr[M - n + 1]) : 0
        pc = (n < M - N + 1) ? (zona == "verde" ? px[M - n + 1] : ps[M - n + 1]) : 0
        # quinto campo: el minuto del cruce (0 si no se alcanza a ver)
        tm = (n < M - N + 1) ? tim[M - n + 1] : 0
        mxp = 0; for (i = M - n + 1; i <= M; i++) { v = (zona == "verde") ? px[i] : ps[i]; if (v > mxp) mxp = v } printf "%d %d %.6f %.6f %s %.6f", n, M - N + 1, rc, pc, tm, mxp
      }' "$tmpd/s" "$tmpd/l")
    [ -n "$res" ] || break
    read -r n tot rc pc <<< "$res"
    # la simulación arranca con la posición en verde y tarda en asentarse: con una sola
    # página de 1.000 velas solo se evalúan los últimos ~100 minutos, el estado del
    # principio no se conoce y el tiempo en la zona sale corto (14-dic-2026: decía 1,5 h
    # cuando el tramo rojo llevaba 12,9 h). Se bajan siempre tres páginas antes de decidir.
    [ "$pag" -ge 2 ] && [ "$n" -lt "$tot" ] && break
    [ "$despues" -gt "$antes" ] || break
    primero=$(head -n 1 "$tmpd/l" | cut -d' ' -f1)
    [ -n "$primero" ] || break
    fin=$primero
    pag=$((pag + 1))
  done
  rm -rf "$tmpd"
  [ -n "$res" ] || return 1
  read -r n tot rc pc <<< "$res"
  [ "$n" -ge 1 ] || return 1
  #  minutos tope razón_cruce precio_cruce
  read -r n tot rc pc tm mxp <<< "$res"
  if [ "$n" -lt "$tot" ]; then printf '%s %s %s %s %s %s\n' "$n" 0 "$rc" "$pc" "$tm" "$mxp"; else printf '%s %s %s %s %s %s\n' "$n" 1 "$rc" "$pc" "$tm" "$mxp"; fi
}

# Tabla de los últimos 30 cruces (11-dic-2026): la publica todos los días el
# trabajo "Tabla de cruces" del repositorio y la leen el Executor y el Vigía.
# De aquí salen las dos probabilidades que van pegadas a la PR: cuántos de esos
# cruces cerraron en ese nivel o más, y cuántos llegaron a ese nivel en su mejor
# momento. Se guarda en keys/.tabla-cruces.json y se refresca una vez al día;
# si la descarga falla, queda la anterior y no se reintenta por una hora.
TABLA_URL="https://osmancitov.github.io/hugo/mercado/fondos/monitor-sox/tabla-cruces.json"
tabla_cruces() {
  local f="$DIR_CLAVES/.tabla-cruces.json" it="$DIR_CLAVES/.tabla-intento" edad
  if [ -f "$f" ]; then
    edad=$(( $(date +%s) - $(date -r "$f" +%s 2>/dev/null || echo 0) ))
    [ "$edad" -lt 86400 ] && return 0
  fi
  if [ -f "$it" ]; then
    edad=$(( $(date +%s) - $(date -r "$it" +%s 2>/dev/null || echo 0) ))
    [ "$edad" -lt 3600 ] && return 0
  fi
  date +%s > "$it" 2>/dev/null
  curl -sS --max-time 15 "$TABLA_URL" -o "$f.nueva" 2>/dev/null \
    && grep -q '"cruces"' "$f.nueva" 2>/dev/null \
    && mv "$f.nueva" "$f" 2>/dev/null
  rm -f "$f.nueva" 2>/dev/null
}

# Número del ciclo en curso (16-dic-2026, pedido del dueño): el del registro único de cruces, que se
# escribe cada cinco minutos con velas de Binance y leen la página, el Vigía y el Executor. Si la ficha
# de ahora ya no es la del último cruce anotado, hubo un cruce que el registro todavía no publicó y se
# suma uno. Antes se sumaba al número de la tabla TODAS las entradas del registro, y el número se iba
# separando solo.
REGISTRO_CRUCES="https://osmancitov.github.io/hugo/mercado/fondos/monitor-sox/cruces.json"
ciclo_actual() {
  local f="$DIR_CLAVES/.registro-cruces.json" c="$DIR_CLAVES/.ciclo-ultimo" n="" a="" out="" resp=""
  resp=$(curl -sS --max-time 6 "$REGISTRO_CRUCES" 2>/dev/null)
  if [ -n "$resp" ]; then
    printf '%s' "$resp" > "$f" 2>/dev/null
  elif [ -f "$f" ]; then
    resp=$(cat "$f" 2>/dev/null)
  fi
  n=$(printf '%s' "$resp" | grep -o '"ciclo": *[0-9]*' | head -1 | grep -o '[0-9]*')
  a=$(printf '%s' "$resp" | grep -o '"a": *"[a-z]*"' | tail -1 | sed 's/.*"\([a-z]*\)"$/\1/')
  if [ -n "$n" ]; then
    out=$n
    if [ -n "$a" ] && [ -n "$zona" ] && [ "$zona" != "$a" ]; then out=$(( n + 1 )); fi
  fi
  if [ -n "$out" ]; then
    printf '%s' "$out" > "$c" 2>/dev/null
  elif [ -f "$c" ]; then
    out=$(cat "$c" 2>/dev/null)
  fi
  printf '%s' "$out"
}

# Color del ciclo que sobrevive al reinicio (27-dic-2026, pedido del dueño). Antes,
# si el programa arrancaba sin color previo (una actualización, por ejemplo),
# zona_actual() empezaba en verde y solo lo cambiaba un cruce dentro de las velas
# de la vuelta (~100 minutos): un ciclo de días se leía al revés que el Vigía.
# El color se retoma del registro único de cruces, que es la misma fuente del
# número de ciclo y del Vigía, y si no responde, del que quedó guardado en keys/.zona.
color_guardado() {
  local f="$DIR_CLAVES/.zona" c="" resp=""
  resp=$(curl -sS --max-time 6 "$REGISTRO_CRUCES" 2>/dev/null)
  [ -n "$resp" ] || resp=$(cat "$DIR_CLAVES/.registro-cruces.json" 2>/dev/null)
  c=$(printf '%s' "$resp" | grep -o '"a": *"[a-z]*"' | tail -1 | sed 's/.*"\([a-z]*\)"$/\1/')
  case "$c" in
    verde|roja) printf '%s' "$c"; return 0 ;;
  esac
  if [ -f "$f" ]; then
    c=$(head -n 1 "$f" 2>/dev/null | tr -d ' \t\r\n')
    case "$c" in
      verde|roja) printf '%s' "$c" ;;
    esac
  fi
}


# puestos en el ranking de la tabla para una PR dada: imprime "cierre max de"
# (enteros), o nada si no hay tabla. El puesto es cuántos cruces cerraron (o
# llegaron en su máximo) a ese nivel o más, más uno: el 1º es el mejor. Misma
# cuenta que el Vigía. Los que empatan comparten puesto, por construcción.
puestos() {
  local p="$1" f="$DIR_CLAVES/.tabla-cruces.json"
  [ -f "$f" ] || return 0
  awk -v p="$p" '
    {
      if (match($0, /"max": *-?[0-9.]+/)) { s = substr($0, RSTART, RLENGTH); sub(/.*: */, "", s); nm++; if (s + 0 >= p) am++ }
      if (match($0, /"fin": *-?[0-9.]+/)) { s = substr($0, RSTART, RLENGTH); sub(/.*: */, "", s); nf++; if (s + 0 >= p) af++; if (s + 0 > 0) ap++ }
    }
    END { if (nm < 1 || nf < 1) exit; printf "%d %d %d %d", af + 1, am + 1, nf, ap }
  ' "$f"
}

# La V del parte (27-dic-2026, pedido del dueño): el rango de la hora contra dos normas, las que publica la tabla
# de cruces: la del conjunto (la mediana de todas las horas de los últimos 14 días) y la de su clase (esa misma
# hora y ese mismo tipo de día). En el renglón va primero el conjunto. Misma cuenta que el Vigía.
# $1 = minuto de la vela que decidió (segundos), $2 = la M del parte (rango de la hora, en % del eje).
# Imprime "clase conjunto", cada uno con un decimal, o vacío en el que no se pueda calcular.
norma_volatilidad() {
  local vela="$1" rango="$2" f="$DIR_CLAVES/.tabla-cruces.json" hora tipo bloque fila med clase conj
  clase=""; conj=""
  [ -f "$f" ] || return 0
  case "$rango" in ''|*[!0-9.]*) return 0 ;; esac
  # el archivo llega con sangría: se aplana una vez y se sacan las dos normas
  bloque=$(tr -d ' \n\t' < "$f" 2>/dev/null)
  case "$bloque" in *'"volatilidadClase"'*|*'"volatilidadConjunto"'*) ;; *) return 0 ;; esac
  # contra el conjunto
  med=$(printf '%s' "$bloque" | grep -o '"volatilidadConjunto":{[^}]*}' | grep -o '"mediana":[-0-9.]*' | head -n 1 | cut -d: -f2)
  case "$med" in ''|null|*[!0-9.]*) ;; *) conj=$(awk -v v="$rango" -v n="$med" 'BEGIN { if (n + 0 <= 0 || v + 0 <= 0) exit; printf "%.1f", v / n }') ;; esac
  # contra su clase: la misma hora y el mismo tipo de día, en Caracas
  if [ -n "$vela" ] && [ "$vela" -gt 0 ] 2>/dev/null; then
    read -r hora tipo <<< "$(TZ=America/Caracas date -d "@$vela" '+%-H %u' 2>/dev/null)"
    case "$hora" in ''|*[!0-9]*) hora="" ;; *) hora=$((10#$hora)) ;; esac
    if [ -n "$hora" ]; then
      case "$tipo" in 6|7) tipo=finde ;; *) tipo=semana ;; esac
      fila=$(printf '%s' "$bloque" | grep -o "\"$tipo\":\[[^]]*\]" | head -n 1)
      if [ -n "$fila" ]; then
        med=$(printf '%s' "$fila" | sed 's/.*:\[//; s/\]$//' | cut -d, -f$((hora + 1)))
        case "$med" in ''|null|*[!0-9.]*) ;; *) clase=$(awk -v v="$rango" -v n="$med" 'BEGIN { if (n + 0 <= 0 || v + 0 <= 0) exit; printf "%.1f", v / n }') ;; esac
      fi
    fi
  fi
  printf '%s %s' "$clase" "$conj"
}

# precio de cierre de la ficha que se tiene (SOXL en verde, SOXS en roja) en un
# minuto pasado, de la misma serie de Binance que usa el Vigía y la gráfica del
# monitor: se pide esa vela sola, así alcanza para cualquier minuto que la casa
# todavía tenga (antes se bajaban las últimas 1000 velas y solo servía para las
# 16 horas más recientes).
# $1 = minuto en segundos, $2 = verde|roja. Vacío si esa vela no está.
precio_en_minuto() {
  local min="$1" zona="$2" sym
  [ -n "$min" ] && [ "$min" -gt 0 ] 2>/dev/null || return 0
  case "$zona" in
    verde) sym=SOXLBUSDT ;;
    roja)  sym=SOXSBUSDT ;;
    *)     return 0 ;;
  esac
  curl -sS --max-time 15 "https://data-api.binance.vision/api/v3/klines?symbol=$sym&interval=1m&startTime=$(( min * 1000 ))&endTime=$(( min * 1000 + 59999 ))&limit=1" 2>/dev/null \
    | tr '[' '\n' | awk -F',' 'NF >= 5 && $1 ~ /^[0-9]+$/ { c = $5; gsub(/"/, "", c); print c; exit }'
}

# valores en dólares de lo que tiene: imprime "verde roja usdt"; falla si
# no pudo leer precios. $1 = respuesta de activos ya leída
valores() {
  local fv fr u pv pr
  fv=$(libre_de "$1" SOXLB); fv=${fv:-0}
  fr=$(libre_de "$1" SOXSB); fr=${fr:-0}
  u=$(libre_de "$1" USDT); u=${u:-0}
  pv="${2:-}"; pr="${3:-}"
  [ -n "$pv" ] || pv=$(precio_de SOXLBUSDT)
  [ -n "$pr" ] || pr=$(precio_de SOXSBUSDT)
  if [ -z "$pv" ] || [ -z "$pr" ]; then return 1; fi
  awk -v fv="$fv" -v fr="$fr" -v u="$u" -v pv="$pv" -v pr="$pr" 'BEGIN { printf "%.2f %.2f %.2f\n", fv * pv, fr * pr, u }'
}

# número con dos decimales y coma, para montos en pantalla
fmt2() {
  awk -v x="$1" 'BEGIN { s = sprintf("%.2f", x); sub(/\./, ",", s); print s }'
}

fmt1() {
  awk -v x="$1" 'BEGIN { s = sprintf("%.1f", x); sub(/\./, ",", s); print s }'
}

# porcentaje con signo explícito y un decimal: "+7,6" encima del eje,
# "-1,2" debajo. Sin número no imprime nada.
pct1() {
  awk -v x="$1" 'BEGIN {
    if (x == "") exit
    s = sprintf("%.1f", x)
    if (s == "-0.0") s = "0.0"
    if (substr(s, 1, 1) != "-") s = "+" s
    sub(/\./, ",", s); print s }'
}

# clasifica la respuesta de la lectura de saldos: ok (lista de activos),
# clave (rechazo real de clave, IP o permiso: -2014/-2015) o caida
# (sin respuesta, o error transitorio de la API: -1003, -1021, etc.)
# (v2.31) La casa rechaza la petición porque la IP de ahora no está autorizada
# en la clave. Binance usa el mismo código (-2015) para una clave mala, una
# clave sin permiso y una IP fuera de la lista; lo que distingue a la IP es que
# el mensaje la nombra: "Invalid API-key, IP, or permissions for action,
# request ip: 1.2.3.4". Sin esa IP en el mensaje no se puede afirmar que sea
# esto, y entonces el fallo sigue contando como clave.
es_ip_no_autorizada() {
  printf '%s' "$1" | grep -Eq '"code": ?-2015' || return 1
  printf '%s' "$1" | grep -qi 'request ip'
}

estado_lectura() {
  if printf '%s' "$1" | grep -q '"asset"'; then echo ok
  elif es_ip_no_autorizada "$1"; then echo ip
  elif printf '%s' "$1" | grep -Eq '"code": ?-201[45]'; then echo clave
  else echo caida; fi
}

# cronómetro de consultas: anota en registros/tiempos.txt (archivo aparte y
# pequeño, solo las últimas 50 líneas) las consultas que pasan de 2 s o
# fallan: hora, qué consulta, cuánto tardó o el código de falla.
# No imprime en pantalla.
anotar_tiempo() {
  local f="$DIR_REGISTROS/tiempos.txt"
  printf '%s · %s\n' "$(date '+%Y-%m-%d %-I:%M:%S %P')" "$1" >> "$f"
  [ "$(wc -l < "$f" 2>/dev/null || echo 0)" -gt 50 ] && { tail -n 50 "$f" > "$f.tmp" 2>/dev/null && mv -f "$f.tmp" "$f"; }
}

# mide lo que tarda una consulta: deja la respuesta en RESP_T y anota si
# pasa de 2 s, si no responde o si viene con código de error. Uso:
#   mide saldos curl -sS --max-time 15 "https://..."
mide() {
  local nombre="$1" t0 dt cod
  shift
  t0=$(date +%s%3N)
  RESP_T=$("$@" 2>/dev/null)
  dt=$(( $(date +%s%3N) - t0 ))
  cod=$(printf '%s' "$RESP_T" | sed -n 's/.*"code": \?\(-\?[0-9]\{1,\}\).*/\1/p')
  if [ "$dt" -gt 2000 ] || [ -z "$RESP_T" ] || [ -n "$cod" ]; then
    local sr=""
    [ -z "$RESP_T" ] && sr=" | sin respuesta"
    anotar_tiempo "$nombre | $dt ms${cod:+ | cod $cod}$sr"
  fi
}

# la línea corta con el código y el mensaje originales de la casa, tal cual
fallo_linea() {
  local cod msg
  cod=$(printf '%s' "$1" | sed -n 's/.*"code": \?\(-\?[0-9]\{1,\}\).*/\1/p')
  msg=$(mensaje_api "$1")
  [ -n "$cod$msg" ] && printf '%s\n' "${cod:+cod $cod}${msg:+: $msg}"
}

# motivo de una lectura de saldo fallida, para la línea del bloque: el
# mensaje de la casa tal cual llega y, si no viene, el motivo mínimo.
# $1 = respuesta de la casa
motivo_saldo() {
  local msg
  msg=$(mensaje_api "$1")
  if [ -n "$msg" ]; then printf '%s' "$msg"
  elif [ -z "$1" ]; then printf 'sin respuesta'
  elif printf '%s' "$1" | grep -q '"asset"'; then printf 'sin precios'
  else printf 'sin lista'; fi
}

# anota una lectura fallida en registros/saldos.txt: clasificación, código y mensaje
# exactos de la casa, la hora (la pone anotar) y el desfase del reloj local
# contra la hora de la casa, para identificar la causa real
registrar_falla() {
  local fl hserv d=""
  fl=$(fallo_linea "$1")
  hserv=$(curl -sS --max-time 5 "https://api.binance.com/api/v3/time" 2>/dev/null | sed -n 's/.*"serverTime":\([0-9]*\).*/\1/p')
  [ -n "$hserv" ] && d=" | reloj $(( ($(date +%s%3N) - hserv) / 1000 )) s contra la casa"
  anotar "Lectura" "fallo ${2:-?}${fl:+ | $fl}$d"
}

# Deja RESP_ACT con la respuesta; ESTADO_LECTURA con ok|clave|caida.
# Si rechaza la clave, se confirma la lectura antes de mostrar el fallo.
leer_saldos() {
  local primer_motivo="" primer_estado=""
  MOTIVO_SALDO=""
  RESP_ACT=$(activos)
  ESTADO_LECTURA=$(estado_lectura "$RESP_ACT")
  [ "$ESTADO_LECTURA" = "ok" ] || registrar_falla "$RESP_ACT" "$ESTADO_LECTURA"
  # (v2.31) el rechazo por IP se confirma una vez antes de dar el aviso: el
  # aviso es fuerte y no se da por un tropiezo de un segundo.
  if [ "$ESTADO_LECTURA" = "clave" ] || [ "$ESTADO_LECTURA" = "ip" ]; then
    primer_motivo=$(mensaje_api "$RESP_ACT")
    primer_estado="$ESTADO_LECTURA"
    sleep 3
    RESP_ACT=$(activos)
    ESTADO_LECTURA=$(estado_lectura "$RESP_ACT")
    if [ "$ESTADO_LECTURA" = "ok" ]; then
      if [ "$primer_estado" = "ip" ]; then
        anotar "Lectura" "rechazo por IP transitorio: el segundo intento pasó"
      else
        anotar "Lectura" "rechazo de clave transitorio: el segundo intento pasó"
      fi
    fi
  fi
  if [ "$ESTADO_LECTURA" != "ok" ]; then
    MOTIVO_SALDO=$(mensaje_api "$RESP_ACT")
    [ -n "$MOTIVO_SALDO" ] || MOTIVO_SALDO="$primer_motivo"
    [ -n "$MOTIVO_SALDO" ] || MOTIVO_SALDO=$(motivo_saldo "$RESP_ACT")
  fi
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
  bloque="${bloque:+$bloque$NL}$1"
}

# imprime una línea y la acumula en $bloque, para que el espejo mande
# exactamente lo que se vio en pantalla
suma() {
  printf '%s\n' "$1"
  bloque="${bloque:+$bloque$NL}$1"
}

# el aviso importante: notificación con sonido, beeps y queda anotado
avisar() {
  [ "${2:-}" = "quiet" ] || printf '%s\n' "$1"
  if command -v termux-notification >/dev/null 2>&1; then
    termux-notification --id executor-aviso --title "Executor" --content "$1" \
      --priority high --sound >/dev/null 2>&1
  fi
  printf '\a'; sleep 1; printf '\a'; sleep 1; printf '\a'
  anotar "Modo" "$1"
}

# (v2.31) El aviso de IP no autorizada, en los tres sitios: la frase corta
# "IP verificar" en el parte (la pone el bucle), como mensaje propio en Slack y
# con la misma voz de la alerta del cruce. Uno por caída y un recordatorio cada
# 6 h mientras siga, para no llenar el canal ni la voz a cada minuto.
# El archivo guarda la hora del último aviso; se borra cuando la lectura vuelve.
IP_AVISO_FILE="$DIR_CLAVES/.ip-aviso"
IP_AVISO_CADA=21600
aviso_ip() {
  local ahora t=0
  ahora=$(date +%s)
  [ -f "$IP_AVISO_FILE" ] && read -r _ t < "$IP_AVISO_FILE" 2>/dev/null
  t=${t:-0}
  case "$t" in ''|*[!0-9]*) t=0 ;; esac
  if [ "$t" -gt 0 ] && [ $((ahora - t)) -lt "$IP_AVISO_CADA" ]; then return 1; fi
  printf 'aviso %s\n' "$ahora" > "$IP_AVISO_FILE" 2>/dev/null
  vibrar_aviso
  hablar_aviso "IP verificar"
  espejo "corte" "IP verificar"
  anotar "IP" "IP verificar: la clave no acepta la IP de ahora"
  return 0
}

# (v2.31) La lectura volvió: se borra la marca del aviso y el parte lo dice en
# una línea, sin voz y sin mensaje propio.
aviso_ip_ok() {
  [ -f "$IP_AVISO_FILE" ] || return 0
  rm -f "$IP_AVISO_FILE" 2>/dev/null
  anotar "IP" "IP verificada: la lectura de saldos volvió"
  suma "IP verificada"
}

# espejo (9-dic-2026; directo desde el 17-dic-2026): manda a Slack el mismo
# bloque que la pantalla acaba de mostrar, ya armado. Con el token del bot en
# el aparato publica y edita él mismo; sin token sigue por el tubo del Vigía,
# como antes. La marca dice si abre mensaje nuevo (corte) o refresca el vivo.
espejo() {
  local marca="$1" texto="$2"
  if ! slack_token; then
    espejo_worker "$marca" "$texto"
    slack_sin_token
    return 0
  fi
  slack_parte "$marca" "$texto"
}

# el tubo del Vigía (respaldo mientras no haya token en el aparato): el Worker
# publica o edita con su propia cuenta. La llave vive en keys/.aviso-clave y
# nunca se imprime ni entra al repo.
espejo_worker() {
  local marca="$1" texto="$2" clave json
  clave=$(cat "$DIR_CLAVES/.aviso-clave" 2>/dev/null) || clave=""
  [ -n "$clave" ] || return 0
  json=$(printf '%s' "$texto" | awk -v m="$marca" '{gsub(/\\/,"\\\\"); gsub(/"/,"\\\""); s = s (NR > 1 ? "\\n" : "") $0} END { print "{\"marca\":\"" m "\",\"texto\":\"" s "\"}" }')
  mide aviso curl -sS --max-time 5 -X POST -H "x-aviso-clave: $clave" \
    -H "Content-Type: application/json" -d "$json" "$AVISO_URL"
}

# el texto en una sola línea, listo para un campo JSON
json_texto() {
  printf '%s' "$1" | awk '{gsub(/\\/,"\\\\"); gsub(/"/,"\\\""); gsub(/\t/,"\\t"); gsub(/\r/,""); s = s (NR > 1 ? "\\n" : "") $0} END { printf "%s", s }'
}

# el token del bot del Executor: se lee del archivo local y no se imprime
slack_token() {
  if [ -z "$SLACK_TOKEN" ]; then
    [ -f "$SLACK_TOKEN_FILE" ] || return 1
    SLACK_TOKEN=$(tr -d ' \t\r\n' < "$SLACK_TOKEN_FILE" 2>/dev/null) || SLACK_TOKEN=""
    [ -n "$SLACK_TOKEN" ] || return 1
  fi
  return 0
}

# el id del mensaje vivo: en memoria y en el archivo de al lado del token
slack_ts_leer() {
  if [ -n "$SLACK_TS_MEM" ]; then SLACK_TS="$SLACK_TS_MEM"; return 0; fi
  [ -f "$SLACK_TS_FILE" ] || return 1
  SLACK_TS=$(tr -d ' \t\r\n' < "$SLACK_TS_FILE" 2>/dev/null) || SLACK_TS=""
  SLACK_TS_MEM="$SLACK_TS"
  [ -n "$SLACK_TS" ] || return 1
  return 0
}
slack_ts_guardar() {
  SLACK_TS="$1"; SLACK_TS_MEM="$1"
  printf '%s\n' "$1" > "$SLACK_TS_FILE" 2>/dev/null && chmod 600 "$SLACK_TS_FILE" 2>/dev/null
  return 0
}
slack_ts_borrar() {
  SLACK_TS=""; SLACK_TS_MEM=""
  rm -f "$SLACK_TS_FILE" 2>/dev/null
  return 0
}

# una llamada a la API de Slack; la respuesta queda en RESP_T
slack_api() {
  mide aviso curl -sS --max-time 5 -X POST \
    -H "Authorization: Bearer $SLACK_TOKEN" \
    -H "Content-Type: application/json; charset=utf-8" \
    -d "$2" "$SLACK_API/$1"
}
slack_ok() { printf '%s' "$1" | grep -q '"ok": *true'; }
slack_ts_de() { printf '%s' "$1" | sed -n 's/.*"ts": *"\([0-9.]*\)".*/\1/p' | head -1; }
slack_error() {
  local e
  e=$(printf '%s' "$1" | sed -n 's/.*"error": *"\([^"]*\)".*/\1/p' | head -1)
  printf '%s' "${e:-sin respuesta}"
}

# un fallo de Slack se anota sin inundar el registro: uno cada media hora,
# y siempre que el motivo cambie
slack_fallo() {
  local ahora
  ahora=$(date +%s)
  if [ "$1" = "${SLACK_FALLO_MSG:-}" ] && [ $((ahora - ${SLACK_FALLO_TS:-0})) -lt 1800 ]; then return 0; fi
  SLACK_FALLO_MSG="$1"; SLACK_FALLO_TS="$ahora"
  anotar "Slack" "$1"
}

# publica o edita el parte con el bot del Executor. Corte: mensaje propio y el
# vivo se suelta, así el refresco siguiente abre uno nuevo (estado, evento,
# estado). Refresco: edita el vivo; si no hay o ya no existe, publica uno.
slack_parte() {
  local marca="$1" texto="$2" cuerpo r ts
  cuerpo=$(printf '{"channel":"%s","text":"%s"}' "$SLACK_CANAL" "$(json_texto "$texto")")
  if [ "$marca" = "corte" ]; then
    slack_api chat.postMessage "$cuerpo"; r="$RESP_T"
    if slack_ok "$r"; then
      slack_ts_borrar
    else
      slack_fallo "No se pudo publicar el aviso de corte: $(slack_error "$r")"
    fi
    return 0
  fi
  if slack_ts_leer; then
    slack_api chat.update "$(printf '{"channel":"%s","ts":"%s","text":"%s"}' "$SLACK_CANAL" "$SLACK_TS" "$(json_texto "$texto")")"
    r="$RESP_T"
    if slack_ok "$r"; then return 0; fi
    case "$(slack_error "$r")" in
      message_not_found|channel_not_found) slack_ts_borrar ;;
      *) slack_fallo "No se pudo editar el parte: $(slack_error "$r")"; return 0 ;;
    esac
  fi
  slack_api chat.postMessage "$cuerpo"; r="$RESP_T"
  if slack_ok "$r"; then
    ts=$(slack_ts_de "$r")
    [ -n "$ts" ] && slack_ts_guardar "$ts"
  else
    slack_fallo "No se pudo publicar el parte: $(slack_error "$r")"
  fi
  return 0
}

# sin token todavía: se avisa una vez y el parte sigue saliendo por el Vigía
slack_sin_token() {
  local m
  [ -z "$SLACK_TOKEN_VISTO" ] || return 0
  SLACK_TOKEN_VISTO=1
  m="No encuentro el token del bot en $SLACK_TOKEN_FILE. El parte sigue saliendo por el Vigía; para publicar directo, guarda el token ahí (chmod 600)."
  printf '%s\n' "$m"
  anotar "Slack" "$m"
  if command -v termux-notification >/dev/null 2>&1; then
    termux-notification --id executor-slack --title "Executor" --content "$m" >/dev/null 2>&1
  fi
  return 0
}

# un aviso de operación manual (saldo, compra o venta): va a Slack como
# mensaje propio, con su hora, para que el canal guarde el mismo registro que
# la pantalla. Sin llave del aviso no estorba: la pantalla y el registro ya
# están (12-dic-2026, pedido del dueño).
# $1 = título (Saldo, Compra, Venta); $2 = el cuerpo, ya escrito
aviso_manual() {
  [ -n "${2:-}" ] || return 0
  espejo "corte" "$(date '+%-I:%M %P') · $1

$2"
}

# una operación manual que no se hizo: la casa o la red lo impidieron.
# $1 = título; $2 = el motivo, tal cual llegó
aviso_fallo() {
  aviso_manual "$1" "No se hizo: ${2:-sin respuesta}"
}

# El nombre de cada modo, en un solo sitio: el cierre del parte.
# Las claves son las que viajan por el código (v2.28).
nombre_modo() {
  case "$1" in
    reporte)   printf 'Reporte' ;;
    auto)      printf 'Auto' ;;
    auto_stop) printf 'Auto Stop' ;;
    *)         printf 'Auto' ;;
  esac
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
  local destino="$1" comprar_nuevo="${2:-si}"
  local mon_o mon_d nom_o nom_d par resp free step mnot p qty r fallas eq cq info monto usdt fd pd
  local coml ds vals2 vv rv uu fv2 fr2 fu2 est pverde projo otro alin lec ir api_msg
  HECHO_CAMBIO=0
  SIN_POSICION=0
  case "$destino" in
    verde) mon_d=SOXLB; mon_o=SOXSB; nom_d=verde; nom_o=rojo ;;
    roja)  mon_d=SOXSB; mon_o=SOXLB; nom_d=rojo; nom_o=verde ;;
    *) return 1 ;;
  esac
  # --- venta del color saliente ---
  par="${mon_o}USDT"
  resp=$(activos)
  est=$(estado_lectura "$resp")
  if [ "$est" != "ok" ]; then
    # (v2.31) si la casa rechaza por IP, el aviso sale aquí, antes de mandar
    # una sola orden y sin contar como falla: el cruce queda perdido.
    [ "$est" = "ip" ] && aviso_ip
    api_msg=$(mensaje_api "$resp")
    decir "${api_msg:-La lectura de saldos está caída: no opero hasta que vuelva.}"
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
          # título con dos puntos y el detalle sangrado debajo (15-dic-2026, pedido del dueño)
          decir "Vendiendo $nom_o:"
          decir "  vendido $(fmt "${eq:-$qty}") por $(fmt "${cq:-0}") USDT."
          coml=$(mostrar_comision "$r"); [ -n "$coml" ] && decir "  $coml"
          ds=$(dif_saldos "$resp" "Venta"); [ -n "$ds" ] && decir "$ds"
          HECHO_CAMBIO=1
          break
        fi
        # (v2.31) rechazo por IP: no es falla de la orden ni cuenta para las
        # tres seguidas; sale el aviso y el cruce se deja pasar.
        if [ -n "$r" ] && es_ip_no_autorizada "$r"; then
          aviso_ip
          decir "La IP no está autorizada: no se vende."
          return 2
        fi
        # saldo insuficiente o bajo el mínimo: no es falla, se salta la venta
        api_msg=$(mensaje_api "$r")
        [ -z "$api_msg" ] || decir "$api_msg"
        if [ -n "$r" ] && error_salvable "$r"; then
          [ -n "$api_msg" ] || decir "Vendiendo todo el $nom_o: bajo el mínimo, no se vende."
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
      # (v2.31) con la lectura rechazada por IP no se puede concluir nada del
      # saldo: sin este corte, free=0 haría creer que la orden sí pasó.
      if [ "$(estado_lectura "$resp")" = "ip" ]; then
        aviso_ip
        decir "La IP no está autorizada: no puedo confirmar el saldo de la venta."
        return 2
      fi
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
  # El modo Auto Stop pide vender sin comprar (v2.28). Auto y Auto Corte llegan
  # aquí con comprar_nuevo=si y no cambian en nada.
  if [ "$comprar_nuevo" = "no" ]; then
    decir ""
    decir "Sin compra: el ciclo queda en dólares."
  else
  par="${mon_d}USDT"
  info=$(reglas_de "$par")
  mnot=$(printf '%s' "$info" | sed -n 's/.*"minNotional":"\([^"]*\)".*/\1/p')
  # con qué comprar: se valida la lectura como en la venta; si el USDT no
  # alcanza (o la venta aún no se refleja en el saldo), se espera 5 s y se
  # relee, hasta 3 lecturas, antes de declarar que no hay con qué
  usdt=""; lec=""; ir=0
  while [ "$ir" -lt 3 ]; do
    ir=$((ir + 1))
    resp=$(activos)
    lec=$(estado_lectura "$resp")
    if [ "$lec" = "ok" ]; then
      usdt=$(libre_de "$resp" USDT); usdt=${usdt:-0}
      awk -v u="$usdt" -v m="${mnot:-5}" 'BEGIN { exit !(m != "" && u >= m) }' && break
    fi
    [ "$ir" -lt 3 ] && decir "Actualizando saldo"
    [ "$ir" -lt 3 ] && sleep 5
  done
  if [ "$lec" != "ok" ]; then
    [ "$lec" = "ip" ] && aviso_ip
    api_msg=$(mensaje_api "$resp")
    decir "${api_msg:-Comprando todo el $nom_d: la lectura de saldos está caída, no compro hasta que vuelva.}"
  elif ! awk -v u="${usdt:-0}" -v m="${mnot:-5}" 'BEGIN { exit !(m != "" && u >= m) }'; then
    decir "Comprando todo el $nom_d: no hay con qué comprar."
  else
    monto=$(awk -v u="$usdt" 'BEGIN { printf "%.2f", int(u * 100) / 100 }')
    fallas=0
    while :; do
      r=$(orden "order" "symbol=${par}&side=BUY&type=MARKET&quoteOrderQty=${monto}")
      if [ -n "$r" ] && ! printf '%s' "$r" | grep -q '"code"'; then
        eq=$(printf '%s' "$r" | sed -n 's/.*"executedQty":"\([^"]*\)".*/\1/p')
        cq=$(printf '%s' "$r" | sed -n 's/.*"cummulativeQuoteQty":"\([^"]*\)".*/\1/p')
        decir ""
        decir "Comprando $nom_d:"
        decir "  comprado $(fmt "${eq:-0}") por $(fmt "${cq:-$monto}") USDT."
        coml=$(mostrar_comision "$r"); [ -n "$coml" ] && decir "  $coml"
        ds=$(dif_saldos "$resp" "Compra"); [ -n "$ds" ] && decir "$ds"
        HECHO_CAMBIO=1
        break
      fi
      # (v2.31) rechazo por IP: aviso y nada más, sin contar como falla
      if [ -n "$r" ] && es_ip_no_autorizada "$r"; then
        aviso_ip
        decir "La IP no está autorizada: no se compra."
        return 2
      fi
      # saldo insuficiente o bajo el mínimo: no es falla, se salta la compra
      api_msg=$(mensaje_api "$r")
      [ -z "$api_msg" ] || decir "$api_msg"
      if [ -n "$r" ] && error_salvable "$r"; then
        [ -n "$api_msg" ] || decir "Comprando todo el $nom_d: no hay con qué comprar."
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
      # (v2.31) igual que en la venta: sin lectura válida no se decide la compra
      if [ "$(estado_lectura "$resp")" = "ip" ]; then
        aviso_ip
        decir "La IP no está autorizada: no puedo confirmar el saldo de la compra."
        return 2
      fi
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
  fi
  # --- estado final del cruce ---
  resp=$(activos)
  vals2=$(valores "$resp") || vals2=""
  if [ -n "$vals2" ]; then
    vv=$(printf '%s' "$vals2" | awk '{print $1}')
    rv=$(printf '%s' "$vals2" | awk '{print $2}')
    uu=$(printf '%s' "$vals2" | awk '{print $3}')
    fv2=$(libre_de "$resp" SOXLB); fr2=$(libre_de "$resp" SOXSB); fu2=$(libre_de "$resp" USDT)
    # porcentajes de verde y roja sobre el TOTAL (verde + roja + USDT), en
    # entero, sin mostrar el USDT; sin monedas (todo en USDT) sale 0 % y 0 %
    est=$(awk -v v="$vv" -v r="$rv" -v u="$uu" 'BEGIN {
      t = v + r + u
      if (t <= 0) { print "0 0"; exit }
      printf "%.0f %.0f\n", v / t * 100, r / t * 100
    }')
    pverde=$(printf '%s' "$est" | awk '{print $1}')
    projo=$(printf '%s' "$est" | awk '{print $2}')
    # el estado se decide en tres casos, no en dos (14-dic-2026, pedido del dueno:
    # no se puede decir "0 % y alineado" a la vez): alineado solo si la ficha de la
    # zona llega al minimo operable (5 USDT) y la contraria no; sin posicion si
    # ninguna llega; y desalineado si la contraria si llega.
    if [ "$destino" = "verde" ]; then otro="$rv"; propio="$vv"; else otro="$vv"; propio="$rv"; fi
    alin=""
    if awk -v x="$otro" 'BEGIN { exit !(x < 5) }' && awk -v x="$propio" 'BEGIN { exit !(x >= 5) }'; then
      alin="Alineado con el ciclo $(palabra_ciclo "$destino")."
    elif awk -v x="$otro" 'BEGIN { exit !(x < 5) }'; then
      alin="Sin posición: solo polvo."
      SIN_POSICION=1
    fi
    # título y cada línea aparte, sangradas como los saldos (15-dic-2026, pedido del dueño)
    decir ""
    decir "Estado actual:"
    decir "  Verde: $pverde %"
    decir "  Rojo: $projo %"
    if [ -n "$alin" ]; then decir "  $alin"; fi
    decir ""
    # tres numeros separados por barra y sin unidades, igual que el Saldo
    # (14-dic-2026, pedido del dueno)
    decir "Holding: $(dos "${fv2:-0}") / $(dos "${fr2:-0}") / $(dos "${fu2:-0}")"
  fi
  return 0
}

# el bucle de los tres modos: cada minuto muestra el reporte completo (horas en el
# color, R/E, prox. cambio) más los saldos;
# y lee la zona y los saldos reales para decidir.
# Solo opera en un cruce nuevo de la señal: vende lo que haya del color
# saliente (si la cantidad redondeada pasa el mínimo) y, si el modo compra,
# compra el nuevo con todo. Reporte no opera y Auto Stop no compra. Si hay
# saldos mixtos al encenderse, avisa y alinea en el primer cruce. Tope de 6 cambios en 15 h: al llegar, para y avisa. Orden fallida:
# reintenta y a la tercera falla seguida para y avisa. Esc o Ctrl+C paran.
# $1 = el modo: reporte (no opera), auto (aguanta hasta el cruce) o auto_stop
# (vende al cruce y se queda fuera). Por defecto, auto.
automatico() {
  local modo="${1:-auto}"
  local comprar="si" fuera="" nota_compra=""
  leer_claves || return
  local fecha_lectura="" mm_v="" dd_v="" prmax="" alto="" zona="" zona_p="" zona_prev="" razon="" eje="" borde="" dcc="" dcc_prev="" piso="" piso_prev="" ndv=0 ndr=0 ccs ccv ccr sz vals vv rv uu conv ncambios disparo espera paso i tecla tecla2 primera=1 noti rc=0 hora_lectura="" objetivo=0 resto=0 vela_s="" minuto_s=0 intentos=0 vela_vieja="" saldo_fallo="" ciclo_n="" MOTIVO_SALDO=""
  local meses_v=() flip_pend="" lm="" hh="" lleva_base=0 lleva_tope=0 lleva_ts=0 lleva_zona="" razon_cruce="" rc_lm="" cz="" cr="" linea_zona="" lleva_min="" pdur="" pv2="" pr2="" propio=""
  local precio_cruce="" precio_actual="" pclm="" mxp_lm="" mxp_paso="" cand="" pmax_ts="" pmax_g="" pmax_v="" mxp_lm_ts="" mxp_inicio="" max_cruce_observado="" cp="" pneto="" minuto_cruce="" tcross="" tclm="" ct="" forzar_deep="" pcierre="" pmax="" pnum="" prtxt="" pn=""
  local bloque="" ESPEJO_TS=0 marca="" ahora=0 pmax_tmp="" suelo="" suelo_num="" subsuelo=""
  local ESTADO_LECTURA="" RESP_ACT=""
  # en teléfono sin el seguro de pantalla apagada, la voz y la vibración
  # pueden no sonar: se avisa una vez, con calma
  if { command -v termux-tts-speak >/dev/null 2>&1 || command -v termux-vibrate >/dev/null 2>&1; } \
     && ! command -v termux-wake-lock >/dev/null 2>&1; then
    echo "Ojo: sin el seguro de pantalla apagada la voz puede no sonar. Revisa TERMUX.md."
  fi
  local VELA_AVISO_TS=0
  : > "$DIR_CLAVES/.monitoreando"
  printf '\033[?25l'
  trap 'printf "\033[?25h"' EXIT
  trap 'alto=1' INT
  while [ -z "$alto" ]; do
    clear
    bloque=""
    # cada vuelta empieza sin PR heredada (14-dic-2026): si esta vuelta no
    # alcanza a calcularla, ni el aviso ni el archivo repiten el número del
    # tramo anterior, que es como la notificación llegó a mostrar el +11 del
    # tramo de SOXL que cerró a las 9:46 pm
    pneto=""; prtxt=""; prmax=""
    echo
    printf '  \033[1;36mExecutor\033[0m  \033[2m%s\033[0m\n' "$VERSION"
    echo
    # la tabla de cruces se refresca una vez al día (una consulta, y solo si toca)
    tabla_cruces
    # dos segundos para que la vela del minuto recién cerrado ya esté
    # publicada, y salen juntas las velas y los precios. El saldo no se pide
    # aquí: solo si hay cruce, más abajo, antes de vender.
    sleep 2
    # el color del arranque no es un verde por omisión (27-dic-2026): se retoma
    # del registro de cruces o del que quedó guardado, y a partir de ahí manda el
    # color previo mientras el cruce quede fuera de las velas de la vuelta
    [ -z "$zona_prev" ] && zona_prev=$(color_guardado)
    tmpd=$(mktemp -d)
    ( zona_actual "$zona_prev" > "$tmpd/zona" 2>/dev/null ) & pz=$!
    ( buscar_precios; printf '%s\n%s\n' "$pv" "$pr" > "$tmpd/pp" ) & pp=$!
    wait "$pz" "$pp"
    sz=$(cat "$tmpd/zona" 2>/dev/null)
    pv=$(sed -n '1p' "$tmpd/pp" 2>/dev/null)
    pr=$(sed -n '2p' "$tmpd/pp" 2>/dev/null)
    rm -rf "$tmpd"
    # hora real de la lectura: es la que lleva el bloque
    hora_lectura=$(date '+%-I:%M:%S %P')
    ESTADO_LECTURA=""; RESP_ACT=""; vals=""; vv=""; rv=""; uu=""
    # si la fuente no respondió (pasa con datos móviles), un segundo intento
    # antes de declarar la zona no disponible
    if [ -z "$sz" ]; then sleep 3; sz=$(zona_actual "$zona_prev" completa) || sz=""; fi
    # la vuelta no decide con una vela vieja: la última vela que llega tiene
    # que ser la del minuto que acaba de empezar, o sea la anterior ya cerró.
    # Si la fuente todavía entrega la anterior, se espera y se vuelve a pedir,
    # con tope de 5 intentos y aviso al canal si se agotan. La hora de la vela
    # viene en segundos (así la da la fuente).
    vela_vieja=""
    # sin lectura no hay minuto que mostrar: se borra el de la vuelta anterior
    # para que la hora del aviso no sea la de una vela que ya pasó (14-dic-2026)
    [ -n "$sz" ] || vela_s=""
    if [ -n "$sz" ]; then
      intentos=0
      while :; do
        vela_s=$(printf '%s' "$sz" | awk '{print $9}')
        minuto_s=$(( $(date +%s) / 60 * 60 ))
        # la última cerrada tiene que ser la que cerró al empezar este minuto
        [ -n "$vela_s" ] && [ "$vela_s" -ge "$((minuto_s - 60))" ] && break
        intentos=$((intentos + 1))
        if [ "$intentos" -ge 5 ]; then vela_vieja=1; break; fi
        sleep 1.5
        sz=$(zona_actual "$zona_prev" completa) || sz=""
        if [ -z "$sz" ]; then vela_vieja=1; break; fi
      done
    fi
    # la hora del bloque es la de la vela cerrada que decidió, no la del reloj,
    # y siempre en hora de Caracas aunque el teléfono esté en otra zona; cuando
    # la vela no es la del minuto en curso la hora lleva "atrasada", para que
    # un número viejo se vea viejo (14-dic-2026, la misma marca del Vigía)
    if [ -n "$vela_s" ]; then
      hora_lectura=$(TZ=America/Caracas date -d "@$vela_s" '+%-I:%M %P')
      # la fecha de la vela, delante de la hora (17-dic-2026, pedido del dueño): tres letras del mes y el día
      meses_v=(Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic)
      mm_v=$(date -u -d "@$(( vela_s - 14400 ))" '+%-m' 2>/dev/null)
      dd_v=$(date -u -d "@$(( vela_s - 14400 ))" '+%-d' 2>/dev/null)
      fecha_lectura="${meses_v[$(( ${mm_v:-1} - 1 ))]} $dd_v"
      [ -n "$vela_vieja" ] && hora_lectura="$hora_lectura atrasada"
    else
      hora_lectura="sin hora"; fecha_lectura=""
    fi
    zona=$(printf '%s' "$sz" | awk '{print $1}')
    ncambios=$(contar_cambios 54000)
    if [ -z "$zona" ]; then
      if [ -n "$vela_vieja" ]; then
        echo "Vela del minuto anterior: la vuelta no decide."
      else
        echo "Zona: no disponible (la fuente no respondió)."
      fi
    else
      razon=$(printf '%s' "$sz" | awk '{print $3}')
      eje=$(printf '%s' "$sz" | awk '{print $4}')
      borde=$(printf '%s' "$sz" | awk '{print $5}')
      dcc=$(printf '%s' "$sz" | awk '{print $6}')
      piso=$(printf '%s' "$sz" | awk '{print $14}')
      efi=$(printf '%s' "$sz" | awk '{print $7}')
      mon=$(printf '%s' "$sz" | awk '{print $8}')
      # la razón en la vela del cruce, si el historial bajado alcanza a verlo
      razon_cruce=$(printf '%s' "$sz" | awk '{print $10}')
      # el precio de la ficha que se tiene en la vela del cruce, el de la última
      # vela cerrada y el minuto del cruce, de la misma serie (11-dic-2026)
      precio_cruce=$(printf '%s' "$sz" | awk '{print $11}')
      precio_actual=$(printf '%s' "$sz" | awk '{print $12}')
      minuto_cruce=$(printf '%s' "$sz" | awk '{print $13}')
      # horas que lleva en el color actual: en un cruce nuevo el
      # color acaba de empezar (0, sin pedir datos, para no frenar el
      # disparo); si no, se cuenta hacia atrás en las velas de 1 minuto,
      # a lo sumo una vez cada 30 min
      # El cruce nuevo tiene prioridad sobre la salida por suelo.
      # En el cruce se vende lo que haya del color saliente (si pasa el
      # mínimo) y se compra el nuevo con todo.
      disparo=""
      [ -z "$primera" ] && [ "$zona" != "$zona_prev" ] && disparo=1
      # con vela vieja no se decide: ni cruce ni orden en esta vuelta
      [ -n "$vela_vieja" ] && disparo=""
      # Auto Stop (v2.28): en el cruce vende y no compra, y se queda fuera.
      # Reporte no opera: solo lo dice.
      comprar="si"; nota_compra=""
      if [ -n "$disparo" ] && [ "$modo" = "auto_stop" ]; then
        comprar="no"
        nota_compra=" · sin compra"
        [ -n "$fuera" ] && nota_compra=" · fuera"
      elif [ -n "$disparo" ] && [ "$modo" = "reporte" ]; then
        comprar="no"
        nota_compra=" · reporte"
      fi
      flip_pend=""
      [ -n "$disparo" ] && flip_pend=1
      if [ -n "$flip_pend" ]; then
        # en la vuelta siguiente se lee el historial largo una vez, para tener el
        # minuto y el precio del cruce sin esperar el turno de los 30 minutos
        forzar_deep=1
        mxp_lm=""; mxp_lm_ts=""; max_cruce_observado=""
        rm -f "$DIR_CLAVES/.prmax" 2>/dev/null
        lleva_base=0; lleva_tope=0; lleva_ts=$(date +%s); lleva_zona=$zona
      elif [ "$zona" = "verde" ] || [ "$zona" = "roja" ]; then
        if [ "$zona" != "$lleva_zona" ] || [ "$forzar_deep" = "1" ] || [ $(( $(date +%s) - lleva_ts )) -ge 1800 ]; then
          lm=$(minutos_en_color "$zona")
          if [ -n "$lm" ]; then
            read -r lleva_base lleva_tope rc_lm pclm tclm mxp_lm <<< "$lm"
            # si el cruce quedó más atrás que el historial de la vuelta, este
            # valor (que viene de más lejos) manda, y con él su minuto
            awk -v x="$rc_lm" 'BEGIN { exit !(x > 0) }' && razon_cruce="$rc_lm"
            # y el precio de la ficha en esa misma vela: sin él la PR se quedaba
            # en un guion cuando el cruce caía fuera del historial de la vuelta
            # (12-dic-2026, visto por el dueño en el modo Auto)
            awk -v x="$pclm" 'BEGIN { exit !(x > 0) }' && precio_cruce="$pclm"
            # el historial largo trae los minutos en milisegundos
            mxp_lm_ts=""
            if [ -n "$tclm" ] && [ "$tclm" != "0" ]; then
              tcross=$(( tclm / 1000 ))
              mxp_lm_ts="$tcross"
              [ -n "$max_cruce_observado" ] || max_cruce_observado="$tcross"
            fi
            lleva_ts=$(date +%s); lleva_zona=$zona
          fi
          forzar_deep=""
        fi
      else
        lleva_zona=""
      fi
      # El bloque empieza con el emoji solo en su línea.
      # La marca de fuera del modo Auto Stop (v2.28) vive en un archivo propio.
      # Los demás estados no se tocan.
      fuera=""
      [ "$modo" = "auto_stop" ] && [ -f "$DIR_CLAVES/.fuera" ] && fuera=1
      case "$zona" in
        verde) suma "$(printf '\360\237\237\242')" ;;
        roja)  suma "$(printf '\360\237\224\264')" ;;
      esac
      suma ""
      suma "${fecha_lectura:+$fecha_lectura · }$hora_lectura"
      # el número de ciclo, el mismo que el Vigía y la página (15-dic-2026, pedido del dueño)
      ciclo_n=$(ciclo_actual)
      # la línea en blanco separa la hora y el ciclo del bloque del PR (17-dic-2026, pedido del dueño)
      [ -n "$ciclo_n" ] && [ -z "$disparo" ] && suma "Ciclo: $ciclo_n"
      # precio real (11-dic-2026, pedido del dueño): va solo en su renglón, justo
      # debajo de la hora y encima del tiempo en la zona, porque siempre cabe.
      # Es el cambio del precio de la ficha que se tiene desde el cierre de la
      # vela del cruce, menos los 0,4 de fricción de la entrada, sin voltear el
      # signo; arranca en -0,4 en el cruce. Sin precio de cruce, un guion.
      pneto=""; prtxt=""; prmax=""
      if [ "$zona" = "verde" ] || [ "$zona" = "roja" ]; then
        # la razón y el precio del cruce se guardan en keys/.cruce para que la
        # distancia recorrida y el precio real sobrevivan a un reinicio; se
        # rearman de las velas cuando el historial de la vuelta lo alcanza.
        # El archivo guarda zona, razón, precio y minuto del cruce.
        cz=""; cr=""; cp=""; ct=""
        [ -f "$DIR_CLAVES/.cruce" ] && read -r cz cr cp ct < "$DIR_CLAVES/.cruce" 2>/dev/null
        # si el aparato estuvo apagado y el color fue y volvió, lo guardado es de
        # un cruce viejo y la PR saldría falsa. Cuando el historial largo alcanza
        # el cruce de ahora y lo trae completo, mandan sus tres datos, que son de
        # una sola serie (12-dic-2026, el teléfono que no se usaba).
        if [ "$lleva_tope" != "1" ] && [ -n "$tcross" ] && [ "$tcross" != "0" ] \
           && [ -n "$razon_cruce" ] && awk -v x="$razon_cruce" 'BEGIN { exit !(x > 0) }' \
           && [ -n "$precio_cruce" ] && awk -v x="$precio_cruce" 'BEGIN { exit !(x > 0) }'; then
          cz=$zona; cr=$razon_cruce; cp=$precio_cruce; ct=$tcross
          printf '%s %s %s %s\n' "$cz" "$cr" "$cp" "$ct" > "$DIR_CLAVES/.cruce" 2>/dev/null
        fi
        if [ -n "$minuto_cruce" ] && [ "$minuto_cruce" != "0" ]; then
          ct="$minuto_cruce"
          [ -n "$max_cruce_observado" ] || max_cruce_observado="$ct"
        fi
        if [ -n "$flip_pend" ] && [ -z "$max_cruce_observado" ]; then max_cruce_observado="$vela_s"; fi
        [ -z "$ct" ] && [ -n "$tcross" ] && ct="$tcross"
        if [ "$cz" != "$zona" ] || [ -z "$cr" ]; then
          if [ -n "$razon_cruce" ] && awk -v x="$razon_cruce" 'BEGIN { exit !(x > 0) }'; then
            cz=$zona; cr=$razon_cruce; cp=""
            awk -v x="$precio_cruce" 'BEGIN { exit !(x > 0) }' && cp="$precio_cruce"
            printf '%s %s %s %s\n' "$cz" "$cr" "$cp" "$ct" > "$DIR_CLAVES/.cruce" 2>/dev/null
          else
            # el cruce a esta zona no se alcanza a ver: no se inventa nada y se
            # borra el valor de la zona anterior para que no se lea por error
            rm -f "$DIR_CLAVES/.cruce" 2>/dev/null
            cz=""; cr=""; cp=""; ct=""
          fi
        elif [ -z "$cp" ] && [ -n "$precio_cruce" ] && awk -v x="$precio_cruce" 'BEGIN { exit !(x > 0) }'; then
          # el precio del cruce faltaba (archivo de una versión anterior): se
          # completa sin tocar la razón que ya estaba guardada
          cp=$precio_cruce
          printf '%s %s %s %s\n' "$cz" "$cr" "$cp" "$ct" > "$DIR_CLAVES/.cruce" 2>/dev/null
        fi
        # si el precio sigue faltando y se sabe el minuto del cruce, se lee de la
        # misma serie del Vigía y de la gráfica; una sola consulta por zona y
        # queda guardado en el archivo
        if [ "$cz" = "$zona" ] && [ -z "$cp" ] && [ -n "$ct" ]; then
          cp=$(precio_en_minuto "$ct" "$zona")
          [ -n "$cp" ] && printf '%s %s %s %s\n' "$cz" "$cr" "$cp" "$ct" > "$DIR_CLAVES/.cruce" 2>/dev/null
        fi
        if [ "$cz" = "$zona" ] && [ -n "$cp" ] && [ -n "$precio_actual" ] \
           && awk -v x="$cp" 'BEGIN { exit !(x > 0) }'; then
          pneto=$(pct1 "$(awk -v p="$precio_actual" -v b="$cp" 'BEGIN { if (b == 0) exit; print (p / b - 1) * 100 - 0.4 }')")
          # El máximo que se conserva en disco pertenece a un minuto de cruce, no al color.
          # Si no se pudo identificar el cruce, no se importa un pico de otro ciclo.
          pmax_ts=""; pmax_g=""; mxp_paso=""
          mxp_inicio=$(printf '%s' "$sz" | awk '{print $16}')
          if [ -n "$max_cruce_observado" ]; then
            if [ -f "$DIR_CLAVES/.prmax" ]; then
              read -r pmax_ts pmax_g < "$DIR_CLAVES/.prmax" 2>/dev/null
              [ "$pmax_ts" = "$max_cruce_observado" ] || pmax_g=""
            fi
            if [ -n "$mxp_inicio" ] && [ "$mxp_inicio" -ge "$max_cruce_observado" ]; then
              mxp_paso=$(printf '%s' "$sz" | awk '{print $15}')
            fi
          fi
          pmax_v=$precio_actual
          for cand in "$mxp_paso" "$pmax_g"; do
            case "$cand" in ''|*[!0-9.]*) continue;; esac
            awk -v a="$cand" -v b="$pmax_v" 'BEGIN { exit !(a + 0 > b + 0) }' && pmax_v=$cand
          done
          if [ -n "$max_cruce_observado" ]; then
            if [ "$mxp_lm_ts" = "$max_cruce_observado" ] && [ -n "$mxp_lm" ]; then
              awk -v a="$mxp_lm" -v b="$pmax_v" 'BEGIN { exit !(a + 0 > b + 0) }' && pmax_v=$mxp_lm
            fi
            pmax_tmp=$(mktemp "$DIR_CLAVES/.prmax.XXXXXX") || pmax_tmp=""
            if [ -n "$pmax_tmp" ]; then
              printf '%s %s\n' "$max_cruce_observado" "$pmax_v" > "$pmax_tmp" && mv -f "$pmax_tmp" "$DIR_CLAVES/.prmax"
              rm -f "$pmax_tmp"
            fi
          fi
          prmax=$(pct1 "$(awk -v p="$pmax_v" -v b="$cp" 'BEGIN { if (b == 0) exit; print (p / b - 1) * 100 - 0.4 }')")
        fi
        # dos probabilidades pegadas a la PR (11-dic-2026, pedido del dueño):
        # de los últimos 30 cruces, cuántos cerraron en este nivel o más y
        # cuántos llegaron a este nivel en su mejor momento. Se recalculan en
        # cada vuelta con la PR del momento.
        pcierre=""; pmax=""; pn=""; ppos=""
        if [ -n "$pneto" ]; then
          # la PR con punto y sin el "+", que es como la compara awk
          pnum="${pneto/,/.}"; pnum="${pnum#+}"
          read -r pcierre pmax pn ppos <<< "$(puestos "$pnum")"
        fi
        # el renglón, el archivo del aviso y la notificación llevan lo mismo
        if [ -n "$pneto" ]; then
          prtxt="$pneto"
          # los dos puestos sin el "de 30" (11-dic-2026, pedido del dueño: el
          # total se memoriza y estorba en la pantalla del teléfono)
          [ -n "$pcierre" ] && [ -n "$pmax" ] && prtxt="$pneto · ${pcierre}º / ${pmax}º"
        fi
        [ -n "$fuera" ] && prtxt="fuera"
        # G (17-dic-2026, pedido del dueño): cuántos de los últimos 30 ciclos cerraron
        # en ganancia, con el total de la ventana. La misma cuenta y la misma línea que el Vigía.
        if [ -n "$ppos" ] && [ -n "$pn" ] 2>/dev/null; then suma "G: $ppos/$pn"; fi
        suma ""
        if [ -n "$fuera" ]; then suma "PR/max: fuera"
        elif [ -n "$pneto" ]; then suma "PR/max: ${pneto#+} / ${prmax#+}"; else suma "PR/max: —"; fi
      fi

      linea_zona=""
      if [ -n "$lleva_zona" ] && [ "$lleva_zona" = "$zona" ]; then
        lleva_min=$((lleva_base + ($(date +%s) - lleva_ts) / 60))
        hh=$(awk -v m="$lleva_min" 'BEGIN { s = sprintf("%.1f", m / 60); sub(/\.0$/, "", s); gsub(/\./, ",", s); print s }')
        # el rótulo es "Tiempo" (11-dic-2026, pedido del dueño), sin decir el
        # color: el color ya lo dice el emoji de arriba
        linea_zona="T: $hh h"
        [ "$lleva_tope" = "1" ] && linea_zona="T: más de $hh h"
      fi
      # los dos precios en una sola línea con el rótulo "L/S" (11-dic-2026,
      # pedido del dueño: largo y corto), solo los precios: el corte aproximado al
      # próximo cruce se fue esa misma tarde
      pv2=""; pr2=""
      [ -n "$pv" ] && pv2=$(fmt2 "$pv")
      [ -n "$pr" ] && pr2=$(fmt2 "$pr")
      # El porcentaje de la razón sobre el eje y el renglón de la razón salieron del parte el
      # 17-dic-2026 (pedido del dueño): la línea de L/S lleva solo los dos precios. La cuenta del
      # porcentaje se va con ellos para no dejar código que ya no alimenta nada.
      # Movimiento y Monto (13-dic-2026, pedido del dueño: el rótulo ya no dice
      # que son de una hora), con el mismo orden del Vigía: primero el ancho del
      # rango de la última hora relativo al eje y después lo negociado en esa hora.
      mon_h=$(awk -v m="$mon" 'BEGIN { if (m >= 1000000) s = sprintf("$%.1f M", m / 1000000); else s = sprintf("$%.0f mil", m / 1000); sub(/\./, ",", s); print s }')
      efi_h=$(fmt1 "$efi")
      # Prox. cambio, siempre (15-dic-2026, pedido del dueño): el renglón sale en
      # todas las vueltas, como en el Vigía.
      # Niveles en puntos de PR. El movimiento de banda se mide desde el precio
      # actual; (100 + PR + 0,4) lo convierte a la base de entrada sin cobrar otra fricción.
      # La S es el 4 % del precio máximo llevado a puntos de PR (18-dic-2026:
      # 4 puntos fijos se desviaban a medida que crecía la PR). Desde v2.28 se
      # calcula y se muestra en los tres modos, y no dispara ninguna venta.
      suelo_num=""; suelo=""; subsuelo=""
      if [ -n "$prmax" ]; then
        suelo_num=$(awk -v p="${prmax/,/.}" 'BEGIN { printf "%.1f", p - 0.04 * (100 + p) }')
      fi
      if [ -n "$pneto" ] && [ -n "$piso" ]; then
        subsuelo=$(awk -v p="${pneto/,/.}" -v d="$piso" 'BEGIN { printf "%.1f", p + (100 + p + 0.4) * d / 100 }')
      fi
      if [ -n "$suelo_num" ]; then
        suelo=$(fmt1 "$suelo_num" | sed 's/-/\xe2\x88\x92/')
      else
        # sin PR máximo del ciclo no hay nivel: el parte lo dice, no deja el hueco
        suelo="sin máximo"
      fi
      [ -z "$subsuelo" ] || subsuelo=$(fmt1 "$subsuelo" | sed 's/-/\xe2\x88\x92/')
      suma "C/S: ${subsuelo:-—} / $suelo"
      suma "M/Q: $efi_h % / $mon_h"
      # V (27-dic-2026): el movimiento de la hora contra su clase y contra el conjunto; sin tabla no hay renglón
      v_norma=$(norma_volatilidad "$vela_s" "$efi")
      if [ -n "$v_norma" ]; then
        read -r v_clase v_conj <<< "$v_norma"
        v_uno="—"; v_dos="—"
        [ -z "$v_conj" ] || v_uno="$(fmt1 "$v_conj")×"
        [ -z "$v_clase" ] || v_dos="$(fmt1 "$v_clase")×"
        suma "V: $v_uno · $v_dos"
      fi
      if [ -n "$pcierre" ] && [ -n "$pmax" ]; then suma "Rank: ${pcierre}º / ${pmax}º"; fi
      [ -z "$linea_zona" ] || suma "$linea_zona"
      suma ""
      suma "L/S: ${pv2:-—} / ${pr2:-—}"
      [ -z "$primera" ] && avisos_piso "$piso_prev" "$piso"
      [ -z "$primera" ] && [ -n "$pneto" ] && [ -n "$max_cruce_observado" ] && avisos_nivel_pr "$pneto" "$max_cruce_observado"
      # el saldo se lee en cada vuelta, siempre, para que el bloque diga
      # cómo está la cuenta aunque no haya nada que decidir. Una sola
      # lectura por vuelta: el cruce usa la misma, no pide otra.
      leer_saldos
      if [ "$ESTADO_LECTURA" = "ok" ]; then
        # En un cruce se conserva la muestra justo antes de decidir si se opera.
        if [ -n "$disparo" ]; then vals=$(valores "$RESP_ACT")
        else vals=$(valores "$RESP_ACT" "$pv" "$pr"); fi
      fi
      if [ -n "$vals" ]; then
        suma ""
        vv=$(printf '%s' "$vals" | awk '{print $1}')
        rv=$(printf '%s' "$vals" | awk '{print $2}')
        uu=$(printf '%s' "$vals" | awk '{print $3}')
        suma "Saldo: $(fmt2 "$vv") / $(fmt2 "$rv") / $(fmt2 "$uu")"
        if [ -n "$primera" ] && awk -v v="$vv" -v r="$rv" 'BEGIN { exit !(v >= 5 && r >= 5) }'; then
          avisar "Saldos mixtos: alinearé en el próximo cruce."
        fi
        # la lectura salió bien: se olvida el fallo, sin dejar rastro
        saldo_fallo=""
        # (v2.31) si venía un aviso de IP, se borra la marca y queda dicha la vuelta
        aviso_ip_ok
      else
        # se recuerda el motivo, para mostrarlo en cada vuelta
        saldo_fallo=${MOTIVO_SALDO:-sin lista}
        # (v2.31) IP no autorizada: el aviso sale aquí, una vez por caída
        [ "$ESTADO_LECTURA" = "ip" ] && aviso_ip
      fi
      # la última lectura de saldo fallida se muestra en cada refresco hasta
      # que una salga bien; entonces desaparece sin decir nada
      if [ -n "$saldo_fallo" ]; then
        suma ""
        suma "Saldo: no disponible"
        # (v2.31) la frase corta en su línea, empezando por IP: es el aviso que
        # él reconoce de un golpe. Debajo va el mensaje de la casa tal cual.
        [ "$ESTADO_LECTURA" = "ip" ] && suma "IP verificar"
        suma "$saldo_fallo"
      fi
      # El titulo va despues del saldo de antes del cruce (14-dic-2026, pedido del dueno):
      # el reporte cierra igual que uno normal y la divisoria separa lo que viene.
      if [ -n "$vela_vieja" ] || [ -n "$disparo" ]; then
        suma ""
        if [ -n "$vela_vieja" ]; then
          # título seco y renglón en blanco: el "Conclusión" era resto de una versión
          # vieja (14-dic-2026, pedido del dueño)
          suma "Sin vela nueva, no se decide."
          suma ""
          if [ $(( $(date +%s) - VELA_AVISO_TS )) -ge 1800 ]; then
            avisar "La fuente no entregó la vela del minuto nuevo en 5 intentos. La vuelta no decide."
            VELA_AVISO_TS=$(date +%s)
          fi
        elif [ -n "$disparo" ]; then
          # el bloque ya cierra con "Cruce a X": aquí va el título, sin la frase de la
          # zona cambiada (14-dic-2026, pedido del dueño)
          suma "---"
          suma ""
          # el ciclo que empieza, con su número (18-dic-2026, pedido del dueño)
          suma "Inicio ciclo ${ciclo_n:+$ciclo_n }$(palabra_ciclo "$zona")${nota_compra}"
        fi
      fi
      # La S se muestra y no vende (v2.28): ninguna vuelta vende por nivel. La
      # única venta es la del cruce, y solo en los modos que operan.
      if [ -n "$disparo" ]; then
        suma ""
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
        if [ "$modo" = "reporte" ]; then
          # Reporte (v2.28): se ve el cruce y no se manda una sola orden. No se
          # toca ningún estado de posición: ni .fuera ni .monitor-cambios; el
          # número de ciclo y los topes siguen su curso.
          echo
          decir "Cruce a $(palabra_ciclo "$zona"): reporte, no se opera."
          [ -n "$CRUCE_LOG" ] && anotar "Cruce a $(palabra_ciclo "$zona") (reporte)" "$CRUCE_LOG"
        elif [ -n "$conv" ] && [ "$ncambios" -ge 6 ]; then
          avisar "Tope de 6 cambios en 15 h. Modo parado."
          alto=1
        elif [ "$ESTADO_LECTURA" != "ok" ]; then
          # cruce con la lectura caída: se DESCARTA (decidido por Osman).
          # Queda en pantalla y anotado, y se espera el siguiente cruce.
          if [ "$ESTADO_LECTURA" = "ip" ]; then
            suma "Cruce a $(palabra_ciclo "$zona") perdido: la IP no está autorizada."
          else
            suma "Cruce a $(palabra_ciclo "$zona") perdido: sin lectura de saldos."
          fi
          zona_prev="$zona"
        else
          # el título del cruce ya va arriba, con su divisoria: aquí no se repite
          # (14-dic-2026, pedido del dueño)
          echo
          CRUCE_LOG=""
          ejecutar_cambio "$zona" "$comprar"; rc=$?
          if [ "$rc" = 0 ]; then
            [ -n "$CRUCE_LOG" ] && anotar "Cruce a $(palabra_ciclo "$zona")" "$CRUCE_LOG"
            if [ "$comprar" = "no" ]; then
              # sin posición y sin compra: queda fuera, con la marca en su archivo
              if [ "$SIN_POSICION" = "1" ]; then
                printf '%s %s\n' "$(date +%s)" "$zona" > "$DIR_CLAVES/.fuera" 2>/dev/null
                fuera=1
              fi
            elif [ "$HECHO_CAMBIO" = "1" ]; then
              # volvió a entrar: la marca de fuera ya no vale
              rm -f "$DIR_CLAVES/.fuera" 2>/dev/null
            fi
            if [ "$HECHO_CAMBIO" = "1" ]; then
              date +%s >> "$DIR_CLAVES/.monitor-cambios"
              ncambios=$(contar_cambios 54000)
              echo
              if [ "$comprar" = "no" ]; then
                avisar "Vendido sin compra ($ncambios de 6 en 15 h)."
              else
                avisar "Cambio hecho a $(palabra_ciclo "$zona") ($ncambios de 6 en 15 h)."
              fi
              if [ "$ncambios" -ge 6 ]; then
                avisar "Tope de 6 cambios en 15 h. Modo parado."
                alto=1
              fi
            fi
          elif [ "$rc" = 2 ]; then
            echo
            [ -n "$CRUCE_LOG" ] && anotar "Cruce a $(palabra_ciclo "$zona") (sin lectura)" "$CRUCE_LOG"
          else
            echo
            [ -n "$CRUCE_LOG" ] && anotar "Cruce a $(palabra_ciclo "$zona") (falló)" "$CRUCE_LOG"
            avisar "Una orden falló 3 veces seguidas. Modo parado."
            alto=1
          fi
        fi
      fi
    fi
    if [ -n "$zona" ] && [ -z "$vela_vieja" ]; then
      zona_prev="$zona"; dcc_prev="$dcc"; piso_prev="$piso"; primera=""
      # el color queda en disco (27-dic-2026): el arranque siguiente lo retoma
      printf '%s\n' "$zona" > "$DIR_CLAVES/.zona" 2>/dev/null
    fi
    # espejo: se manda el bloque tal cual, sin que el Worker lo toque. Mensaje
    # nuevo en un cruce; el resto refresca el vivo, que la pantalla redibuja
    # una vez por minuto. El corte de 20 s solo evita mandar dos veces en el
    # mismo segundo cuando la espera cae justo en el :00.
    if [ -n "$bloque" ]; then
      suma ""
      suma "Executor $VERSION · $(nombre_modo "$modo")"
      marca="refresco"
      [ -n "$disparo" ] && marca="corte"
      ahora=$(date +%s)
      if [ "$marca" = "corte" ] || [ $((ahora - ESPEJO_TS)) -ge 20 ]; then
        espejo "$marca" "$bloque"
        ESPEJO_TS=$ahora
      fi
    fi
    echo
    # el minuto de la vela va delante de la PR y se reescribe en cada vuelta,
    # también en el cruce: el aviso de vivo escribe la hora de la vela, no la del
    # reloj, y nunca repite la PR del tramo anterior (14-dic-2026)
    printf '%s %s\n' "${vela_s:-0}" "$prtxt" > "$DIR_CLAVES/.pr" 2>/dev/null
    if command -v termux-notification >/dev/null 2>&1; then
      noti="$hora_lectura"
      [ -n "$prtxt" ] && noti="$noti · PR $prtxt"
      termux-notification --id executor-latido --title "Executor" \
        --content "$noti" --ongoing --alert-once >/dev/null 2>&1
    fi
    [ -n "$alto" ] && break
    # una vuelta por minuto, pegada al :00. La espera se recalcula con el reloj
    # de pared en cada vuelta, así que no se acumula: si una vuelta se pasa del
    # minuto, la siguiente se reancla sola al :00 que viene.
    objetivo=$(( ( $(date +%s) / 60 + 1 ) * 60 ))
    paso=$(awk -v e="$(( objetivo - $(date +%s) ))" 'BEGIN { printf "%.3f", (e > 0 ? e : 60) / 20 }')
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
    # una tecla acorta la barra: se completa la espera hasta el :00
    resto=$(( objetivo - $(date +%s) ))
    [ -z "$alto" ] && [ "$resto" -gt 0 ] && sleep "$resto"
  done
  rm -f "$DIR_CLAVES/.monitoreando"
  trap - INT
  trap 'parar_latido; soltar_wakelock' EXIT
  printf '\033[?25h'
  echo "Modo parado."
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
  # cada salida deja su mensaje en Slack (14-dic-2026, pedido del dueño): la
  # actualización se ve en el canal, no solo en la pantalla del aparato
  tmp=$(mktemp "${yo}.XXXXXX") || { echo "No pude escribir en la carpeta del Executor (permisos)."; aviso_manual "Actualizar" "No pude escribir en la carpeta del Executor (permisos). Sigo en $VERSION."; return; }
  if ! bajar_repo "bot-executor/executor.sh" "$tmp"; then
    echo "No se pudo descargar la versión nueva."
    aviso_manual "Actualizar" "No se pudo descargar la versión nueva. Sigo en $VERSION."
    rm -f "$tmp"
    return
  fi
  if ! bash -n "$tmp" 2>/dev/null; then
    echo "La versión nueva vino con errores, no la instalé."
    aviso_manual "Actualizar" "La versión nueva vino con errores, no la instalé. Sigo en $VERSION."
    rm -f "$tmp"
    return
  fi
  if cmp -s "$tmp" "$yo"; then
    echo "Ya tienes la última versión ($VERSION)."
    aviso_manual "Actualizar" "Ya estaba en la última versión ($VERSION)."
    rm -f "$tmp"
    return
  fi
  vnueva=$(sed -n 's/^VERSION="\(.*\)"$/\1/p' "$tmp")
  chmod +x "$tmp"
  cp "$yo" "$DIR_REGISTROS/executor.sh.respaldo" 2>/dev/null
  if ! mv -f "$tmp" "$yo" 2>/dev/null; then
    echo "Descargué la ${vnueva:-versión nueva} pero no pude reemplazar el archivo (permisos)."
    aviso_manual "Actualizar" "Descargué la ${vnueva:-versión nueva} pero no pude reemplazar el archivo (permisos). Sigo en $VERSION."
    rm -f "$tmp"
    return
  fi
  echo "Actualizado a ${vnueva:-la versión nueva}."
  aviso_manual "Actualizar" "Quedó actualizado a ${vnueva:-la versión nueva}."
  EXECUTOR_RECIEN_ACTUALIZADO=1 exec "$yo"
}




# avisos del modo que corre: vibración y voz sin estorbar la lectura;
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

# avisos por la distancia al cambio de color: al entrar al 2 % y al
# 1 % vibra y dice el porcentaje; al llegar (cruce) vibra y dice "Cambio de
# tendencia" (eso vive en el disparador)
# Avisos de cercania al cruce (16-dic-2026; dos niveles desde el 18-dic-2026): en puntos de PR, los
# mismos del piso, y dos niveles: 2 y 1. Se comparan las magnitudes, porque el piso siempre va en
# negativo, y se dice el número que toca. El 3 se queda como rearme, sin aviso.
avisos_piso() {
  local a="$1" b="$2" n
  [ -n "$a" ] && [ -n "$b" ] || return 0
  n=$(awk -v a="$a" -v b="$b" 'BEGIN {
    a = (a < 0 ? -a : a); b = (b < 0 ? -b : b);
    if (b > 3) { print 0; exit }
    toca = (b < 1 ? 1 : (b < 2 ? 2 : 0));
    previo = (a > 3 ? 0 : (a < 1 ? 1 : (a < 2 ? 2 : 0)));
    print ((toca && (previo == 0 || toca < previo)) ? toca : 0)
  }')
  case "$n" in 0|"") return 0;; esac
  vibrar_aviso
  if [ "$n" = "1" ]; then hablar_aviso "1 punto"; else hablar_aviso "$n puntos"; fi
}

# Avisos de nivel de PR (18-dic-2026, pedido del dueño): cuando el ciclo alcanza 5, 10 y 15 puntos de
# PR. Uno por nivel y por ciclo: el archivo guarda el minuto del cruce y el nivel mas alto ya avisado,
# y el nivel solo sube, asi que oscilar alrededor no lo repite. Al cambiar de ciclo se rearma solo,
# porque cambia el minuto del cruce.
avisos_nivel_pr() {
  local pr="$1" ts="$2" f="$DIR_CLAVES/.aviso-pr" t="" n=0 nivel=""
  [ -n "$pr" ] && [ -n "$ts" ] || return 0
  pr="${pr/,/.}"
  if [ -f "$f" ]; then read -r t n < "$f" 2>/dev/null; fi
  [ "$t" = "$ts" ] || n=0
  nivel=$(awk -v p="$pr" -v n="${n:-0}" 'BEGIN {
    if (p >= 15 && n < 15) { print 15; exit }
    if (p >= 10 && n < 10) { print 10; exit }
    if (p >= 5 && n < 5) { print 5; exit }
    print 0
  }')
  if [ "$nivel" = "0" ]; then printf '%s %s\n' "$ts" "${n:-0}" > "$f" 2>/dev/null; return 0; fi
  printf '%s %s\n' "$ts" "$nivel" > "$f" 2>/dev/null
  vibrar_aviso
  hablar_aviso "PR $nivel"
}

# la terminal donde corre el programa, cuando es suya y está al frente
# (18-dic-2026, pedido del dueño: la opción de salir cierra también la ventana). Si lo
# lanzó un script, nohup o quedó en segundo plano, no hay terminal propia y no
# se toca nada ajeno.
terminal_propia() {
  local padre="$PPID" nombre cmd ops tpg pg
  [ -t 0 ] && [ -t 1 ] || return 1
  case "${padre:-}" in ''|*[!0-9]*) return 1 ;; esac
  [ "$padre" -gt 1 ] || return 1
  # el padre tiene que ser un intérprete de órdenes
  nombre=$(tr -d ' \n' < "/proc/$padre/comm" 2>/dev/null)
  [ -n "$nombre" ] || nombre=$(ps -o comm= -p "$padre" 2>/dev/null | tr -d ' \n' | sed 's/^-//')
  case "$nombre" in
    bash|sh|dash|zsh|ksh|ksh93|mksh|ash|fish) ;;
    *) return 1 ;;
  esac
  # un intérprete interactivo no lleva archivo ni orden: si el padre trae
  # argumentos que no son opciones, al programa lo lanzó algo, no la mano
  if [ -r "/proc/$padre/cmdline" ]; then
    cmd=$(tr '\0' '\n' < "/proc/$padre/cmdline" 2>/dev/null)
    ops=$(printf '%s\n' "$cmd" | awk 'NR > 1 && $0 !~ /^-/ { n++ } END { print n + 0 }')
    [ "${ops:-0}" -eq 0 ] || return 1
  fi
  # y tiene que estar al frente: de fondo, la terminal no es suya
  tpg=$(ps -o tpgid= -p $$ 2>/dev/null | tr -d ' \n')
  pg=$(ps -o pgid= -p $$ 2>/dev/null | tr -d ' \n')
  if [ -n "$tpg" ] && [ -n "$pg" ] && [ "$tpg" != "$pg" ]; then return 1; fi
  return 0
}

# la opción 8: se cierra el programa y, si la terminal es suya, la ventana. Al
# intérprete se le manda el mismo SIGHUP que manda la terminal al cerrarse, para
# que salga como si se hubiera escrito exit. Se manda desde un proceso aparte y
# con una pausa corta, para que el programa alcance a recoger lo suyo.
salir_del_todo() {
  local padre="$PPID"
  parar_latido
  soltar_wakelock
  if terminal_propia; then
    ( sleep 0.15; kill -HUP "$padre" 2>/dev/null ) &
  fi
  exit 0
}

tomar_wakelock
arrancar_latido
trap 'parar_latido; soltar_wakelock' EXIT

[ -n "${EXECUTOR_RECIEN_ACTUALIZADO:-}" ] || clear

while true; do
  echo
  printf '  \033[1;36mExecutor\033[0m  \033[2m%s\033[0m\n' "$VERSION"
  echo
  echo "  1) Actualizar"
  echo "  2) Saldo"
  echo "  3) Comprar"
  echo "  4) Vender"
  echo "  5) Reporte"
  echo "  6) Auto"
  echo "  7) Auto Stop"
  echo "  8) exit"
  echo
  printf "ejecutar: "
  leer_opcion; rc=$?
  if [ $rc -eq 2 ]; then clear; break; fi
  if [ $rc -ne 0 ]; then break; fi
  eleccion=$REPLY
  case "$eleccion" in
    1) echo; actualizar ;;
    2) echo; saldo ;;
    3) echo; comprar ;;
    4) echo; vender ;;
    5) echo; automatico reporte ;;
    6) echo; automatico auto ;;
    7) echo; automatico auto_stop ;;
    8) echo; salir_del_todo ;;
    0) break ;;
    *) echo "Opción no válida." ;;
  esac
done
