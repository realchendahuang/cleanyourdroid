# 全品牌 Android 与 Android TV 解锁及避坑速查手册

> **全品牌通用铁律**：
> 1. **绝不 Root / 不解锁 Bootloader / 不刷机**——免 Root `--user 0` 停用与挂起 100% 原子可逆，不影响 Widevine L1 高清流媒体与银行/支付环境。
> 2. **大版本 OTA 系统升级前，务必一键还原**：运行 `python3 scripts/ui_server.py --tool restore-all --execute`，升级完成后再重新应用，避免跨代 OTA 校验失败。
> 3. **遇到陌生机型或冷门包，先跑未知包体检**：`python3 scripts/ui_server.py --match`（只读零风险），绝不凭感觉盲删。

---

<a id="oplus"></a>
## 1. OPPO / 一加 / 真我（ColorOS 14–17 / OxygenOS / realme UI）

- **开启调试**：**设置 → 关于本机 → 版本信息**，连点 **版本号** 7 次 → 返回 **设置 → 系统与更新 → 开发者选项** 开启 **USB 调试**（USB 用途建议切「传输文件」）。
- **ColorOS 17 隐藏权限开关（必看）**：
  - ColorOS 17 在简体中文界面隐藏了「禁用系统优化（原禁止权限监控）」，否则 ADB 修改系统设置会报 `SecurityException`；
  - 可直接执行 `python3 scripts/ui_server.py --open-settings locale` 临时切为 **English** → 再执行 `--open-settings developer` 滑到底部开启 **Disable system optimization** → 切回中文后永久生效（图解见 [prerequisites-coloros17.md](prerequisites-coloros17.md)）。
- **防冻结白名单机制**：`com.oplus.cosa`、`com.oplus.gleanerservice`、`com.nearme.instant.platform`、`com.nearme.instant.card`、`com.heytap.openid` 这 5 个包执行 `pm disable-user` 会被系统静默弹回，CleanYourDroid 会自动降级为 `appops` 禁后台 + `standby-bucket restricted`，零崩溃。
- **快应用与负一屏快递取舍**：
  - 「安全拦截（`--quickapp off`）」仅挂起 `com.oppo.instant.local.service` 与 `com.nearme.instant.card`，**保留负一屏快递卡片点「全部」查看详情**；
  - 若想彻底堵死所有 `hap://` 广告强跳，用「彻底全拦（`--quickapp off-all`）」会一并挂起 `com.nearme.instant.platform`（可随时 `--quickapp on` 恢复）。
- **绝对红线（引擎已锁死）**：`com.heytap.mcs`（国行推送，删了收不到通知）、`com.tencent.soter.soterserver`（微信指纹/面容支付）、`com.oplus.gesture`（全面屏手势）、`com.oplus.wallpapers` / `uxdesign`（主题壁纸）、手写笔与磁吸键盘依赖（`com.oplus.ipemanager` / `com.oplus.globalcollect` / `com.oplus.pcengine`）及 `PERSISTENT` 底层服务。

---

<a id="xiaomi"></a>
## 2. 小米 / Redmi / POCO（HyperOS 1/2/3 & MIUI）

- **开启调试（有两个开关！）**：
  1. **设置 → 我的设备 → 全部参数与信息**，连点 **OS 版本（MIUI 版本）** 7 次；
  2. **设置 → 更多设置 → 开发者选项**，打开 **USB 调试**；
  3. **关键**：同时开启 **USB 调试（安全设置）**（部分机型需登录小米账号并插 SIM 卡确认），如需电脑直装 APK 再开启 **USB 安装**。
- **HyperOS 2/3 著名「卡米」红线（CleanYourDroid 底层已强制锁死）**：
  - `com.miui.securitycenter` / `com.miui.securityadd`（手机管家/安全中心）：删掉必卡开机或无限重启！
  - `com.miui.system` / `com.miui.core` / `com.miui.rom`：MIUI/HyperOS 框架核心资源，误删必卡米！
  - `com.tencent.soter.soterserver`：HyperOS 2 深度绑定生物识别与安全验证，误删易触发卡米！
  - `com.miui.cloudservice` / `com.xiaomi.account` / `com.xiaomi.finddevice`：小米云与查找手机。
  - `com.miui.home`（桌面）、`com.miui.miwallpaper` / `com.miui.aod`（超级壁纸/息屏）、`com.xiaomi.xmsf` / `xmsfkeeper`（小米推送）、`com.miui.powerkeeper`、`com.android.updater`（系统更新）。
