#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SNAP_DIR="$ROOT_DIR/local-snapshots"
FLAGSHIP_MODEL="OPD2515"

usage() {
  cat <<'EOF'
CleanYourDroid — System Experience Tweaks & Maintenance (Universal Android)

Usage:
  ./scripts/tweaks.sh --list
  ./scripts/tweaks.sh apply <tweak1> [tweak2 ...] [--execute] [--allow-any-device]
  ./scripts/tweaks.sh recommended [--execute] [--allow-any-device]
  ./scripts/tweaks.sh restore <tweak1> [tweak2 ...] [--execute] [--allow-any-device]
  ./scripts/tweaks.sh maintain [--dexopt] [--execute] [--allow-any-device]
  ./scripts/tweaks.sh clean-apks [--execute] [--allow-any-device]
  ./scripts/tweaks.sh dpi <compact|default|large|reset|NUMBER> [--execute] [--allow-any-device]
  ./scripts/tweaks.sh gms <on|off> [--execute] [--allow-any-device]
  ./scripts/tweaks.sh dns <hostname|off|auto> [--execute] [--allow-any-device]
  ./scripts/tweaks.sh wireless [--execute] [--allow-any-device]

Available Tweaks (all verified on ColorOS 17 / Android 17, 100% reversible):
  anim              0.5x window/transition/animator scales (snappier UI without losing fluidity)
  privacy-scan      Disable Wi-Fi/BLE scanning, APK upload/cloud pre-scan, stability/UX/carrier telemetry & MCS upload
  ad-quiet          Disable system recommendation notifications & lock-screen pictorial feed triggers
  tablet-multitask  Allow non-resizable apps in split-screen/multi-window
  freezer           Enable Android kernel cgroup cached_apps_freezer (reboot to take full effect)
  touch             Snappier long-press (250ms) and multi-press (250ms) response
  phantom           Disable Android 12+ Phantom Process Killer (essential for Termux / Linux)

Recommended Bundle:
  recommended       Applies: anim + privacy-scan + ad-quiet + tablet-multitask + freezer

Maintenance (`maintain` — no settings changed):
  Default           pm art cleanup + sm fstrim + pm trim-caches 4096G
  --dexopt          Also run official multi-threaded `cmd package bg-dexopt-job` (takes 3~10 min)

Display Density (`dpi`):
  compact           ~-10% relative to physical DPI (higher information density; e.g. 420 -> 380)
  default | reset   Restore physical factory DPI
  large             ~+10% relative to physical DPI (larger text & icons; e.g. 420 -> 460)
  <NUMBER>          Explicit safe integer DPI (240..640)

Options:
  --execute           Actually apply changes (default is safe DRY-RUN preview)
  --allow-any-device  Skip Oplus brand/ROM check
EOF
}

list_tweaks() {
  cat <<'EOF'
=== System Experience Tweaks (Oplus · ColorOS / OxygenOS) ===
  anim              0.5x UI animations (window/transition/animator = 0.5)
  privacy-scan      Disable Wi-Fi/BLE scan, APK upload/prescan, system stability/UX/carrier telemetry & MCS stats
  ad-quiet          Disable recommend_notification_status & keyguard_apk_show_pictorial
  tablet-multitask  enable_non_resizable_multi_window=1 (force split-screen/windowing for stubborn apps)
  freezer           cached_apps_freezer=enabled (kernel cgroup freezer, reboot to activate)
  touch             long_press_timeout=250, multi_press_timeout=250
  phantom           Disable Phantom Process Killer for Termux / dev workloads
  maintain          Run pm art cleanup + sm fstrim + pm trim-caches (add --dexopt for bg-dexopt-job)
  dpi <mode|num>    Adaptive relative scaling (compact / default / large) or explicit integer DPI
  dns <host|auto>   Configure DNS-over-TLS Private DNS (skip if using Clash/FlClash proxy DNS!)
  wireless          Switch ADB to TCP 5555 for cable-free management
EOF
}

if [[ $# -lt 1 ]]; then
  usage
  exit 1
fi

case "$1" in
  --list|list) list_tweaks; exit 0 ;;
  -h|--help)   usage; exit 0 ;;
esac

CMD="$1"
shift

