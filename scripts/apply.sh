#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROFILES_DIR="$ROOT_DIR/profiles"
SNAP_DIR="$ROOT_DIR/local-snapshots"
REDLINE_FILE="$PROFILES_DIR/redline-do-not-touch.txt"
FLAGSHIP_MODEL="OPD2515"

usage() {
  cat <<'EOF'
CleanYourDroid — ADB Package Optimizer for Android (Flagship-calibrated on ColorOS & OxygenOS)
Flagship Calibrated: OPPO Pad Mini (OPD2515 / ColorOS 17) | Compatible: Oplus Phones & Tablets

Usage:
  ./scripts/apply.sh --list
  ./scripts/apply.sh <action> <profile1> [profile2 ...] [--execute] [--allow-any-device]
  ./scripts/apply.sh preset <conservative|balanced|aggressive> [--execute] [--allow-any-device]
  ./scripts/apply.sh reapply <conservative|balanced|aggressive> [--execute] [--allow-any-device]
  ./scripts/apply.sh restore-preset <conservative|balanced|aggressive> [--execute] [--allow-any-device]

Actions:
  auto        Smart ColorOS/OxygenOS ladder: try freeze -> if protected, auto-fallback to limit (recommended!)
  freeze      Disable packages for user 0 (pm disable-user) — preferred for system apps
  limit       Restrict background via appops + restricted standby bucket + force-stop
  suspend     Suspend packages (pm suspend) to block silent launches (e.g. Quick Apps)
  mute        Revoke POST_NOTIFICATIONS & lock user-fixed (silence stubborn store/feed spam)
  uninstall   Uninstall for user 0 (works on user-partition preinstalled apps in 09-*.txt)
  restore     Fully revert freeze, suspend, mute, appops limits, and user-0 uninstall

Presets (recommended combinations):
  conservative  L1 only: freeze 01 + limit 02 (zero feature loss, verified ~377MB RAM freed)
  balanced      conservative + auto 03 (feeds/browser/search) + auto 08 (misc tools)
  aggressive    balanced + auto 04 (market) + 05 (Breeno/AI) + 06 (games/media) + 07 (OPPO ecosystem)

Reapply (Post-Reboot Idempotent Guard):
  reapply <preset>  Inspect preset packages after a reboot/OTA and re-apply only those that
                    re-enabled or started running again.

Safety Guards (always active):
  - Default mode is safe DRY-RUN preview (pass --execute to apply)
  - Oplus family check (OPPO / OnePlus / realme) + automatic form-factor detection (Phone / Wi-Fi Tablet / Cellular Tablet)
  - Automatic cellular/telephony/SMS/SIM redline on all Phones & Cellular Tablets
  - Static redline + wildcard (*overlay*/*RRO*/providers.*) + dynamic live roles (Launcher/Browser/IME/WebView)
  - Skips non-installed packages cleanly (safe across ColorOS CN & OxygenOS Global ROMs)
  - Pre-execution snapshot + auto-generated exact rollback script (local-snapshots/rollback-*.sh)

Options:
  --execute           Actually apply changes
  --allow-any-device  Skip Oplus brand/ROM check
  --list              Show all modular profiles and presets

Environment:
  ADB_SERIAL          Target a specific ADB serial if multiple devices are attached
EOF
}

list_profiles() {
  echo "=== Modular Profiles ($PROFILES_DIR) ==="
  for f in "$PROFILES_DIR"/*.txt; do
    base=$(basename "$f")
    count=$(awk '{ sub(/#.*/, ""); gsub(/[ \t\r]+/, ""); if (length($0) > 0) c++ } END { print c+0 }' "$f")
    title=$(head -n 1 "$f" | sed 's/^# *//')
    printf "  %-34s (%2s active)  %s\n" "$base" "$count" "$title"
  done
  echo ""
  echo "=== Built-in Presets ==="
  echo "  conservative : freeze 01-l1-safe-freeze + limit 02-l1-protected-limit"
  echo "  balanced     : conservative + auto 03-l2-feeds-and-browser + auto 08-l2-misc-tools"
  echo "  aggressive   : balanced + auto 04-l2-app-market + 05-l2-breeno-ai + 06-l2-games-and-media + 07-l2-oppo-ecosystem"
}

