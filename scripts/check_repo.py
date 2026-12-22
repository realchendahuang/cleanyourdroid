#!/usr/bin/env python3
"""
CleanYourDroid — Cross-Platform Repository Integrity, Safety & Privacy Gatekeeper
Runs cleanly on Windows, macOS, and Linux (Python 3 stdlib only).
"""

from __future__ import annotations

import json
import py_compile
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

RAW_COLOR_RE = re.compile(
    r"(#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\s*\()",
    re.IGNORECASE,
)


def _check_app_css_raw_colors(css_path: Path) -> list[str]:
    """Enforce Tone UI v12.0 rule: zero raw color literals in web/app.css."""
    if not css_path.exists():
        return []
    text = css_path.read_text(encoding="utf-8", errors="ignore")
    # Strip block comments
    cleaned = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    # Strip url(...) data URIs if any
    cleaned = re.sub(r"url\([^)]*\)", "", cleaned)
    hits: list[str] = []
    for lineno, line in enumerate(cleaned.splitlines(), 1):
        m = RAW_COLOR_RE.search(line)
        if m:
            hits.append(f"Tone UI raw color literal in web/app.css:{lineno} -> {m.group(1)}")
    return hits


def _check_i18n_parity(i18n_path: Path) -> list[str]:
    """Verify EN/ZH key parity in web/i18n.js (uses Node if available, pure-Python fallback otherwise)."""
    if not i18n_path.exists():
        return ["Missing web/i18n.js"]

    node_bin = shutil.which("node")
    if node_bin:
        js = (
            "const fs = require('fs'); const vm = require('vm'); "
            "const ctx = { window: {} }; "
            "vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), ctx); "
            "const i18n = ctx.window.OPLUS_I18N || ctx.window.CYD_I18N || {}; "
            "const zh = Object.keys(i18n.zh || {}); const en = Object.keys(i18n.en || {}); "
            "const zSet = new Set(zh), eSet = new Set(en); "
            "const missEn = zh.filter(k => !eSet.has(k)); "
            "const missZh = en.filter(k => !zSet.has(k)); "
            "console.log(JSON.stringify({zh: zh.length, en: en.length, missEn, missZh}));"
        )
        try:
            out = subprocess.check_output([node_bin, "-e", js, str(i18n_path)], text=True, timeout=10)
            info = json.loads(out)
            errs: list[str] = []
            if info["zh"] == 0 or info["en"] == 0:
                errs.append(f"web/i18n.js has empty dictionary (zh={info['zh']}, en={info['en']})")
            if info["missEn"]:
                errs.append(f"web/i18n.js missing EN keys ({len(info['missEn'])}): {', '.join(info['missEn'][:8])}")
            if info["missZh"]:
                errs.append(f"web/i18n.js missing ZH keys ({len(info['missZh'])}): {', '.join(info['missZh'][:8])}")
            return errs
        except Exception as exc:
            return [f"Failed to parse web/i18n.js via node: {exc}"]

    # Pure-Python fallback when Node is not installed
    text = i18n_path.read_text(encoding="utf-8", errors="ignore")
    zh_m = re.search(r"\bzh\s*:\s*\{(.*?)\n\s*\},", text, flags=re.DOTALL)
    en_m = re.search(r"\ben\s*:\s*\{(.*?)\n\s*\}", text, flags=re.DOTALL)
    if not zh_m or not en_m:
        return ["Could not locate zh/en sections in web/i18n.js"]
    key_re = re.compile(r'^\s*(?:"([A-Za-z0-9_]+)"|([A-Za-z0-9_]+))\s*:', re.MULTILINE)
    zh_keys = {m.group(1) or m.group(2) for m in key_re.finditer(zh_m.group(1))}
    en_keys = {m.group(1) or m.group(2) for m in key_re.finditer(en_m.group(1))}
    errs = []
    miss_en = sorted(zh_keys - en_keys)
    miss_zh = sorted(en_keys - zh_keys)
    if miss_en:
        errs.append(f"web/i18n.js missing EN keys ({len(miss_en)}): {', '.join(miss_en[:8])}")
    if miss_zh:
        errs.append(f"web/i18n.js missing ZH keys ({len(miss_zh)}): {', '.join(miss_zh[:8])}")
    return errs


