# CleanYourDroid（净卓）Android ADB 优化最佳实践指南

本指南基于旗舰精校机型 **OPPO Pad Mini (`OPD2515` / ColorOS `V17.0.0` / Android `17`)** 的真机实测结果编写，同时适用于 OPPO / 一加 / 真我全系手机与平板（手机及蜂窝平板会自动启用通话/短信/基带红线保护）。

---

## 一、先看核心真相：ColorOS 17 的四层处理矩阵

如果你看过网上的 ColorOS 14/15/16 老教程，请注意 **ColorOS 17 在系统权限边界上有重大变化**（均已在真机 `OPD2515_17.0.1.201(CN01)` 实测确认）：

| 处理方式 | 对应命令 / 脚本模式 | ColorOS 17 实测支持情况 | 适用对象与最佳用法 |
| --- | --- | --- | --- |
| **1. 冻结（首选）** | `freeze` (`pm disable-user --user 0`) | **大多数系统包生效**，图标消失且完全不占后台，随时 `pm enable` 秒恢复 | 普通遥测、日志、升级指南、通话残留、负一屏、自带浏览器、小布、游戏中心等（`01`、`03`~`08`） |
| **2. 限制后台** | `limit` (`appops ignore` + `standby-bucket restricted` + `force-stop`) | **100% 生效**，专治 ColorOS 17 防冻结白名单 | 执行 `disable-user` 会被静默弹回 `default` 的顽固系统组件（`02` 模块的 5 个包：快应用/应用增强/OpenID 等） |
| **3. 挂起防拉起** | `suspend` (`pm suspend --user 0`) | **实测生效**，弹窗阻止外部静默拉起 | 配合 `limit` 加强封锁快应用中心（`com.nearme.instant.platform`）等容易被广告跳转拉起的入口 |
| **4. 用户层卸载** | `uninstall` (`pm uninstall --user 0`) | **仅对用户分区预装生效**；对只读系统分区包，ColorOS 17 免 Root 下已硬禁止（报错 `only root can delete system app`） | 位于 `/data/app` 的 15 个可卸载厂商自带 App（`09-l2-removable-vendor-apps.txt`），也可直接在桌面长按卸载 |

> [!TIP]
> **黄金口诀**：系统包优先 `freeze` → 遇到 `[PROTECTED]` 改用 `limit`（需要防跳转可叠加 `suspend`）→ 用户分区自带 App 按需 `uninstall` → 绝不触碰 `redline-do-not-touch.txt`。

---

## 二、全模块分级总览（自由勾选）

运行 `python3 scripts/ui_server.py --port 8765 --open` 可在本地可视化工作台按品牌与风险筛选全部 **17 组共 354 个双语精选包 + 176 项防砖红线**（macOS/Linux 也可运行 `./scripts/apply.sh --list`）。下方为 Oplus / ColorOS 17 核心模块总览（其余品牌模块 `10`–`17` 详见 [vendor-guides.md](vendor-guides.md)）：

| 分级 | 模块文件 | 数量 | 推荐动作 | 定位与影响 |
| --- | --- | ---: | --- | --- |
| **L1 推荐必选** | `01-l1-safe-freeze.txt` | 24 | `freeze` | 遥测、商业广告、锁屏画报、众测日志、升级指南、纯 Wi-Fi 平板无用通话/北斗/彩铃残留（**手机自动锁死通话项**） |
| **L1+ 顽固项** | `02-l1-protected-limit.txt` | 5 | `limit` | ColorOS 17 防冻结白名单上报与快应用（`cosa` / `gleanerservice` / `instant.platform` / `instant.card` / `openid`） |
| **L2 省内存大户** | `03-l2-feeds-and-browser.txt` | 5 | `freeze` | 负一屏（271MB）、OxygenOS Shelf、自带浏览器（213MB）、全局搜索（134MB）、融合搜索（163MB） |
| **L2 独立模块** | `04-l2-app-market.txt` | 1 | `freeze` | 欢太软件商店（191MB），单拆方便更新系统内置 App 时临时秒恢复 |
| **L2 语音与 AI** | `05-l2-breeno-ai.txt` | 11（含 1 谨慎） | `freeze` | 小布助手/唤醒/识屏/建议/小布记忆/AI 妙绘/写作/智慧控件/深度思考（`aiunit` 默认 `[谨慎]` 保留） |
| **L2 游戏影音** | `06-l2-games-and-media.txt` | 7 | `freeze` | 游戏中心（161MB）、旧版游戏中心、自带视频/欢太视频/音乐/阅读、K 歌耳返 |
| **L2 生态互联** | `07-l2-oppo-ecosystem.txt` | 10（含 1 谨慎） | `freeze` | OPPO 云、查找设备、我的 OPPO、远控电脑、网页访问本机、跨屏互联、设备快连（`finshell.wallet` NFC 钱包默认 `[谨慎]` 保留） |
| **L2 辅助工具** | `08-l2-misc-tools.txt` | 8 | `freeze` | 儿童模式、数字健康、悬浮球、密码本、手表解锁、无障碍字幕、ARCore、Link to Windows |
| **L2 用户预装** | `09-l2-removable-vendor-apps.txt` | 15（默认未勾选） | `uninstall` | 装在 `/data/app` 的使用技巧、欢太健康、无线耳机、WPS 启动器、基础工具等，按需勾选卸载 |
| **多品牌扩展** | `10`–`17`（通用/小米/三星/vivo/荣耀魅族/电视） | 268（含 41 谨慎） | `auto` | 自动按当前设备 ROM 过滤展示，NFC 钱包、云同步、用户常用 App 与温控组件均默认 `[谨慎]` 保护 |
| **L4 系统红线** | `redline-do-not-touch.txt` | 176 | **严禁触碰** | 全品牌核心系统框架、VPN 弹窗、国行推送、Soter 生物支付、Knox/S Pen、手写笔/键盘、电视原生桌面与信号源 |