if [[ $# -lt 1 ]]; then
  usage
  exit 1
fi

case "$1" in
  --list|list) list_profiles; exit 0 ;;
  -h|--help)   usage; exit 0 ;;
esac

MODE="$1"
shift

EXECUTE=0
ALLOW_ANY_DEVICE=0
POSITIONAL=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --execute) EXECUTE=1 ;;
    --allow-any-device) ALLOW_ANY_DEVICE=1 ;;
    -h|--help) usage; exit 0 ;;
    *) POSITIONAL+=("$1") ;;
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
OPLUS_ROM=""
FORM_FACTOR="phone"
HAS_CELLULAR=1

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
  OPLUS_ROM=$(run_adb shell getprop ro.build.version.oplusrom | tr -d '\r')
  local mfg brand_lc mfg_lc chars dev_type carrier baseband gsm_bb noril
  mfg=$(run_adb shell getprop ro.product.manufacturer | tr -d '\r')
  brand_lc=$(echo "$BRAND" | tr '[:upper:]' '[:lower:]')
  mfg_lc=$(echo "$mfg" | tr '[:upper:]' '[:lower:]')

  local is_oplus=0
  if [[ -n "$OPLUS_ROM" ]] || [[ "$brand_lc" =~ ^(oppo|oneplus|realme|oplus)$ ]] || [[ "$mfg_lc" =~ ^(oppo|oneplus|realme|oplus)$ ]]; then
    is_oplus=1
  fi
  if [[ "$ALLOW_ANY_DEVICE" -eq 0 && "$is_oplus" -eq 0 ]]; then
    echo "Error: connected device '$BRAND $MODEL' does not appear to be an OPPO/OnePlus/realme (Oplus) device." >&2
    echo "Pass --allow-any-device only if you know what you are doing." >&2
    exit 1
  fi

  chars=$(run_adb shell getprop ro.build.characteristics | tr -d '\r')
  dev_type=$(run_adb shell getprop ro.oplus.image.system_ext.device_type | tr -d '\r')
  carrier=$(run_adb shell getprop ro.carrier | tr -d '\r')
  baseband=$(run_adb shell getprop ro.baseband | tr -d '\r')
  gsm_bb=$(run_adb shell getprop gsm.version.baseband | tr -d '\r')
  noril=$(run_adb shell getprop ro.radio.noril | tr -d '\r')

  local is_tablet=0
  if [[ "$chars" == *"tablet"* || "$dev_type" == *"tablet"* ]]; then
    is_tablet=1
  fi

  local is_wifi_only=0
  if [[ "$carrier" == "wifi-only" || "$baseband" == "apq" || "$gsm_bb" == *"Virtual RILD"* || "$noril" == "yes" || "$noril" == "true" ]]; then
    is_wifi_only=1
  fi

  if [[ "$is_tablet" -eq 1 && "$is_wifi_only" -eq 1 ]]; then
    FORM_FACTOR="wifi-tablet"
    HAS_CELLULAR=0
  elif [[ "$is_tablet" -eq 1 ]]; then
    FORM_FACTOR="cellular-tablet"
    HAS_CELLULAR=1
  else
    FORM_FACTOR="phone"
    HAS_CELLULAR=1
  fi
}

# Dynamic role protection: never freeze/uninstall the currently active Launcher, Browser, IME, WebView, or Dialer/SMS on cellular devices
DYNAMIC_PROTECTED=()
CELLULAR_PROTECTED=(
  "com.android.phone"
  "com.android.mms"
  "com.android.incallui"
  "com.android.server.telecom"
  "com.android.stk"
  "com.oplus.dialer"
  "com.ted.number"
  "com.oppo.ctautoregist"
  "com.oplus.beidouservice"
  "com.oplus.voice.crs"
  "com.coloros.remoteguardservice"
  "com.oplus.vdc"
  "com.oplus.blacklistapp"
  "com.oplus.virtualcomm"
)