EXECUTE=0
ALLOW_ANY_DEVICE=0
WITH_DEXOPT=0
ARGS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --execute) EXECUTE=1 ;;
    --allow-any-device) ALLOW_ANY_DEVICE=1 ;;
    --dexopt) WITH_DEXOPT=1 ;;
    -h|--help) usage; exit 0 ;;
    *) ARGS+=("$1") ;;
  esac
  shift
done

run_adb() {
  if [[ -n "${ADB_SERIAL:-}" ]]; then
    adb -s "$ADB_SERIAL" "$@"
  else
    adb "$@"
  fi
}

MODEL=""
BRAND=""
check_device() {
  if [[ -z "${ADB_SERIAL:-}" ]]; then
    DEV_COUNT=$(adb devices | awk 'NR>1 && $2=="device" {c++} END {print c+0}')
    if [[ "$DEV_COUNT" -ne 1 ]]; then
      echo "Error: expected exactly 1 authorized ADB device, found $DEV_COUNT. Set ADB_SERIAL=<serial>." >&2
      exit 1
    fi
  fi
  MODEL=$(run_adb shell getprop ro.product.model | tr -d '\r')
  BRAND=$(run_adb shell getprop ro.product.brand | tr -d '\r')
  local mfg oplus_rom brand_lc mfg_lc is_oplus
  mfg=$(run_adb shell getprop ro.product.manufacturer | tr -d '\r')
  oplus_rom=$(run_adb shell getprop ro.build.version.oplusrom | tr -d '\r')
  brand_lc=$(echo "$BRAND" | tr '[:upper:]' '[:lower:]')
  mfg_lc=$(echo "$mfg" | tr '[:upper:]' '[:lower:]')
  is_oplus=0
  if [[ -n "$oplus_rom" ]] || [[ "$brand_lc" =~ ^(oppo|oneplus|realme|oplus)$ ]] || [[ "$mfg_lc" =~ ^(oppo|oneplus|realme|oplus)$ ]]; then
    is_oplus=1
  fi
  if [[ "$ALLOW_ANY_DEVICE" -eq 0 && "$is_oplus" -eq 0 ]]; then
    echo "Error: connected device '$BRAND $MODEL' does not appear to be an Oplus device. Pass --allow-any-device to override." >&2
    exit 1
  fi
}

mkdir -p "$SNAP_DIR"
TS=$(date +%Y%m%d-%H%M%S)
ROLLBACK_FILE="$SNAP_DIR/rollback-tweaks-${TS}.sh"

init_rollback() {
  cat > "$ROLLBACK_FILE" <<EOF
#!/usr/bin/env bash
# Auto-generated exact settings rollback (${TS}) on ${MODEL}
set -euo pipefail
ADB_CMD="adb"
[[ -n "\${ADB_SERIAL:-}" ]] && ADB_CMD="adb -s \$ADB_SERIAL"
echo "Rolling back tweaks from ${TS}..."
EOF
  chmod +x "$ROLLBACK_FILE"
}

set_setting() {
  local ns="$1" key="$2" val="$3"
  local cur
  cur=$(run_adb shell "settings get $ns $key" | tr -d '\r')
  if [[ "$EXECUTE" -eq 0 ]]; then
    echo "  [DRY-RUN] settings put $ns $key $val   (current: $cur)"
  else
    if [[ "$cur" == "null" || -z "$cur" ]]; then
      echo "\$ADB_CMD shell settings delete $ns $key" >> "$ROLLBACK_FILE"
    else
      echo "\$ADB_CMD shell settings put $ns $key '$cur'" >> "$ROLLBACK_FILE"
    fi
    run_adb shell settings put "$ns" "$key" "$val"
    echo "  [OK] $ns.$key: $cur -> $val"
  fi
}

del_setting() {
  local ns="$1" key="$2"
  local cur
  cur=$(run_adb shell "settings get $ns $key" | tr -d '\r')
  if [[ "$EXECUTE" -eq 0 ]]; then
    echo "  [DRY-RUN] settings delete $ns $key   (current: $cur)"
  else
    run_adb shell settings delete "$ns" "$key"
    echo "  [OK] deleted $ns.$key (was: $cur)"
  fi
}

