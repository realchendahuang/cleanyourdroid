<p align="center">
  <img src="docs/logo.svg" alt="CleanYourDroid Logo" width="76" height="76" />
</p>

<h1 align="center">CleanYourDroid</h1>

<p align="center">
  <a href="https://realchendahuang.github.io/cleanyourdroid/"><img src="https://img.shields.io/badge/Live%20Demo-Interactive%20Studio-0f766e.svg" alt="Live Demo"></a>
  <a href="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml"><img src="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/root-not%20required-2b8a3e.svg" alt="No Root">
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-555555.svg" alt="Cross-Platform">
</p>

<p align="center">
  <a href="README.md">简体中文</a> · English · <a href="https://realchendahuang.github.io/cleanyourdroid/">Live Interactive Demo</a> · <a href="PROMPT.md">Copy-Paste Prompt</a> · <a href="docs/vendor-guides.md">Brand Guides</a> · <a href="devices/README.md">Verified Ledger</a>
</p>

An **AI-Native rootless ADB optimizer, local companion studio, and Agent Skill** for **any Android phone, foldable, tablet, or Android TV**.  
Flagship-calibrated on **OPPO / OnePlus / realme (`OPD2515` / ColorOS 17 / OxygenOS)** and built with **17 MIT-clean bilingual profiles (354 curated packages + 176 anti-brick redlines)** covering **Xiaomi / Redmi / POCO (HyperOS & MIUI), Samsung Galaxy (One UI 6/7/8), vivo / iQOO (OriginOS), Honor (MagicOS), Meizu (Flyme), Google Pixel / AOSP, and Android TV / Google TV / Mi TV**.

Zero `pip` dependencies · Zero frontend build step · Native Windows / macOS / Linux · 10× faster batched streaming ADB · 100% atomic rollback.

<p align="center">
  <img src="docs/preview.png" alt="CleanYourDroid Android Manager: Health Score Checkup & Interactive Studio" width="840" />
</p>