load_dynamic_guards() {
  local p
  for role in android.app.role.HOME android.app.role.BROWSER android.app.role.DIALER android.app.role.SMS; do
    p=$(run_adb shell "cmd role get-role-holders $role 2>/dev/null" | tr -d '\r' | awk '{print $1}')
    [[ -n "$p" ]] && DYNAMIC_PROTECTED+=("$p")
  done
  p=$(run_adb shell "settings get secure default_input_method 2>/dev/null" | tr -d '\r' | cut -d'/' -f1)
  [[ -n "$p" && "$p" != "null" ]] && DYNAMIC_PROTECTED+=("$p")
  p=$(run_adb shell "dumpsys webviewupdate 2>/dev/null | grep 'Current WebView package' | sed -E 's/.*\(([^,]+),.*/\1/'" | tr -d '\r ')
  [[ -n "$p" ]] && DYNAMIC_PROTECTED+=("$p")
}

is_redline_or_protected() {
  local pkg="$1"
  # 1. Wildcard safety guards (overlays, RROs, core Android providers)
  case "$pkg" in
    *overlay*|*Overlay*|*RRO*|*rro*|com.android.providers.*)
      REDLINE_REASON="wildcard system resource/provider guard"
      return 0
      ;;
  esac
  # 2. Automatic cellular / phone protection on phones & LTE/5G tablets
  if [[ "$HAS_CELLULAR" -eq 1 ]]; then
    case "$pkg" in
      *telecom*|*telephony*|*qti.ims*)
        REDLINE_REASON="cellular/telephony protection ($FORM_FACTOR)"
        return 0
        ;;
    esac
    local cp
    for cp in "${CELLULAR_PROTECTED[@]}"; do
      if [[ "$pkg" == "$cp" ]]; then
        REDLINE_REASON="cellular/telephony protection ($FORM_FACTOR)"
        return 0
      fi
    done
  fi
  # 3. Static redline file
  if [[ -f "$REDLINE_FILE" ]] && grep -Fxq "$pkg" <(awk '{ sub(/#.*/, ""); gsub(/[ \t\r]+/, ""); if (length($0) > 0) print }' "$REDLINE_FILE"); then
    REDLINE_REASON="profiles/redline-do-not-touch.txt"
    return 0
  fi
  # 4. Dynamic live role guard
  local dp
  for dp in ${DYNAMIC_PROTECTED[@]+"${DYNAMIC_PROTECTED[@]}"}; do
    if [[ "$pkg" == "$dp" ]]; then
      REDLINE_REASON="active device role (Launcher/Browser/IME/WebView/Dialer/SMS)"
      return 0
    fi
  done
  return 1
}

mkdir -p "$SNAP_DIR"
TS=$(date +%Y%m%d-%H%M%S)
LOG_FILE="$SNAP_DIR/apply-${TS}-${MODE}.log"
ROLLBACK_FILE="$SNAP_DIR/rollback-${TS}-${MODE}.sh"

init_rollback_script() {
  cat > "$ROLLBACK_FILE" <<EOF
#!/usr/bin/env bash
# Auto-generated exact rollback script for: $MODE (${TS}) on ${MODEL} (${FORM_FACTOR})
# Run this script to revert every change applied in this session.
set -euo pipefail
ADB_CMD="adb"
[[ -n "\${ADB_SERIAL:-}" ]] && ADB_CMD="adb -s \$ADB_SERIAL"
echo "Rolling back changes from ${TS} (${MODE})..."
EOF
  chmod +x "$ROLLBACK_FILE"
}

record_undo() {
  echo "$1" >> "$ROLLBACK_FILE"
}

