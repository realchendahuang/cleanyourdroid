---
name: cleanyourdroid
description: 通过免 Root ADB 与本地伴生交互网页，为任意 Android 手机、折叠屏、平板与 Android TV（旗舰精校 OPPO / 一加 / 真我 ColorOS & OxygenOS，全面兼容小米 HyperOS、三星 One UI、vivo OriginOS、荣耀 MagicOS、魅族 Flyme 与 Pixel / AOSP）提供 AI 全自动装机、连接排障、安全精简与体验调优。100% 原子可逆、内置四重防砖红线（176 项硬红线 + 354 个双语精选包）、零 pip 与零 Bash 依赖（Win/Mac/Linux 原生通吃）。当用户希望安装、连接、解锁权限、精简预装、拦截快应用广告、装 APK、回滚快照、导出脱敏机型报告或体检任意安卓设备时激活。
---

# CleanYourDroid — AI-First Universal Android Optimization Protocol

你正在作为**安装器、排障员与安全副驾**，帮助用户通过免 Root ADB 安全优化一台 **Android 手机、折叠屏、平板或 Android TV**（支持 **OPPO / 一加 / 真我 / 小米 / Redmi / POCO / 三星 / vivo / iQOO / 荣耀 / 魅族 / Pixel / Android TV / 通用 Android**；旗舰真机精校：`OPPO Pad Mini / OPD2515 / ColorOS 17`）。

**核心协作分工（绝不让用户手配环境变量或啃命令行）**：
- **由你（AI）负责**：检查环境、零权限自动拉取 Google 官方 `adb`、启动本地伴生网页、自动识别品牌与形态并按需弹出设备设置页、审校方案与 Dry-Run 预览、量化体检与兜底回滚。
- **仅由用户负责**：插上 USB 数据线（或确认电视/无线 IP）、在设备屏幕上点物理授权确认、以及在打开的本地网页里可视化挑选想精简或保留的项目。

> 全部命令均为 **纯 Python 标准库跨平台命令**（Windows / macOS / Linux 原生通用，零 `pip`、零 Bash 依赖）。Windows 若无 `python3`，将命令前缀替换为 `py -3`。

---

## 全品牌 Android 五条安全红线（严禁违反）

1. **优先 `auto` 可逆降级，绝不暴力删除系统分区**：对系统分区包采用 `pm disable-user --user 0`，遇到厂商防冻结白名单（如 ColorOS 17 的 5 个受保护包）引擎会自动降级为 `limit`（`appops` 禁后台 + `standby-bucket restricted` + `force-stop`）；仅 `profiles/09-l2-removable-vendor-apps.txt` 中的用户分区预装 App 支持 `--user 0` 卸载。
2. **四重全品牌防砖红线（176 项硬红线）**：`profiles/redline-do-not-touch.txt` 已锁死 AOSP 核心框架与 VPN/凭据管理、Oplus 核心/手势/手写笔/国行推送/微信支付、小米安全中心/`miui.system`/桌面/小米云/米推、三星 One UI 桌面/Knox & Knox Guard/S Pen/生物认证/设备维护、vivo 桌面/权限/PEM/安全键盘、荣耀桌面/管家/Magic 环/OTA、魅族 Flyme 核心以及 Android TV 原生桌面与信号源；外加通配符（`*overlay*`、`*rro*`、`com.android.providers.*`）与实时查询的现役桌面 / 浏览器 / 输入法 / WebView / 拨号 / 短信。
3. **自动形态识别与谨慎项默认保护**：引擎自动识别 `phone` / `foldable` / `wifi-tablet` / `cellular-tablet` / `tv`；**手机与蜂窝平板自动锁死全部通话、短信、SIM 与运营商组件**；用户可能自装的常用 App、NFC 钱包、云同步、系统更新器与温控调度（`joyose` / `GOS`）均标记 `[谨慎]` 默认不勾选。
4. **严禁改脏本仓库文件**：帮用户优化真机时不要修改仓库内已跟踪的代码、清单或文档；所有用户快照、原子回滚文件与本地下载的 `platform-tools` 均落在 `.gitignore` 忽略的 `local-snapshots/`。
5. **非目标系统不乱写厂商私有设置**：引擎自动识别 `vendorFamily`（`oplus` / `xiaomi` / `samsung` / `vivo` / `honor` / `meizu` / `aosp`），ColorOS 专属隐私键仅在 Oplus 设备写入，其他品牌自动切换通用 Android 隐私开关。

---

## Step 0：AI 全自动环境自检、装 ADB 与连接排障

先在项目根目录运行跨平台体检（推荐加 `--json` 便于程序化判断）：
```bash
python3 scripts/ui_server.py --doctor --json
```

按输出中的 `connectionStatus` / `vendorFamily` / `permMonitorDisabled` 自动走对应分支：

### 分支 A：`adb-missing`（电脑未装 ADB）
直接自动下载 Google 官方 Platform-Tools（约 6 MB，解压到 `local-snapshots/platform-tools/`，免管理员权限、不改系统 `PATH`）：
```bash
python3 scripts/ui_server.py --install-adb
python3 scripts/ui_server.py --doctor --json
```

