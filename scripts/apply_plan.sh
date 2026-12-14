#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ $# -lt 1 ]]; then
  echo "Usage: ./scripts/apply_plan.sh <path/to/approved-plan.json> [--execute] [--allow-any-device]" >&2
  exit 1
fi

PLAN_FILE="$1"
shift

EXTRA_ARGS=()
while [[ $# -gt 0 ]]; do
  EXTRA_ARGS+=("$1")
  shift
done

if [[ ! -f "$PLAN_FILE" ]]; then
  echo "Error: plan file not found: $PLAN_FILE" >&2
  exit 1
fi

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

python3 - "$PLAN_FILE" "$TMP_DIR" <<'PY'
import json, sys, pathlib
plan = json.load(open(sys.argv[1], encoding="utf-8"))
out_dir = pathlib.Path(sys.argv[2])

by_act = {}
for item in plan.get("packageOps", []):
    act = item.get("action", "skip")
    pkg = item.get("pkg", "").strip()
    if act != "skip" and pkg:
        by_act.setdefault(act, []).append(pkg)

for act, pkgs in by_act.items():
    (out_dir / f"ops-{act}.txt").write_text("\n".join(pkgs) + "\n", encoding="utf-8")

(out_dir / "tweaks.txt").write_text(" ".join(plan.get("tweaks", [])), encoding="utf-8")
(out_dir / "maintain.txt").write_text(
    ("dexopt" if plan.get("maintainDexopt") else ("quick" if plan.get("maintain") else "none")),
    encoding="utf-8",
)
(out_dir / "clean_apks.txt").write_text("1" if plan.get("cleanApks") else "0", encoding="utf-8")
(out_dir / "dpi.txt").write_text(str(plan.get("dpi") or ""), encoding="utf-8")
(out_dir / "gms.txt").write_text(str(plan.get("gms") or ""), encoding="utf-8")
(out_dir / "dns.txt").write_text(str(plan.get("dns") or ""), encoding="utf-8")
(out_dir / "install_apps.txt").write_text(" ".join(plan.get("installApps", [])), encoding="utf-8")
(out_dir / "tool_action.txt").write_text(str(plan.get("toolAction") or ""), encoding="utf-8")
PY

echo "Executing approved plan: $PLAN_FILE"

TOOL_ACTION=$(cat "$TMP_DIR/tool_action.txt")
if [[ "$TOOL_ACTION" == "restore-all" ]]; then
  "$ROOT_DIR/scripts/apply.sh" restore-preset aggressive ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
  exit 0
elif [[ "$TOOL_ACTION" == "reapply" ]]; then
  "$ROOT_DIR/scripts/apply.sh" reapply conservative ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
  exit 0
elif [[ "$TOOL_ACTION" == "wireless" ]]; then
  "$ROOT_DIR/scripts/tweaks.sh" wireless ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
  exit 0
fi

for f in "$TMP_DIR"/ops-*.txt; do
  [[ -f "$f" ]] || continue
  base=$(basename "$f" .txt)
  act="${base#ops-}"
  "$ROOT_DIR/scripts/apply.sh" "$act" "$f" ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
done

TWEAKS=$(cat "$TMP_DIR/tweaks.txt")
if [[ -n "$TWEAKS" ]]; then
  # shellcheck disable=SC2086
  "$ROOT_DIR/scripts/tweaks.sh" apply $TWEAKS ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
fi

DPI=$(cat "$TMP_DIR/dpi.txt")
if [[ -n "$DPI" ]]; then
  "$ROOT_DIR/scripts/tweaks.sh" dpi "$DPI" ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
fi

GMS=$(cat "$TMP_DIR/gms.txt")
if [[ -n "$GMS" ]]; then
  "$ROOT_DIR/scripts/tweaks.sh" gms "$GMS" ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
fi

DNS=$(cat "$TMP_DIR/dns.txt")
if [[ -n "$DNS" ]]; then
  "$ROOT_DIR/scripts/tweaks.sh" dns "$DNS" ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
fi

MAINT=$(cat "$TMP_DIR/maintain.txt")
if [[ "$MAINT" == "dexopt" ]]; then
  "$ROOT_DIR/scripts/tweaks.sh" maintain --dexopt ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
elif [[ "$MAINT" == "quick" ]]; then
  "$ROOT_DIR/scripts/tweaks.sh" maintain ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
fi

if [[ "$(cat "$TMP_DIR/clean_apks.txt")" == "1" ]]; then
  "$ROOT_DIR/scripts/tweaks.sh" clean-apks ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
fi

APPS=$(cat "$TMP_DIR/install_apps.txt")
if [[ -n "$APPS" ]]; then
  # shellcheck disable=SC2086
  "$ROOT_DIR/scripts/install_apps.sh" $APPS ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}
fi
