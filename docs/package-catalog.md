# Oplus / ColorOS 17 系统预装包分级盘点（OPPO Pad Mini 旗舰基线）

- **旗舰实机基线**：OPPO Pad Mini（`OPD2515` / ColorOS `V17.0.0` / Android `17`，固件 `OPD2515_17.0.1.201(CN01)`）；其余 OPPO / 一加 / 真我手机与平板由引擎自动跳过未安装包并动态加锁手机通话基带红线。
- **硬件核验**：`gsm.version.baseband = Virtual RILD Modem`（纯 Wi-Fi 平板，仅用于跨屏通信共享）
- **盘点基数**：378 个系统包（`data/opd2515-coloros17-system-packages.txt`）+ 15 个用户分区厂商预装包
- **交叉比对来源**：UAD-ng (`uad_lists.json`) + 真机 `dumpsys package`（`PERSISTENT` / `sharedUserId`）+ 真机 `ps` 实时内存占用 + APK 真实中文标签核验

---

## 一、378 个系统包总览分布

| 类别 | 数量 | 处理策略 |
| --- | ---: | --- |
| Overlay / APEX / Framework 基础设施 | 90 | 底层结构，**不碰** |
| UAD-ng `Unsafe`（高危核心） | 24 | 系统底线，**严禁触碰** |
| UAD-ng `Expert`（专家底层组件） | 65 | 耦合深，常规精简**不碰** |
| UAD-ng `Recommended`（推荐候选） | 79 | 经国行 + 平板二次筛查后分流至 Tier 1 / Tier 2 / 避坑保留 |
| UAD-ng `Advanced`（进阶候选） | 59 | 按需挑选，涉及互联/AI/音视频功能 |
| ColorOS 17 / 平板新增（社区未收录厂商包） | 50 | 已通过真机 APK 标签与 `dumpsys` 逐一验明身份 |
| 其他未收录底层包 | 11 | 多为 Android 17 / 高通驱动与网络栈，**不碰** |

---

## 二、Tier 1：推荐首批安全冻结（Safe）

特点：**纯广告/遥测/日志收集/一次性引导/纯 Wi-Fi 平板无用通话残留**，不带 `PERSISTENT` 标志，不影响平板手写笔、多窗口、系统推送与日常使用。

### 1. 遥测、用户行为采集与广告追踪

| 包名 | 实机名称 / 作用 | APK 大小 | 待机常驻内存（实测） |
| --- | --- | ---: | ---: |
| `com.oplus.statistics.rom` | 数据基础服务（用户体验计划遥测） | 13 MB | ~114 MB |
| `com.oplus.metis` | 智慧决策服务（用户行为收集） | 39 MB | ~145 MB |
| `com.oplus.cosa` | 应用增强服务（定时连接 OPPO 服务器上报） | 12 MB | ~129 MB |
| `com.oplus.gleanerservice` | 智慧数据感知（ColorOS 17 新增） | 19 MB | 按需拉起 |
| `com.heytap.openid` | OpenID 广告与设备追踪标识（若用欢太云盘异常可恢复） | 10 MB | ~103 MB |

### 2. 众测、后台日志与开发诊断

| 包名 | 实机名称 / 作用 | APK 大小 | 待机常驻内存（实测） |
| --- | --- | ---: | ---: |
| `com.oplus.logtrial` | OS 众测（内测反馈包） | 36 MB | 按需拉起 |
| `com.oplus.onetrace` | OneTrace 反馈抓日志工具 | 5 MB | 按需拉起 |
| `com.oplus.obrain` | OBrain 国行日志收集组件 | 5 MB | 按需拉起 |
| `com.oplus.powermonitor` | 耗电监控日志上报 | 2 MB | ~99 MB |
| `com.oplus.qualityprotect` | QualityProtect 系统使用质量日志 | 2 MB | 按需拉起 |
| `com.oplus.lfeh` | OplusLFEHer 日志辅助 | <1 MB | 按需拉起 |
| `com.android.traceur` | AOSP 系统跟踪（开发者调试工具） | — | 按需拉起 |
| `com.android.egg` | Android 版本彩蛋 | — | 无 |

### 3. 一次性引导与快应用推广体系

