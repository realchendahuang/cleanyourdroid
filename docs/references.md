# 社区参考开源项目调研

在立项前，我们检索了 GitHub 上主流的通用 Android ADB 精简工具、包名安全数据库以及 ColorOS 专向优化方案，作为本项目架构与安全标准的参考。

## 1. 通用 Android 无 Root 精简标杆

| 项目 | 仓库 | 定位与可借鉴亮点 |
| --- | --- | --- |
| **Universal Android Debloater Next Generation (UAD-ng)** | [Universal-Debloater-Alliance/universal-android-debloater-next-generation](https://github.com/Universal-Debloater-Alliance/universal-android-debloater-next-generation) | 社区最权威的跨平台 ADB 精简工具（Rust GUI），维护了高质量的厂商包分类与 `Recommended / Advanced / Expert / Unsafe` 安全评级体系，支持快照备份与恢复。 |
| **Canta** | [samolego/Canta](https://github.com/samolego/Canta) | 基于 Shizuku 的免电脑/免 Root 卸载工具，内置社区精简推荐列表与安全说明，强调用户层卸载可恢复。 |
| **android-debloat-list** | [MuntashirAkon/android-debloat-list](https://github.com/MuntashirAkon/android-debloat-list) | 独立维护的结构化 Android 精简数据库（区分 `aosp / oem / google / carrier / misc`），包含详细的风险提示与依赖关系说明，非常适合做包名初筛对照。 |
| **android-debloat-prompt** | [beebom-team/android-debloat-prompt](https://github.com/beebom-team/android-debloat-prompt) | 用 AI 辅助做谨慎、可逆 ADB 精简的工作流范式（先盘点、分类说明、逐批确认、保留回滚）。 |

## 2. ColorOS / OPPO 专向 ADB 优化项目

| 项目 | 仓库 | 定位与可借鉴亮点 |
| --- | --- | --- |
| **oneplus-coloros-debloat** | [aiy365/oneplus-coloros-debloat](https://github.com/aiy365/oneplus-coloros-debloat) | 针对 ColorOS 16 的免 Root ADB 指南与脚本，区分卸载与禁用服务，强调对通知面板和核心系统零破坏，附带备份、工作流与恢复文档。 |
| **ColorOs-Debloat-Guide** | [qubka/ColorOs-Debloat-Guide](https://github.com/qubka/ColorOs-Debloat-Guide) | 中文 ColorOS 精简包名参考指南，覆盖国内版常见欢太/小布/广告组件。 |
| **coloros16-adb-debloater** | [lcz007-ai/coloros16-adb-debloater](https://github.com/lcz007-ai/coloros16-adb-debloater) | ColorOS 16 分批精简 + 一键回滚 + 红线保护的脚本设计思路。 |
| **Debloat_ColorOS16** | [tarun-ainampudi/Debloat_ColorOS16](https://github.com/tarun-ainampudi/Debloat_ColorOS16) | `debloat.sh` / `rebloat.sh` 成对出现的极简可逆脚本组织方式。 |

## 3. 已吸收集成的核心架构精华

在研读上述 6 个代表性项目的脚本与工作流后，我们甄别去伪、将以下 7 项经真机验证有效的工程实践集成进了本项目：

1. **动态角色护栏 + 通配符红线**（借鉴 `beebom` & `lcz007`）：执行前通过 `cmd role get-role-holders`、`default_input_method`、`dumpsys webviewupdate` 实时保护当前桌面、默认浏览器、输入法与 WebView，并拦截 `*overlay*` / `*RRO*` / `com.android.providers.*`。
2. **智能降级阶梯 (`auto`) + 通知静音 (`mute`)**（借鉴 `aiy365` / `lcz007` / `beebom`）：面对 ColorOS 17 防冻结白名单自动从 `freeze` 降级到 `limit`（`appops` + `restricted` + `force-stop`），对不便冻结的商店/推送提供 `mute` 吊销通知权限并加 `user-fixed` 锁。
3. **“先写精确回滚脚本，再改设备”**（借鉴 `beebom` & `lcz007`）：每次 `--execute` 在改动前先记录每条命令的精准逆操作到 `local-snapshots/rollback-*.sh`。
4. **重启后幂等补冻 (`reapply`)**（借鉴 `lcz007` `freeze-keep.ps1`）：重启后自动巡检预设包状态，只对复活的包补冻/补压后台。
5. **五件套 `--user 0` 快照与差集验证**（借鉴 `aiy365` & `beebom`）：避免分身/私密空间污染计数，通过基线差集而非退出码判定实际效果。
6. **PSS 内存与量化健康体检 (`doctor.sh`)**（借鉴 `beebom` Phase 7）：统一使用 `dumpsys meminfo` 的真实 PSS 内存、`/data` 磁盘占用与 `logcat` 崩溃检测。
7. **官方体验调优与养护 (`tweaks.sh`)**：集成动画 `0.5x`、关闭无线扫描与 APK 上传、平板强制全应用分屏、内核 `cached_apps_freezer`、Termux 幽灵进程解除、以及官方 `pm art cleanup` / `sm fstrim` / `bg-dexopt-job`。

## 4. 明确规避的社区“绝不照抄”避坑项

研读不同开源项目间的冲突与实机踩坑记录后，本项目主动规避了以下高危做法：
- **不碰 `com.oplus.smartengine`**：社区实测 ColorOS 的包管理服务对其存在关联依赖清理风险，且停用会影响通知栏样式底色（若出现通知栏底色异常，自愈法为重新 `pm enable` 后重启或 `am force-stop com.android.systemui`）。
- **不碰 `com.oplus.securitypermission`、`com.oplus.appplatform`、`com.oplus.screenshot`、`com.coloros.activation`**：多个社区清单存在冲突，本项目按保守红线一律保护。
- **不做伪优化/无效项**：拒绝修改 SELinux 拒绝的 `setprop persist.*`、拒绝照搬在 ColorOS 17 已失效的系统包 `pm uninstall --user 0`、拒绝在未确认刷新率策略时强行覆写厂商魔改锁帧键。

## 5. 我们的差异化定位

目前 GitHub 上尚未出现专门针对 **OPPO Pad Mini (`OPD2515`)** 与 **ColorOS 17（Android 17）** 的免 Root ADB 精简与优化方案（现有 OPPO Pad Mini 相关仓库主要集中在内核移植与 Root 研究）。

本项目聚焦于：
1. **实机一手基线**：直接基于 `OPD2515` ColorOS 17 实机的 378 个系统包逐项验证，而非照搬旧版手机脚本；
2. **平板场景适配**：保留手写笔、磁吸键盘、PC 引擎、分屏与多窗口，并额外提供强制全应用分屏等平板专属调优；
3. **ColorOS 17 新特性排坑**：沉淀隐藏「禁用系统优化」入口、防冻结白名单与全局禁系统卸载等 ColorOS 17 实机一手证据。