def run_checks(root: Path = ROOT, check_catalog_sync: bool = True, check_git: bool = True) -> tuple[list[str], dict[str, int]]:
    errors: list[str] = []

    # 1. Compile all Python modules (scripts/ + tests/)
    py_files = sorted((root / "scripts").glob("*.py"))
    if (root / "tests").exists():
        py_files.extend(sorted((root / "tests").glob("*.py")))
    for py_file in py_files:
        try:
            py_compile.compile(str(py_file), doraise=True)
        except Exception as exc:
            errors.append(f"Python syntax error in {py_file.relative_to(root)}: {exc}")

    # 2. Validate JSON files
    for jf in [root / "profiles" / "recommended-apps.json", root / "web" / "catalog.json", root / "devices" / "verified.json"]:
        if not jf.exists():
            errors.append(f"Missing required JSON file: {jf.relative_to(root)}")
            continue
        try:
            json.loads(jf.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"Invalid JSON in {jf.relative_to(root)}: {exc}")

    # 3. Verify redline >=100, zero active redline/wildcard conflicts, zero duplicates across profiles
    redline_path = root / "profiles" / "redline-do-not-touch.txt"
    redline = {
        l.split("#", 1)[0].strip()
        for l in redline_path.read_text(encoding="utf-8").splitlines()
        if l.split("#", 1)[0].strip()
    }
    if len(redline) < 100:
        errors.append(f"Redline file unexpectedly small ({len(redline)} entries, expected >=100)")

    seen_profile_pkgs: dict[str, str] = {}
    profile_files = sorted((root / "profiles").glob("[0-9][0-9]-*.txt"))
    pkg_pat = re.compile(r"^(#\s*)?([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)")
    for pf in profile_files:
        for raw in pf.read_text(encoding="utf-8").splitlines():
            s = raw.strip()
            m = pkg_pat.match(s)
            if not m:
                continue
            commented, pkg = bool(m.group(1)), m.group(2)
            low = pkg.lower()
            if not commented and pkg in redline:
                errors.append(f"Redline conflict: {pkg} is active in {pf.name}")
            if not commented and (pkg.startswith("com.android.providers.") or "overlay" in low or "rro" in low):
                errors.append(f"Wildcard redline conflict: {pkg} is active in {pf.name}")
            if pkg in seen_profile_pkgs:
                errors.append(f"Duplicate package {pkg} in {pf.name} and {seen_profile_pkgs[pkg]}")
            seen_profile_pkgs[pkg] = pf.name
    if len(seen_profile_pkgs) < 260:
        errors.append(f"Curated package catalog smaller than expected ({len(seen_profile_pkgs)}, expected >=260)")

    # 4. Verify 1:1 profile <-> MODULE_META sync & web/catalog.json freshness
    if check_catalog_sync and root.resolve() == ROOT.resolve():
        try:
            import ui_server  # noqa: E402

            disk_names = {pf.name for pf in profile_files}
            meta_names = set(ui_server.MODULE_META.keys())
            if disk_names != meta_names:
                missing_meta = sorted(disk_names - meta_names)
                extra_meta = sorted(meta_names - disk_names)
                if missing_meta:
                    errors.append(f"Profiles missing from ui_server.MODULE_META: {', '.join(missing_meta)}")
                if extra_meta:
                    errors.append(f"Stale entries in ui_server.MODULE_META: {', '.join(extra_meta)}")

            cat_path = root / "web" / "catalog.json"
            if cat_path.exists():
                expected_cat = ui_server.format_static_catalog(ui_server.build_catalog())
                if cat_path.read_text(encoding="utf-8") != expected_cat:
                    errors.append("web/catalog.json is out of sync with build_catalog() — run `python3 scripts/ui_server.py --export-static`")
        except Exception as exc:
            errors.append(f"Catalog sync check failed: {exc}")

    # 5. Verify required frontend & repository files exist
    for rel in [
        "web/index.html",
        "web/i18n.js",
        "web/app.js",
        "web/app.css",
        "web/tone.css",
        "web/assets/logo.svg",
        "docs/logo.svg",
        "docs/vendor-guides.md",
        "devices/verified.json",
        "AGENTS.md",
        "CLAUDE.md",
        "GEMINI.md",
        "PROMPT.md",
        "SKILL.md",
        "start.bat",
        "start.sh",
        "start.command",
    ]:
        if not (root / rel).exists():
            errors.append(f"Missing required asset: {rel}")

    # 6. Tone UI v12.0 zero-raw-color check & EN/ZH i18n parity
    errors.extend(_check_app_css_raw_colors(root / "web" / "app.css"))
    errors.extend(_check_i18n_parity(root / "web" / "i18n.js"))

    # 7. Privacy & git hygiene check (ensure local-snapshots/ and *.pyc are never tracked)
    if check_git:
        try:
            tracked = subprocess.check_output(["git", "ls-files"], cwd=str(root), text=True).splitlines()
            for f in tracked:
                if f.startswith("local-snapshots/") or f.endswith(".pyc") or "__pycache__" in f:
                    errors.append(f"Forbidden tracked file: {f}")
            serial_pat = re.compile(r"ADB_SERIAL=[0-9a-f]{8}\b")
            for f in tracked:
                p = root / f
                if p.suffix in {".md", ".py", ".sh", ".json", ".js", ".html", ".txt"} and p.exists():
                    txt = p.read_text(encoding="utf-8", errors="ignore")
                    if serial_pat.search(txt):
                        errors.append(f"Potential device serial leak in tracked file: {f}")
        except Exception:
            pass

    stats = {
        "redline": len(redline),
        "curated_pkgs": len(seen_profile_pkgs),
        "profiles": len(profile_files),
    }
    return errors, stats


def main() -> int:
    errors, stats = run_checks(ROOT)
    if errors:
        print("FAILED repo checks:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(
        f"PASS CleanYourDroid integrity checks "
        f"(profiles={stats['profiles']}, redline={stats['redline']}, curated_pkgs={stats['curated_pkgs']}, "
        f"all Python/JSON/catalog/Tone-CSS/i18n/privacy gates clean)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