| 包名 | 实机名称 / 作用 | APK 大小 | 待机常驻内存（实测） |
| --- | --- | ---: | ---: |
| `com.oplus.upgradeguide` | 升级指南（升级后介绍新特性） | 38 MB | 按需拉起 |
| `com.coloros.operationManual` | 帮助与反馈 | 26 MB | 按需拉起 |
| `com.nearme.instant.platform` | 快应用中心（免安装推广跳转重灾区） | **83 MB** | 按需拉起 |
| `com.oppo.instant.local.service` | 快应用本地派发（DeliverServer） | 2 MB | 按需拉起 |
| `com.nearme.instant.card` | 智慧服务框架（快应用卡片） | 22 MB | ~96 MB |

### 4. 纯 Wi-Fi 平板无用的手机通话/运营商残留

| 包名 | 实机名称 / 作用 | APK 大小 | 说明 |
| --- | --- | ---: | --- |
| `com.ted.number` | 智能识别陌生号码 | 24 MB | 无 SIM 卡槽，平板几乎无用 |
| `com.oppo.ctautoregist` | 中国电信自注册（CTAutoRegist） | <1 MB | 运营商注册残留 |
| `com.oplus.beidouservice` | 泛北斗消息服务 | 4 MB | 手机卫星消息组件 |
| `com.oplus.voice.crs` | 视频彩铃开关（CrsVcrbtSwitch） | 2 MB | 手机通话彩铃组件 |
| `com.coloros.remoteguardservice` | 远程守护服务 | 3 MB | 远程定位/老人守护统计组件 |

---

## 三、Tier 2：按个人习惯勾选（Optional，内存与清爽度收益最大）

> 以下按使用场景拆成 5 个模块，建议根据自己的习惯整组保留或冻结。

### 模块 A：信息流、自带浏览器与软件商店（**最吃内存**）

| 包名 | 实机名称 / 作用 | APK 大小 | 待机常驻内存（实测） | 冻结影响 |
| --- | --- | ---: | ---: | --- |
| `com.coloros.assistantscreen` | 负一屏 / 速览 | 64 MB | **~271 MB**（双进程） | 关闭桌面最左侧负一屏信息流 |
| `com.heytap.browser` | 自带浏览器（广告较多） | **213 MB** | 按需拉起 | 用 Chrome / Edge / Via 替代即可 |
| `com.heytap.market` | 欢太软件商店 | 89 MB | **~191 MB** | 冻结后无法自动更新系统内置 App，需要更新时临时解冻即可 |
| `com.heytap.quicksearchbox` | 全局搜索（桌面下拉搜索） | 105 MB | **~134 MB** | 失去桌面下拉搜索，同时彻底去掉下拉广告资讯 |
| `com.oplus.dmp` | 融合搜索数据引擎 | 43 MB | **~163 MB** | 与全局搜索配套；保留全局搜索时建议保留 |

### 模块 B：小布助手 & OPPO AI 套件

| 包名 | 实机名称 / 作用 | APK 大小 | 待机常驻内存（实测） | 冻结影响 |
| --- | --- | ---: | ---: | --- |
| `com.heytap.speechassist` | 小布助手 | 119 MB | 按需拉起 | 关闭小布语音助手 |
| `com.oplus.ovoicemanager` | 语音核心服务 | — | 按需拉起 | 关闭语音唤醒/控制 |
| `com.oplus.ovoicemanager.wakeup` | 语音唤醒常驻服务 | — | **~108 MB** | 停用后台语音唤醒监听 |
| `com.coloros.colordirectservice` | 小布识屏 | 54 MB | 按需拉起 | 停用长按识屏 |
| `com.coloros.sceneservice` | 数据服务平台 / 小布建议 | 55 MB | 按需拉起 | 停用设置里的小布建议场景 |
| `com.oplus.aimemory` | 小布记忆（Mind Space） | 77 MB | 按需拉起 | 停用 AI 摘要收藏空间 |
| `com.oplus.aipaint` | AI 妙绘 | 38 MB | **~110 MB** | 停用 AI 涂鸦绘图 |
| `com.oplus.aiwriter` | AI 写作 | 15 MB | 按需拉起 | 停用输入框 AI 写作弹窗 |
| `com.oplus.aiwidgets` | 智慧控件 | 4 MB | 按需拉起 | 停用 AI 桌面控件 |
| `com.oplus.aiunit` | AI 服务底座（**谨慎**） | 113 MB | **~123 MB** | 若使用相册 AI 消除/本地 OCR/AI 摘要，**建议保留** |

### 模块 C：游戏中心与娱乐工具

