# Standalone Copy-Paste Prompt (`PROMPT.md`)

Paste the prompt below into any AI assistant with shell access (**Antigravity, Claude Code, Codex, Cursor, Gemini CLI, OpenCode**, etc.) on **Windows, macOS, or Linux**.

It works on **any Android phone or tablet** — OPPO, OnePlus, realme (ColorOS / OxygenOS flagship-calibrated), Xiaomi / Redmi / POCO (HyperOS / MIUI), Samsung (One UI), vivo / iQOO (OriginOS), Honor (MagicOS), Google Pixel, Nothing, Sony, Motorola, and generic AOSP devices.

---

### Copy & Paste to Your AI Assistant (中文 / English)

```text
I want to safely optimize and debloat my Android phone or tablet without root (100% reversible).
My device model (optional): <MODEL NAME OR LEAVE BLANK TO AUTO-DETECT>

Rules:
1. If `SKILL.md` and `scripts/ui_server.py` are not already in your current working directory, clone the repository first (`git clone https://github.com/realchendahuang/cleanyourdroid.git` and `cd cleanyourdroid`) and work inside it. Do NOT write your own ad-hoc ADB debloat commands from memory — always use the repo's `scripts/ui_server.py` and `scripts/engine.py` so its four-layer safety redlines, baseline snapshots, and atomic rollback stay active.
2. Follow `AGENTS.md` and `SKILL.md` step by step:
   - Run `python3 scripts/ui_server.py --doctor` (or `py -3` on Windows).
   - If ADB is missing, automatically run `python3 scripts/ui_server.py --install-adb` (fetches official Google 6 MB platform-tools locally without touching system PATH).
   - Launch the local interactive companion web UI (`python3 scripts/ui_server.py --port 8765 --open`) so I can visually inspect my device telemetry and choose what to keep or disable.
   - Guide me clearly through only the physical taps on my device screen (USB debugging authorization, ColorOS 17 hidden English toggle via `--open-settings locale`/`developer`, or Xiaomi HyperOS "USB debugging (Security settings)" if needed).
3. Ask before disabling anything that depends on my personal usage (app store, AI assistant, games, cross-device sync, GMS). Never touch system core, active launcher/browser/IME, cellular/telephony on phones, push services, or biometric payment services.
4. Before any change, create a baseline snapshot and atomic rollback bundle. After finishing, report before/after available RAM, exact rollback path, and remind me to close wireless debugging if we opened port 5555.
```