CNT_OK=0
CNT_FALLBACK=0
CNT_PROTECTED=0
CNT_BLOCKED=0
CNT_SKIPPED=0
CNT_FAIL=0

INSTALLED_ALL=""
CURRENT_DISABLED=""
CURRENT_RUNNING=""

apply_limit_single() {
  local pkg="$1"
  record_undo "\$ADB_CMD shell \"cmd appops set $pkg RUN_IN_BACKGROUND allow >/dev/null 2>&1 || true; cmd appops set $pkg RUN_ANY_IN_BACKGROUND allow >/dev/null 2>&1 || true; cmd appops set $pkg WAKE_LOCK allow >/dev/null 2>&1 || true; am set-standby-bucket $pkg active >/dev/null 2>&1 || true\""
  run_adb shell "cmd appops set $pkg RUN_IN_BACKGROUND ignore && cmd appops set $pkg RUN_ANY_IN_BACKGROUND ignore && (cmd appops set $pkg WAKE_LOCK ignore 2>/dev/null || true) && (am set-standby-bucket $pkg restricted 2>/dev/null || true) && am force-stop $pkg" 2>&1
}

apply_profile() {
  local action="$1"
  local profile="$2"
  local only_revived="${3:-0}"

  if [[ ! -f "$profile" ]]; then
    echo "Error: profile not found: $profile" >&2
    exit 1
  fi

  local pkgs=()
  while IFS= read -r line; do
    local pkg
    pkg=$(echo "$line" | sed 's/#.*$//' | tr -d ' \t\r')
    [[ -z "$pkg" ]] && continue
    pkgs+=("$pkg")
  done < "$profile"

  echo "=== [$action] $(basename "$profile") (${#pkgs[@]} packages) ==="
  if [[ ${#pkgs[@]} -eq 0 ]]; then
    echo "  (empty — all entries commented out)"
    return 0
  fi

  local pkg
  for pkg in "${pkgs[@]}"; do
    if [[ "$action" != "restore" ]] && is_redline_or_protected "$pkg"; then
      echo "  [BLOCKED - REDLINE] $pkg ($REDLINE_REASON)"
      CNT_BLOCKED=$((CNT_BLOCKED + 1))
      continue
    fi

    # Cross-model safety: skip packages not installed on this ROM (unless restoring user-0 uninstalled app)
    if [[ "$action" != "restore" ]] && [[ -n "$INSTALLED_ALL" ]]; then
      if ! echo "$INSTALLED_ALL" | grep -Fxq "$pkg"; then
        echo "  [SKIP - NOT INSTALLED] $pkg"
        CNT_SKIPPED=$((CNT_SKIPPED + 1))
        continue
      fi
    fi

    # Idempotent reapply filter: skip packages already in desired state
    if [[ "$only_revived" -eq 1 ]]; then
      if [[ "$action" == "freeze" || "$action" == "auto" ]]; then
        if echo "$CURRENT_DISABLED" | grep -Fxq "$pkg"; then
          echo "  [OK - ALREADY FROZEN] $pkg"
          CNT_SKIPPED=$((CNT_SKIPPED + 1))
          continue
        fi
      fi
      if [[ "$action" == "limit" ]]; then
        if ! echo "$CURRENT_RUNNING" | grep -Fq "$pkg"; then
          local op_state
          op_state=$(run_adb shell "appops get $pkg RUN_ANY_IN_BACKGROUND 2>/dev/null" | tr -d '\r')
          if [[ "$op_state" == *"ignore"* ]]; then
            echo "  [OK - ALREADY LIMITED] $pkg"
            CNT_SKIPPED=$((CNT_SKIPPED + 1))
            continue
          fi
        fi
      fi
    fi

    if [[ "$EXECUTE" -eq 0 ]]; then
      case "$action" in
        auto)      echo "  [DRY-RUN] pm disable-user --user 0 $pkg (fallback -> limit if protected)" ;;
        freeze)    echo "  [DRY-RUN] pm disable-user --user 0 $pkg" ;;
        limit)     echo "  [DRY-RUN] appops ignore + standby restricted + force-stop $pkg" ;;
        suspend)   echo "  [DRY-RUN] pm suspend --user 0 $pkg" ;;
        mute)      echo "  [DRY-RUN] revoke POST_NOTIFICATIONS + user-fixed $pkg" ;;
        uninstall) echo "  [DRY-RUN] pm uninstall --user 0 $pkg" ;;
        restore)   echo "  [DRY-RUN] full restore (install-existing + enable + unsuspend + allow appops + grant notify) $pkg" ;;
      esac
      continue
    fi

    echo "  [RUN] $pkg"
    local out=""
    case "$action" in
      auto)
        record_undo "\$ADB_CMD shell \"pm enable $pkg >/dev/null 2>&1 || true\""
        if out=$(run_adb shell pm disable-user --user 0 "$pkg" 2>&1); then
          if [[ "$out" == *"new state: default"* ]]; then
            echo "    [AUTO-FALLBACK] freeze protected -> switching to limit mode..." | tee -a "$LOG_FILE"
            if out2=$(apply_limit_single "$pkg"); then
              echo "    OK (fallback limit): background restricted & force-stopped" | tee -a "$LOG_FILE"
              CNT_FALLBACK=$((CNT_FALLBACK + 1))
            else
              echo "    FAIL (fallback limit): $out2" | tee -a "$LOG_FILE"
              CNT_FAIL=$((CNT_FAIL + 1))
            fi
          else
            echo "    OK (freeze): $out" | tee -a "$LOG_FILE"
            CNT_OK=$((CNT_OK + 1))
          fi
        else
          echo "    FAIL: $out" | tee -a "$LOG_FILE"
          CNT_FAIL=$((CNT_FAIL + 1))
        fi
        ;;
      freeze)
        record_undo "\$ADB_CMD shell \"pm enable $pkg >/dev/null 2>&1 || true\""
        if out=$(run_adb shell pm disable-user --user 0 "$pkg" 2>&1); then
          if [[ "$out" == *"new state: default"* ]]; then
            echo "    [PROTECTED] $out -> ColorOS blocks disable-user; use 'auto' or 'limit'" | tee -a "$LOG_FILE"
            CNT_PROTECTED=$((CNT_PROTECTED + 1))
          else
            echo "    OK: $out" | tee -a "$LOG_FILE"
            CNT_OK=$((CNT_OK + 1))
          fi
        else
          echo "    FAIL: $out" | tee -a "$LOG_FILE"
          CNT_FAIL=$((CNT_FAIL + 1))
        fi
        ;;
      limit)
        if out=$(apply_limit_single "$pkg"); then
          echo "    OK: background restricted & force-stopped" | tee -a "$LOG_FILE"
          CNT_OK=$((CNT_OK + 1))
        else
          echo "    FAIL: $out" | tee -a "$LOG_FILE"
          CNT_FAIL=$((CNT_FAIL + 1))
        fi
        ;;
      suspend)
        record_undo "\$ADB_CMD shell \"pm unsuspend --user 0 $pkg >/dev/null 2>&1 || true\""
        if out=$(run_adb shell pm suspend --user 0 "$pkg" 2>&1); then
          echo "    OK: $out" | tee -a "$LOG_FILE"
          CNT_OK=$((CNT_OK + 1))
        else
          echo "    FAIL: $out" | tee -a "$LOG_FILE"
          CNT_FAIL=$((CNT_FAIL + 1))
        fi
        ;;
      mute)
        record_undo "\$ADB_CMD shell \"pm clear-permission-flags --user 0 $pkg android.permission.POST_NOTIFICATIONS user-fixed >/dev/null 2>&1 || true; pm grant --user 0 $pkg android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true\""
        if out=$(run_adb shell "pm revoke --user 0 $pkg android.permission.POST_NOTIFICATIONS 2>&1 || true; pm set-permission-flags --user 0 $pkg android.permission.POST_NOTIFICATIONS user-set user-fixed 2>&1 || true; echo muted" 2>&1); then
          echo "    OK: notifications silenced ($out)" | tee -a "$LOG_FILE"
          CNT_OK=$((CNT_OK + 1))
        else
          echo "    FAIL: $out" | tee -a "$LOG_FILE"
          CNT_FAIL=$((CNT_FAIL + 1))
        fi
        ;;
      uninstall)
        record_undo "\$ADB_CMD shell \"cmd package install-existing --user 0 $pkg >/dev/null 2>&1 || true\""
        if out=$(run_adb shell pm uninstall --user 0 "$pkg" 2>&1); then
          if [[ "$out" == *"only root can delete system app"* ]]; then
            echo "    [PROTECTED] $out -> ColorOS blocks system uninstall; use 'auto', 'freeze', or 'limit'" | tee -a "$LOG_FILE"
            CNT_PROTECTED=$((CNT_PROTECTED + 1))
          elif [[ "$out" == *"Failure"* ]]; then
            echo "    FAIL: $out" | tee -a "$LOG_FILE"
            CNT_FAIL=$((CNT_FAIL + 1))
          else
            echo "    OK: $out" | tee -a "$LOG_FILE"
            CNT_OK=$((CNT_OK + 1))
          fi
        else
          echo "    FAIL: $out" | tee -a "$LOG_FILE"
          CNT_FAIL=$((CNT_FAIL + 1))
        fi
        ;;
      restore)
        if out=$(run_adb shell "cmd package install-existing --user 0 $pkg >/dev/null 2>&1 || true; pm unsuspend --user 0 $pkg >/dev/null 2>&1 || true; pm enable $pkg >/dev/null 2>&1 || true; cmd appops set $pkg RUN_IN_BACKGROUND allow >/dev/null 2>&1 || true; cmd appops set $pkg RUN_ANY_IN_BACKGROUND allow >/dev/null 2>&1 || true; cmd appops set $pkg WAKE_LOCK allow >/dev/null 2>&1 || true; am set-standby-bucket $pkg active >/dev/null 2>&1 || true; pm clear-permission-flags --user 0 $pkg android.permission.POST_NOTIFICATIONS user-fixed >/dev/null 2>&1 || true; echo restored" 2>&1); then
          echo "    OK: restored ($pkg)" | tee -a "$LOG_FILE"
          CNT_OK=$((CNT_OK + 1))
        else
          echo "    FAIL: $out" | tee -a "$LOG_FILE"
          CNT_FAIL=$((CNT_FAIL + 1))
        fi
        ;;
    esac
  done
}

