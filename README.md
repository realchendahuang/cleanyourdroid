<p align="center">
  <img src="docs/logo.svg" alt="CleanYourDroid Logo" width="76" height="76" />
</p>

<h1 align="center">CleanYourDroid（净卓）</h1>

<p align="center">
  <a href="https://realchendahuang.github.io/cleanyourdroid/"><img src="https://img.shields.io/badge/Live%20Demo-Interactive%20Studio-0f766e.svg" alt="Live Demo"></a>
  <a href="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml"><img src="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/root-not%20required-2b8a3e.svg" alt="No Root">
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-555555.svg" alt="Cross-Platform">
</p>

<p align="center">
  简体中文 · <a href="README.en.md">English</a> · <a href="https://realchendahuang.github.io/cleanyourdroid/">在线交互演示</a> · <a href="PROMPT.md">一键提示词</a> · <a href="docs/vendor-guides.md">品牌避坑手册</a> · <a href="devices/README.md">实测机型账本</a>
</p>

面向 **全品牌 Android 手机、折叠屏、平板与 Android TV** 的 **AI-Native 免 Root ADB 优化引擎与本地可视化工作台**。  
基于 **OPPO / 一加 / 真我（ColorOS 17 & OxygenOS）旗舰真机精校**，内置覆盖 **小米 / Redmi（HyperOS & MIUI）、三星（One UI 6/7/8）、vivo / iQOO（OriginOS）、荣耀（MagicOS）、魅族（Flyme）、Google Pixel / AOSP 与 Android TV / 小米电视** 的分层安全数据库（**17 组共 354 个双语精选包 + 176 项防砖红线**）。

零 `pip` 依赖 · 零前端构建 · Windows / macOS / Linux 三端原生通吃 · 批量流式执行（10× 提速） · 100% 原子可逆。

<p align="center">
  <img src="docs/preview.png" alt="CleanYourDroid 安卓管家：全面体检健康评分与交互式工作台" width="840" />
</p>

