#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SNAP_DIR="$ROOT_DIR/local-snapshots"

run_adb() {
  if [[ -n "${ADB_SERIAL:-}" ]]; then
    adb -s "$ADB_SERIAL" "$@"
  else
    adb "$@"
  fi
}

if [[ -z "${ADB_SERIAL:-}" ]]; then
  DEV_COUNT=$(adb devices | awk 'NR>1 && $2=="device" {c++} END {print c+0}')
  if [[ "$DEV_COUNT" -ne 1 ]]; then
    echo "Error: expected exactly 1 authorized ADB device, found $DEV_COUNT. Set ADB_SERIAL=<serial>." >&2
    exit 1
  fi
fi

echo "============================================================"
echo "  CleanYourDroid — Live Device Health Report"
echo "============================================================"

run_adb shell '
echo "[1] Device & Firmware"
echo "  Model      : $(getprop ro.vendor.oplus.market.name) ($(getprop ro.product.brand) $(getprop ro.product.model) / $(getprop ro.product.device))"
echo "  FormFactor : characteristics=$(getprop ro.build.characteristics) | carrier=$(getprop ro.carrier) | baseband=$(getprop ro.baseband)"
echo "  System     : Android $(getprop ro.build.version.release) (SDK $(getprop ro.build.version.sdk)) / ColorOS $(getprop ro.build.version.oplusrom)"
echo "  Build      : $(getprop ro.build.display.id)"
echo "  Locale     : $(getprop persist.sys.locale)"
echo "  PermMonitor: persist.sys.permission.enable=$(getprop persist.sys.permission.enable)"
echo "  Uptime     : $(uptime -p 2>/dev/null || cat /proc/uptime | awk "{printf \"%.1f min\", \$1/60}")"

echo ""
echo "[2] Live Dynamic Guards (Active Roles)"
echo "  Launcher   : $(cmd role get-role-holders android.app.role.HOME 2>/dev/null)"
echo "  Browser    : $(cmd role get-role-holders android.app.role.BROWSER 2>/dev/null)"
echo "  Dialer/SMS : $(cmd role get-role-holders android.app.role.DIALER 2>/dev/null) / $(cmd role get-role-holders android.app.role.SMS 2>/dev/null)"
echo "  IME        : $(settings get secure default_input_method 2>/dev/null)"
echo "  WebView    : $(dumpsys webviewupdate 2>/dev/null | grep "Current WebView package" | sed "s/^ *//")"

echo ""
echo "[3] Package Counts (user 0)"
echo "  Total      : $(pm list packages --user 0 | wc -l)"
echo "  System     : $(pm list packages --user 0 -s | wc -l)"
echo "  Third-party: $(pm list packages --user 0 -3 | wc -l)"
echo "  Enabled    : $(pm list packages --user 0 -e | wc -l)"
echo "  Disabled   : $(pm list packages --user 0 -d | wc -l)"

echo ""
echo "[4] Memory, Storage (/data) & Battery"
dumpsys meminfo 2>/dev/null | grep -E "Total RAM:|Free RAM:|Used RAM:|Lost RAM:" | sed "s/^/  /"
grep -E "^(MemTotal|MemAvailable):" /proc/meminfo | sed "s/^/  /"
df -h /data 2>/dev/null | tail -n 1 | awk "{printf \"  /data disk : %s used / %s total (%s, %s free)\n\", \$3, \$2, \$5, \$4}"
dumpsys battery 2>/dev/null | grep -E "level:|temperature:|voltage:|Charge counter:|Battery current:" | sed "s/^/  /"
echo "  Battery SOH: $(settings get global battery_tip_health_baseline_soh 2>/dev/null)"

echo ""
echo "[5] Key System Experience Tweaks"
for pair in \
  "global:window_animation_scale" \
  "global:transition_animation_scale" \
  "global:animator_duration_scale" \
  "global:wifi_scan_always_enabled" \
  "global:ble_scan_always_enabled" \
  "global:upload_apk_enable" \
  "global:oplus_customize_apk_prescan_switch" \
  "global:oplus_customize_system_stable_plan_switch" \
  "system:oplus_customize_cta_user_experience" \
  "system:is_mcs_upload" \
  "secure:operator_service_improve_plan" \
  "secure:recommend_notification_status" \
  "system:keyguard_apk_show_pictorial" \
  "global:enable_non_resizable_multi_window" \
  "global:cached_apps_freezer" \
  "global:settings_enable_monitor_phantom_procs" \
  "global:private_dns_mode" \
  "secure:long_press_timeout" \
  "system:peak_refresh_rate"; do
  ns="${pair%%:*}"
  k="${pair#*:}"
  v=$(settings get "$ns" "$k" 2>/dev/null)
  printf "  %-50s = %s\n" "${ns}.${k}" "$v"
done

echo ""
echo "[6] Protected L1+ Packages Background Status"
for p in com.oplus.cosa com.oplus.gleanerservice com.nearme.instant.platform com.nearme.instant.card com.heytap.openid; do
  running=$(ps -A -o NAME,RSS 2>/dev/null | grep -F "$p" | awk "{printf \"%s (%dMB) \", \$1, \$2/1024}")
  op=$(appops get "$p" RUN_ANY_IN_BACKGROUND 2>/dev/null | tr "\n" " " | sed "s/  */ /g")
  printf "  %-32s | running=%-16s | appops=%s\n" "$p" "${running:-no}" "$op"
done
' | tr -d '\r'

echo ""
echo "[7] Recent System Crashes (logcat tail)"
CRASHES=$(run_adb logcat -d -t 100 2>/dev/null | grep -E "FATAL EXCEPTION|ANR in " | tail -n 5 || true)
if [[ -z "$CRASHES" ]]; then
  echo "  None detected (clean)"
else
  echo "$CRASHES" | sed 's/^/  /'
fi

FIRST_DIS=$(ls -1 "$SNAP_DIR"/*-disabled.txt 2>/dev/null | head -n 1 || true)
if [[ -n "$FIRST_DIS" ]]; then
  echo ""
  echo "[8] Diff vs Earliest Local Snapshot ($(basename "$FIRST_DIS"))"
  CUR_DIS=$(run_adb shell "pm list packages --user 0 -d" | sed 's/^package://' | tr -d '\r' | sort)
  NEWLY_DIS=$(comm -13 <(sort "$FIRST_DIS") <(echo "$CUR_DIS"))
  NEWLY_DIS_CNT=$(echo "$NEWLY_DIS" | grep -c '[^[:space:]]' || true)
  echo "  Newly disabled since baseline: $NEWLY_DIS_CNT packages"
fi
