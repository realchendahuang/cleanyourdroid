#!/usr/bin/env python3
"""
CleanYourDroid — Cross-Platform Pure-Python ADB Engine (Windows / macOS / Linux)

Zero third-party dependencies (Python 3.9+ stdlib only) and ZERO bash dependency.
Handles:
  - Cross-platform ADB executable discovery (PATH + common Windows/macOS/Linux SDK paths)
  - Multi-device enumeration & per-serial command scoping
  - Sub-second live device telemetry (no slow dumpsys meminfo; bulk settings list)
  - Automatic form-factor detection (phone / wifi-tablet / cellular-tablet) & 4-layer redline guards
  - Native streaming execution for packages, tweaks, DPI, GMS, DNS, maintenance, APK installs
  - Single atomic rollback per execution session (rollback-*.json + Unix .sh mirror)
"""

from __future__ import annotations

import datetime
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile
from pathlib import Path
from typing import Any, Callable

ROOT_DIR = Path(__file__).resolve().parent.parent
PROFILES_DIR = ROOT_DIR / "profiles"
DATA_DIR = ROOT_DIR / "data"
SNAP_DIR = ROOT_DIR / "local-snapshots"
FLAGSHIP_MODEL = "OPD2515"

CELLULAR_PROTECTED: set[str] = {
    "com.android.phone",
    "com.android.mms",
    "com.android.incallui",
    "com.android.server.telecom",
    "com.android.stk",
    "com.oplus.dialer",
    "com.ted.number",
    "com.oppo.ctautoregist",
    "com.oplus.beidouservice",
    "com.oplus.voice.crs",
    "com.coloros.remoteguardservice",
    "com.oplus.vdc",
    "com.oplus.blacklistapp",
    "com.oplus.virtualcomm",
}

WILDCARD_REDLINE_SUBSTRINGS = ("overlay", "rro")
CELLULAR_WILDCARD_SUBSTRINGS = ("telecom", "telephony", "qti.ims")

STRICT_PKG_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+$")
SAFE_ROLLBACK_RE = re.compile(r"^rollback-[A-Za-z0-9_.-]+\.(json|sh)$")

# Exact setting pairs for each tweak id: list of (namespace, key, target_value, restore_value)
TWEAK_SETTINGS: dict[str, list[tuple[str, str, str, str]]] = {
    "anim": [
        ("global", "window_animation_scale", "0.5", "1.0"),
        ("global", "transition_animation_scale", "0.5", "1.0"),
        ("global", "animator_duration_scale", "0.5", "1.0"),
    ],
    "privacy-scan": [
        ("global", "wifi_scan_always_enabled", "0", "1"),
        ("global", "ble_scan_always_enabled", "0", "1"),
        ("global", "upload_apk_enable", "0", "1"),
        ("global", "oplus_customize_apk_prescan_switch", "0", "1"),
        ("global", "oplus_customize_system_stable_plan_switch", "0", "1"),
        ("system", "oplus_customize_cta_user_experience", "0", "1"),
        ("system", "is_mcs_upload", "0", "1"),
        ("secure", "operator_service_improve_plan", "0", "1"),
    ],
    "ad-quiet": [
        ("secure", "recommend_notification_status", "0", "1"),
        ("system", "keyguard_apk_show_pictorial", "0", "1"),
    ],
    "tablet-multitask": [
        ("global", "enable_non_resizable_multi_window", "1", "0"),
    ],
    "freezer": [
        ("global", "cached_apps_freezer", "enabled", "default"),
    ],
    "touch": [
        ("secure", "long_press_timeout", "250", "400"),
        ("secure", "multi_press_timeout", "250", "300"),
    ],
    "phantom": [
        ("global", "settings_enable_monitor_phantom_procs", "false", "true"),
    ],
    "no-blur": [
        ("global", "disable_window_blurs", "1", "0"),
    ],
    "mobile-standby": [
        ("global", "mobile_data_always_on", "0", "1"),
    ],
    "force-peak-hz": [
        ("system", "min_refresh_rate", "120.0", "0.0"),
        ("system", "peak_refresh_rate", "120.0", "120.0"),
    ],
    "aggressive-doze": [
        ("global", "app_standby_enabled", "1", "1"),
        ("global", "forced_app_standby_enabled", "1", "0"),
    ],
}

QUICKAPP_CATALOG: list[dict[str, Any]] = [
    {
        "pkg": "com.oppo.instant.local.service",
        "brand": "OPPO / OnePlus / realme",
        "name": "快应用本地服务",
        "nameEn": "Quick App Local Service",
        "safeDefault": True,
        "note": "安全挂起，不影响负一屏快递详情。",
        "noteEn": "Safe to suspend without affecting Breeno Feed parcel cards.",
    },
    {
        "pkg": "com.nearme.instant.card",
        "brand": "OPPO / OnePlus / realme",
        "name": "快应用卡片服务",
        "nameEn": "Quick App Cards",
        "safeDefault": True,
        "note": "安全挂起，不影响负一屏快递详情。",
        "noteEn": "Safe to suspend without breaking parcel details.",
    },
    {
        "pkg": "com.nearme.instant.platform",
        "brand": "OPPO / OnePlus / realme",
        "name": "快应用平台（hap:// 路由）",
        "nameEn": "Quick App Platform (hap://)",
        "safeDefault": False,
        "note": "彻底拦截 hap:// 广告强跳必挂，但会使 ColorOS 负一屏快递「查看全部」打不开；默认保留，选择「彻底全拦」即一并挂起。",
        "noteEn": "Blocks all hap:// ad jumps, but breaks ColorOS Feed parcel detail links. Kept by default; use 'Block All' to suspend it too.",
    },
    {
        "pkg": "com.miui.hybrid",
        "brand": "Xiaomi / Redmi / POCO",
        "name": "小米快应用服务框架",
        "nameEn": "Xiaomi Quick App Framework",
        "safeDefault": True,
        "note": "安全挂起，彻底拦截广告跳转小米快应用。",
        "noteEn": "Safe to suspend; blocks ad redirects into Xiaomi Quick Apps.",
    },
    {
        "pkg": "com.miui.hybrid.accessory",
        "brand": "Xiaomi / Redmi / POCO",
        "name": "小米快应用辅助组件",
        "nameEn": "Xiaomi Quick App Accessory",
        "safeDefault": True,
        "note": "安全挂起，停止快应用后台拉起。",
        "noteEn": "Safe to suspend background Quick App helper.",
    },
    {
        "pkg": "com.vivo.hybrid",
        "brand": "vivo / iQOO",
        "name": "vivo 快应用引擎",
        "nameEn": "vivo Quick App Engine",
        "safeDefault": True,
        "note": "安全挂起，拦截 hap:// 广告跳转。",
        "noteEn": "Safe to suspend; blocks hap:// ad redirects.",
    },
    {
        "pkg": "com.hihonor.quickengine",
        "brand": "Honor",
        "name": "荣耀快应用引擎",
        "nameEn": "Honor Quick App Engine",
        "safeDefault": True,
        "note": "安全挂起，拦截广告跳转荣耀快应用。",
        "noteEn": "Safe to suspend; blocks Honor Quick App ad redirects.",
    },
    {
        "pkg": "com.huawei.fastapp",
        "brand": "Honor / Huawei",
        "name": "快应用中心",
        "nameEn": "Fast App Center",
        "safeDefault": True,
        "note": "安全挂起，拦截旧版快应用广告跳转。",
        "noteEn": "Safe to suspend legacy Fast App ad redirects.",
    },
    {
        "pkg": "com.meizu.flyme.hybrid",
        "brand": "Meizu",
        "name": "魅族快应用框架",
        "nameEn": "Meizu Quick App Framework",
        "safeDefault": True,
        "note": "安全挂起，拦截广告跳转魅族快应用。",
        "noteEn": "Safe to suspend Meizu Quick App ad redirects.",
    },
]

SUSPECT_BLOAT_RE = re.compile(
    r"(^|\.)(ads?|adservice|adsolution|analytics|telemetry|metrics|tracker|tracking|"
    r"bugreport|feedback|hybrid|quickapp|fastapp|promo|retaildemo|demomode|partner|"
    r"oaid|msa|pictorial|magazine|beacon|geofence|appselector|pushsdk|wallpaper.*carousel)(\.|$)",
    re.IGNORECASE,
)

TWEAK_SETTINGS_UNIVERSAL: dict[str, list[tuple[str, str, str, str]]] = {
    "privacy-scan": [
        ("global", "wifi_scan_always_enabled", "0", "1"),
        ("global", "ble_scan_always_enabled", "0", "1"),
        ("global", "send_action_app_error", "0", "1"),
    ],
    "ad-quiet": [
        ("secure", "limit_ad_tracking", "1", "0"),
    ],
}


def tweak_pairs_for(tw_id: str, is_oplus: bool) -> list[tuple[str, str, str, str]]:
    if not is_oplus and tw_id in TWEAK_SETTINGS_UNIVERSAL:
        return TWEAK_SETTINGS_UNIVERSAL[tw_id]
    return TWEAK_SETTINGS.get(tw_id) or []


PRESET_PROFILE_SPECS: dict[str, list[tuple[str, str]]] = {
    "conservative": [
        ("freeze", "01-l1-safe-freeze.txt"),
        ("limit", "02-l1-protected-limit.txt"),
        ("auto", "10-android-universal-bloat.txt"),
        ("auto", "11-xiaomi-ads-telemetry.txt"),
        ("auto", "13-samsung-ads-carrier.txt"),
    ],
    "balanced": [
        ("freeze", "01-l1-safe-freeze.txt"),
        ("limit", "02-l1-protected-limit.txt"),
        ("auto", "03-l2-feeds-and-browser.txt"),
        ("auto", "08-l2-misc-tools.txt"),
        ("auto", "10-android-universal-bloat.txt"),
        ("auto", "11-xiaomi-ads-telemetry.txt"),
        ("auto", "13-samsung-ads-carrier.txt"),
        ("auto", "15-vivo-originos-bloat.txt"),
        ("auto", "16-honor-meizu-bloat.txt"),
        ("auto", "17-android-tv-bloat.txt"),
    ],
    "aggressive": [
        ("freeze", "01-l1-safe-freeze.txt"),
        ("limit", "02-l1-protected-limit.txt"),
        ("auto", "03-l2-feeds-and-browser.txt"),
        ("auto", "04-l2-app-market.txt"),
        ("auto", "05-l2-breeno-ai.txt"),
        ("auto", "06-l2-games-and-media.txt"),
        ("auto", "07-l2-oppo-ecosystem.txt"),
        ("auto", "08-l2-misc-tools.txt"),
        ("auto", "10-android-universal-bloat.txt"),
        ("auto", "11-xiaomi-ads-telemetry.txt"),
        ("auto", "12-xiaomi-bloat-feeds.txt"),
        ("auto", "13-samsung-ads-carrier.txt"),
        ("auto", "14-samsung-bixby-apps.txt"),
        ("auto", "15-vivo-originos-bloat.txt"),
        ("auto", "16-honor-meizu-bloat.txt"),
        ("auto", "17-android-tv-bloat.txt"),
    ],
}

