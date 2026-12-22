# Standalone Copy-Paste Prompt (`PROMPT.md`)

Paste the prompt below into any AI assistant with shell access (**Antigravity, Claude Code, Codex, Cursor, Gemini CLI, OpenCode**, etc.) on **Windows, macOS, or Linux**.

Works on **any Android phone, foldable, tablet, or Android TV** — OPPO / OnePlus / realme (ColorOS & OxygenOS flagship-calibrated), Xiaomi / Redmi / POCO (HyperOS & MIUI), Samsung Galaxy (One UI), vivo / iQOO (OriginOS), Honor (MagicOS), Meizu (Flyme), Google Pixel, Nothing, Motorola, Sony, and Android TV / Google TV / Mi TV.

---

### Copy & Paste to Your AI Assistant (中文 / English)

```text
I want to safely optimize and debloat my Android device (phone, foldable, tablet, or Android TV) without root (100% reversible).
My device model (optional): <MODEL NAME OR LEAVE BLANK TO AUTO-DETECT>

Rules:
1. If `SKILL.md` and `scripts/ui_server.py` are not already in your current working directory, clone the repository first (`git clone https://github.com/realchendahuang/cleanyourdroid.git` and `cd cleanyourdroid`) and work inside it. Do NOT write ad-hoc ADB debloat commands from memory — always use `scripts/ui_server.py` and `scripts/engine.py` so its 4-layer safety redlines (176 hard guards), baseline snapshots, and atomic rollback stay active.
2. Follow `AGENTS.md` and `SKILL.md` step by step:
   - Run `python3 scripts/ui_server.py --doctor --json` (or `py -3` on Windows).
   - If ADB is missing, automatically run `python3 scripts/ui_server.py --install-adb` (fetches official Google ~6 MB platform-tools into gitignored `local-snapshots/` without touching system PATH).
   - Launch the local interactive companion web UI (`python3 scripts/ui_server.py --port 8765 --open`) so I can inspect live hardware telemetry, review the Visual Dry-Run diff preview, and choose what to keep or disable.
   - Guide me clearly through only the physical taps on my device screen (USB debugging authorization, ColorOS 17 hidden English toggle via `--open-settings locale`/`developer`, Xiaomi HyperOS "USB debugging (Security settings)", or TV network ADB `adb connect <IP>:5555`).
3. Ask before disabling any `[Caution]` or personal-usage package (NFC wallets, cloud sync, app store, AI assistant, games, cross-device sync, user-installed Play apps, GMS). Never touch system core, active launcher/browser/IME/WebView, cellular/telephony on phones, push services, VPN dialogs, or biometric payment services.
4. Before any live change, always preview via Dry-Run and let the engine create a baseline snapshot + atomic rollback bundle (`local-snapshots/rollback-*.json`). After finishing, report before/after available RAM, exact rollback command (`--rollback <file> --execute`), and remind me to turn off wireless debugging if we opened port 5555.
```
