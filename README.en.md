<p align="center">
  <img src="docs/logo.svg" alt="CleanYourDroid Logo" width="76" height="76" />
</p>

<h1 align="center">CleanYourDroid</h1>

<p align="center">
  <a href="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml"><img src="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/root-not%20required-2b8a3e.svg" alt="No Root">
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-555555.svg" alt="Cross-Platform">
</p>

<p align="center">
  <a href="README.md">简体中文</a> · English · <a href="PROMPT.md">Copy-Paste Prompt</a> · <a href="docs/vendor-guides.md">Brand Guides</a> · <a href="devices/README.md">Verified Ledger</a>
</p>

An **AI-Native rootless ADB optimizer, local companion studio, and Agent Skill** for **any Android phone, foldable, tablet, or Android TV**.  
Flagship-calibrated on **OPPO / OnePlus / realme (`OPD2515` / ColorOS 17 / OxygenOS)** and built with **17 MIT-clean modular profiles (312 curated packages + 122 anti-brick redlines)** covering **Xiaomi / Redmi (HyperOS & MIUI), Samsung (One UI 6/7/8), vivo / iQOO (OriginOS), Honor (MagicOS), Meizu (Flyme), Google Pixel, and Android TV / Google TV / Mi TV**.

Zero `pip` dependencies, zero frontend build chain, native on Windows / macOS / Linux, 100% reversible, and guarded by four layers of multi-vendor safety redlines.

<p align="center">
  <img src="docs/preview.png" alt="CleanYourDroid Local Companion Studio: Live Hardware Telemetry & Adaptive Front Chassis" width="840" />
</p>

> **Clear division of labor**: Your **AI agent** installs official ADB (~6 MB), identifies your vendor & OS, pops open device Settings when needed, and safeguards execution; the **local web UI** gives you live hardware telemetry and visual selection; **you** just plug in USB, tap Allow on screen, and choose what to keep.

---

## Start Here

| How you want to run it | Go here |
| :--- | :--- |
| **With an AI assistant (Antigravity, Claude Code, Cursor, Codex, Gemini CLI)** | Auto-discovered via `AGENTS.md` / `CLAUDE.md` / `GEMINI.md` / `SKILL.md`, or paste [`PROMPT.md`](PROMPT.md) straight into chat |
| **No AI assistant — launch locally** | Windows: [`start.bat`](start.bat) · macOS: [`start.command`](start.command) · Linux: `./start.sh` |
| **Check verified devices or share yours** | Browse [`devices/`](devices/README.md) or run `--export-device-report` (100% anonymized) |

---

## Quick Start

### Option 1: Let AI Install & Guide Everything (Recommended)

Open any AI assistant with shell access (**Antigravity, Claude Code, Cursor, Codex, Gemini CLI, OpenCode**):
- **Zero manual clone**: Copy & paste [`PROMPT.md`](PROMPT.md), or simply send one sentence:
  ```text
  Clone https://github.com/realchendahuang/cleanyourdroid.git and follow SKILL.md inside it: automatically install official ADB if missing, start the local companion web UI, and guide me step-by-step to safely optimize my Android device.
  ```
- Already cloned locally? Open the `cleanyourdroid` folder and say: **"Follow SKILL.md to connect and optimize my Android device."**

**What AI handles automatically for you:**
1. Checks your OS (Windows / macOS / Linux) and Python 3, then runs `--install-adb` if needed to fetch Google's official 6 MB `platform-tools` locally (zero admin rights, never touches system `PATH`).
2. Launches the local companion studio at `http://127.0.0.1:8765/` with a live 3-step guide that auto-detects connection changes every 2 seconds.
3. Detects your brand & OS family automatically: pops open Language & Developer Options directly on ColorOS 17 for the 30-second unlock, reminds Xiaomi/HyperOS users about *USB debugging (Security settings)*, and runs straight through on Pixel / Samsung / standard Android.
4. Lets you visually pick presets/apps in the browser while answering questions in chat, then executes safely with baseline snapshots and single-file atomic rollback.

<details>
<summary><strong>Option 2: Manual Launch Without AI (Windows / macOS / Linux)</strong></summary>

Requires only Python 3 (stdlib only, zero `pip`, zero `bash` / WSL on Windows):
- **Windows**: Double-click [`start.bat`](start.bat) or run `py -3 scripts\ui_server.py --open`
- **macOS**: Double-click [`start.command`](start.command) or run `./start.sh`
- **Linux**: Run `./start.sh` or `python3 scripts/ui_server.py --open`