COMMON_THIRD_PARTY_NAMES: dict[str, str] = {
    "com.tencent.mm": "微信 / WeChat",
    "com.tencent.mobileqq": "QQ",
    "com.eg.android.AlipayGphone": "支付宝 / Alipay",
    "tv.danmaku.bili": "哔哩哔哩 / Bilibili",
    "com.xingin.xhs": "小红书 / REDnote",
    "com.ss.android.ugc.aweme": "抖音 / Douyin",
    "com.taobao.taobao": "淘宝 / Taobao",
    "com.jingdong.app.mall": "京东 / JD",
    "com.xunmeng.pinduoduo": "拼多多",
    "com.zhihu.android": "知乎",
    "com.netease.cloudmusic": "网易云音乐",
    "com.tencent.qqmusic": "QQ 音乐",
    "com.microsoft.emmx": "Microsoft Edge",
    "com.android.chrome": "Google Chrome",
    "org.mozilla.firefox": "Firefox",
    "org.localsend.localsend_app": "LocalSend",
    "moe.shizuku.privileged.api": "Shizuku",
    "org.samo_lego.canta": "Canta",
    "org.videolan.vlc": "VLC",
    "org.koreader.launcher": "KOReader",
    "com.termux": "Termux",
    "com.bytedance.android.doubaoime": "豆包输入法",
    "com.sohu.inputmethod.sogou": "搜狗输入法",
    "com.google.android.inputmethod.latin": "Gboard",
    "org.telegram.messenger": "Telegram",
    "com.twitter.android": "X (Twitter)",
    "com.google.android.youtube": "YouTube",
    "com.openai.chatgpt": "ChatGPT",
    "com.lark.feishu": "飞书 / Lark",
    "com.ss.android.lark": "飞书 / Lark",
    "com.tencent.wework": "企业微信",
    "com.alibaba.android.rimet": "钉钉",
    "com.tencent.wemeet.app": "腾讯会议",
    "com.follow.clash": "FlClash",
    "com.github.kr328.clash": "Clash",
    "com.coolapk.market": "酷安 / Coolapk",
    "com.dragon.read": "番茄小说",
    "com.tencent.weread": "微信读书",
    "com.notion.id": "Notion",
    "md.obsidian": "Obsidian",
    "com.spotify.music": "Spotify",
    "com.netflix.mediaclient": "Netflix",
    "com.discord": "Discord",
}

_ADB_BIN_CACHE: str | None = None

OFFICIAL_PLATFORM_TOOLS_URLS: dict[str, str] = {
    "Windows": "https://dl.google.com/android/repository/platform-tools-latest-windows.zip",
    "Darwin": "https://dl.google.com/android/repository/platform-tools-latest-darwin.zip",
    "Linux": "https://dl.google.com/android/repository/platform-tools-latest-linux.zip",
}


def reset_adb_cache() -> None:
    global _ADB_BIN_CACHE
    _ADB_BIN_CACHE = None


def find_adb_binary() -> str:
    """Locate adb / adb.exe cleanly across Windows, macOS, and Linux."""
    global _ADB_BIN_CACHE
    if _ADB_BIN_CACHE and Path(_ADB_BIN_CACHE).exists():
        return _ADB_BIN_CACHE

    env_adb = os.environ.get("ADB_PATH")
    if env_adb and Path(env_adb).exists():
        _ADB_BIN_CACHE = env_adb
        return env_adb

    found = shutil.which("adb")
    if found:
        _ADB_BIN_CACHE = found
        return found

    home = Path.home()
    candidates: list[Path] = []
    if platform.system() == "Windows":
        local_app = Path(os.environ.get("LOCALAPPDATA", home / "AppData" / "Local"))
        candidates.extend([
            SNAP_DIR / "platform-tools" / "adb.exe",
            ROOT_DIR / "platform-tools" / "adb.exe",
            local_app / "Android" / "Sdk" / "platform-tools" / "adb.exe",
            Path("C:/platform-tools/adb.exe"),
            Path("C:/adb/adb.exe"),
        ])
    elif platform.system() == "Darwin":
        candidates.extend([
            SNAP_DIR / "platform-tools" / "adb",
            ROOT_DIR / "platform-tools" / "adb",
            home / "Library" / "Android" / "sdk" / "platform-tools" / "adb",
            Path("/opt/homebrew/bin/adb"),
            Path("/usr/local/bin/adb"),
        ])
    else:
        candidates.extend([
            SNAP_DIR / "platform-tools" / "adb",
            ROOT_DIR / "platform-tools" / "adb",
            home / "Android" / "Sdk" / "platform-tools" / "adb",
            Path("/usr/bin/adb"),
            Path("/usr/local/bin/adb"),
        ])

    for cand in candidates:
        if cand.exists():
            _ADB_BIN_CACHE = str(cand)
            return _ADB_BIN_CACHE
    return "adb"