| 包名 | 实机名称 / 作用 | APK 大小 | 冻结影响 |
| --- | --- | ---: | --- |
| `com.oplus.games` | 游戏中心 / 游戏助手 | **161 MB** | 停用游戏侧边工具栏与游戏中心推广；重度手游玩家建议保留 |
| `com.coloros.video` | 自带媒体播放器 | 24 MB | 用第三方播放器（VLC/MX/VidHub 等）替代即可 |
| `com.coloros.karaoke` | K 歌耳返 | — | 停用耳返监听 |

### 模块 D：OPPO 生态互联、云服务与远程办公

| 包名 | 实机名称 / 作用 | APK 大小 | 待机常驻内存（实测） | 冻结影响 |
| --- | --- | ---: | ---: | --- |
| `com.heytap.cloud` | OPPO 云服务 | 32 MB | 按需拉起 | 不用 OPPO 云备份/相册同步可冻 |
| `com.coloros.findmyphone` | 查找设备 | — | 按需拉起 | 若冻结请先在设置中关闭“查找设备” |
| `com.oplus.vip` | 我的 OPPO（账号服务） | <1 MB | 按需拉起 | 会员中心入口 |
| `com.oplus.remotecontrol` | 远程控制电脑 | 40 MB | 按需拉起 | 不用 O+ 远控 Mac/Windows 可冻 |
| `com.oplus.owork` | 网页端访问本机 | 17 MB | 按需拉起 | 不用随身工作台网页端可冻 |
| `com.oplus.padconnect` | 跨屏互联 | — | **~144 MB** | **用 OPPO/一加手机协同互联务必保留** |
| `com.heytap.accessory` | 设备快连框架 | — | **~272 MB**（双进程） | 影响靠近弹窗配对/互联，用 OPPO 生态务必保留 |
| `com.oplus.devicehub` | 三方设备管理 | 35 MB | 按需拉起 | 管理生态/第三方互联设备 |
| `com.oplus.linker` | 跨端协同（OPSynergy） | — | 按需拉起 | 与跨屏互联配套 |

### 模块 E：辅助与零碎小功能

| 包名 | 实机名称 / 作用 | APK 大小 | 备注 |
| --- | --- | ---: | --- |
| `com.coloros.childrenspace` | 儿童模式 | 32 MB | 无儿童使用场景可冻 |
| `com.coloros.floatassistant` | 悬浮球 | — | 不用悬浮球可冻 |
| `com.coloros.codebook` | 系统密码本 | — | 用 1Password / Bitwarden 可冻 |
| `com.coloros.smartlock` | 穿戴设备智能解锁 | — | 常驻 ~89 MB，不用手表解锁可冻 |
| `com.coloros.accessibilityassistant` | AI 无障碍字幕 | — | 不用实时字幕可冻 |
| `com.google.ar.core` | Google AR 服务 | — | 不用 AR 应用可冻 |
| `com.microsoftsdk.crossdeviceservicebroker` | Windows 连接服务 | — | 不用 Link to Windows 可冻 |

---

## 四、特别避坑清单（社区常推荐删，但在国行 OPPO Pad Mini 上**强烈建议保留**）

| 包名 | 真实作用（实机核验） | 为什么不能照搬 UAD-ng 删除 |
| --- | --- | --- |
| `com.heytap.mcs` | **欢太系统级统一推送（HeyTap Push）** | UAD-ng 标 Recommended，但国行微信/QQ/电商等 App 后台省电收通知依赖它，删掉会导致漏消息。 |
| `com.tencent.soter.soterserver` | **腾讯 Soter 生物识别鉴权** | UAD-ng 标 Recommended，但国内**微信指纹/面容支付**依赖它。 |
| `com.oplus.ipemanager` | **手写笔与磁吸键盘管理器**（74 MB） | 实机 `dumpsys` 证实负责 `PencilPanel`、`PencilFirmwareUpdate`、`KeyboardService`，平板配件核心。 |
| `com.oplus.globalcollect` | **手写笔演示笔与悬浮轮盘服务** | 名字像“全局数据收集”，实机 `dumpsys` 证实是 `DemonstrationPenService` + `RouletteWindowService`，极易误杀！ |
| `com.coloros.phonemanager` | 手机管家 | 虽后台常驻 ~213 MB，但与设置中的自启动/权限/省电跳转强耦合，直接移除易致设置页面闪退。 |
| `com.oplus.pcengine` | PC 引擎（38 MB） | 平板桌面 / PC 级办公应用（如 PC 级 WPS）运行依赖。 |
| `com.coloros.smartsidebar` | 智能侧边栏 | 平板高频分屏/浮窗入口（常驻 ~100 MB），确认完全不用侧边栏再考虑冻结。 |
| `com.globaldrag.dragplugin` | 全局拖拽插件 | 平板分屏跨应用拖图/拖文件支持。 |
| `com.oplus.smartmediacontroller` | 声音分轨（4 MB） | 独立调节不同应用音量，实用且不占内存。 |
| `com.oplus.colorx` | 图形增强服务（23 MB） | 视频/游戏画质超分或插帧能力。 |
| `com.oplus.olc` / `com.oplus.healthservice` / `com.qti.qcc` | 带有 `PERSISTENT` 标志的底层服务 | 强制冻结可能被系统反复拉起导致异常耗电，不放入常规精简列表。 |

