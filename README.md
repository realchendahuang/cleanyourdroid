<p align="center">
  <img src="docs/logo.svg" alt="CleanYourDroid Logo" width="76" height="76" />
</p>

<h1 align="center">CleanYourDroid（净卓）</h1>

<p align="center">
  <a href="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml"><img src="https://github.com/realchendahuang/cleanyourdroid/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/root-not%20required-2b8a3e.svg" alt="No Root">
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-555555.svg" alt="Cross-Platform">
</p>

<p align="center">
  简体中文 · <a href="README.en.md">English</a> · <a href="PROMPT.md">一键提示词</a> · <a href="docs/vendor-guides.md">六大品牌避坑手册</a> · <a href="devices/README.md">实测机型账本</a>
</p>

面向 **全品牌 Android 手机、折叠屏、平板与 Android TV** 的 **AI-Native 免 Root ADB 优化助手与本地可视化工作台**。  
支持 **OPPO / 一加 / 真我（ColorOS & OxygenOS 旗舰真机精校）**，同时内置 **小米 / Redmi（HyperOS & MIUI）、三星（One UI 6/7/8）、vivo / iQOO（OriginOS）、荣耀（MagicOS）、魅族（Flyme）、Google Pixel 与 Android TV / 小米电视** 的分层包库（**17 组共 314 个精选包 + 122 项防砖红线**）。

零 `pip` 依赖、零前端构建、Windows / macOS / Linux 三端原生通吃、100% 可逆、内置四重防误删红线。

<p align="center">
  <img src="docs/preview.png" alt="CleanYourDroid 安卓管家：全面体检健康评分与 5 大独立功能模块" width="840" />
</p>

> **AI 与本地网页各司其职**：**AI** 负责自动装环境（6 MB 官方 ADB）、连设备、识别品牌并弹出解锁页、排障与兜底回滚；**本地网页** 负责大屏看状态与可视化勾选；**你**只需插上数据线、点屏幕授权并做决定。

---

## 从这里开始

| 你的使用方式 | 推荐入口 |
| :--- | :--- |
| **有 AI 助手（Antigravity / Claude Code / Cursor / Codex / Gemini CLI）** | 打开仓库即自动生效（内置 `AGENTS.md` / `CLAUDE.md` / `GEMINI.md` / `SKILL.md`），或直接复制 [`PROMPT.md`](PROMPT.md) 发给 AI |
| **不用 AI，想直接双击启动** | Windows 双击 [`start.bat`](start.bat) · macOS 双击 [`start.command`](start.command) · Linux 运行 `./start.sh` |
| **查看实测机型或贡献你的机型** | 见 [`devices/` 实测机型库](devices/README.md)，支持网页或 CLI 一键导出 100% 脱敏报告 |

---

## 快速开始

### 方式一：交给 AI 全自动安装与引导（推荐）

打开任意支持终端的 AI 助手（**Antigravity / Claude Code / Cursor / Codex / Gemini CLI / OpenCode**）：
- **最省事（不用自己克隆）**：直接把 [`PROMPT.md`](PROMPT.md) 整段复制发给 AI，或者直接发一句话：
  ```text
  请帮我克隆 https://github.com/realchendahuang/cleanyourdroid.git 并严格按照其中的 SKILL.md，帮我自动装好官方 ADB、启动本地伴生网页，再一步步引导我连接和优化我的安卓设备。
  ```
- 如果已经本地克隆了本仓库，直接打开 `cleanyourdroid` 目录并说：**「按 SKILL.md 帮我连接并优化我的安卓设备」**。

**AI 会自动帮你完成**：
1. 检测操作系统（Win / Mac / Linux）与 Python 3，没装 `adb` 时自动执行 `--install-adb` 拉取 Google 官方 6 MB `platform-tools`（免管理员权限、不改系统 `PATH`）；
2. 拉起本地工作台 `http://127.0.0.1:8765/`（内置 3 步图文向导，每 2 秒自动感应连接状态）；
3. 自动识别你连接的 Android 品牌与系统家族：ColorOS 17 受限时直接用 ADB 弹出语言/开发者选项页带你 30 秒解锁；小米 / HyperOS 提示开启「USB 调试（安全设置）」；Pixel / 三星等直通；
4. 你在网页里直观勾选，不懂的软件随时问 AI，选完一键直跑或交给 AI 复核并生成单一原子回滚点。

<details>
<summary><strong>方式二：不用 AI？直接本地双击启动（Windows / macOS / Linux）</strong></summary>

只需本机已装 Python 3（仅用标准库，零 `pip`、Windows 无需 Bash / WSL）：
- **Windows**：双击 [`start.bat`](start.bat)，或在 PowerShell 执行 `py -3 scripts\ui_server.py --open`
- **macOS**：双击 [`start.command`](start.command)，或终端执行 `./start.sh`
- **Linux**：终端执行 `./start.sh` 或 `python3 scripts/ui_server.py --open`

打开 `http://127.0.0.1:8765/` 后，如果电脑未装 `adb`，点击顶部「连接向导」里的 **一键下载官方 ADB（~6 MB）** 即可自动装好，向导会每 2 秒自动感应你插线与授权状态。

</details>

---

## 核心特性