> **先看再连**：打开 [**在线交互式演示工作台 →**](https://realchendahuang.github.io/cleanyourdroid/)，免安装即可切换 **6 台多品牌模拟安卓设备**，体验一键健康体检、`⌘K` / `/` 全库包名检索、红线护盾审计、可视化 Dry-Run 变更预览与一键模拟回滚；插上数据线后无缝升级为 `127.0.0.1` 真机工作台。

---

## 30 秒快速开始

| 使用方式 | 立即开始 |
| :--- | :--- |
| **1. 在线交互体验（零安装）** | 直接打开 [realchendahuang.github.io/cleanyourdroid](https://realchendahuang.github.io/cleanyourdroid/)，浏览器内体验完整多品牌模拟工作台 |
| **2. 交给 AI 全自动连机优化（推荐）** | 复制 [`PROMPT.md`](PROMPT.md) 发给 **Antigravity / Claude Code / Cursor / Codex / Gemini CLI / OpenCode**，或在克隆后直接说「按 `SKILL.md` 优化我的安卓设备」 |
| **3. 本地双击启动（无 AI）** | Windows 双击 [`start.bat`](start.bat) · macOS 双击 [`start.command`](start.command) · Linux 运行 `./start.sh` |

### 方式一：AI 全自动装机与排障（免手配环境）

发给任意带终端能力的 AI 助手即可（无需提前克隆）：
```text
请帮我克隆 https://github.com/realchendahuang/cleanyourdroid.git 并严格按照其中的 SKILL.md，帮我自动装好官方 ADB、启动本地伴生网页，再一步步引导我连接和优化我的安卓设备。
```

**AI 与本地网页各司其职**：
1. **自动装环境**：未装 `adb` 时自动执行 `--install-adb` 拉取 Google 官方 ~6 MB `platform-tools` 到 `local-snapshots/`（免管理员权限、不改系统 `PATH`）；
2. **自动识品牌并弹窗解锁**：拉起 `http://127.0.0.1:8765/`，每 2 秒自动感应连接；ColorOS 17 受限时直接用 ADB 弹出语言/开发者设置页 30 秒解锁，HyperOS 提示「USB 调试（安全设置）」，Pixel / 三星直通；
3. **可视化预览 + 原子回滚**：执行前先看精确的 **Dry-Run 差异清单**，执行时通过批量流式 SSE 实时显示进度，并自动生成单一跨平台原子回滚文件 `local-snapshots/rollback-*.json`。

<details>
<summary><strong>方式二：本地双击启动（Windows / macOS / Linux，零 pip / 零 WSL）</strong></summary>

只需本机已装 Python 3（纯标准库）：
- **Windows**：双击 [`start.bat`](start.bat)，或在 PowerShell 执行 `py -3 scripts\ui_server.py --open`
- **macOS**：双击 [`start.command`](start.command)，或终端执行 `./start.sh`
- **Linux**：终端执行 `./start.sh` 或 `python3 scripts/ui_server.py --open`

打开 `http://127.0.0.1:8765/` 后，若电脑未装 ADB，点击顶部「连接向导」里的 **一键下载官方 ADB（~6 MB）** 即可自动完成安装。

</details>

---

## 安全架构与执行流水线

```text
  [设备连接 / 6 品牌自动探测]
          │
          ▼
  [1. 可视化 Dry-Run 预览] ──► 精确展示将冻结/压制/跳过的包、系统键值变更与预估释放内存（零写入）
          │
          ▼
  [2. 四重红线护栏拦截]   ──► 176 项全品牌硬红线 + 通配符(*overlay*/*rro*/providers.*)
          │                   + 手机/蜂窝平板通话基带锁 + 实时现役角色(桌面/浏览器/输入法/WebView/拨号/短信)
          ▼
  [3. 基线快照 + 批量流式执行] ──► 单次 adb shell 批量流式下发（10× 提速），防冻结包自动降级 limit
          │
          ▼
  [4. 精准原子回滚点]      ──► 仅对真实变更项写入 local-snapshots/rollback-*.json（+ .sh 镜像），随时一键还原
```

- **默认保守不误杀**：用户可能自行安装的常用应用（Spotify、Instagram、TikTok、Android Auto、Gemini 等）、各品牌 **NFC 钱包（门禁/交通卡）**、云同步、系统更新器与温控调度（`joyose` / `GOS`）全部默认标记 `[谨慎]` 不自动勾选，避免误伤日常功能。
- **本地零暴露安全模型**：Web 服务强制仅绑 `127.0.0.1`，所有 `/api/*` 接口校验 `Host`/`Origin` + 会话随机 CSRF Token（`X-CleanYourDroid-Token`）+ 同设备并发执行锁，绝不暴露任意 Shell 执行。

---

## 真机实测基准（OPPO Pad Mini · `OPD2515` · ColorOS 17）

| 指标 | 优化前 | 轻度净化（L1 Conservative） | 说明 |
| :--- | :---: | :---: | :--- |
| **可用内存（MemAvailable）** | `1,343 MB` | **`1,720 MB`（+377 MB）** | 开启 L2 均衡方案可额外释放 `500–600 MB` |
| **防冻结白名单压制** | 5 项后台常驻 | **5/5 彻底退出后台** | 自动降级 `appops` + `standby-bucket restricted` |
| **系统隐私/推广静默开关** | 默认全开 | **10/10 已关闭** | 含无线扫描、APK 云端预扫描、推荐通知与锁屏画报 |
| **批量执行耗时（60+ 操作）** | ~15–25 s（串行 fork） | **~1.5–3 s（批量流式）** | 单次 `adb shell` 批处理 + 结构化 SSE 进度 |
| **重启崩溃 / ANR** | — | **0 FATAL / 0 ANR** | 手写笔、磁吸键盘、国行推送（`heytap.mcs`）、微信指纹支付完好 |

---

## 全品牌与四形态覆盖矩阵

| 品牌 / 系统家族 | 适配形态 | 分层模块 | 收录包数（默认 / 谨慎） | 专属护栏与亮点 |
| :--- | :--- | :---: | :---: | :--- |
| **OPPO / 一加 / 真我**<br>ColorOS 14–17 / OxygenOS | 手机 · 折叠屏 · 平板 | `01`–`09` | **86**（69 / 2 谨慎 / 15 可卸载） | 真机全量精校 · ColorOS 17 隐藏开关一键跳转 · 5 项防冻结自动降级 · 10 项隐藏隐私键 |
| **小米 / Redmi / POCO**<br>HyperOS 1–3 / MIUI 14 | 手机 · 折叠屏 · 平板 | `11`–`12` | **58**（54 / 4 谨慎） | 锁死安全中心 / `miui.system` / 小米云 / 账号 / Soter（防卡米）· 拦截画报与快应用 |
| **三星 Galaxy**<br>One UI 6 / 7 / 8 | 手机 · 折叠屏 · 平板 | `13`–`14` | **66**（59 / 7 谨慎） | 锁死 One UI 桌面 / Knox & Knox Guard / S Pen / 设备维护 · GOS 与 Samsung Pay 默认保护 |
| **vivo / iQOO**<br>OriginOS 4–6 / FuntouchOS | 手机 · 折叠屏 · 平板 | `15` | **32**（27 / 5 谨慎） | 锁死原子桌面 / 权限 / PEM / 安全键盘 / 推送 · 快应用强跳拦截 · 钱包/云/商店保护 |
| **荣耀 / 魅族**<br>MagicOS 8–9 / Flyme 10–11 | 手机 · 平板 | `16` | **34**（28 / 6 谨慎） | 锁死荣耀管家 / Magic 环多屏协同 / Flyme 核心 · 清理 HiView/BD 遥测与快应用 |
| **Pixel / Nothing / Moto / AOSP**<br>Android 13–17 | 手机 · 平板 | `10` | **41**（25 / 16 谨慎） | 锁死原生桌面 / VPN 对话框 / Credential Manager / GMS · 仅默认清 Meta/运营商/Glance 推广 |
| **Android TV / Google TV**<br>小米电视 / 索尼 / TCL / 海信 | 智能电视 · 盒子 | `17` | **37**（34 / 3 谨慎） | 锁死原生电视桌面 / 信号源 / Chromecast · 拦截 Samba ACR 追踪与开机/画报广告 |

> 完整品牌解锁与防卡米指南见 [docs/vendor-guides.md](docs/vendor-guides.md)，社区实测记录见 [devices/README.md](devices/README.md)。

---

## 跨平台命令行（Windows / macOS / Linux 通用）

```bash
# 1. 免管理员自动下载官方 Google Platform-Tools（~6 MB）
python3 scripts/ui_server.py --install-adb

# 2. 环境与真机实时体检（支持 --json 供脚本与 AI 解析）
python3 scripts/ui_server.py --doctor
python3 scripts/ui_server.py --doctor --json

# 3. 远程弹出设备语言 / 开发者选项（辅助 ColorOS 17 30 秒解锁）
python3 scripts/ui_server.py --open-settings locale
python3 scripts/ui_server.py --open-settings developer

# 4. 启动本地可视化工作台（支持 ⌘K / / 检索、Dry-Run 预览与 SSE 实时执行）
python3 scripts/ui_server.py --port 8765 --open

# 5. 快应用广告强跳拦截、未知包审计与 100% 脱敏机型报告
python3 scripts/ui_server.py --quickapp status --json
python3 scripts/ui_server.py --quickapp off --execute
python3 scripts/ui_server.py --match
python3 scripts/ui_server.py --export-device-report

# 6. 方案执行、原子回滚与长期维护（默认 Dry-Run，加 --execute 实机执行）
python3 scripts/ui_server.py --run-plan local-snapshots/approved-plan.json --execute
python3 scripts/ui_server.py --list-snapshots
python3 scripts/ui_server.py --rollback rollback-20261222-120000.json --execute
python3 scripts/ui_server.py --tool reapply --execute
python3 scripts/ui_server.py --tool restore-all --execute
python3 scripts/ui_server.py --tool wireless --execute
```

---

## 目录结构

```text
cleanyourdroid/
├── AGENTS.md / CLAUDE.md / GEMINI.md   # 多 AI 助手零配置自动发现规范
├── SKILL.md / PROMPT.md                # AI-First 零门槛装机协议 & 一键复制提示词
├── start.bat / start.command / start.sh # 无 AI 场景三端一键启动器
├── profiles/                           # 17 组双语分层包库（354 包：01–09 Oplus / 10 通用 / 11–12 小米 / 13–14 三星 / 15 vivo / 16 荣耀魅族 / 17 电视）+ 176 项红线 + 9 款开源推荐 App
├── devices/                            # 社区实测脱敏机型验证账本（verified.json + 实测报告）
├── scripts/
│   ├── engine.py                       # 纯 Python 批量流式 ADB 引擎、全品牌探测、官方 ADB 安装器与原子回滚器
│   ├── ui_server.py                    # 本地伴生 Web 服务 + Dry-Run/SSE API + 全功能跨平台 CLI
│   ├── check_repo.py                   # 跨平台完整性、Tone UI、i18n 与隐私防泄露校验门禁
│   └── *.sh                            # macOS / Linux 命令行辅助脚本
├── tests/                              # 零依赖 Mock-ADB unittest 自动化测试套件
├── web/                                # Tone UI v12.0 零构建双语工作台（支持 GitHub Pages 交互演示 + 本地直连）
├── data/                               # 脱敏后的 OPD2515 ColorOS 17 旗舰固件基线
├── docs/                               # 品牌避坑指南、ColorOS 17 解锁图解、包盘点目录与 OTA 还原手册
└── .github/workflows/                  # 跨平台 CI 测试门禁（ci.yml）+ GitHub Pages 自动部署（pages.yml）
```

---

## 隐私与许可

- 所有个人快照、原子回滚文件、本地下载的 `platform-tools`、APK 备份与执行日志均落在 `.gitignore` 忽略的 `local-snapshots/` 目录，绝不入库。
- 欢迎通过 [`CONTRIBUTING.md`](CONTRIBUTING.md) 提交新机型脱敏验证报告或包名安全核验。
- 本项目基于 [MIT License](LICENSE) 开源。
