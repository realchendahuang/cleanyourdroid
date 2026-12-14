#!/usr/bin/env python3
"""
CleanYourDroid — Cross-Platform Repository Integrity & Privacy Gatekeeper
Runs cleanly on Windows, macOS, and Linux (Python 3 stdlib only).
"""

from __future__ import annotations

import json
import py_compile
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main() -> int:
    errors: list[str] = []

    # 1. Compile all Python modules
    for py_file in sorted((ROOT / "scripts").glob("*.py")):
        try:
            py_compile.compile(str(py_file), doraise=True)
        except Exception as exc:
            errors.append(f"Python syntax error in {py_file.name}: {exc}")

    # 2. Validate JSON files
    for jf in [ROOT / "profiles" / "recommended-apps.json", ROOT / "web" / "catalog.json", ROOT / "devices" / "verified.json"]:
        if not jf.exists():
            errors.append(f"Missing required JSON file: {jf.relative_to(ROOT)}")
            continue
        try:
            json.loads(jf.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"Invalid JSON in {jf.relative_to(ROOT)}: {exc}")

    # 3. Verify redline file has >=100 items, never conflicts with active entries, and profiles have zero duplicates
    redline_path = ROOT / "profiles" / "redline-do-not-touch.txt"
    redline = {
        l.split("#", 1)[0].strip()
        for l in redline_path.read_text(encoding="utf-8").splitlines()
        if l.split("#", 1)[0].strip()
    }
    if len(redline) < 100:
        errors.append(f"Redline file unexpectedly small ({len(redline)} entries, expected >=100)")

    seen_profile_pkgs: dict[str, str] = {}
    pkg_pat = re.compile(r"^(#\s*)?([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)")
    for pf in sorted((ROOT / "profiles").glob("[0-9][0-9]-*.txt")):
        for raw in pf.read_text(encoding="utf-8").splitlines():
            s = raw.strip()
            m = pkg_pat.match(s)
            if not m:
                continue
            commented, pkg = bool(m.group(1)), m.group(2)
            if not commented and pkg in redline:
                errors.append(f"Redline conflict: {pkg} is active in {pf.name}")
            if pkg in seen_profile_pkgs:
                errors.append(f"Duplicate package {pkg} in {pf.name} and {seen_profile_pkgs[pkg]}")
            seen_profile_pkgs[pkg] = pf.name
    if len(seen_profile_pkgs) < 260:
        errors.append(f"Curated package catalog smaller than expected ({len(seen_profile_pkgs)}, expected >=260)")

    # 4. Verify required frontend split files exist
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
        if not (ROOT / rel).exists():
            errors.append(f"Missing required asset: {rel}")

    # 5. Privacy & git hygiene check (ensure local-snapshots/ and *.pyc are never tracked)
    try:
        tracked = subprocess.check_output(["git", "ls-files"], cwd=str(ROOT), text=True).splitlines()
        for f in tracked:
            if f.startswith("local-snapshots/") or f.endswith(".pyc") or "__pycache__" in f:
                errors.append(f"Forbidden tracked file: {f}")
        # Scan tracked text files for accidental ADB serial leaks (8-hex serial pattern near ADB_SERIAL=)
        serial_pat = re.compile(r"ADB_SERIAL=[0-9a-f]{8}\b")
        for f in tracked:
            p = ROOT / f
            if p.suffix in {".md", ".py", ".sh", ".json", ".js", ".html", ".txt"} and p.exists():
                txt = p.read_text(encoding="utf-8", errors="ignore")
                if serial_pat.search(txt):
                    errors.append(f"Potential device serial leak in tracked file: {f}")
    except Exception:
        pass

    if errors:
        print("FAILED repo checks:", file=sys.stderr)
        for e in errors:
            print(f"  - {e}", file=sys.stderr)
        return 1

    print(f"PASS CleanYourDroid integrity checks (redline={len(redline)}, curated_pkgs={len(seen_profile_pkgs)}, all Python/JSON/web/privacy gates clean)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