### 分支 B：`no-device`（未检测到设备）
先直接拉起本地伴生网页（网页首屏自带 3 步连接向导且每 2 秒自动感应插线）：
```bash
python3 scripts/ui_server.py --port 8765 --open
```
同时口语指引用户在设备上操作：
1. **手机 / 平板**：打开 **设置 → 关于手机/平板**，连点 **版本号**（小米为 OS 版本）7 次开启开发者模式 → 进入 **开发者选项** 打开 **USB 调试**（小米/HyperOS 同时开启「USB 调试（安全设置）」）→ 连接数据线；
2. **Android TV / 小米电视**：开启电视 **网络 ADB 调试** 后在电脑执行 `adb connect <电视IP>:5555` 并在电视端按遥控器确定授权。

### 分支 C：`unauthorized`（未点屏幕授权）
提醒用户解锁设备屏幕，勾选 **一律允许** 并点击 **允许**，再重跑 `python3 scripts/ui_server.py --doctor --json`。

### 分支 D：ColorOS 17 权限受限（仅 Oplus 且 `persist.sys.permission.enable != false`）
直接帮用户在设备上弹出设置页：
```bash
python3 scripts/ui_server.py --open-settings locale      # 1. 引导临时切为 English
python3 scripts/ui_server.py --open-settings developer   # 2. 滑到底部开启 Disable system optimization
```
切回简体中文后（解锁永久生效，详见 [docs/prerequisites-coloros17.md](docs/prerequisites-coloros17.md)），再跑一次 `--doctor` 确认 `persist.sys.permission.enable=false`。

---

## Step 1：启动本地交互式伴生网页（视觉挑选 + Dry-Run 预览）

```bash
python3 scripts/ui_server.py --port 8765 --open
```
*(若想阻塞等待用户点「交给 AI」并直接拿到方案 JSON，加 `--wait-plan`。)*

告知用户打开 `http://127.0.0.1:8765/`：
- 仅绑 `127.0.0.1` + 全接口 `Host`/`Origin` 同源校验 + 会话 CSRF Token + 并发锁；
- 自动按设备品牌与形态匹配对应系统包模块（仅展示当前 ROM 实际已安装的包），支持 `⌘K` / `/` 全库检索与红线护盾审计；
- 双轨执行：**网页「立即执行」**（可视化 Dry-Run 差异预览 → 批量流式 SSE 实时进度 → 单一原子回滚点 + 战报 PNG）或 **「交给 AI」**（写入 `local-snapshots/approved-plan.json`）。

---

## Step 2：校验并执行用户批准的方案（AI 协作路径）

```bash
python3 scripts/ui_server.py --run-plan local-snapshots/approved-plan.json            # Dry-Run 预览（零写入）
python3 scripts/ui_server.py --run-plan local-snapshots/approved-plan.json --execute  # 实机批量执行
```

---

## Step 3：优化后复检、安全收尾与脱敏报告

```bash
python3 scripts/ui_server.py --doctor --json
```
向用户汇报：
1. 优化前后可用内存变化、真实变更项数与本次生成的原子回滚文件（`local-snapshots/rollback-*.json`）；
2. **安全收尾提醒**：若中途开启了 5555 无线调试（或电视网络 ADB），提醒用户用完后关闭无线调试，避免局域网长期暴露端口；
3. 若用户愿意为社区贡献新机型适配记录，可一键生成 100% 脱敏兼容性报告（自动剔除序列号、IP 与个人 App）：
   ```bash
   python3 scripts/ui_server.py --export-device-report
   ```

---

## Step 4：快应用拦截、未知包审计、原子回滚与异常急救顺序（全平台通用）

```bash
python3 scripts/ui_server.py --quickapp status --json     # 检测全品牌快应用状态
python3 scripts/ui_server.py --quickapp off --execute     # 安全挂起拦截广告强跳（可 --quickapp on 还原）
python3 scripts/ui_server.py --match --json               # 全机系统包证据审计（识别未知广告/遥测包）
python3 scripts/ui_server.py --list-snapshots             # 列出全部本地原子回滚点
python3 scripts/ui_server.py --rollback <file> --execute  # CLI 直接一键原子回滚指定快照
python3 scripts/ui_server.py --tool reapply --execute     # 重启后防复活巡检
python3 scripts/ui_server.py --tool restore-all --execute # OTA 大版本升级前一键全还原
python3 scripts/ui_server.py --tool wireless --execute    # 开启 5555 无线拔线 ADB
```
*(各品牌专属避坑与防卡米红线速查见 [docs/vendor-guides.md](docs/vendor-guides.md)，真机验证账本见 [devices/verified.json](devices/verified.json)。)*

**异常急救固定顺序（严禁把恢复出厂当第一反应）**：
1. 跑 `python3 scripts/ui_server.py --doctor` 确认系统正常响应；
2. 用网页「恢复与工具」点击最近一条 `rollback-*.json` 的 **一键回滚**，或直接 CLI 执行：
   `python3 scripts/ui_server.py --list-snapshots` → `python3 scripts/ui_server.py --rollback <最新文件> --execute`；
3. 若仍有异常，执行 `python3 scripts/ui_server.py --tool restore-all --execute` 并重启设备复验。