Open `http://127.0.0.1:8765/`. If ADB isn't installed yet, click **Download Official ADB (~6 MB)** inside the Setup Guide — the guide auto-polls every 2 seconds as you plug in and tap Allow.

</details>

---

## Highlights

- **Universal Android Brand & Form-Factor Awareness**:
  - Auto-detects `oplus` (ColorOS / OxygenOS), `xiaomi` (HyperOS / MIUI), `samsung` (One UI), `vivo` (OriginOS), `honor` (MagicOS), and `aosp` (Pixel / generic Android);
  - Shows **only packages actually installed on your ROM** — hides irrelevant brand cards automatically;
  - Auto-detects `phone`, `wifi-tablet`, and `cellular-tablet`, locking all dialer, SMS, SIM, carrier, and cellular packages on phones and LTE/5G tablets.
- **Four-Layer Multi-Vendor Redlines & Atomic Rollback**:
  - Static cross-brand core redlines (AOSP core + Oplus + Xiaomi SecurityCenter/Home/MiPush + Samsung Launcher/Knox + vivo/Honor core) + wildcards (`*overlay*` / `providers.*`) + cellular guards + live active-role queries (Launcher / Browser / IME / WebView / Dialer / SMS);
  - Smart `auto` ladder automatically falls back to `appops` + `standby-bucket restricted` for freeze-protected vendor packages;
  - Every live session creates a baseline snapshot + single atomic rollback bundle (`rollback-*.json` + Unix `.sh` mirror) with one-click undo.
- **Full-Viewport Telemetry & Adaptive Front Chassis**:
  - Live RAM, storage, battery health (SOH), wattage (W), temperature, and disabled count paired with a universal pure front-facing CNC hardware frame that matches any connected Android phone or tablet aspect ratio for full-bleed live screen sync.
- **Clean 4-Tab Bilingual Studio (`中 / EN`)**:
  - **Debloat & Clean**: 3 curated presets, JSON profile import/export, live search & state filters, removable user-partition apps, and ART/TRIM maintenance;
  - **Experience**: Relative factory-DPI scaling (`-10% / Default / +10%`), GMS toggle, 2× animations, force all-app split screen, kernel app freezer, brand-aware privacy switches (10 verified ColorOS 17 keys on Oplus, clean universal AOSP keys elsewhere), and Private DNS;
  - **Apps & APK**: Drag-and-drop local `.apk` sideloading, curated open-source apps (LocalSend, Shizuku, Canta, VLC, KOReader, Termux), and installed third-party app manager (force-stop, clear cache, APK backup, uninstall);
  - **Recovery**: Visual snapshot & atomic rollback timeline, post-reboot guard, pre-OTA full restore, wireless ADB, core redline inspector, and one-click **Export Anonymized Device Report**.
- **Strict Localhost Security**:
  - Bound exclusively to `127.0.0.1` with `Host`/`Origin` enforcement and per-session CSRF token (`X-CleanYourDroid-Token`).

---

## Cross-Platform CLI (Windows / macOS / Linux)

```bash
# 1. Zero-admin download of official Google Platform-Tools (~6 MB)
python3 scripts/ui_server.py --install-adb

# 2. Live environment & multi-vendor device diagnostics
python3 scripts/ui_server.py --doctor

# 3. Pop open device Settings directly via ADB (ColorOS 17 unlock helper)
python3 scripts/ui_server.py --open-settings locale
python3 scripts/ui_server.py --open-settings developer

# 4. Launch local companion studio
python3 scripts/ui_server.py --port 8765 --open

# 5. Quick App ad-jump shield, unknown package audit, and anonymized compatibility report
python3 scripts/ui_server.py --quickapp status
python3 scripts/ui_server.py --quickapp off --execute
python3 scripts/ui_server.py --match
python3 scripts/ui_server.py --export-device-report

# 6. Run approved plan & maintenance tools (DRY-RUN by default; add --execute to apply)
python3 scripts/ui_server.py --run-plan local-snapshots/approved-plan.json --execute
python3 scripts/ui_server.py --tool reapply --execute
python3 scripts/ui_server.py --tool restore-all --execute
python3 scripts/ui_server.py --tool wireless --execute
```

---

## Privacy & License

- All personal device snapshots, rollback bundles, locally downloaded `platform-tools`, APK backups, and logs live in gitignored `local-snapshots/` and are never committed.
- Released under the [MIT License](LICENSE).