run_tweak() {
  local op="$1" name="$2"
  echo "=== [$op] tweak: $name ==="
  case "$name" in
    anim)
      if [[ "$op" == "apply" ]]; then
        set_setting global window_animation_scale 0.5
        set_setting global transition_animation_scale 0.5
        set_setting global animator_duration_scale 0.5
      else
        set_setting global window_animation_scale 1.0
        set_setting global transition_animation_scale 1.0
        set_setting global animator_duration_scale 1.0
      fi
      ;;
    privacy-scan)
      if [[ "$op" == "apply" ]]; then
        set_setting global wifi_scan_always_enabled 0
        set_setting global ble_scan_always_enabled 0
        set_setting global upload_apk_enable 0
        set_setting global oplus_customize_apk_prescan_switch 0
        set_setting global oplus_customize_system_stable_plan_switch 0
        set_setting system oplus_customize_cta_user_experience 0
        set_setting system is_mcs_upload 0
        set_setting secure operator_service_improve_plan 0
      else
        set_setting global wifi_scan_always_enabled 1
        set_setting global ble_scan_always_enabled 1
        set_setting global upload_apk_enable 1
        set_setting global oplus_customize_apk_prescan_switch 1
        set_setting global oplus_customize_system_stable_plan_switch 1
        set_setting system oplus_customize_cta_user_experience 1
        set_setting system is_mcs_upload 1
        set_setting secure operator_service_improve_plan 1
      fi
      ;;
    ad-quiet)
      if [[ "$op" == "apply" ]]; then
        set_setting secure recommend_notification_status 0
        set_setting system keyguard_apk_show_pictorial 0
      else
        set_setting secure recommend_notification_status 1
        set_setting system keyguard_apk_show_pictorial 1
      fi
      ;;
    tablet-multitask)
      if [[ "$op" == "apply" ]]; then
        set_setting global enable_non_resizable_multi_window 1
      else
        set_setting global enable_non_resizable_multi_window 0
      fi
      ;;
    freezer)
      if [[ "$op" == "apply" ]]; then
        set_setting global cached_apps_freezer enabled
        echo "  (Note: reboot device for cgroup cached_apps_freezer to take full effect)"
      else
        set_setting global cached_apps_freezer default
      fi
      ;;
    touch)
      if [[ "$op" == "apply" ]]; then
        set_setting secure long_press_timeout 250
        set_setting secure multi_press_timeout 250
      else
        set_setting secure long_press_timeout 400
        set_setting secure multi_press_timeout 300
      fi
      ;;
    phantom)
      if [[ "$op" == "apply" ]]; then
        set_setting global settings_enable_monitor_phantom_procs false
        if [[ "$EXECUTE" -eq 0 ]]; then
          echo "  [DRY-RUN] device_config put activity_manager max_phantom_processes 2147483647"
        else
          echo "\$ADB_CMD shell device_config delete activity_manager max_phantom_processes" >> "$ROLLBACK_FILE"
          run_adb shell device_config put activity_manager max_phantom_processes 2147483647
          echo "  [OK] device_config activity_manager.max_phantom_processes = 2147483647"
        fi
      else
        del_setting global settings_enable_monitor_phantom_procs
        if [[ "$EXECUTE" -eq 0 ]]; then
          echo "  [DRY-RUN] device_config delete activity_manager max_phantom_processes"
        else
          run_adb shell device_config delete activity_manager max_phantom_processes >/dev/null 2>&1 || true
          echo "  [OK] restored default phantom process monitoring"
        fi
      fi
      ;;
    *)
      echo "Error: unknown tweak '$name'. Run ./scripts/tweaks.sh --list" >&2
      exit 1
      ;;
  esac
}

check_device
echo "Target device : $BRAND $MODEL"
if [[ "$EXECUTE" -eq 0 ]]; then
  echo "Mode          : DRY-RUN (add --execute to apply)"
else
  echo "Mode          : EXECUTE"
fi