- **默认 `[谨慎]` 不自动勾选的项**：`com.xiaomi.joyose`（云控与游戏温控调度）、`com.xiaomi.discover`（系统应用更新器）、`com.mipay.wallet` / `com.miui.nextpay`（NFC 门禁与交通卡）。
- **推荐动作**：开启模块 `11`（MSA / 系统广告方案 / 小米统计 / 小米画报 / 快应用）+ `--quickapp off --execute` 拦截小米快应用广告跳转。

---

<a id="samsung"></a>
## 3. 三星 Galaxy（One UI 6 / 7 / 8）

- **开启调试**：**设置 → 关于手机 → 软件信息**，连点 **编译编号（Build number）** 7 次 → 返回 **设置 → 开发者选项** 开启 **USB 调试**。
- **关于 GOS（`com.samsung.android.game.gos`）**：
  - One UI 7/8 原生已在 **Game Booster Labs（游戏助推器实验室）** 提供了替代性能管理开关，直接暴力停用 GOS 在新固件偶发刷新率调度异常；
  - CleanYourDroid 在模块 `13` 中已将 `com.samsung.android.game.gos` 与 `com.samsung.android.app.omcagent` 设为 **`[谨慎]` 默认不勾选**，按需确认后再勾。
- **关于 RAM Plus（虚拟内存）**：建议直接在 **设置 → 设备维护 → 内存 → RAM Plus** 用原生开关关闭（重启生效），避免无谓的闪存写入与微卡顿。
- **绝对红线（引擎已锁死）**：`com.sec.android.app.launcher`（One UI 主屏幕）、Knox 安全框架与 **Knox Guard（`com.samsung.android.kgclient`）**、生物认证（`com.samsung.android.biometrics.*` / `authfw`）、Samsung Pass、S Pen 浮窗指令（`aircommand`）、**设备维护（`com.samsung.android.lool`）** 以及 OTA 更新服务。
- **默认 `[谨慎]` 保护**：Samsung Wallet/Pay、三星笔记（S Pen）、模式与日常程序（Modes & Routines）、三星云。

---

<a id="vivo"></a>
## 4. vivo / iQOO（OriginOS 4/5/6 & FuntouchOS）

- **开启调试**：**设置 → 系统管理 → 关于手机 → 版本信息**，连点 **软件版本号** 7 次 → 进入 **开发者选项** 开启 **USB 调试**（部分国行机型需同时开启「允许通过 USB 安装应用」）。
- **最推荐的体验神技**：
  - OriginOS 桌面/通知栏高斯模糊吃 GPU 且部分应用锁 60Hz，可在「体验调优」勾选 **关闭全局窗口模糊**（`disable_window_blurs=1`）与 **强制全局高刷**（按需）；
  - 使用 `--quickapp off --execute` 一键挂起 `com.vivo.hybrid` 拦截快应用广告跳转。
- **绝对红线（引擎已锁死）**：`com.bbk.launcher2`（原子桌面）、`com.bbk.updater`（系统更新）、`com.vivo.permissionmanager`（权限中心）、`com.vivo.upslide`（控制中心）、`com.vivo.pem`（底层功耗管理）、`com.vivo.secime.service`（安全键盘）与 `com.vivo.pushservice`（推送）。
- **默认 `[谨慎]` 保护**：`com.vivo.wallet`（NFC 门禁/交通卡）、`com.vivo.cloud`、`com.bbk.appstore`、`com.vivo.browser`、`com.vivo.gamecube`。

---

<a id="honor-meizu"></a>
## 5. 荣耀（MagicOS 8/9）与魅族（Flyme 10/11）

