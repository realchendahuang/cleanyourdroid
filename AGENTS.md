# AGENTS.md

Instructions for AI coding & desktop agents (**Antigravity, Claude Code, Codex, Gemini CLI, Cursor, OpenCode, Copilot**, and others) operating in this repository. Humans should start with [README.md](README.md) (中文) or [README.en.md](README.en.md) (English).

## First: Which Job Are You Doing?

| The user asked you to | Follow this strictly |
| :--- | :--- |
| **Optimize their Android phone or tablet** (OPPO / OnePlus / realme / Xiaomi / Samsung / vivo / Honor / Pixel / any Android) | Read and follow [SKILL.md](SKILL.md) step by step on the real device. Always reuse `scripts/ui_server.py` and `scripts/engine.py` instead of writing ad-hoc shell scripts. **Do NOT modify tracked repo code, profiles, or docs, and do NOT open GitHub issues/PRs unless the user asks.** All user-specific snapshots, rollbacks, and local `platform-tools` live inside gitignored `local-snapshots/`. |
| **Develop or contribute to this repo** (add a device profile, fix a bug, update UI/docs) | Read [CONTRIBUTING.md](CONTRIBUTING.md), follow Tone UI v12.0 rules (`web/app.css` zero raw colors), and run `python3 scripts/check_repo.py` before finishing. Never commit `local-snapshots/`, device serials, or personal app lists. |

---

## Non-Negotiable Safety Guardrails (All Android Brands)

1. **Reversible first — never destructive**: Use `auto` (`pm disable-user --user 0` with automatic fallback to `appops` + `standby-bucket restricted` for vendor freeze-protected packages). Never run root/bootloader unlocks, never run bare `pm uninstall` on system-partition apps (only `profiles/09-l2-removable-vendor-apps.txt` user-partition preloads support `--user 0` uninstall).
2. **Always back up before changing anything**: `scripts/engine.py` automatically captures a full `--user 0` baseline snapshot and writes a single atomic cross-platform rollback file (`local-snapshots/rollback-*.json` + `.sh` mirror) for every session. Never bypass it.
3. **Four-layer redline protection**: `profiles/redline-do-not-touch.txt` (AOSP core + Oplus + Xiaomi/HyperOS + Samsung/One UI + vivo/OriginOS + Honor/MagicOS core), wildcards (`*overlay*`, `com.android.providers.*`), automatic cellular/telephony locks on phones & LTE/5G tablets, and live active-role queries (Launcher, Browser, IME, WebView, Dialer, SMS). Never override a blocked redline.
4. **Never invent untested commands**: If the user connects an unfamiliar brand or ROM, run `python3 scripts/ui_server.py --doctor` first, use `local-snapshots/approved-plan.json` via `--run-plan` (Dry-Run before `--execute`), and ask before disabling any unknown package.

---

## Emergency Recovery Ladder (Mandatory When Anything Feels Wrong)

If a user reports a missing feature, delayed push notification, or UI glitch after optimization, **NEVER panic and NEVER suggest a factory reset as a first step**. Follow this exact order:

1. **Inspect live state**: `python3 scripts/ui_server.py --doctor` (confirm device is alive and responsive).
2. **Rollback the latest atomic session**: Open the local Web UI (`Recovery -> Snapshots`) and click **Rollback** on the newest `rollback-*.json` (or run its `.sh` mirror on Unix).
3. **Full restore if needed**: Run `python3 scripts/ui_server.py --tool restore-all --execute`, then reboot cleanly and verify with `--doctor`.

---

## Post-Session Security Closeout

- If the user enabled **Wireless ADB (`adb tcpip 5555` / Wireless debugging)** during the session, remind them to toggle off **Wireless debugging** (and **USB debugging** if they don't actively need it) once optimization is verified so port `5555` is not left open on home or public Wi-Fi.
- Offer to run `python3 scripts/ui_server.py --export-device-report` if the user wants to share a 100% anonymized compatibility report (no serial/IP/personal apps) to help grow `devices/`.

---

## Repo Map

- `SKILL.md` — End-to-end AI-First bootstrap, connection, unlock, execution, and maintenance protocol.
- `PROMPT.md` — Standalone copy-paste prompt for users starting without cloning first.
- `scripts/engine.py` — Pure-Python cross-platform ADB engine (Win/Mac/Linux, zero pip, zero Bash), official 6 MB ADB auto-installer, multi-vendor detector, and atomic rollback engine.
- `scripts/ui_server.py` — `127.0.0.1` Origin+CSRF-protected companion web server + full cross-platform CLI (`--install-adb`, `--doctor`, `--match`, `--quickapp`, `--open-settings`, `--run-plan`, `--tool`, `--export-device-report`).
- `scripts/check_repo.py` — Integrity, redline conflict, zero-duplicate profile, and privacy-leak gate.
- `profiles/` — 17 MIT-clean modular profiles (312 curated packages: `01`~`09` Oplus flagship, `10` universal Android, `11`~`12` Xiaomi/HyperOS, `13`~`14` Samsung/One UI, `15` vivo/OriginOS, `16` Honor/Meizu, `17` Android TV) + 122-item `redline-do-not-touch.txt` + `recommended-apps.json`.
- `web/` — Zero-build Tone UI v12.0 bilingual companion studio (`index.html`, `i18n.js`, `app.js`, `app.css`, `tone.css`, `assets/logo.svg`).
- `devices/` — Verified compatibility ledger (`verified.json`) & anonymized device reports.
- `docs/vendor-guides.md` — 6-brand + Android TV unlock and anti-brick quick-reference guide.
