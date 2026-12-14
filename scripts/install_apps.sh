#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APPS_JSON="$ROOT_DIR/profiles/recommended-apps.json"
CACHE_DIR="$ROOT_DIR/local-snapshots/apk-cache"

usage() {
  cat <<'EOF'
CleanYourDroid — Official Open-Source App Installer

Usage:
  ./scripts/install_apps.sh --list
  ./scripts/install_apps.sh <app_id1> [app_id2 ...] [--execute] [--allow-any-device]

Downloads official release APKs directly from GitHub Releases / official project mirrors
and installs them via `adb install -r`. Default mode is safe DRY-RUN preview.
EOF
}

if [[ $# -lt 1 || "$1" == "-h" || "$1" == "--help" ]]; then
  usage
  exit 0
fi

if [[ "$1" == "--list" || "$1" == "list" ]]; then
  python3 - "$APPS_JSON" <<'PY'
import json, sys
for app in json.load(open(sys.argv[1], encoding="utf-8")):
    src = app.get("repo") or app.get("homepage") or app.get("url")
    desc = app.get("short") or app.get("tip", "")
    print(f"  {app['id']:12s}  {app['name']:12s}  ({app['category']})  {desc[:36]}  [{src}]")
PY
  exit 0
fi

EXECUTE=0
ALLOW_ANY_DEVICE=0
IDS=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --execute) EXECUTE=1 ;;
    --allow-any-device) ALLOW_ANY_DEVICE=1 ;;
    *) IDS+=("$1") ;;
  esac
  shift
done

[[ ${#IDS[@]} -lt 1 ]] && { usage; exit 1; }

run_adb() {
  if [[ -n "${ADB_SERIAL:-}" ]]; then
    adb -s "$ADB_SERIAL" "$@"
  else
    adb "$@"
  fi
}

MODEL=$(run_adb shell getprop ro.product.model | tr -d '\r')
BRAND=$(run_adb shell getprop ro.product.brand | tr -d '\r')
OPLUS_ROM=$(run_adb shell getprop ro.build.version.oplusrom | tr -d '\r')
BRAND_LC=$(echo "$BRAND" | tr '[:upper:]' '[:lower:]')
if [[ "$ALLOW_ANY_DEVICE" -eq 0 && -z "$OPLUS_ROM" && ! "$BRAND_LC" =~ ^(oppo|oneplus|realme|oplus)$ ]]; then
  echo "Error: connected device is '$BRAND $MODEL'. Pass --allow-any-device to override." >&2
  exit 1
fi

mkdir -p "$CACHE_DIR"

python3 - "$APPS_JSON" "$CACHE_DIR" "$EXECUTE" "${ADB_SERIAL:-}" "${IDS[@]}" <<'PY'
import json, re, subprocess, sys, urllib.request
from pathlib import Path

apps = {a["id"]: a for a in json.load(open(sys.argv[1], encoding="utf-8"))}
cache_dir = Path(sys.argv[2])
execute = sys.argv[3] == "1"
serial = sys.argv[4]
target_ids = sys.argv[5:]

def adb_cmd(args):
    base = ["adb"] + (["-s", serial] if serial else []) + args
    return subprocess.run(base, capture_output=True, text=True)

installed_out = adb_cmd(["shell", "pm list packages --user 0"]).stdout
installed = {l.replace("package:", "").strip() for l in installed_out.splitlines() if l.strip()}

def resolve_download_url(app):
    if app["source"] == "direct-url":
        return app["url"], Path(app["url"]).name
    if app["source"] == "github-release":
        api = f"https://api.github.com/repos/{app['repo']}/releases/latest"
        req = urllib.request.Request(api, headers={"User-Agent": "cleanyourdroid"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            rel = json.loads(resp.read().decode("utf-8"))
        pat = re.compile(app["assetRegex"])
        for asset in rel.get("assets", []):
            if pat.search(asset["name"]):
                return asset["browser_download_url"], asset["name"]
        for asset in rel.get("assets", []):
            if asset["name"].endswith(".apk"):
                return asset["browser_download_url"], asset["name"]
    raise RuntimeError(f"No matching APK asset found for {app['id']}")

for app_id in target_ids:
    if app_id not in apps:
        print(f"[SKIP] Unknown app id: {app_id}")
        continue
    app = apps[app_id]
    already = app["pkg"] in installed
    if not execute:
        status = "already installed" if already else "will download & install"
        print(f"[DRY-RUN] {app['name']} ({app['pkg']}) -> {status} from {app.get('repo') or app.get('url')}")
        continue
    if already:
        print(f"[OK - ALREADY INSTALLED] {app['name']} ({app['pkg']})")
        continue
    try:
        url, fname = resolve_download_url(app)
        dest = cache_dir / fname
        if not dest.exists():
            print(f"[DOWNLOAD] {app['name']} <- {url}")
            req = urllib.request.Request(url, headers={"User-Agent": "cleanyourdroid"})
            with urllib.request.urlopen(req, timeout=120) as resp, open(dest, "wb") as f:
                while chunk := resp.read(65536):
                    f.write(chunk)
        print(f"[INSTALL] {app['name']} ({dest.name})...")
        res = adb_cmd(["install", "-r", str(dest)])
        if res.returncode == 0 and "Success" in res.stdout:
            print(f"  OK: {app['name']} installed")
        else:
            print(f"  FAIL: {res.stdout.strip()} {res.stderr.strip()}")
    except Exception as exc:
        print(f"  FAIL ({app['name']}): {exc}")
PY