---

## 五、无需 ADB：厂商预装在用户分区、可直接长按卸载的 15 个 App

OPPO 将以下 15 个自带工具装在用户分区（`pm list packages -3`），**不需要 ADB**，在桌面长按或设置里即可直接卸载（按个人需要保留）：

- `com.oplus.tips`（使用技巧）
- `com.heytap.health`（欢太健康）
- `com.oplus.melody`（无线耳机）
- `com.oplus.wpslauncher`（PC 级 WPS 启动器）
- `com.oplus.phonemanagerlite`（管家轻量化组件）
- `andes.oplus.documentsreader`（文档查看器）
- `com.heytap.themestore`（主题商店）
- `com.coloros.alarmclock`（时钟）
- `com.coloros.calculator`（计算器）
- `com.coloros.calendar`（日历）
- `com.coloros.filemanager`（文件管理）
- `com.coloros.note`（便签）
- `com.coloros.ocrscanner`（扫一扫 / 扫描）
- `com.coloros.soundrecorder`（录音）
- `com.coloros.weather2`（天气）

---

## 六、ColorOS 17 实测发现：防冻结静默保护（`new state: default`）

在 `OPD2515_17.0.1.201(CN01)` 真机执行 `pm disable-user --user 0` 时，发现 ColorOS 17 对部分系统包存在**防冻结白名单**：命令退出码仍为 `0`，不会报错，但输出会静默弹回 `new state: default`（实际并未停用）。

目前已实测命中防冻结保护的 5 个包：
- `com.oplus.cosa`（应用增强服务）
- `com.oplus.gleanerservice`（智慧数据感知）
- `com.heytap.openid`（OpenID 广告/设备追踪）
- `com.nearme.instant.platform`（快应用中心）
- `com.nearme.instant.card`（智慧服务框架 / 快应用卡片）

**工程化应对（已真机实测验证）**：
1. **ColorOS 17 权限边界实测结论**：不仅这 5 个包防 `disable-user`，ColorOS 17 在免 Root 下还**全局禁止了对只读系统分区包的 `pm uninstall --user 0`**（返回 `Failure [only root can delete system app for a particular user]`），旧版 ColorOS 15/16 的系统卸载脚本均已失效。
2. `scripts/apply.sh` 已升级检测逻辑：命中 `new state: default` 或系统卸载拒绝时不再误报 `OK`，而是显式标记 `[PROTECTED]` 并汇总计数。
3. 对上述 5 个防冻结白名单包，最佳实践是 **`limit` 后台限制模式**（`appops set RUN_IN_BACKGROUND/RUN_ANY_IN_BACKGROUND/WAKE_LOCK ignore` + `am set-standby-bucket restricted` + `am force-stop`），实测 5/5 全部退出后台驻留；对带推广界面的 `com.nearme.instant.platform` 还可额外使用 `suspend`（`pm suspend --user 0`）阻止被外部 App 拉起。

---

## 盘点进度

- [x] 已采集实机 378 个系统包完整脱敏基线（`data/opd2515-coloros17-system-packages.txt`）
- [x] 已完成 UAD-ng + 真机 `dumpsys` + 实机内存排行 + ColorOS 17 新增包身份核验
- [x] 已拆分为 `profiles/01~17` 共 17 个双语模块（354 个精选包，其中 `01~09` 为 Oplus 旗舰模块）+ `redline-do-not-touch.txt`（176 个全品牌红线包）
- [x] 已实机跑通 `conservative` 方案（OPD2515 零崩溃，累计释放 ~377 MB 可用内存）
- [x] 已完成最佳实践文档 [docs/best-practices.md](best-practices.md) 与全品牌避坑手册 [docs/vendor-guides.md](vendor-guides.md)