- **全品牌 Android 自动识别与零干扰展示（312 个分层包 + 122 项硬红线）**：
  - 自动探测 `oplus`（ColorOS / OxygenOS）、`xiaomi`（HyperOS / MIUI）、`samsung`（One UI）、`vivo`（OriginOS）、`honor`（MagicOS）、`meizu`（Flyme）与 `aosp`（Pixel / 通用 Android），并支持 **手机 / 折叠屏 / 平板 / Android TV** 四形态识别；
  - 仅展示**当前设备 ROM 真实已安装**的系统包与厂商模块，未安装项自动隐藏、绝不刷屏干扰；
  - **手机与蜂窝平板自动锁死全部通话、短信、SIM 与基带红线**，电视端锁死原生桌面与信号源。
- **全品牌「快应用（Quick App）」广告强跳拦截**：
  - 覆盖 OPPO / 小米 / vivo / 荣耀 / 魅族快应用框架，使用 `pm suspend` 掐断网页与 App 广告的 `hap://` 自动强跳弹窗，100% 一键还原（ColorOS 默认保留负一屏快递详情依赖，可选「彻底全拦」）。
- **未知包智能审计器（`--match`）+ 真机验证账本（`devices/verified.json`）**：
  - 支持在线或离线把全机系统包与 122 项红线、17 组包库及广告/遥测特征交叉比对，精准输出 `REDLINE / KNOWN_BLOAT / SUSPECT_REVIEW`，AI 面对任何冷门机型都能有据可查。
- **大屏硬件实时状态 + 纯正面自适应金属机框（手机 / 折叠屏 / 平板）**：
  - 全视口实时呈现可用内存、存储余量、电池健康度（SOH）/ 实时功率（W）/ 温度与已停用冗余数；
  - 内屏精确 1:1 锁定真实比例（20:9 / 19.5:9 / 21:9 挖孔旗舰手机壳、方屏折叠屏展开态、3:2 / 16:10 平板壳），支持一键抓屏满屏贴合与横竖旋屏。
- **ColorOS 17 旗舰精校 + 11 项跨品牌体验调优**：
  - ColorOS 17 集成真机实测的 **10 项隐藏隐私/安装预扫描/推荐静默开关**，其他品牌自动切换通用 Android 隐私开关；
  - 新增 **关闭全局窗口模糊（GPU 提帧）、关闭移动数据常开（Wi-Fi 省电）、强制全局高刷、激进应用待机（Doze）** 等 4 项全安卓通用可逆调优开关，全部纳入原子回滚点；
  - 详见 [六大品牌解锁与避坑速查手册](docs/vendor-guides.md)。
- **本地零暴露安全模型**：
  - 本地服务强制仅绑 `127.0.0.1`，所有变更接口严格校验 `Host`/`Origin` 与会话随机 CSRF Token（`X-CleanYourDroid-Token`）。

---

## 跨平台命令行（Windows / macOS / Linux 通用）

```bash
# 1. 自动下载 Google 官方 Platform-Tools（~6 MB，免管理员权限与 PATH 配置）
python3 scripts/ui_server.py --install-adb

# 2. 环境与真机实时体检（自动识别全品牌与形态）
python3 scripts/ui_server.py --doctor

# 3. 远程弹出设备语言/开发者选项（辅助 ColorOS 17 解锁）
python3 scripts/ui_server.py --open-settings locale
python3 scripts/ui_server.py --open-settings developer

# 4. 启动本地伴生网页
python3 scripts/ui_server.py --port 8765 --open

# 5. 快应用广告强跳拦截、未知包体检与脱敏机型报告
python3 scripts/ui_server.py --quickapp status
python3 scripts/ui_server.py --quickapp off --execute
python3 scripts/ui_server.py --match
python3 scripts/ui_server.py --export-device-report

# 6. 执行已审批方案与长期维护
python3 scripts/ui_server.py --run-plan local-snapshots/approved-plan.json --execute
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
├── devices/                            # 社区实测脱敏机型兼容库
├── profiles/                           # 分层包库（01~09 Oplus 旗舰 + 10 通用 Android + 11 小米 + 12 三星 + 13 vivo/荣耀 + 全品牌红线）
├── scripts/
│   ├── engine.py                       # 跨平台纯 Python ADB 引擎、全品牌探测、官方 ADB 安装器与原子回滚器
│   ├── ui_server.py                    # 本地伴生 Web 服务 + SSE 直跑 + 全功能跨平台 CLI
│   ├── check_repo.py                   # 跨平台完整性与隐私防泄露校验门禁
│   └── *.sh                            # macOS / Linux 命令行脚本套件
├── web/                                # Tone UI v12.0 零构建双语前端（index.html + i18n.js + app.js + app.css）
├── data/                               # 脱敏后的 OPD2515 ColorOS 17 旗舰固件基线
└── docs/                               # 界面预览图、ColorOS 17 解锁图文指南、包盘点目录与 OTA 还原手册
```

---

## 隐私与许可

- 所有个人快照、回滚脚本、下载的本地 `platform-tools`、APK 备份与执行日志均落在 `.gitignore` 忽略的 `local-snapshots/` 目录，绝不入库。
- 本项目基于 [MIT License](LICENSE) 开源。