build_preset_plan() {
  local preset="$1"
  case "$preset" in
    conservative)
      PLAN=(
        "freeze:$PROFILES_DIR/01-l1-safe-freeze.txt"
        "limit:$PROFILES_DIR/02-l1-protected-limit.txt"
      )
      ;;
    balanced)
      PLAN=(
        "freeze:$PROFILES_DIR/01-l1-safe-freeze.txt"
        "limit:$PROFILES_DIR/02-l1-protected-limit.txt"
        "auto:$PROFILES_DIR/03-l2-feeds-and-browser.txt"
        "auto:$PROFILES_DIR/08-l2-misc-tools.txt"
      )
      ;;
    aggressive)
      PLAN=(
        "freeze:$PROFILES_DIR/01-l1-safe-freeze.txt"
        "limit:$PROFILES_DIR/02-l1-protected-limit.txt"
        "auto:$PROFILES_DIR/03-l2-feeds-and-browser.txt"
        "auto:$PROFILES_DIR/04-l2-app-market.txt"
        "auto:$PROFILES_DIR/05-l2-breeno-ai.txt"
        "auto:$PROFILES_DIR/06-l2-games-and-media.txt"
        "auto:$PROFILES_DIR/07-l2-oppo-ecosystem.txt"
        "auto:$PROFILES_DIR/08-l2-misc-tools.txt"
      )
      ;;
    *)
      echo "Error: unknown preset '$preset'. Use conservative | balanced | aggressive." >&2
      exit 1
      ;;
  esac
}