---

## 三、三套开箱即用预设方案（推荐直接按需选一档）

### 档位 1：`conservative`（保守稳妥 — 新手与全生态用户首选）
- **包含**：`freeze 01` + `limit 02`（共 23 个包）
- **保留**：全部 OPPO 特色功能（负一屏、小布、商店、互联、游戏、手写笔）100% 完好
- **实机验证效果**：18 冻结 + 5 限后台全部生效，**零崩溃**，可用内存实测释放 **~377 MB**（`1343 MB → 1720 MB`）
- **命令**：
  ```bash
  # 先预览
  ./scripts/apply.sh preset conservative
  # 确认后执行
  ./scripts/apply.sh preset conservative --execute
  ```

### 档位 2：`balanced`（均衡清爽 — 日常主力平板最推荐）
- **包含**：`conservative` + `freeze 03`（负一屏/自带浏览器/全局搜索）+ `freeze 08`（儿童模式/悬浮球/密码本等）
- **保留**：欢太商店、小布 AI、游戏助手、手写笔、OPPO 跨屏互联全部保留
- **收益**：彻底清掉桌面最爱弹广告的负一屏与下拉信息流，预期额外释放 **500~600 MB** 后台常驻内存
- **前提**：已安装 Chrome / Edge / Via 等常用浏览器
- **命令**：
  ```bash
  ./scripts/apply.sh preset balanced
  ./scripts/apply.sh preset balanced --execute
  ```

### 档位 3：`aggressive`（极客极致 — 纯净大屏生产/娱乐终端）
- **包含**：`balanced` + `freeze 04`（欢太商店）+ `05`（小布与 AI）+ `06`（游戏中心/自带播放器）+ `07`（OPPO 云与生态互联）
- **保留**：依然强制保护 `redline-do-not-touch.txt`（手写笔、磁吸键盘、国行消息推送、微信指纹支付、分屏多窗口、声音分轨、相册 AI 底座 `aiunit`）
- **适合人群**：不用 OPPO 手机生态协同、不用小布语音、完全用第三方软件和 Play 商店/官网包的用户
- **命令**：
  ```bash
  ./scripts/apply.sh preset aggressive
  ./scripts/apply.sh preset aggressive --execute
  ```

---

## 四、自由拼装与精细控制示例

如果不套预设，可以像搭积木一样自由组合任意模块与动作：

```bash
# 例 1：只冻结负一屏、自带浏览器和小布 AI
./scripts/apply.sh freeze profiles/03-l2-feeds-and-browser.txt profiles/05-l2-breeno-ai.txt --execute

# 例 2：给快应用中心再加一层挂起锁，防止其他 App 静默跳转拉起
adb shell pm suspend --user 0 com.nearme.instant.platform

# 例 3：更新系统内置 App 时，临时恢复欢太软件商店，更完再冻回去
./scripts/apply.sh restore profiles/04-l2-app-market.txt --execute
./scripts/apply.sh freeze profiles/04-l2-app-market.txt --execute

# 例 4：卸载自己在 09 清单里取消注释的用户分区厂商预装 App
./scripts/apply.sh uninstall profiles/09-l2-removable-vendor-apps.txt --execute

# 例 5：一键恢复整套预设（OTA 大版本升级前推荐执行）
./scripts/apply.sh restore-preset balanced --execute
```