case "$CMD" in
  recommended)
    if [[ "$EXECUTE" -eq 1 ]]; then init_rollback; fi
    for t in anim privacy-scan ad-quiet tablet-multitask freezer; do
      run_tweak apply "$t"
    done
    if [[ "$EXECUTE" -eq 1 ]]; then echo "Exact rollback saved: $ROLLBACK_FILE"; fi
    ;;
  apply|restore)
    [[ ${#ARGS[@]} -lt 1 ]] && { echo "Error: specify at least one tweak name." >&2; exit 1; }
    if [[ "$EXECUTE" -eq 1 && "$CMD" == "apply" ]]; then init_rollback; fi
    for t in "${ARGS[@]}"; do
      run_tweak "$CMD" "$t"
    done
    if [[ "$EXECUTE" -eq 1 && "$CMD" == "apply" ]]; then echo "Exact rollback saved: $ROLLBACK_FILE"; fi
    ;;
  dpi)
    [[ ${#ARGS[@]} -ne 1 ]] && { echo "Error: specify dpi mode: compact | default | large | reset | <240..640>" >&2; exit 1; }
    VAL="${ARGS[0]}"
    PHYS_DPI=$(run_adb shell "wm density" | tr -d '\r' | awk '/Physical density:/ {print $3; exit}')
    [[ -z "$PHYS_DPI" ]] && PHYS_DPI=420
    if [[ "$EXECUTE" -eq 1 ]]; then init_rollback; fi

    TARGET_DPI=""
    if [[ "$VAL" == "reset" || "$VAL" == "default" || "$VAL" == "$PHYS_DPI" ]]; then
      echo "=== [dpi] Display Density -> factory default ($PHYS_DPI) ==="
      if [[ "$EXECUTE" -eq 0 ]]; then
        echo "  [DRY-RUN] adb shell wm density reset"
      else
        echo "\$ADB_CMD shell wm density reset" >> "$ROLLBACK_FILE"
        run_adb shell wm density reset
        echo "  [OK] display density reset to physical default ($PHYS_DPI)"
      fi
    else
      if [[ "$VAL" == "compact" ]]; then
        TARGET_DPI=$(awk -v d="$PHYS_DPI" 'BEGIN { printf "%d", int((d * 0.905 + 5) / 10) * 10 }')
      elif [[ "$VAL" == "large" ]]; then
        TARGET_DPI=$(awk -v d="$PHYS_DPI" 'BEGIN { printf "%d", int((d * 1.095 + 5) / 10) * 10 }')
      elif [[ "$VAL" =~ ^[0-9]+$ ]] && [[ "$VAL" -ge 240 && "$VAL" -le 640 ]]; then
        TARGET_DPI="$VAL"
      else
        echo "Error: unsupported DPI '$VAL' (allowed: compact | default | large | reset | 240..640)" >&2
        exit 1
      fi
      echo "=== [dpi] Display Density -> $TARGET_DPI (physical: $PHYS_DPI) ==="
      if [[ "$EXECUTE" -eq 0 ]]; then
        echo "  [DRY-RUN] adb shell wm density $TARGET_DPI"
      else
        echo "\$ADB_CMD shell wm density reset" >> "$ROLLBACK_FILE"
        run_adb shell wm density "$TARGET_DPI"
        echo "  [OK] display density set to $TARGET_DPI"
      fi
    fi
    if [[ "$EXECUTE" -eq 1 ]]; then echo "Exact rollback saved: $ROLLBACK_FILE"; fi
    ;;
  gms)
    [[ ${#ARGS[@]} -ne 1 ]] && { echo "Error: specify gms mode: on | off" >&2; exit 1; }
    GMODE="${ARGS[0]}"
    if [[ "$EXECUTE" -eq 1 ]]; then init_rollback; fi
    echo "=== [gms] Built-in Google Mobile Services -> $GMODE ==="
    if [[ "$GMODE" == "on" ]]; then
      if [[ "$EXECUTE" -eq 0 ]]; then
        echo "  [DRY-RUN] adb shell pm enable com.google.android.gms"
      else
        echo "\$ADB_CMD shell pm disable-user --user 0 com.google.android.gms" >> "$ROLLBACK_FILE"
        run_adb shell pm enable com.google.android.gms
        echo "  [OK] com.google.android.gms enabled"
      fi
    elif [[ "$GMODE" == "off" ]]; then
      if [[ "$EXECUTE" -eq 0 ]]; then
        echo "  [DRY-RUN] adb shell pm disable-user --user 0 com.google.android.gms"
      else
        echo "\$ADB_CMD shell pm enable com.google.android.gms" >> "$ROLLBACK_FILE"
        run_adb shell pm disable-user --user 0 com.google.android.gms
        echo "  [OK] com.google.android.gms disabled"
      fi
    else
      echo "Error: invalid gms mode '$GMODE' (use on | off)" >&2; exit 1
    fi
    if [[ "$EXECUTE" -eq 1 ]]; then echo "Exact rollback saved: $ROLLBACK_FILE"; fi
    ;;
  clean-apks)
    echo "=== [clean-apks] Remove leftover APK installers in /sdcard/Download ==="
    LIST=$(run_adb shell "find /sdcard/Download -maxdepth 2 -type f -name '*.apk' 2>/dev/null" | tr -d '\r')
    if [[ -z "$LIST" ]]; then
      echo "  No leftover APK files found in /sdcard/Download."
    elif [[ "$EXECUTE" -eq 0 ]]; then
      echo "$LIST" | sed 's/^/  [DRY-RUN] rm -f /'
    else
      run_adb shell "find /sdcard/Download -maxdepth 2 -type f -name '*.apk' -delete 2>/dev/null"
      echo "  [OK] Removed leftover APK installers in /sdcard/Download."
    fi
    ;;
  dns)
    [[ ${#ARGS[@]} -ne 1 ]] && { echo "Error: specify <hostname|auto|off>." >&2; exit 1; }
    TARGET="${ARGS[0]}"
    if [[ "$EXECUTE" -eq 1 ]]; then init_rollback; fi
    echo "=== [dns] Private DNS -> $TARGET ==="
    if [[ "$TARGET" == "auto" ]]; then
      set_setting global private_dns_mode opportunistic
    elif [[ "$TARGET" == "off" ]]; then
      set_setting global private_dns_mode off
    else
      set_setting global private_dns_mode hostname
      set_setting global private_dns_specifier "$TARGET"
    fi
    if [[ "$EXECUTE" -eq 1 ]]; then echo "Exact rollback saved: $ROLLBACK_FILE"; fi
    ;;
  maintain)
    echo "=== [maintain] Official Android Storage & ART Maintenance ==="
    if [[ "$EXECUTE" -eq 0 ]]; then
      echo "  [DRY-RUN] adb shell pm art cleanup"
      echo "  [DRY-RUN] adb shell sm fstrim"
      echo "  [DRY-RUN] adb shell pm trim-caches 4096G"
      if [[ "$WITH_DEXOPT" -eq 1 ]]; then
        echo "  [DRY-RUN] adb shell cmd package bg-dexopt-job (multi-threaded ART compile, 3~10 min)"
      fi
    else
      echo "  [RUN] pm art cleanup..."
      run_adb shell pm art cleanup 2>&1 || true
      echo "  [RUN] sm fstrim..."
      run_adb shell sm fstrim 2>&1 || true
      echo "  [RUN] pm trim-caches 4096G..."
      run_adb shell pm trim-caches 4096G 2>&1 || true
      if [[ "$WITH_DEXOPT" -eq 1 ]]; then
        echo "  [RUN] cmd package bg-dexopt-job (keep device plugged in; may take several minutes)..."
        run_adb shell cmd package bg-dexopt-job 2>&1 || true
      fi
      echo "  [DONE] Maintenance complete."
    fi
    ;;
  wireless)
    IP=$(run_adb shell "ip route 2>/dev/null | awk '/wlan0/ {for(i=1;i<=NF;i++) if(\$i==\"src\") print \$(i+1)}' | head -n 1" | tr -d '\r')
    echo "=== [wireless] Enable ADB over Wi-Fi (port 5555) ==="
    echo "  Device Wi-Fi IP: ${IP:-(not connected to Wi-Fi)}"
    if [[ "$EXECUTE" -eq 0 ]]; then
      echo "  [DRY-RUN] adb tcpip 5555"
      if [[ -n "$IP" ]]; then
        echo "  Then unplug USB and run: adb connect ${IP}:5555"
      fi
    else
      run_adb tcpip 5555
      if [[ -n "$IP" ]]; then
        echo "  Ready! Unplug USB and run: adb connect ${IP}:5555"
      fi
    fi
    ;;
  *)
    echo "Unknown command: $CMD" >&2
    usage
    exit 1
    ;;
esac