def install_official_adb(force: bool = False) -> dict[str, Any]:
    """Download and extract Google's official Android Platform-Tools (~6 MB) into local-snapshots/platform-tools/."""
    sys_name = platform.system()
    url = OFFICIAL_PLATFORM_TOOLS_URLS.get(sys_name)
    if not url:
        return {"ok": False, "error": f"Unsupported OS for auto-install: {sys_name}"}

    if not force:
        reset_adb_cache()
        existing = find_adb_binary()
        rc, ver = run_adb(["version"], timeout=5)
        if rc == 0 and "Android Debug Bridge" in ver:
            return {
                "ok": True,
                "alreadyInstalled": True,
                "adbBin": existing,
                "version": ver.splitlines()[0].strip(),
                "os": sys_name,
            }

    SNAP_DIR.mkdir(parents=True, exist_ok=True)
    tmp_zip = SNAP_DIR / f"platform-tools-{sys_name.lower()}.zip.tmp"
    snap_root = SNAP_DIR.resolve()
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "cleanyourdroid"})
        with urllib.request.urlopen(req, timeout=90) as resp, open(tmp_zip, "wb") as f:
            while chunk := resp.read(65536):
                f.write(chunk)

        with open(tmp_zip, "rb") as f:
            magic = f.read(4)
        if magic != b"PK\x03\x04":
            return {"ok": False, "error": "Downloaded archive is not a valid ZIP file"}

        with zipfile.ZipFile(tmp_zip, "r") as zf:
            for member in zf.infolist():
                dest = (snap_root / member.filename).resolve()
                if snap_root not in dest.parents and dest != snap_root:
                    return {"ok": False, "error": f"Blocked unsafe archive path: {member.filename}"}
            zf.extractall(snap_root)

        exe_name = "adb.exe" if sys_name == "Windows" else "adb"
        adb_path = snap_root / "platform-tools" / exe_name
        if not adb_path.exists():
            return {"ok": False, "error": f"Extracted archive missing {exe_name}"}

        if sys_name != "Windows":
            for tool_name in ("adb", "fastboot", "etc1tool", "hprof-conv", "mke2fs", "sqlite3"):
                tp = snap_root / "platform-tools" / tool_name
                if tp.exists():
                    tp.chmod(0o755)

        reset_adb_cache()
        global _ADB_BIN_CACHE
        _ADB_BIN_CACHE = str(adb_path)
        rc, ver = run_adb(["version"], timeout=8)
        if rc != 0:
            return {"ok": False, "error": f"ADB installed at {adb_path} but failed to launch: {ver}"}

        return {
            "ok": True,
            "alreadyInstalled": False,
            "adbBin": str(adb_path),
            "version": ver.splitlines()[0].strip() if ver else "adb ready",
            "os": sys_name,
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
    finally:
        tmp_zip.unlink(missing_ok=True)


def _subprocess_kwargs() -> dict[str, Any]:
    """Prevent flashing console windows on Windows."""
    if platform.system() == "Windows":
        si = subprocess.STARTUPINFO()
        si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        return {"startupinfo": si, "creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0)}
    return {}


def run_adb(args: list[str], serial: str | None = None, timeout: int = 12) -> tuple[int, str]:
    cmd = [find_adb_binary()]
    if serial:
        cmd.extend(["-s", serial])
    cmd.extend(args)
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            **_subprocess_kwargs(),
        )
        out = (proc.stdout or "") + (("\n" + proc.stderr) if (proc.stderr and proc.returncode != 0) else "")
        return proc.returncode, out.strip()
    except FileNotFoundError:
        return 127, "adb binary not found. Install Android Platform-Tools and ensure adb is on PATH."
    except Exception as exc:
        return 1, str(exc)


def run_adb_bytes(args: list[str], serial: str | None = None, timeout: int = 12) -> tuple[int, bytes]:
    cmd = [find_adb_binary()]
    if serial:
        cmd.extend(["-s", serial])
    cmd.extend(args)
    try:
        proc = subprocess.run(cmd, capture_output=True, timeout=timeout, **_subprocess_kwargs())
        return proc.returncode, proc.stdout
    except Exception:
        return 1, b""


def probe_adb_connection() -> dict[str, Any]:
    """Inspect ADB binary availability plus both authorized & unauthorized devices."""
    adb_bin = find_adb_binary()
    rc, out = run_adb(["devices", "-l"], timeout=6)
    if rc == 127 or "adb binary not found" in out.lower():
        return {
            "adbReady": False,
            "adbBin": adb_bin,
            "connectionStatus": "adb-missing",
            "devices": [],
            "unauthorizedCount": 0,
        }
    if rc != 0:
        return {
            "adbReady": False,
            "adbBin": adb_bin,
            "connectionStatus": "adb-missing",
            "devices": [],
            "unauthorizedCount": 0,
        }
    devices: list[dict[str, str]] = []
    unauth = 0
    for line in out.splitlines()[1:]:
        parts = line.split()
        if len(parts) < 2:
            continue
        state = parts[1]
        if state == "unauthorized":
            unauth += 1
            continue
        if state != "device":
            continue
        serial = parts[0]
        kv: dict[str, str] = {}
        for tok in parts[2:]:
            if ":" in tok:
                k, v = tok.split(":", 1)
                kv[k] = v
        transport = "wifi" if re.match(r"^\d+\.\d+\.\d+\.\d+:\d+$", serial) else "usb"
        devices.append({
            "serial": serial,
            "model": kv.get("model", serial),
            "device": kv.get("device", ""),
            "transport": transport,
        })
    if devices:
        status = "connected"
    elif unauth > 0:
        status = "unauthorized"
    else:
        status = "no-device"
    return {
        "adbReady": True,
        "adbBin": adb_bin,
        "connectionStatus": status,
        "devices": devices,
        "unauthorizedCount": unauth,
    }


def list_adb_devices() -> list[dict[str, str]]:
    """Return all authorized online ADB devices with model & transport metadata."""
    return probe_adb_connection()["devices"]


def friendly_third_party_name(pkg: str) -> str:
    if pkg in COMMON_THIRD_PARTY_NAMES:
        return COMMON_THIRD_PARTY_NAMES[pkg]
    parts = [p for p in pkg.split(".") if p not in {"com", "org", "net", "cn", "io", "app", "android", "mobile"}]
    if not parts:
        return pkg
    if len(parts) == 1:
        return parts[0].replace("_", " ").title()
    return " ".join(p.replace("_", " ").title() for p in parts[-2:])


def load_static_redline() -> set[str]:
    p = PROFILES_DIR / "redline-do-not-touch.txt"
    out: set[str] = set()
    if not p.exists():
        return out
    for raw in p.read_text(encoding="utf-8").splitlines():
        s = raw.split("#", 1)[0].strip()
        if s:
            out.add(s)
    return out


def is_package_redlined(pkg: str, static_redline: set[str], dynamic_guards: set[str], has_cellular: bool) -> tuple[bool, str]:
    low = pkg.lower()
    if pkg.startswith("com.android.providers.") or any(sub in low for sub in WILDCARD_REDLINE_SUBSTRINGS):
        return True, "wildcard system resource/provider guard"
    if has_cellular:
        if pkg in CELLULAR_PROTECTED or any(sub in low for sub in CELLULAR_WILDCARD_SUBSTRINGS):
            return True, "cellular/telephony protection"
    if pkg in static_redline:
        return True, "profiles/redline-do-not-touch.txt"
    if pkg in dynamic_guards:
        return True, "active device role"
    return False, ""


def list_local_snapshots() -> list[dict[str, Any]]:
    if not SNAP_DIR.exists():
        return []
    entries: list[dict[str, Any]] = []

    # 1. Cross-platform atomic JSON rollbacks (primary) + legacy .sh rollbacks
    seen_stems: set[str] = set()
    for p in list(SNAP_DIR.glob("rollback-*.json")) + list(SNAP_DIR.glob("rollback-*.sh")):
        try:
            st = p.stat()
            if p.suffix == ".sh" and p.stem in seen_stems:
                continue
            if p.suffix == ".json":
                seen_stems.add(p.stem)
                data = json.loads(p.read_text(encoding="utf-8", errors="ignore"))
                cmds = len(data.get("ops") or [])
                summary = data.get("summary") or p.name
                kind = data.get("kind", "session")
                created = data.get("createdAt") or datetime.datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
            else:
                text = p.read_text(encoding="utf-8", errors="ignore")
                cmds = sum(1 for l in text.splitlines() if "$ADB_CMD" in l)
                m_ts = re.search(r"(\d{8}-\d{6})", p.name)
                ts_str = m_ts.group(1) if m_ts else ""
                created = (
                    f"{ts_str[0:4]}-{ts_str[4:6]}-{ts_str[6:8]} {ts_str[9:11]}:{ts_str[11:13]}:{ts_str[13:15]}"
                    if len(ts_str) == 15
                    else datetime.datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
                )
                summary = p.name
                kind = "tweaks" if "tweaks" in p.name else "packages"
            entries.append({
                "file": p.name,
                "kind": kind,
                "canRollback": True,
                "createdAt": created,
                "sortKey": st.st_mtime,
                "commands": cmds,
                "summary": summary,
            })
        except Exception:
            continue

    # 2. Read-only state baselines / snapshots
    for pattern in ("snapshot-*-disabled.txt", "baseline-*-disabled.txt"):
        for p in SNAP_DIR.glob(pattern):
            try:
                st = p.stat()
                dis_cnt = sum(1 for l in p.read_text(encoding="utf-8", errors="ignore").splitlines() if l.strip())
                m_ts = re.search(r"(\d{8}-\d{6})", p.name)
                ts_str = m_ts.group(1) if m_ts else ""
                created = (
                    f"{ts_str[0:4]}-{ts_str[4:6]}-{ts_str[6:8]} {ts_str[9:11]}:{ts_str[11:13]}:{ts_str[13:15]}"
                    if len(ts_str) == 15
                    else datetime.datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
                )
                entries.append({
                    "file": p.name,
                    "kind": "baseline" if p.name.startswith("baseline-") else "snapshot",
                    "canRollback": False,
                    "createdAt": created,
                    "sortKey": st.st_mtime,
                    "commands": dis_cnt,
                    "summary": p.name,
                })
            except Exception:
                continue

    entries.sort(key=lambda x: x["sortKey"], reverse=True)
    for e in entries:
        e.pop("sortKey", None)
    return entries[:24]


def create_snapshot(serial: str | None = None) -> dict[str, Any]:
    """Cross-platform pure-Python --user 0 five-file baseline snapshot."""
    SNAP_DIR.mkdir(parents=True, exist_ok=True)
    script = (
        'echo "===META===";'
        'echo "model=$(getprop ro.product.model)";'
        'echo "coloros=$(getprop ro.build.version.oplusrom)";'
        'echo "===ALL==="; pm list packages --user 0 -f;'
        'echo "===SYS==="; pm list packages --user 0 -s | sed "s/^package://";'
        'echo "===TP==="; pm list packages --user 0 -3 | sed "s/^package://";'
        'echo "===EN==="; pm list packages --user 0 -e | sed "s/^package://";'
        'echo "===DIS==="; pm list packages --user 0 -d | sed "s/^package://";'
    )
    rc, raw = run_adb(["shell", script], serial=serial, timeout=15)
    if rc != 0:
        return {"ok": False, "error": raw[:200]}

    sections: dict[str, list[str]] = {}
    cur = ""
    for line in raw.replace("\r", "").splitlines():
        if line.startswith("===") and line.endswith("==="):
            cur = line.strip("=")
            sections[cur] = []
        elif cur:
            sections[cur].append(line)

    meta = {}
    for l in sections.get("META", []):
        if "=" in l:
            k, v = l.split("=", 1)
            meta[k.strip()] = v.strip()
    model = re.sub(r"[^A-Za-z0-9._-]", "_", meta.get("model") or "device")
    ts = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    prefix = SNAP_DIR / f"snapshot-{model}-{ts}"

    mapping = {
        "all-packages": sorted(l for l in sections.get("ALL", []) if l.strip()),
        "system": sorted(l for l in sections.get("SYS", []) if l.strip()),
        "thirdparty": sorted(l for l in sections.get("TP", []) if l.strip()),
        "enabled": sorted(l for l in sections.get("EN", []) if l.strip()),
        "disabled": sorted(l for l in sections.get("DIS", []) if l.strip()),
    }
    for suffix, lines in mapping.items():
        (Path(f"{prefix}-{suffix}.txt")).write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")

    return {
        "ok": True,
        "prefix": str(prefix.relative_to(ROOT_DIR)),
        "counts": {k: len(v) for k, v in mapping.items()},
    }


def quick_benchmark_probe(serial: str | None = None) -> dict[str, Any]:
    """Sub-200ms metrics probe used before/after execution for the Scorecard."""
    script = (
        'echo "mem_total=$(awk \'/^MemTotal:/ {print int($2/1024)}\' /proc/meminfo)";'
        'echo "mem_avail=$(awk \'/^MemAvailable:/ {print int($2/1024)}\' /proc/meminfo)";'
        'echo "disabled=$(pm list packages --user 0 -d | wc -l)";'
        'echo "procs=$(ps -A | wc -l)";'
        'echo "crashes=$(logcat -d -t 60 2>/dev/null | grep -cE \'FATAL EXCEPTION|ANR in \' || true)";'
    )
    rc, raw = run_adb(["shell", script], serial=serial, timeout=10)
    out = {"memTotalMb": 0, "memAvailableMb": 0, "disabledCount": 0, "procCount": 0, "crashCount": 0}
    if rc != 0:
        return out
    for line in raw.replace("\r", "").splitlines():
        if "=" not in line:
            continue
        k, v = line.split("=", 1)
        v = v.strip()
        if not v.isdigit():
            continue
        iv = int(v)
        if k == "mem_total":
            out["memTotalMb"] = iv
        elif k == "mem_avail":
            out["memAvailableMb"] = iv
        elif k == "disabled":
            out["disabledCount"] = iv
        elif k == "procs":
            out["procCount"] = iv
        elif k == "crashes":
            out["crashCount"] = iv
    return out


def collect_live_device_state(serial: str | None = None) -> dict[str, Any]:
    """
    Ultra-fast (~0.4s) cross-platform live device telemetry collector.
    Replaces slow dumpsys meminfo (-2.7s) and 19x settings get loop (-0.9s) with
    /proc/meminfo + 3 bulk settings list calls.
    """
    probe = probe_adb_connection()
    devices = probe["devices"]
    host_os = platform.system().lower()
    if not devices:
        return {
            "connected": False,
            "adbReady": probe["adbReady"],
            "connectionStatus": probe["connectionStatus"],
            "unauthorizedCount": probe["unauthorizedCount"],
            "hostOs": host_os,
            "devices": [],
            "activeSerial": "",
            "error": "No authorized ADB device detected",
            "snapshots": list_local_snapshots(),
        }

    online_serials = [d["serial"] for d in devices]
    target_serial = serial if (serial and serial in online_serials) else online_serials[0]

    # Single round-trip batched shell query (fast: ~350–500ms total!)
    shell_script = r"""
echo "===PROPS==="
echo "market_name=$(getprop ro.vendor.oplus.market.name)"
echo "market_alt=$(getprop ro.product.marketname)"
echo "brand=$(getprop ro.product.brand)"
echo "manufacturer=$(getprop ro.product.manufacturer)"
echo "model=$(getprop ro.product.model)"
echo "device=$(getprop ro.product.device)"
echo "android=$(getprop ro.build.version.release)"
echo "sdk=$(getprop ro.build.version.sdk)"
echo "coloros=$(getprop ro.build.version.oplusrom)"
echo "hyperos=$(getprop ro.mi.os.version.name)"
echo "miui=$(getprop ro.miui.ui.version.name)"
echo "oneui=$(getprop ro.build.version.oneui)"
echo "vivo_os=$(getprop ro.vivo.os.version)"
echo "magicos=$(getprop ro.build.version.magic)"
echo "build=$(getprop ro.build.display.id)"
echo "locale=$(getprop persist.sys.locale)"
echo "perm_monitor=$(getprop persist.sys.permission.enable)"
echo "characteristics=$(getprop ro.build.characteristics)"
echo "device_type=$(getprop ro.oplus.image.system_ext.device_type)"
echo "carrier=$(getprop ro.carrier)"
echo "baseband=$(getprop ro.baseband)"
echo "gsm_baseband=$(getprop gsm.version.baseband)"
echo "noril=$(getprop ro.radio.noril)"
echo "soc=$(getprop ro.soc.model)"
echo "chipname=$(getprop ro.hardware.chipname)"
echo "board_platform=$(getprop ro.board.platform)"
echo "===ROLES==="
echo "launcher=$(cmd role get-role-holders android.app.role.HOME 2>/dev/null | awk '{print $1}')"
echo "browser=$(cmd role get-role-holders android.app.role.BROWSER 2>/dev/null | awk '{print $1}')"
echo "dialer=$(cmd role get-role-holders android.app.role.DIALER 2>/dev/null | awk '{print $1}')"
echo "sms=$(cmd role get-role-holders android.app.role.SMS 2>/dev/null | awk '{print $1}')"
echo "webview=$(dumpsys webviewupdate 2>/dev/null | grep 'Current WebView package' | sed -E 's/.*\(([^,]+),.*/\1/')"
echo "===MEM==="
grep -E "^(MemTotal|MemAvailable):" /proc/meminfo
echo "===DISK==="
df -h /data 2>/dev/null | tail -n 1
echo "===INSTALLED==="
pm list packages --user 0 | sed 's/^package://'
echo "===SYSTEM==="
pm list packages --user 0 -s | sed 's/^package://'
echo "===THIRDPARTY==="
pm list packages --user 0 -3 | sed 's/^package://'
echo "===DISABLED==="
pm list packages --user 0 -d | sed 's/^package://'
echo "===PS==="
ps -A -o NAME,RSS 2>/dev/null
echo "===SET_GLOBAL==="
settings list global 2>/dev/null | grep -E "^(window_animation_scale|transition_animation_scale|animator_duration_scale|wifi_scan_always_enabled|ble_scan_always_enabled|send_action_app_error|upload_apk_enable|oplus_customize_apk_prescan_switch|oplus_customize_system_stable_plan_switch|enable_non_resizable_multi_window|cached_apps_freezer|settings_enable_monitor_phantom_procs|disable_window_blurs|mobile_data_always_on|app_standby_enabled|forced_app_standby_enabled|private_dns_mode|private_dns_specifier|battery_tip_health_baseline_soh)="
echo "===SET_SYSTEM==="
settings list system 2>/dev/null | grep -E "^(oplus_customize_cta_user_experience|is_mcs_upload|keyguard_apk_show_pictorial|peak_refresh_rate|min_refresh_rate)="
echo "===SET_SECURE==="
settings list secure 2>/dev/null | grep -E "^(default_input_method|long_press_timeout|multi_press_timeout|operator_service_improve_plan|recommend_notification_status|limit_ad_tracking)="
echo "===PROTECTED_APPOPS==="
for p in com.oplus.cosa com.oplus.gleanerservice com.nearme.instant.platform com.nearme.instant.card com.heytap.openid; do
  op=$(appops get "$p" RUN_ANY_IN_BACKGROUND 2>/dev/null | tr '\n' ' ')
  echo "${p}=${op}"
done
echo "===QUICKAPP_SUSP==="
for p in com.oppo.instant.local.service com.nearme.instant.card com.nearme.instant.platform com.miui.hybrid com.miui.hybrid.accessory com.vivo.hybrid com.hihonor.quickengine com.huawei.fastapp com.meizu.flyme.hybrid; do
  if pm path --user 0 "$p" >/dev/null 2>&1; then
    susp=$(dumpsys package "$p" 2>/dev/null | grep -m1 "suspended=true" || true)
    echo "${p}=$([ -n "$susp" ] && echo 1 || echo 0)"
  fi
done
echo "===EXTRAS==="
wm density 2>/dev/null | tr '\n' '|' | sed 's/^/density=/'
echo ""
wm size 2>/dev/null | tr '\n' '|' | sed 's/^/size=/'
echo ""
echo "wifi_ip=$(ip route 2>/dev/null | awk '/wlan0/ {for(i=1;i<=NF;i++) if($i=="src") print $(i+1)}' | head -n 1)"
echo "uptime=$(awk '{print int($1)}' /proc/uptime 2>/dev/null)"
apk_stats=$(find /sdcard/Download -maxdepth 2 -type f -name '*.apk' -exec stat -c %s {} + 2>/dev/null | awk '{c++; s+=$1} END {printf "%d %d", c+0, int(s/1048576)}')
echo "download_apks=${apk_stats:-0 0}"
echo "===BATTERY==="
dumpsys battery 2>/dev/null | grep -E "level:|status:|temperature:|voltage:|Charge counter:|Battery current *:|AC powered:|USB powered:|Wireless powered:" | sed 's/^ *//'
"""
    rc, raw = run_adb(["shell", shell_script], serial=target_serial, timeout=12)
    if rc != 0:
        return {
            "connected": False,
            "hostOs": host_os,
            "devices": devices,
            "activeSerial": target_serial,
            "error": f"ADB state read failed: {raw[:200]}",
            "snapshots": list_local_snapshots(),
        }

    sections: dict[str, list[str]] = {}
    cur = ""
    for line in raw.replace("\r", "").splitlines():
        if line.startswith("===") and line.endswith("==="):
            cur = line.strip("=")
            sections[cur] = []
        elif cur:
            sections[cur].append(line)

    def kv(name: str) -> dict[str, str]:
        out: dict[str, str] = {}
        for l in sections.get(name, []):
            if "=" in l:
                k, v = l.split("=", 1)
                out[k.strip()] = v.strip()
        return out

    props = kv("PROPS")
    roles = kv("ROLES")
    set_g = kv("SET_GLOBAL")
    set_s = kv("SET_SYSTEM")
    set_sec = kv("SET_SECURE")

    if set_sec.get("default_input_method"):
        roles["ime"] = set_sec["default_input_method"].split("/", 1)[0]

    settings: dict[str, str] = {}
    for k, v in set_g.items():
        settings[f"global.{k}"] = v
    for k, v in set_s.items():
        settings[f"system.{k}"] = v
    for k, v in set_sec.items():
        settings[f"secure.{k}"] = v

    if not props.get("market_name") and props.get("market_alt"):
        props["market_name"] = props["market_alt"]

    brand_lc = (props.get("brand") or "").lower()
    mfg_lc = (props.get("manufacturer") or "").lower()
    is_oplus = bool(props.get("coloros")) or brand_lc in {"oppo", "oneplus", "realme", "oplus"} or mfg_lc in {"oppo", "oneplus", "realme", "oplus"}

    if is_oplus:
        vendor_family = "oplus"
        os_display = f"ColorOS {props['coloros']}" if props.get("coloros") else f"Android {props.get('android', '?')}"
    elif props.get("hyperos") or props.get("miui") or brand_lc in {"xiaomi", "redmi", "poco"}:
        vendor_family = "xiaomi"
        os_display = f"HyperOS {props['hyperos']}" if props.get("hyperos") else (f"MIUI {props['miui']}" if props.get("miui") else f"Android {props.get('android', '?')}")
    elif props.get("oneui") or brand_lc == "samsung" or mfg_lc == "samsung":
        vendor_family = "samsung"
        ou = props.get("oneui", "")
        if ou.isdigit() and int(ou) >= 10000:
            v_num = int(ou)
            os_display = f"One UI {v_num // 10000}.{(v_num % 10000) // 100}"
        else:
            os_display = f"One UI / Android {props.get('android', '?')}"
    elif props.get("vivo_os") or brand_lc in {"vivo", "iqoo"}:
        vendor_family = "vivo"
        os_display = f"OriginOS {props['vivo_os']}" if props.get("vivo_os") else f"Android {props.get('android', '?')}"
    elif props.get("magicos") or brand_lc in {"honor", "huawei"}:
        vendor_family = "honor"
        os_display = f"MagicOS {props['magicos']}" if props.get("magicos") else f"Android {props.get('android', '?')}"
    elif brand_lc == "meizu" or mfg_lc == "meizu":
        vendor_family = "meizu"
        os_display = f"Flyme / Android {props.get('android', '?')}"
    else:
        vendor_family = "aosp"
        os_display = f"Android {props.get('android', '?')}"

    perm_unlocked = (props.get("perm_monitor") == "false") if is_oplus else True

    refresh_raw_pre = set_s.get("peak_refresh_rate", "120")
    peak_hz_pre = float(refresh_raw_pre) if re.match(r"^\d+(\.\d+)?$", refresh_raw_pre or "") else 120.0

    # Compute which tweaks are already active on the connected device!
    active_tweaks: list[str] = []
    for tw_id in TWEAK_SETTINGS:
        if tw_id == "force-peak-hz":
            min_raw = set_s.get("min_refresh_rate", "")
            try:
                if min_raw and float(min_raw) >= max(90.0, peak_hz_pre - 2.0):
                    active_tweaks.append(tw_id)
            except Exception:
                pass
            continue
        pairs = tweak_pairs_for(tw_id, is_oplus)
        all_match = bool(pairs)
        for ns, key, target, _ in pairs:
            val = settings.get(f"{ns}.{key}", "")
            if tw_id == "anim":
                try:
                    if abs(float(val) - float(target)) > 0.05:
                        all_match = False
                except Exception:
                    all_match = False
            elif val != target:
                all_match = False
        if all_match:
            active_tweaks.append(tw_id)

    installed_set = {l.strip() for l in sections.get("INSTALLED", []) if l.strip()}
    system_set = {l.strip() for l in sections.get("SYSTEM", []) if l.strip()}
    third_party_set = sorted({l.strip() for l in sections.get("THIRDPARTY", []) if l.strip()})
    disabled_set = sorted({l.strip() for l in sections.get("DISABLED", []) if l.strip()})
    counts = {
        "total": len(installed_set),
        "system": len(system_set),
        "third_party": len(third_party_set),
        "disabled": len(disabled_set),
        "enabled": max(0, len(installed_set) - len(disabled_set)),
    }
    appops = kv("PROTECTED_APPOPS")

    extras = kv("EXTRAS")
    density_nums = re.findall(r"(\d+)", extras.get("density", ""))
    physical_dpi = int(density_nums[0]) if density_nums else 420
    current_dpi = int(density_nums[-1]) if density_nums else physical_dpi

    size_matches = re.findall(r"(\d+x\d+)", extras.get("size", ""))
    screen_size = size_matches[-1] if size_matches else "1680x2520"
    sz_m = re.match(r"(\d+)x(\d+)", screen_size)
    sw_px = min(int(sz_m.group(1)), int(sz_m.group(2))) if sz_m else 1680
    lw_px = max(int(sz_m.group(1)), int(sz_m.group(2))) if sz_m else 2520
    smallest_dp = round(sw_px * 160 / max(physical_dpi, 120))
    aspect_ls = lw_px / max(sw_px, 1)

    chars = props.get("characteristics", "").lower()
    dev_type = props.get("device_type", "").lower()
    carrier = props.get("carrier", "").lower()
    baseband = props.get("baseband", "").lower()
    gsm_bb = props.get("gsm_baseband", "")
    noril = props.get("noril", "").lower()

    explicit_tv = ("tv" in chars.split(",")) or ("television" in chars) or ("com.google.android.tvlauncher" in installed_set) or ("com.google.android.apps.tv.launcherx" in installed_set) or ("com.mitv.tvhome" in installed_set)
    explicit_tablet = ("tablet" in chars) or ("tablet" in dev_type)
    is_foldable = (not explicit_tv) and (not explicit_tablet) and (smallest_dp >= 580) and (aspect_ls < 1.28)
    is_tablet = (not explicit_tv) and (explicit_tablet or ((smallest_dp >= 600) and (aspect_ls >= 1.28)))
    is_wifi_only = (carrier == "wifi-only") or (baseband == "apq") or ("Virtual RILD" in gsm_bb) or (noril in {"yes", "true"})
    if explicit_tv:
        form_factor = "tv"
        has_cellular = False
    elif is_foldable:
        form_factor = "foldable"
        has_cellular = not is_wifi_only
    elif is_tablet and is_wifi_only:
        form_factor = "wifi-tablet"
        has_cellular = False
    elif is_tablet:
        form_factor = "cellular-tablet"
        has_cellular = True
    else:
        form_factor = "phone"
        has_cellular = True

    running_mb: dict[str, int] = {}
    for l in sections.get("PS", []):
        parts = l.split()
        if len(parts) >= 2 and parts[1].isdigit():
            proc_name = parts[0].split(":")[0]
            running_mb[proc_name] = running_mb.get(proc_name, 0) + (int(parts[1]) // 1024)

    mem_total_mb = 0
    mem_avail_mb = 0
    for l in sections.get("MEM", []):
        if l.startswith("MemTotal:"):
            m = re.search(r"(\d+)", l)
            if m:
                mem_total_mb = int(m.group(1)) // 1024
        elif l.startswith("MemAvailable:"):
            m = re.search(r"(\d+)", l)
            if m:
                mem_avail_mb = int(m.group(1)) // 1024

    disk_line = (sections.get("DISK") or [""])[0]
    disk_parts = disk_line.split()
    disk = (
        {"size": disk_parts[1], "used": disk_parts[2], "avail": disk_parts[3], "pct": disk_parts[4]}
        if len(disk_parts) >= 5
        else {}
    )

    bat_raw: dict[str, str] = {}
    for l in sections.get("BATTERY", []):
        if ":" in l:
            k, v = l.split(":", 1)
            bat_raw[k.strip()] = v.strip()
    bat_level = int(bat_raw["level"]) if bat_raw.get("level", "").isdigit() else None
    bat_temp = round(int(bat_raw["temperature"]) / 10.0, 1) if bat_raw.get("temperature", "").isdigit() else None
    bat_charging = (
        (bat_raw.get("USB powered") == "true")
        or (bat_raw.get("AC powered") == "true")
        or (bat_raw.get("Wireless powered") == "true")
        or (bat_raw.get("status") == "2")
    )
    bat_voltage = int(bat_raw["voltage"]) if bat_raw.get("voltage", "").isdigit() else None
    bat_current_raw = bat_raw.get("Battery current", "")
    bat_current_ma = int(bat_current_raw) if re.match(r"^-?\d+$", bat_current_raw) else None
    bat_power_w = (
        round((bat_voltage * abs(bat_current_ma)) / 1_000_000.0, 1)
        if (bat_voltage and bat_current_ma is not None and abs(bat_current_ma) > 0)
        else None
    )
    cc_raw = bat_raw.get("Charge counter", "")
    bat_mah = int(cc_raw) // 1000 if cc_raw.isdigit() else None
    soh_raw = set_g.get("battery_tip_health_baseline_soh", "")
    bat_soh = int(soh_raw) if soh_raw.isdigit() else None

    uptime_sec = int(extras["uptime"]) if extras.get("uptime", "").isdigit() else 0
    refresh_raw = set_s.get("peak_refresh_rate", "120")
    refresh_hz = int(float(refresh_raw)) if re.match(r"^\d+(\.\d+)?$", refresh_raw or "") else 120

    apk_parts = (extras.get("download_apks") or "0 0").split()
    download_apks = {
        "count": int(apk_parts[0]) if len(apk_parts) >= 1 and apk_parts[0].isdigit() else 0,
        "sizeMb": int(apk_parts[1]) if len(apk_parts) >= 2 and apk_parts[1].isdigit() else 0,
    }

    apps_file = PROFILES_DIR / "recommended-apps.json"
    rec_pkgs = {a["pkg"] for a in json.loads(apps_file.read_text(encoding="utf-8"))} if apps_file.exists() else set()
    installed_recommended = sorted(installed_set & rec_pkgs)
    gms_enabled = ("com.google.android.gms" in installed_set) and ("com.google.android.gms" not in disabled_set)

    dynamic_guards = sorted({v for v in roles.values() if v and v != "null"})
    cellular_guards = sorted(CELLULAR_PROTECTED) if has_cellular else []

    third_party_apps = [
        {
            "pkg": pkg,
            "name": friendly_third_party_name(pkg),
            "runningMb": running_mb.get(pkg, 0),
            "protected": pkg in dynamic_guards,
        }
        for pkg in third_party_set
    ]
    third_party_apps.sort(key=lambda x: (-x["runningMb"], x["name"].lower()))

    qa_susp = kv("QUICKAPP_SUSP")
    quick_apps: list[dict[str, Any]] = []
    for item in QUICKAPP_CATALOG:
        pkg = item["pkg"]
        if pkg in installed_set or pkg in qa_susp:
            quick_apps.append({
                **item,
                "suspended": qa_susp.get(pkg) == "1",
                "disabled": pkg in disabled_set,
                "runningMb": running_mb.get(pkg, 0),
                "appopsLimited": "ignore" in (appops.get(pkg) or ""),
            })

    return {
        "connected": True,
        "adbReady": True,
        "adbBin": probe["adbBin"],
        "connectionStatus": "connected",
        "unauthorizedCount": probe["unauthorizedCount"],
        "hostOs": host_os,
        "devices": devices,
        "activeSerial": target_serial,
        "checkedAt": datetime.datetime.now().isoformat(timespec="seconds"),
        "props": props,
        "formFactor": form_factor,
        "hasCellular": has_cellular,
        "isOplus": is_oplus,
        "vendorFamily": vendor_family,
        "osDisplay": os_display,
        "permUnlocked": perm_unlocked,
        "isFlagship": props.get("model") == FLAGSHIP_MODEL,
        "roles": roles,
        "dynamicGuards": dynamic_guards,
        "cellularGuards": cellular_guards,
        "counts": counts,
        "memory": {"totalMb": mem_total_mb, "availableMb": mem_avail_mb},
        "disk": disk,
        "battery": {
            "level": bat_level,
            "tempC": bat_temp,
            "charging": bat_charging,
            "soh": bat_soh,
            "chargeCounterMah": bat_mah,
            "voltageMv": bat_voltage,
            "currentMa": bat_current_ma,
            "powerW": bat_power_w,
        },
        "display": {
            "size": screen_size,
            "physicalDpi": physical_dpi,
            "dpi": current_dpi,
            "smallestDp": smallest_dp,
            "refreshHz": refresh_hz,
        },
        "soc": props.get("soc") or props.get("chipname") or props.get("board_platform") or "",
        "uptimeSec": uptime_sec,
        "disabledPackages": disabled_set,
        "installedPackages": sorted(installed_set),
        "installedCount": len(installed_set),
        "installedRecommended": installed_recommended,
        "thirdPartyApps": third_party_apps,
        "gmsEnabled": gms_enabled,
        "currentDpi": current_dpi,
        "physicalDpi": physical_dpi,
        "wifiIp": extras.get("wifi_ip", ""),
        "privateDnsSpecifier": set_g.get("private_dns_specifier", ""),
        "downloadApks": download_apks,
        "runningMb": running_mb,
        "settings": settings,
        "activeTweaks": active_tweaks,
        "protectedAppops": appops,
        "quickApps": quick_apps,
        "snapshots": list_local_snapshots(),
        "hasPendingPlan": (SNAP_DIR / "approved-plan.json").exists(),
        "isTargetModel": props.get("model") == FLAGSHIP_MODEL,
    }


def _parse_profile_pkgs(fname: str) -> list[str]:
    p = PROFILES_DIR / fname
    if not p.exists():
        return []
    pkgs: list[str] = []
    for raw in p.read_text(encoding="utf-8").splitlines():
        s = raw.split("#", 1)[0].strip()
        if s and STRICT_PKG_RE.match(s):
            pkgs.append(s)
    return pkgs


def _write_atomic_rollback(
    kind: str,
    model: str,
    ops: list[dict[str, Any]],
    summary: str,
) -> tuple[str, str]:
    """
    Write ONE single atomic rollback bundle for the entire session:
      - rollback-<ts>-<kind>.json (cross-platform Win/Mac/Linux native Python executor)
      - rollback-<ts>-<kind>.sh   (human-readable Unix mirror)
    """
    SNAP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    stem = f"rollback-{ts}-{kind}"
    json_path = SNAP_DIR / f"{stem}.json"
    sh_path = SNAP_DIR / f"{stem}.sh"

    record = {
        "schemaVersion": 1,
        "kind": kind,
        "model": model,
        "createdAt": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "summary": summary,
        "ops": ops,
    }
    json_path.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    sh_lines = [
        "#!/usr/bin/env bash",
        f"# Auto-generated atomic rollback ({ts}) on {model}: {summary}",
        "set -euo pipefail",
        'ADB_CMD="adb"',
        '[[ -n "${ADB_SERIAL:-}" ]] && ADB_CMD="adb -s $ADB_SERIAL"',
        f'echo "Rolling back {stem}..."',
    ]
    for op in reversed(ops):
        sh_lines.append(_undo_op_to_sh(op))
    sh_lines.append('echo "Rollback completed."')
    sh_path.write_text("\n".join(sh_lines) + "\n", encoding="utf-8")
    try:
        sh_path.chmod(0o755)
    except Exception:
        pass
    return json_path.name, sh_path.name


def _undo_op_to_sh(op: dict[str, Any]) -> str:
    t = op.get("type")
    if t == "enable":
        return f'$ADB_CMD shell "pm enable {op["pkg"]} >/dev/null 2>&1 || true"'
    if t == "unsuspend":
        return f'$ADB_CMD shell "pm unsuspend --user 0 {op["pkg"]} >/dev/null 2>&1 || true"'
    if t == "install-existing":
        return f'$ADB_CMD shell "cmd package install-existing --user 0 {op["pkg"]} >/dev/null 2>&1 || true"'
    if t == "allow-bg":
        p = op["pkg"]
        return f'$ADB_CMD shell "cmd appops set {p} RUN_IN_BACKGROUND allow >/dev/null 2>&1 || true; cmd appops set {p} RUN_ANY_IN_BACKGROUND allow >/dev/null 2>&1 || true; cmd appops set {p} WAKE_LOCK allow >/dev/null 2>&1 || true; am set-standby-bucket {p} active >/dev/null 2>&1 || true"'
    if t == "unmute":
        p = op["pkg"]
        return f'$ADB_CMD shell "pm clear-permission-flags --user 0 {p} android.permission.POST_NOTIFICATIONS user-fixed >/dev/null 2>&1 || true; pm grant --user 0 {p} android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true"'
    if t == "setting-put":
        val = str(op["val"]).replace("'", "")
        return f"$ADB_CMD shell settings put {op['ns']} {op['key']} '{val}'"
    if t == "setting-del":
        return f"$ADB_CMD shell settings delete {op['ns']} {op['key']}"
    if t == "device-config-del":
        return f"$ADB_CMD shell device_config delete {op['ns']} {op['key']}"
    if t == "dpi-reset":
        return "$ADB_CMD shell wm density reset"
    if t == "dpi-set":
        return f"$ADB_CMD shell wm density {int(op['dpi'])}"
    if t == "disable-user":
        return f'$ADB_CMD shell "pm disable-user --user 0 {op["pkg"]} >/dev/null 2>&1 || true"'
    return "# unknown op"


def _run_undo_op(op: dict[str, Any], serial: str | None) -> tuple[bool, str]:
    t = op.get("type")
    if t == "enable":
        rc, out = run_adb(["shell", "pm", "enable", op["pkg"]], serial=serial)
        return rc == 0, f"enable {op['pkg']}: {out}"
    if t == "unsuspend":
        rc, out = run_adb(["shell", "pm", "unsuspend", "--user", "0", op["pkg"]], serial=serial)
        return rc == 0, f"unsuspend {op['pkg']}: {out}"
    if t == "install-existing":
        rc, out = run_adb(["shell", "cmd", "package", "install-existing", "--user", "0", op["pkg"]], serial=serial)
        return rc == 0, f"install-existing {op['pkg']}: {out}"
    if t == "allow-bg":
        p = op["pkg"]
        cmd = (
            f"cmd appops set {p} RUN_IN_BACKGROUND allow 2>/dev/null || true; "
            f"cmd appops set {p} RUN_ANY_IN_BACKGROUND allow 2>/dev/null || true; "
            f"cmd appops set {p} WAKE_LOCK allow 2>/dev/null || true; "
            f"am set-standby-bucket {p} active 2>/dev/null || true"
        )
        rc, out = run_adb(["shell", cmd], serial=serial)
        return rc == 0, f"allow-bg {p}"
    if t == "unmute":
        p = op["pkg"]
        cmd = (
            f"pm clear-permission-flags --user 0 {p} android.permission.POST_NOTIFICATIONS user-fixed 2>/dev/null || true; "
            f"pm grant --user 0 {p} android.permission.POST_NOTIFICATIONS 2>/dev/null || true"
        )
        rc, out = run_adb(["shell", cmd], serial=serial)
        return rc == 0, f"unmute {p}"
    if t == "setting-put":
        rc, out = run_adb(["shell", "settings", "put", op["ns"], op["key"], str(op["val"])], serial=serial)
        return rc == 0, f"settings {op['ns']}.{op['key']} -> {op['val']}"
    if t == "setting-del":
        rc, out = run_adb(["shell", "settings", "delete", op["ns"], op["key"]], serial=serial)
        return rc == 0, f"delete {op['ns']}.{op['key']}"
    if t == "device-config-del":
        rc, out = run_adb(["shell", "device_config", "delete", op["ns"], op["key"]], serial=serial)
        return rc == 0, f"device_config delete {op['ns']}.{op['key']}"
    if t == "dpi-reset":
        rc, out = run_adb(["shell", "wm", "density", "reset"], serial=serial)
        return rc == 0, "wm density reset"
    if t == "dpi-set":
        rc, out = run_adb(["shell", "wm", "density", str(int(op["dpi"]))], serial=serial)
        return rc == 0, f"wm density {op['dpi']}"
    if t == "disable-user":
        rc, out = run_adb(["shell", "pm", "disable-user", "--user", "0", op["pkg"]], serial=serial)
        return rc == 0, f"disable {op['pkg']}: {out}"
    return False, f"unsupported undo op: {t}"


def _resolve_recommended_download(app: dict[str, Any]) -> tuple[str, str]:
    if app.get("source") == "direct-url":
        return app["url"], Path(app["url"]).name
    if app.get("source") == "github-release":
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
    raise RuntimeError(f"No matching APK asset for {app.get('id')}")


def execute_plan_native(
    plan: dict[str, Any],
    serial: str | None,
    emit: Callable[[str, int], None],
    dry_run: bool = False,
) -> dict[str, Any]:
    """
    Pure-Python cross-platform execution engine for approved plans.
    Runs natively on Windows, macOS, and Linux, producing ONE atomic rollback file.
    """
    device = collect_live_device_state(serial=serial)
    if not device.get("connected"):
        emit("[ERROR] No authorized ADB device connected.", 100)
        return {"ok": False, "rollbackFiles": []}

    target_serial = device["activeSerial"]
    model = device.get("props", {}).get("model", "device")
    has_cellular = bool(device.get("hasCellular", True))
    static_redline = load_static_redline()
    dynamic_guards = set(device.get("dynamicGuards") or [])
    installed_set = set(device.get("installedPackages") or [])
    disabled_set = set(device.get("disabledPackages") or [])
    running_mb = device.get("runningMb") or {}
    cur_settings = device.get("settings") or {}
    physical_dpi = int(device.get("physicalDpi") or 420)
    current_dpi = int(device.get("currentDpi") or physical_dpi)

    undo_ops: list[dict[str, Any]] = []
    ok_all = True

    def record_undo(op: dict[str, Any]) -> None:
        undo_ops.append(op)

    emit(f"Target: {device.get('props', {}).get('brand', '')} {model} ({device.get('formFactor')}) | Serial: {target_serial}", 10)
    if not dry_run:
        emit("Creating pre-execution baseline snapshot...", 14)
        snap = create_snapshot(serial=target_serial)
        if snap.get("ok"):
            emit(f"Snapshot saved: {snap['prefix']}", 18)

    # 1. Handle standalone tool actions
    tool_action = plan.get("toolAction") or ""
    if tool_action == "wireless":
        ip = device.get("wifiIp", "")
        emit(f"=== [wireless] Device Wi-Fi IP: {ip or 'not connected'} ===", 40)
        if not dry_run:
            rc, out = run_adb(["tcpip", "5555"], serial=target_serial)
            ok_all = rc == 0
            emit(f"adb tcpip 5555 -> {out or 'OK'}", 85)
            if ip:
                emit(f"Ready! Run: adb connect {ip}:5555", 92)
        return {"ok": ok_all, "rollbackFiles": []}

    if tool_action in {"quickapp-off", "quickapp-off-all", "quickapp-on"}:
        qa_list = device.get("quickApps") or []
        if not qa_list:
            emit("No Quick App components detected on this device.", 90)
            return {"ok": True, "rollbackFiles": []}
        emit(f"=== [{tool_action}] Quick App Shield ({len(qa_list)} detected) ===", 25)
        for idx, qa in enumerate(qa_list, 1):
            pkg = qa["pkg"]
            pct = min(90, 25 + int((idx / len(qa_list)) * 62))
            if tool_action == "quickapp-on":
                if dry_run:
                    emit(f"  [DRY-RUN] unsuspend {pkg}", pct)
                else:
                    rc, out = run_adb(["shell", f"pm unsuspend --user 0 {pkg} 2>/dev/null || true; pm enable {pkg} 2>/dev/null || true"], serial=target_serial)
                    emit(f"  [{'OK - RESTORED' if rc == 0 else 'WARN'}] {pkg} ({qa['name']})", pct)
            else:
                if tool_action == "quickapp-off" and not qa.get("safeDefault", True):
                    emit(f"  [KEPT FOR FEED PARCELS] {pkg} ({qa['name']})", pct)
                    continue
                if dry_run:
                    emit(f"  [DRY-RUN] suspend + force-stop {pkg}", pct)
                else:
                    record_undo({"type": "unsuspend", "pkg": pkg})
                    rc, out = run_adb(["shell", f"pm suspend --user 0 {pkg} && am force-stop {pkg}"], serial=target_serial)
                    if rc != 0:
                        ok_all = False
                    emit(f"  [{'OK - SUSPENDED' if rc == 0 else 'WARN'}] {pkg} ({qa['name']}): {out[:100]}", pct)
        rollback_files: list[str] = []
        if not dry_run and undo_ops:
            rb_json, rb_sh = _write_atomic_rollback(tool_action, model, undo_ops, f"{tool_action} ({len(undo_ops)} quickapp undo ops)")
            rollback_files.append(rb_json)
            emit(f"Atomic rollback saved: {rb_json} (Unix mirror: {rb_sh})", 95)
        return {"ok": ok_all, "rollbackFiles": rollback_files}

    if tool_action in {"restore-all", "reapply"}:
        specs = PRESET_PROFILE_SPECS["aggressive" if tool_action == "restore-all" else "conservative"]
        pkg_ops: list[dict[str, str]] = []
        for act, fname in specs:
            for pkg in _parse_profile_pkgs(fname):
                pkg_ops.append({"pkg": pkg, "action": "restore" if tool_action == "restore-all" else act})
        only_revived = tool_action == "reapply"
    else:
        pkg_ops = list(plan.get("packageOps") or [])
        only_revived = False

    # Count total work units for smooth progress bar
    tweaks = list(plan.get("tweaks") or [])
    install_ids = list(plan.get("installApps") or [])
    qa_mode = str(plan.get("quickAppMode") or "").strip()
    qa_targets = [
        qa for qa in (device.get("quickApps") or [])
        if qa_mode in {"safe", "all"}
        and not qa.get("suspended")
        and not qa.get("disabled")
        and (qa_mode == "all" or qa.get("safeDefault", True))
    ]
    total_units = max(
        1,
        len(pkg_ops)
        + len(qa_targets)
        + len(tweaks)
        + len(install_ids)
        + (1 if plan.get("dpi") else 0)
        + (1 if plan.get("gms") else 0)
        + (1 if plan.get("dns") else 0)
        + (1 if plan.get("maintain") else 0)
        + (1 if plan.get("cleanApks") else 0),
    )
    done_units = 0

    def step_pct() -> int:
        return min(92, 18 + int((done_units / total_units) * 72))

    def apply_limit(pkg: str) -> tuple[bool, str]:
        record_undo({"type": "allow-bg", "pkg": pkg})
        cmd = (
            f"cmd appops set {pkg} RUN_IN_BACKGROUND ignore && "
            f"cmd appops set {pkg} RUN_ANY_IN_BACKGROUND ignore && "
            f"(cmd appops set {pkg} WAKE_LOCK ignore 2>/dev/null || true) && "
            f"(am set-standby-bucket {pkg} restricted 2>/dev/null || true) && "
            f"am force-stop {pkg}"
        )
        rc, out = run_adb(["shell", cmd], serial=target_serial)
        return rc == 0, out

    # 2. Package operations
    for entry in pkg_ops:
        done_units += 1
        pkg = str(entry.get("pkg", "")).strip()
        act = str(entry.get("action", "skip")).strip()
        if not pkg or act == "skip" or not STRICT_PKG_RE.match(pkg):
            continue

        if act != "restore":
            blocked, reason = is_package_redlined(pkg, static_redline, dynamic_guards, has_cellular)
            if blocked:
                emit(f"  [BLOCKED - REDLINE] {pkg} ({reason})", step_pct())
                continue
            if pkg not in installed_set:
                emit(f"  [SKIP - NOT INSTALLED] {pkg}", step_pct())
                continue

        if only_revived:
            if act in {"freeze", "auto"} and pkg in disabled_set:
                emit(f"  [OK - ALREADY FROZEN] {pkg}", step_pct())
                continue
            if act == "limit" and running_mb.get(pkg, 0) == 0:
                op_st = (device.get("protectedAppops") or {}).get(pkg, "")
                if "ignore" in op_st:
                    emit(f"  [OK - ALREADY LIMITED] {pkg}", step_pct())
                    continue

        if dry_run:
            emit(f"  [DRY-RUN] {act} {pkg}", step_pct())
            continue

        if act in {"auto", "freeze"}:
            record_undo({"type": "enable", "pkg": pkg})
            rc, out = run_adb(["shell", "pm", "disable-user", "--user", "0", pkg], serial=target_serial)
            if rc == 0 and "new state: default" in out:
                if act == "auto":
                    ok2, out2 = apply_limit(pkg)
                    emit(f"  [AUTO-LIMIT] {pkg} ({'OK' if ok2 else out2})", step_pct())
                    if not ok2:
                        ok_all = False
                else:
                    emit(f"  [PROTECTED] {pkg} -> use 'auto' or 'limit'", step_pct())
            elif rc == 0:
                emit(f"  [OK - FROZEN] {pkg}", step_pct())
            else:
                ok_all = False
                emit(f"  [FAIL] {pkg}: {out}", step_pct())
        elif act == "limit":
            ok2, out2 = apply_limit(pkg)
            emit(f"  [{'OK - LIMITED' if ok2 else 'FAIL'}] {pkg} {'' if ok2 else out2}", step_pct())
            if not ok2:
                ok_all = False
        elif act == "suspend":
            record_undo({"type": "unsuspend", "pkg": pkg})
            rc, out = run_adb(["shell", "pm", "suspend", "--user", "0", pkg], serial=target_serial)
            emit(f"  [{'OK - SUSPENDED' if rc == 0 else 'FAIL'}] {pkg}", step_pct())
            if rc != 0:
                ok_all = False
        elif act == "mute":
            record_undo({"type": "unmute", "pkg": pkg})
            cmd = (
                f"pm revoke --user 0 {pkg} android.permission.POST_NOTIFICATIONS 2>/dev/null || true; "
                f"pm set-permission-flags --user 0 {pkg} android.permission.POST_NOTIFICATIONS user-set user-fixed 2>/dev/null || true"
            )
            rc, _ = run_adb(["shell", cmd], serial=target_serial)
            emit(f"  [{'OK - MUTED' if rc == 0 else 'FAIL'}] {pkg}", step_pct())
        elif act == "uninstall":
            record_undo({"type": "install-existing", "pkg": pkg})
            rc, out = run_adb(["shell", "pm", "uninstall", "--user", "0", pkg], serial=target_serial)
            if "Success" in out:
                emit(f"  [OK - UNINSTALLED] {pkg}", step_pct())
            elif "only root can delete system app" in out:
                emit(f"  [PROTECTED] {pkg} (system partition)", step_pct())
            else:
                ok_all = False
                emit(f"  [FAIL] {pkg}: {out}", step_pct())
        elif act == "restore":
            cmd = (
                f"cmd package install-existing --user 0 {pkg} >/dev/null 2>&1 || true; "
                f"pm unsuspend --user 0 {pkg} >/dev/null 2>&1 || true; "
                f"pm enable {pkg} >/dev/null 2>&1 || true; "
                f"cmd appops set {pkg} RUN_IN_BACKGROUND allow >/dev/null 2>&1 || true; "
                f"cmd appops set {pkg} RUN_ANY_IN_BACKGROUND allow >/dev/null 2>&1 || true; "
                f"cmd appops set {pkg} WAKE_LOCK allow >/dev/null 2>&1 || true; "
                f"am set-standby-bucket {pkg} active >/dev/null 2>&1 || true; "
                f"pm clear-permission-flags --user 0 {pkg} android.permission.POST_NOTIFICATIONS user-fixed >/dev/null 2>&1 || true"
            )
            rc, _ = run_adb(["shell", cmd], serial=target_serial)
            emit(f"  [{'OK - RESTORED' if rc == 0 else 'FAIL'}] {pkg}", step_pct())

    # 2b. Optional unified Quick App Shield suspension
    for qa in qa_targets:
        done_units += 1
        pkg = qa["pkg"]
        if dry_run:
            emit(f"  [DRY-RUN] suspend Quick App {pkg}", step_pct())
            continue
        record_undo({"type": "unsuspend", "pkg": pkg})
        rc, out = run_adb(["shell", f"pm suspend --user 0 {pkg} && am force-stop {pkg}"], serial=target_serial)
        if rc != 0:
            ok_all = False
        emit(f"  [{'OK - QA SUSPENDED' if rc == 0 else 'WARN'}] {pkg} ({qa.get('name', '')})", step_pct())

    # 3. System Experience Tweaks
    def put_setting(ns: str, key: str, val: str) -> None:
        cur = cur_settings.get(f"{ns}.{key}", "")
        if not cur:
            _, cur = run_adb(["shell", "settings", "get", ns, key], serial=target_serial)
        if dry_run:
            emit(f"  [DRY-RUN] settings {ns}.{key}: {cur} -> {val}", step_pct())
            return
        if not cur or cur == "null":
            record_undo({"type": "setting-del", "ns": ns, "key": key})
        else:
            record_undo({"type": "setting-put", "ns": ns, "key": key, "val": cur})
        rc, out = run_adb(["shell", "settings", "put", ns, key, val], serial=target_serial)
        emit(f"  [{'OK' if rc == 0 else 'FAIL'}] {ns}.{key}: {cur} -> {val}", step_pct())

    is_oplus = bool(device.get("isOplus", True))
    peak_hz = float((device.get("display") or {}).get("refreshHz") or 120)
    peak_hz_str = f"{max(90.0, peak_hz):.1f}"
    for tw_id in tweaks:
        done_units += 1
        if tw_id == "force-peak-hz":
            emit(f"=== [tweak] force-peak-hz ({peak_hz_str} Hz) ===", step_pct())
            put_setting("system", "peak_refresh_rate", peak_hz_str)
            put_setting("system", "min_refresh_rate", peak_hz_str)
            continue
        pairs = tweak_pairs_for(tw_id, is_oplus)
        if not pairs:
            continue
        emit(f"=== [tweak] {tw_id} ===", step_pct())
        for ns, key, target, _ in pairs:
            put_setting(ns, key, target)
        if tw_id == "phantom" and not dry_run:
            record_undo({"type": "device-config-del", "ns": "activity_manager", "key": "max_phantom_processes"})
            run_adb(["shell", "device_config", "put", "activity_manager", "max_phantom_processes", "2147483647"], serial=target_serial)
            emit("  [OK] device_config activity_manager.max_phantom_processes = 2147483647", step_pct())

    # 4. Relative / Explicit DPI
    dpi_val = str(plan.get("dpi") or "").strip()
    if dpi_val:
        done_units += 1
        if dpi_val in {"default", "reset"}:
            if not dry_run:
                if current_dpi != physical_dpi:
                    record_undo({"type": "dpi-set", "dpi": current_dpi})
                run_adb(["shell", "wm", "density", "reset"], serial=target_serial)
            emit(f"  [OK] DPI reset -> {physical_dpi}", step_pct())
        else:
            if dpi_val == "compact":
                target_dpi = round((physical_dpi * 0.905) / 10) * 10
            elif dpi_val == "large":
                target_dpi = round((physical_dpi * 1.095) / 10) * 10
            elif dpi_val.isdigit() and 240 <= int(dpi_val) <= 640:
                target_dpi = int(dpi_val)
            else:
                target_dpi = physical_dpi
            if not dry_run:
                record_undo({"type": "dpi-reset"} if current_dpi == physical_dpi else {"type": "dpi-set", "dpi": current_dpi})
                run_adb(["shell", "wm", "density", str(target_dpi)], serial=target_serial)
            emit(f"  [OK] DPI -> {target_dpi} (physical: {physical_dpi})", step_pct())

    # 5. GMS Toggle
    gms_val = str(plan.get("gms") or "").strip()
    if gms_val in {"on", "off"}:
        done_units += 1
        if not dry_run:
            if gms_val == "on":
                record_undo({"type": "disable-user", "pkg": "com.google.android.gms"})
                run_adb(["shell", "pm", "enable", "com.google.android.gms"], serial=target_serial)
            else:
                record_undo({"type": "enable", "pkg": "com.google.android.gms"})
                run_adb(["shell", "pm", "disable-user", "--user", "0", "com.google.android.gms"], serial=target_serial)
        emit(f"  [OK] GMS -> {gms_val}", step_pct())

    # 6. Private DNS
    dns_val = str(plan.get("dns") or "").strip()
    if dns_val:
        done_units += 1
        if dns_val == "auto":
            put_setting("global", "private_dns_mode", "opportunistic")
        elif dns_val == "off":
            put_setting("global", "private_dns_mode", "off")
        else:
            put_setting("global", "private_dns_mode", "hostname")
            put_setting("global", "private_dns_specifier", dns_val)

    # 7. Maintenance & Leftover APK cleanup
    if plan.get("maintain"):
        done_units += 1
        emit("=== [maintain] ART cleanup + fstrim + trim-caches ===", step_pct())
        if not dry_run:
            run_adb(["shell", "pm", "art", "cleanup"], serial=target_serial, timeout=45)
            run_adb(["shell", "sm", "fstrim"], serial=target_serial, timeout=45)
            run_adb(["shell", "pm", "trim-caches", "4096G"], serial=target_serial, timeout=45)
            if plan.get("maintainDexopt"):
                emit("  [RUN] bg-dexopt-job (this takes several minutes)...", step_pct())
                run_adb(["shell", "cmd", "package", "bg-dexopt-job"], serial=target_serial, timeout=600)
            emit("  [OK] Maintenance complete", step_pct())

    if plan.get("cleanApks"):
        done_units += 1
        if not dry_run:
            run_adb(["shell", "find /sdcard/Download -maxdepth 2 -type f -name '*.apk' -delete 2>/dev/null"], serial=target_serial)
        emit("  [OK] Cleaned leftover Download APKs", step_pct())

    # 8. Curated Open-Source App Installs
    if install_ids:
        apps_file = PROFILES_DIR / "recommended-apps.json"
        apps_map = {a["id"]: a for a in json.loads(apps_file.read_text(encoding="utf-8"))} if apps_file.exists() else {}
        cache_dir = SNAP_DIR / "apk-cache"
        cache_dir.mkdir(parents=True, exist_ok=True)
        for app_id in install_ids:
            done_units += 1
            app = apps_map.get(app_id)
            if not app:
                continue
            if app["pkg"] in installed_set:
                emit(f"  [OK - ALREADY INSTALLED] {app['name']}", step_pct())
                continue
            if dry_run:
                emit(f"  [DRY-RUN] install {app['name']}", step_pct())
                continue
            try:
                url, fname = _resolve_recommended_download(app)
                dest = cache_dir / fname
                if not dest.exists():
                    emit(f"  [DOWNLOAD] {app['name']}...", step_pct())
                    req = urllib.request.Request(url, headers={"User-Agent": "cleanyourdroid"})
                    with urllib.request.urlopen(req, timeout=120) as resp, open(dest, "wb") as f:
                        while chunk := resp.read(65536):
                            f.write(chunk)
                emit(f"  [INSTALL] {app['name']}...", step_pct())
                rc, out = run_adb(["install", "-r", str(dest)], serial=target_serial, timeout=120)
                if rc == 0 and "Success" in out:
                    emit(f"  [OK - INSTALLED] {app['name']}", step_pct())
                else:
                    ok_all = False
                    emit(f"  [FAIL] {app['name']}: {out}", step_pct())
            except Exception as exc:
                ok_all = False
                emit(f"  [FAIL] {app['name']}: {exc}", step_pct())

    # 9. Persist SINGLE atomic rollback bundle for this session
    rollback_files: list[str] = []
    if not dry_run and undo_ops:
        kind = tool_action or (plan.get("preset") or "plan")
        kind = re.sub(r"[^a-zA-Z0-9_-]", "", kind) or "session"
        summary = f"{kind} ({len(undo_ops)} undo ops)"
        rb_json, rb_sh = _write_atomic_rollback(kind, model, undo_ops, summary)
        rollback_files.append(rb_json)
        emit(f"Atomic rollback saved: {rb_json} (Unix mirror: {rb_sh})", 95)

    return {"ok": ok_all, "rollbackFiles": rollback_files}


def execute_rollback_native(
    filename: str,
    serial: str | None,
    emit: Callable[[str, int], None],
) -> dict[str, Any]:
    """Cross-platform rollback runner supporting both atomic .json and legacy .sh snapshots."""
    if not SAFE_ROLLBACK_RE.match(filename):
        emit("[ERROR] Invalid rollback filename.", 100)
        return {"ok": False}
    target = (SNAP_DIR / filename).resolve()
    if target.parent != SNAP_DIR.resolve() or not target.exists():
        emit("[ERROR] Rollback file not found.", 100)
        return {"ok": False}

    if target.suffix == ".json":
        data = json.loads(target.read_text(encoding="utf-8"))
        ops = list(reversed(data.get("ops") or []))
        total = max(1, len(ops))
        ok_all = True
        emit(f"=== Atomic Rollback: {filename} ({len(ops)} steps) ===", 15)
        for idx, op in enumerate(ops, 1):
            ok, msg = _run_undo_op(op, serial)
            if not ok:
                ok_all = False
            emit(f"  [{'OK' if ok else 'WARN'}] {msg}", min(94, 15 + int((idx / total) * 78)))
        return {"ok": ok_all}

    # Legacy .sh fallback (works on macOS/Linux; on Windows parses $ADB_CMD shell lines directly!)
    lines = target.read_text(encoding="utf-8", errors="ignore").splitlines()
    shell_cmds = []
    for l in lines:
        s = l.strip()
        if s.startswith("$ADB_CMD shell "):
            shell_cmds.append(s[len("$ADB_CMD shell "):].strip().strip('"'))
    total = max(1, len(shell_cmds))
    ok_all = True
    emit(f"=== Legacy Rollback: {filename} ({len(shell_cmds)} commands) ===", 15)
    for idx, scmd in enumerate(shell_cmds, 1):
        rc, out = run_adb(["shell", scmd], serial=serial)
        if rc != 0:
            ok_all = False
        emit(f"  [{'OK' if rc == 0 else 'WARN'}] {scmd[:80]}", min(94, 15 + int((idx / total) * 78)))
    return {"ok": ok_all}


def build_anonymized_device_report(serial: str | None = None) -> dict[str, Any]:
    """
    Generate a 100% privacy-scrubbed Markdown compatibility report ready for GitHub Issues / devices/.
    NEVER includes ADB serial, Wi-Fi IP, MAC, account IDs, or personal third-party app names.
    """
    d = collect_live_device_state(serial=serial)
    if not d.get("connected"):
        return {"ok": False, "error": d.get("error") or "No authorized Android device connected"}

    p = d["props"]
    installed = set(d.get("installedPackages") or [])
    disabled = set(d.get("disabledPackages") or [])
    appops = d.get("protectedAppops") or {}

    profile_stats: list[str] = []
    for path in sorted(PROFILES_DIR.glob("[0-9][0-9]-*.txt")):
        pkgs = _parse_profile_pkgs(path.name)
        hit = [pkg for pkg in pkgs if pkg in installed]
        if not hit:
            continue
        dis_hit = [pkg for pkg in hit if pkg in disabled]
        lim_hit = [pkg for pkg in hit if "ignore" in (appops.get(pkg) or "")]
        profile_stats.append(f"| `{path.name}` | {len(hit)} / {len(pkgs)} | {len(dis_hit)} disabled, {len(lim_hit)} limited |")

    title_name = p.get("market_name") or f"{p.get('brand', '')} {p.get('model', '')}".strip() or "Android Device"
    md_lines = [
        f"# {title_name} (`{p.get('model', '?')}`) — Verified Compatibility Report",
        "",
        "> Auto-generated by `python3 scripts/ui_server.py --export-device-report` (serial, IP, and personal apps strictly omitted).",
        "",
        "## Device Profile",
        f"- **Brand / Model**: {p.get('brand', '?')} / `{p.get('model', '?')}` (`{p.get('device', '?')}`)",
        f"- **Vendor Family / OS**: `{d.get('vendorFamily', 'aosp')}` · {d.get('osDisplay', '?')} (Android {p.get('android', '?')}, SDK {p.get('sdk', '?')})",
        f"- **Form Factor**: `{d.get('formFactor', 'phone')}` (`hasCellular={d.get('hasCellular')}`)",
        f"- **Display**: `{d.get('display', {}).get('size', '?')}` @ {d.get('display', {}).get('refreshHz', '?')}Hz (physical DPI `{d.get('physicalDpi', '?')}`)",
        f"- **Memory / Storage**: {d.get('memory', {}).get('availableMb', '?')} MB avail / {d.get('memory', {}).get('totalMb', '?')} MB total · {d.get('disk', {}).get('avail', '?')} free",
        f"- **System Packages**: {d.get('counts', {}).get('system', 0)} system · {d.get('counts', {}).get('disabled', 0)} disabled · {len(d.get('dynamicGuards') or [])} dynamic guards · {len(d.get('cellularGuards') or [])} cellular guards",
        f"- **Permission Unlock**: `permUnlocked={d.get('permUnlocked')}`",
        f"- **Active Tweaks**: `{', '.join(d.get('activeTweaks') or []) or 'none'}`",
        "",
        "## Matched Profiles",
        "| Profile | Present on ROM | Current State |",
        "| :--- | :---: | :--- |",
        *(profile_stats or ["| _(none matched — universal tweaks & 3rd-party manager still supported)_ | 0 | — |"]),
        "",
    ]
    return {
        "ok": True,
        "title": title_name,
        "model": p.get("model", ""),
        "vendorFamily": d.get("vendorFamily", "aosp"),
        "markdown": "\n".join(md_lines),
    }


def _load_curated_pkg_index() -> dict[str, dict[str, Any]]:
    """Index all curated packages across profiles/01..17 with their profile name & inline note."""
    index: dict[str, dict[str, Any]] = {}
    pkg_re = re.compile(r"^(#\s*)?([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)\s*(?:#\s*(.*))?$")
    for path in sorted(PROFILES_DIR.glob("[0-9][0-9]-*.txt")):
        for raw in path.read_text(encoding="utf-8").splitlines():
            m = pkg_re.match(raw.strip())
            if not m:
                continue
            commented, pkg, note = bool(m.group(1)), m.group(2), (m.group(3) or "").strip()
            index[pkg] = {
                "profile": path.name,
                "note": note,
                "defaultOptional": commented,
            }
    return index


def match_device_packages(serial: str | None = None, pkg_file: str | None = None) -> dict[str, Any]:
    """
    Evidence-driven package auditor (inspired by CleanYourTV match.py + privacy.py).
    Works online against any connected Android device OR offline against a saved `pm list packages` dump.
    Buckets every system package into REDLINE, KNOWN_BLOAT, SUSPECT_REVIEW, or UNCLASSIFIED_KEEP.
    """
    static_redline = load_static_redline()
    curated = _load_curated_pkg_index()

    if pkg_file:
        p = Path(pkg_file)
        if not p.exists():
            return {"ok": False, "error": f"Package file not found: {pkg_file}"}
        raw_lines = p.read_text(encoding="utf-8-sig", errors="replace").splitlines()
        sys_pkgs: list[str] = []
        for l in raw_lines:
            s = l.strip()
            if not s or s.startswith("#"):
                continue
            if s.startswith("package:"):
                s = s[len("package:"):]
                if "=" in s:
                    s = s.rsplit("=", 1)[-1]
                s = s.split()[0]
            if s == "android" or STRICT_PKG_RE.match(s):
                sys_pkgs.append(s)
        sys_pkgs = sorted(set(sys_pkgs))
        dynamic_guards: set[str] = set()
        has_cellular = True
        disabled_set: set[str] = set()
        appops: dict[str, str] = {}
        running_mb: dict[str, int] = {}
        header = f"Offline package list: {p.name} ({len(sys_pkgs)} packages)"
    else:
        d = collect_live_device_state(serial=serial)
        if not d.get("connected"):
            return {"ok": False, "error": d.get("error") or "No authorized Android device connected"}
        rc, out = run_adb(["shell", "pm list packages --user 0 -s | sed 's/^package://'"], serial=d["activeSerial"], timeout=10)
        sys_pkgs = sorted({l.strip() for l in out.splitlines() if l.strip()}) if rc == 0 else sorted(d.get("installedPackages") or [])
        dynamic_guards = set(d.get("dynamicGuards") or [])
        has_cellular = bool(d.get("hasCellular", True))
        disabled_set = set(d.get("disabledPackages") or [])
        appops = d.get("protectedAppops") or {}
        running_mb = d.get("runningMb") or {}
        pr = d["props"]
        header = f"{pr.get('market_name') or pr.get('model')} ({d.get('osDisplay')} · {d.get('formFactor')} · {len(sys_pkgs)} system pkgs)"

    redline_hits: list[dict[str, str]] = []
    known_hits: list[dict[str, Any]] = []
    suspect_hits: list[dict[str, Any]] = []
    unclassified_count = 0

    for pkg in sys_pkgs:
        blocked, reason = is_package_redlined(pkg, static_redline, dynamic_guards, has_cellular)
        if blocked:
            redline_hits.append({"pkg": pkg, "reason": reason})
            continue
        if pkg in curated:
            meta = curated[pkg]
            st = "disabled" if pkg in disabled_set else ("limited" if "ignore" in (appops.get(pkg) or "") else ("running" if running_mb.get(pkg, 0) > 0 else "idle"))
            known_hits.append({
                "pkg": pkg,
                "profile": meta["profile"],
                "note": meta["note"],
                "state": st,
                "runningMb": running_mb.get(pkg, 0),
            })
            continue
        if SUSPECT_BLOAT_RE.search(pkg):
            suspect_hits.append({
                "pkg": pkg,
                "runningMb": running_mb.get(pkg, 0),
                "disabled": pkg in disabled_set,
                "hint": "Matched ad/telemetry/promo/quickapp keyword — verify with `dumpsys package` before touching",
            })
            continue
        unclassified_count += 1

    lines = [
        "# CleanYourDroid Package Audit (`--match`)",
        f"> Target: {header}",
        "",
        f"- **REDLINE (Hard-Locked)**: {len(redline_hits)} packages",
        f"- **KNOWN_BLOAT (Matched Curated Profiles)**: {len(known_hits)} packages",
        f"- **SUSPECT_REVIEW (Unknown Ad/Telemetry Candidates — Manual Verify Only)**: {len(suspect_hits)} packages",
        f"- **UNCLASSIFIED_KEEP (Untouched Core/System)**: {unclassified_count} packages",
        "",
        "## SUSPECT_REVIEW (Unknown Candidates to Inspect)",
    ]
    if suspect_hits:
        lines.append("| Package | Live RAM | State | Note |")
        lines.append("| :--- | :---: | :---: | :--- |")
        for s in suspect_hits:
            st_lbl = "disabled" if s["disabled"] else ("running" if s["runningMb"] > 0 else "idle")
            lines.append(f"| `{s['pkg']}` | {s['runningMb']} MB | {st_lbl} | Verify before disabling |")
    else:
        lines.append("_No unknown ad/telemetry candidates detected outside curated profiles._")

    lines.extend([
        "",
        "## KNOWN_BLOAT (Matched Curated Profiles)",
        "| Package | Profile | State | Note |",
        "| :--- | :--- | :---: | :--- |",
    ])
    for k in known_hits:
        lines.append(f"| `{k['pkg']}` | `{k['profile']}` | {k['state']} | {k['note'] or '—'} |")

    return {
        "ok": True,
        "header": header,
        "counts": {
            "total": len(sys_pkgs),
            "redline": len(redline_hits),
            "knownBloat": len(known_hits),
            "suspectReview": len(suspect_hits),
            "unclassifiedKeep": unclassified_count,
        },
        "redline": redline_hits,
        "knownBloat": known_hits,
        "suspectReview": suspect_hits,
        "markdown": "\n".join(lines),
    }