---

## 五、系统体验调优与官方养护（`scripts/tweaks.sh`）

除了精简冗余预装，本项目还集成了在 **ColorOS 17 / Android 17** 真机逐项验证通过的免 Root 系统调优与官方养护能力。所有改动均默认 `DRY-RUN` 预览，执行前自动读取旧值生成 `local-snapshots/rollback-tweaks-*.sh`，**100% 精确可逆**。

```bash
# 查看全部调优与养护项
./scripts/tweaks.sh --list

# 一键应用推荐体验组合（预览 / 执行）
./scripts/tweaks.sh recommended
./scripts/tweaks.sh recommended --execute
```

### 推荐组合包含的 4 项高价值调优
1. **`anim`（动画 `0.5x` 提速）**：将 `window / transition / animator` 缩放设为 `0.5`，开关应用与分屏切换明显更跟手且保留过渡质感。
2. **`privacy-scan`（无线扫描省电 + 关闭 APK 上传）**：实机查证 ColorOS 17 默认开启 `wifi_scan_always_enabled=1`、`ble_scan_always_enabled=1`、`upload_apk_enable=1`（上传侧载 APK 信息）与 `oplus_customize_apk_prescan_switch=1`；关闭后既省电又加速本地 APK 安装并保护隐私。
3. **`tablet-multitask`（平板全应用强制分屏）**：开启 `enable_non_resizable_multi_window=1`，强制让不适配平板横屏/分屏的顽固 App 也能进入多窗口与自由缩放。
4. **`freezer`（Android 内核进程冻结器）**：开启 `cached_apps_freezer=enabled`（基于内核 `cgroup freezer`，重启生效），挂起后台缓存进程 CPU 线程显著降低待机耗电。

### 按需可选的高阶调优
- **`touch`**：将 `long_press_timeout`（默认 `400ms`）与 `multi_press_timeout`（默认 `300ms`）缩短至 `250ms`，触控更跟手。
- **`phantom`**：为 Termux / Linux 开发环境解除 Android 12+ 的 32 个子进程上限（关闭幽灵进程杀手）。
- **`dns <hostname|auto|off>`**：配置系统级 DNS-over-TLS 去广告（**注意**：若日常开启 Clash / FlClash 等代理分流软件，请保持 `auto` 避免 DNS 冲突）。
- **`wireless`**：一键开启 `adb tcpip 5555` 并打印平板 Wi-Fi IP，支持拔线无线维护，亦可配合 **Shizuku + Canta / Hail（雹）** 实现脱机端管理。

### 官方存储与 ART 编译养护（不改任何系统设置）
适合在大版本 OTA 更新后、新装一批应用后，或每 1~2 个月跑一次：
```bash
# 快速养护：清理过时 ART 产物 (pm art cleanup) + UFS 闪存整理 (sm fstrim) + 清理全局临时缓存
./scripts/tweaks.sh maintain --execute

# 深度编译养护：额外触发官方多线程 ART 编译优化 (cmd package bg-dexopt-job，耗时 3~10 分钟，建议插电运行)
./scripts/tweaks.sh maintain --dexopt --execute
```

---

## 六、标准操作与安全守则（SOP）

1. **先体检再动手**：操作前后各跑一次 `python3 scripts/ui_server.py --doctor`（支持 `--json`），用真实内存、包数差集与崩溃日志做客观对比。
2. **先 Dry-Run 预览再执行**：网页端「立即执行」自带 **可视化 Dry-Run 差异预览**，CLI 默认只预览不改设备，确认无误再加 `--execute`。
3. **四重动态护栏与精准原子回滚**：每次 `--execute` 都会实时保护当前桌面/默认浏览器/输入法/WebView/拨号/短信，并仅对真实变更项生成 `local-snapshots/rollback-*.json`（支持 `--rollback <file> --execute` 跨平台一键还原）。
4. **重启后一键补冻**：系统重启后个别白名单后台项可能复活，随时执行 `python3 scripts/ui_server.py --tool reapply --execute` 做幂等补压即可。
5. **OTA 升级前一键还原**：收到大版本系统更新时，先执行 `python3 scripts/ui_server.py --tool restore-all --execute` 还原再升级，升级后再重新应用并做 ART 养护。
6. **切回简体中文并关闭无线调试**：ColorOS 17 临时切英文开启「禁用系统优化」后可随时切回简体中文；若开启过 5555 无线调试，用完务必关闭。