PLAN=()
ONLY_REVIVED=0
case "$MODE" in
  auto|freeze|limit|suspend|mute|uninstall|restore)
    if [[ ${#POSITIONAL[@]} -lt 1 ]]; then
      echo "Error: specify at least one profile file." >&2
      usage
      exit 1
    fi
    for p in "${POSITIONAL[@]}"; do
      PLAN+=("${MODE}:${p}")
    done
    ;;
  preset)
    [[ ${#POSITIONAL[@]} -ne 1 ]] && { echo "Error: specify preset name." >&2; exit 1; }
    build_preset_plan "${POSITIONAL[0]}"
    ;;
  reapply)
    [[ ${#POSITIONAL[@]} -ne 1 ]] && { echo "Error: specify preset name to reapply." >&2; exit 1; }
    build_preset_plan "${POSITIONAL[0]}"
    ONLY_REVIVED=1
    ;;
  restore-preset)
    [[ ${#POSITIONAL[@]} -ne 1 ]] && { echo "Error: specify preset name to restore." >&2; exit 1; }
    build_preset_plan "${POSITIONAL[0]}"
    RESTORE_PLAN=()
    for item in "${PLAN[@]}"; do
      RESTORE_PLAN+=("restore:${item#*:}")
    done
    PLAN=("${RESTORE_PLAN[@]}")
    ;;
  *)
    echo "Unknown mode/action: $MODE" >&2
    usage
    exit 1
    ;;
esac

check_device
load_dynamic_guards
INSTALLED_ALL=$(run_adb shell "pm list packages --user 0" | sed 's/^package://' | tr -d '\r')

if [[ "$ONLY_REVIVED" -eq 1 ]]; then
  CURRENT_DISABLED=$(run_adb shell "pm list packages --user 0 -d" | sed 's/^package://' | tr -d '\r')
  CURRENT_RUNNING=$(run_adb shell "ps -A -o NAME" | tr -d '\r')
fi

CAL_LABEL="Compatible Mode"
if [[ "$MODEL" == "$FLAGSHIP_MODEL" ]]; then
  CAL_LABEL="Flagship Calibrated"
fi

echo "Target device  : $BRAND $MODEL ($FORM_FACTOR | $CAL_LABEL)"
echo "Cellular guard : $([[ "$HAS_CELLULAR" -eq 1 ]] && echo "ACTIVE (Phone/Cellular telephony locked)" || echo "Wi-Fi Only Tablet")"
echo "Dynamic guards : ${DYNAMIC_PROTECTED[*]:-(none)}"
if [[ "$EXECUTE" -eq 0 ]]; then
  echo "Mode           : DRY-RUN (add --execute to apply)"
else
  echo "Mode           : EXECUTE"
  echo "Creating pre-operation snapshot & exact rollback script..."
  "$ROOT_DIR/scripts/snapshot.sh"
  init_rollback_script
fi

for item in "${PLAN[@]}"; do
  act="${item%%:*}"
  prof="${item#*:}"
  apply_profile "$act" "$prof" "$ONLY_REVIVED"
done

if [[ "$EXECUTE" -eq 1 ]]; then
  echo "echo 'Rollback completed.'" >> "$ROLLBACK_FILE"
  echo "---"
  echo "Summary: ok=${CNT_OK}, auto_fallback=${CNT_FALLBACK}, protected=${CNT_PROTECTED}, redline_blocked=${CNT_BLOCKED}, skipped=${CNT_SKIPPED}, failed=${CNT_FAIL}"
  echo "Log saved     : $LOG_FILE"
  echo "Exact rollback: $ROLLBACK_FILE"
fi