> **Try before plugging in**: Launch the [**Live Interactive Demo Studio →**](https://realchendahuang.github.io/cleanyourdroid/) in your browser to explore **6 simulated multi-brand Android devices**, run an instant health scan, search all 354 packages & 176 redlines with `⌘K` / `/`, inspect Visual Dry-Run diffs, and test 1-click rollback. When launched locally, the exact same UI seamlessly upgrades to live `127.0.0.1` ADB control.

---

## 30-Second Quick Start

| How you want to start | Go here |
| :--- | :--- |
| **1. Try Live Interactive Demo (Zero Install)** | Open [realchendahuang.github.io/cleanyourdroid](https://realchendahuang.github.io/cleanyourdroid/) to explore the full multi-brand studio in-browser |
| **2. Let AI Install & Guide Everything (Recommended)** | Paste [`PROMPT.md`](PROMPT.md) into **Antigravity, Claude Code, Cursor, Codex, Gemini CLI, or OpenCode**, or open this repo and say *"Follow `SKILL.md` to optimize my Android device"* |
| **3. Manual Local Launch (No AI)** | Windows: double-click [`start.bat`](start.bat) · macOS: double-click [`start.command`](start.command) · Linux: `./start.sh` |

### Option 1: AI-Driven Auto-Setup & Troubleshooting

Send one sentence to any AI coding assistant with terminal access (no manual clone needed):
```text
Clone https://github.com/realchendahuang/cleanyourdroid.git and follow SKILL.md inside it: automatically install official ADB if missing, start the local companion web UI, and guide me step-by-step to safely optimize my Android device.
```

**Clear division of labor**:
1. **Zero-admin ADB bootstrap**: Runs `--install-adb` if needed to fetch Google's official ~6 MB `platform-tools` into gitignored `local-snapshots/` without touching system `PATH`.
2. **Brand-aware auto-unlock**: Starts `http://127.0.0.1:8765/` with a live 3-step guide polling every 2s; automatically pops open Language & Developer Options on ColorOS 17, guides Xiaomi/HyperOS *USB debugging (Security settings)*, and runs straight through on Pixel / Samsung / AOSP.
3. **Visual Dry-Run + Atomic Rollback**: Shows an exact before-you-apply diff preview, executes via batched streaming SSE, and writes a single cross-platform rollback bundle (`local-snapshots/rollback-*.json`).

<details>
<summary><strong>Option 2: Manual Launch Without AI (Windows / macOS / Linux — Zero pip / Zero WSL)</strong></summary>

Requires only Python 3 (stdlib only):
- **Windows**: Double-click [`start.bat`](start.bat) or run `py -3 scripts\ui_server.py --open`
- **macOS**: Double-click [`start.command`](start.command) or run `./start.sh`
- **Linux**: Run `./start.sh` or `python3 scripts/ui_server.py --open`

Open `http://127.0.0.1:8765/`. If ADB isn't installed yet, click **Download Official ADB (~6 MB)** inside the Setup Guide.

</details>

---

## Safety Architecture & Execution Pipeline

```text
  [USB / Wireless ADB + 6-Vendor & 4-Form-Factor Detection]
          │
          ▼
  [1. Visual Dry-Run Preview] ──► Exact freeze/limit/skip plan, setting diffs & est. RAM delta (zero writes)
          │
          ▼
  [2. 4-Layer Redline Gate]   ──► 176 static brand redlines + wildcards (*overlay* / *rro* / providers.*)
          │                       + cellular/telephony lock on phones + live active roles (Launcher/IME/WebView/Dialer/SMS)
          ▼
  [3. Snapshot + Batched SSE] ──► Single batched adb shell stream (10× faster); freeze-protected apps auto-fallback to limit
          │
          ▼
  [4. Atomic Rollback Bundle] ──► Records only verified state transitions in local-snapshots/rollback-*.json (+ .sh mirror)
```

- **Conservative by default — zero false-positive surprises**: User-installable apps (Spotify, Instagram, TikTok, Android Auto, Gemini), **NFC transit/payment wallets**, cloud sync, OTA/system app updaters, and thermal schedulers (`joyose` / `GOS`) are tagged `[Caution]` (opt-in unchecked by default).
- **Strict localhost security**: Bound exclusively to `127.0.0.1` with `Host`/`Origin` enforcement on every `/api/*` route, per-session CSRF token (`X-CleanYourDroid-Token`), per-device execution lock, and zero arbitrary shell endpoints.

---

## Real-Device Benchmark (`OPPO Pad Mini` · `OPD2515` · ColorOS 17)

| Metric | Before | L1 Conservative | Notes |
| :--- | :---: | :---: | :--- |
| **Available RAM (`MemAvailable`)** | `1,343 MB` | **`1,720 MB` (+377 MB)** | Balanced L2 frees an additional `500–600 MB` |
| **Freeze-Protected Daemons** | 5 resident | **5/5 evicted from RAM** | Auto-fallback to `appops` + `standby-bucket restricted` |
| **Hidden Privacy/Ad Switches** | Enabled | **10/10 disabled** | Wi-Fi/BLE scan, APK cloud pre-scan, promo feeds & pictorial |
| **Batch Execution Time (60+ ops)** | ~15–25 s (serial) | **~1.5–3 s (batched SSE)** | Pipelined `adb shell` session with live progress |
| **Post-Reboot Crashes / ANRs** | — | **0 FATAL / 0 ANR** | Stylus, keyboard, push (`heytap.mcs`) & biometric pay intact |

---

## Brand & Form-Factor Coverage Matrix

| Vendor / OS Family | Form Factors | Profiles | Packages (Default / Caution) | Key Redlines & Highlights |
| :--- | :--- | :---: | :---: | :--- |
| **OPPO / OnePlus / realme**<br>ColorOS 14–17 / OxygenOS | Phone · Foldable · Tablet | `01`–`09` | **86** (69 / 2 caution / 15 user-removable) | Flagship verified · ColorOS 17 unlock helper · 5 freeze-protected auto-limit · 10 hidden privacy switches |
| **Xiaomi / Redmi / POCO**<br>HyperOS 1–3 / MIUI 14 | Phone · Foldable · Tablet | `11`–`12` | **58** (54 / 4 caution) | Locks Security Center / `miui.system` / Mi Cloud / Account / Soter (anti-bootloop) · Carousel & Quick App shield |
| **Samsung Galaxy**<br>One UI 6 / 7 / 8 | Phone · Foldable · Tablet | `13`–`14` | **66** (59 / 7 caution) | Locks One UI Home / Knox & Knox Guard / S Pen / Device Care · GOS, Pay, Notes & Routines opt-in caution |
| **vivo / iQOO**<br>OriginOS 4–6 / FuntouchOS | Phone · Foldable · Tablet | `15` | **32** (27 / 5 caution) | Locks Launcher / Permissions / PEM / Secure IME / Push · Quick App shield · Wallet/Cloud/Store caution |
| **Honor / Meizu**<br>MagicOS 8–9 / Flyme 10–11 | Phone · Tablet | `16` | **34** (28 / 6 caution) | Locks System Manager / MagicRing / Flyme Core · HiView/BD telemetry & Quick App shield |
| **Pixel / Nothing / Moto / AOSP**<br>Android 13–17 | Phone · Tablet | `10` | **41** (25 / 16 caution) | Locks stock launchers / VPN Dialogs / Credential Manager / GMS · Safe OEM/Meta/carrier/Glance stubs |
| **Android TV / Google TV**<br>Mi TV / Sony / TCL / Hisense | Smart TV · TV Box | `17` | **37** (34 / 3 caution) | Locks TV launchers / Tuner / Chromecast · Blocks Samba ACR tracking & boot/banner ad daemons |

> See [docs/vendor-guides.md](docs/vendor-guides.md) for brand unlock & anti-brick guides, and [devices/README.md](devices/README.md) for the compatibility ledger.

---

## Cross-Platform CLI (Windows / macOS / Linux)

```bash
# 1. Zero-admin download of official Google Platform-Tools (~6 MB)
python3 scripts/ui_server.py --install-adb

# 2. Live environment & multi-vendor device diagnostics (--json for scripts/AI)
python3 scripts/ui_server.py --doctor
python3 scripts/ui_server.py --doctor --json

# 3. Pop open device Settings directly via ADB (ColorOS 17 30s unlock helper)
python3 scripts/ui_server.py --open-settings locale
python3 scripts/ui_server.py --open-settings developer

# 4. Launch local companion studio (⌘K / / search, Visual Dry-Run, live SSE)
python3 scripts/ui_server.py --port 8765 --open

# 5. Quick App ad-jump shield, unknown package audit, and 100% anonymized device report
python3 scripts/ui_server.py --quickapp status --json
python3 scripts/ui_server.py --quickapp off --execute
python3 scripts/ui_server.py --match
python3 scripts/ui_server.py --export-device-report

# 6. Plan execution, atomic CLI rollback, and maintenance (DRY-RUN by default; add --execute)
python3 scripts/ui_server.py --run-plan local-snapshots/approved-plan.json --execute
python3 scripts/ui_server.py --list-snapshots
python3 scripts/ui_server.py --rollback rollback-20261222-120000.json --execute
python3 scripts/ui_server.py --tool reapply --execute
python3 scripts/ui_server.py --tool restore-all --execute
python3 scripts/ui_server.py --tool wireless --execute
```

---

## Repository Structure

```text
cleanyourdroid/
├── AGENTS.md / CLAUDE.md / GEMINI.md   # Zero-config AI agent auto-discovery instructions
├── SKILL.md / PROMPT.md                # AI-First bootstrap protocol & copy-paste prompt
├── start.bat / start.command / start.sh # One-click cross-platform launchers (no AI needed)
├── profiles/                           # 17 bilingual profiles (354 pkgs) + 176 redlines + 9 open-source companion apps
├── devices/                            # Anonymized verified compatibility ledger (verified.json + reports)
├── scripts/
│   ├── engine.py                       # Pure-Python batched streaming ADB engine, multi-vendor detector & atomic rollback
│   ├── ui_server.py                    # Local companion server + Dry-Run/SSE API + full cross-platform CLI
│   ├── check_repo.py                   # Integrity, deterministic catalog, Tone UI, i18n & privacy gatekeeper
│   └── *.sh                            # Unix CLI helper scripts
├── tests/                              # Zero-pip Mock-ADB unittest suite
├── web/                                # Zero-build Tone UI v12.0 bilingual studio (GitHub Pages demo + local live mode)
├── data/                               # Anonymized OPD2515 ColorOS 17 flagship baseline
├── docs/                               # Vendor unlock guides, ColorOS 17 walkthrough, package catalog & OTA restore guide
└── .github/workflows/                  # Cross-platform CI gate (ci.yml) + GitHub Pages live demo deploy (pages.yml)
```

---

## Privacy & License

- All personal snapshots, atomic rollback bundles, locally downloaded `platform-tools`, APK backups, and logs stay inside gitignored `local-snapshots/` and are never committed.
- Contributions welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md) to submit anonymized device reports or bilingual profile improvements.
- Released under the [MIT License](LICENSE).