- **荣耀 MagicOS**：
  - **设置 → 关于手机** 连点 **版本号** 7 次 → **系统和更新 → 开发人员选项** 开启 **USB 调试**（建议同时开启「仅充电模式下允许 ADB 调试」）；
  - **绝对红线（已锁死）**：`com.hihonor.systemmanager`（荣耀管家）、`com.hihonor.android.launcher`（桌面）、`com.hihonor.pushagent`（推送）、`com.hihonor.secime`（安全键盘）、`com.hihonor.android.hwouc`（OTA 更新）以及 **Magic 环协同（`com.hihonor.synergy` / `com.hihonor.multiscreen`）**；
  - 推荐停用模块 `16` 中的广告、HiView/BD 遥测、荣耀快应用（`com.hihonor.quickengine`）、负一屏资讯流与杂志锁屏；荣耀钱包、云空间、应用市场与浏览器默认 `[谨慎]` 保护。
- **魅族 Flyme**：
  - **设置 → 关于手机** 连点 **版本号** 7 次 → **辅助功能 → 开发者选项** 开启 **USB 调试**；
  - 推荐挂起 `com.meizu.flyme.hybrid`（魅族快应用）与 `com.meizu.compaign`（福利推广），引擎已锁死 `com.meizu.flyme.launcher` 与 `com.meizu.safe`，魅族钱包与商店默认 `[谨慎]` 保护。

---

<a id="pixel-aosp"></a>
## 6. Google Pixel / Nothing / Motorola / Sony（原生 & 类原生 AOSP）

- **开启调试**：**Settings → About phone** 连点 **Build number** 7 次 → **Settings → System → Developer options** 开启 **USB debugging**，无需额外账号或隐藏权限开关，插线授权即可直通。
- **绝对红线（引擎已锁死）**：
  - 原生与类原生桌面（`com.google.android.apps.nexuslauncher`、`com.nothing.launcher`、`com.motorola.launcher3`、`com.sonymobile.home`）；
  - **`com.android.vpndialogs`**（Clash / WireGuard / Tailscale 等 VPN 授权弹窗核心，误删将无法开启任何 VPN！）；
  - **`com.android.credentialmanager` / `com.android.companiondevicemanager` / `com.android.certinstaller`**（通行密钥、手表配对与证书安装）；
  - **`com.google.android.gms`**（Google Play 服务，仅通过独立 GMS 开关管理，绝不进入普通精简）。
- **防误杀机制**：模块 `10` 默认仅清理 Meta 静默安装器、运营商 AppSelector / Digital Turbine Ignite、Glance 锁屏广告与非核心谷歌预装；Spotify、Instagram、TikTok、Android Auto、Gemini、Health Connect、Device Health Services 等用户常用项全部标为 `[谨慎]` 默认不勾选。

---

<a id="android-tv"></a>
## 7. Android TV / Google TV / 小米电视 / 索尼 / TCL / 海信

- **开启网络 ADB 调试**：
  - **通用 Google TV / 索尼**：**设置 → 系统（或设备偏好设置）→ 关于**，对着 **版本号（Build）** 连按遥控器确定键 7 次 → 返回 **开发者选项** 开启 **USB 调试** / **网络调试**，记下电视局域网 IP；
  - **小米电视**：**设置 → 关于 → 产品型号** 连按 7 次 → **账号与安全 → ADB 调试** 设为允许；
  - 电脑终端执行 `adb connect <电视IP>:5555` 并在电视屏幕上按确定允许授权，即可打开 CleanYourDroid 网页管理（自动识别为 `Android TV` 形态并匹配模块 `17`）。
- **电视端铁律**：
  1. **严禁停用或卸载原生电视桌面、系统设置与信号源**（`com.mitv.tvhome`、`com.google.android.tvlauncher`、`com.amazon.tv.launcher`、`com.sony.dtv.tvx`、`com.android.tv.settings`、`com.mitv.tvplayer` 等均已锁进红线），避免没有备用桌面导致开机黑屏；
  2. 小米电视更新（`com.xiaomi.mitv.upgrade`）、电视管家（`com.xiaomi.mitv.tvmanager`）与 Google TV 语音遥控助手（`com.google.android.katniss`）默认标为 `[谨慎]`；
  3. **优化完成后务必关闭网络 ADB / 无线调试**，不要在家庭 Wi-Fi 下长期暴露 `5555` 端口。
