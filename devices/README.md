# 社区实测机型库与验证账本 / Verified Android Devices

本目录记录经真机实测与社区基线的 Android 设备兼容状态，结构化真源位于 [`verified.json`](verified.json)（透明区分 **真机实测通过 `real-device-verified`** 与 **社区基线待复测 `community-baseline`**）。

## 验证状态一览（7 大品牌家族 · 354 精选包 · 176 项红线）

| 品牌 / 机型 | 系统家族 | 形态 | 证据等级 | 对应文档 |
| :--- | :--- | :--- | :---: | :--- |
| **OPPO Pad Mini (`OPD2515`)** | ColorOS V17.0.0 (Android 17) | `wifi-tablet` | **真机全量实测** | [实测报告](oppo-pad-mini-opd2515-coloros17.md) |
| **Xiaomi / Redmi / POCO** | HyperOS 1–3 / MIUI 14 | `phone` / `foldable` / `tablet` | 社区基线（58 包 + 防卡米红线） | [小米避坑指南](../docs/vendor-guides.md#xiaomi) |
| **Samsung Galaxy** | One UI 6 / 7 / 8 | `phone` / `foldable` / `tablet` | 社区基线（66 包 + Knox/S Pen 红线） | [三星避坑指南](../docs/vendor-guides.md#samsung) |
| **vivo / iQOO** | OriginOS 4–6 / FuntouchOS | `phone` / `foldable` / `tablet` | 社区基线（32 包 + 快应用） | [vivo 避坑指南](../docs/vendor-guides.md#vivo) |
| **Honor / Meizu** | MagicOS 8–9 / Flyme 10–11 | `phone` / `tablet` | 社区基线（34 包 + Magic 环红线） | [荣耀/魅族指南](../docs/vendor-guides.md#honor-meizu) |
| **Google Pixel / Nothing / Moto / Sony** | Android 13–17 (Stock / AOSP) | `phone` / `tablet` | 社区基线（41 包 + VPN/原生桌面红线） | [Pixel / AOSP 指南](../docs/vendor-guides.md#pixel-aosp) |
| **Android TV / Google TV / 小米电视** | Android TV 11–14 | `tv` | 社区基线（37 包 + 防黑屏红线） | [电视指南](../docs/vendor-guides.md#android-tv) |

## 如何 10 秒贡献你的真机验证记录？

1. 连接你的 Android 手机、折叠屏、平板或电视后，运行：
   ```bash
   python3 scripts/ui_server.py --export-device-report   # 导出 100% 脱敏机型报告
   python3 scripts/ui_server.py --match --json           # 审计冷门/未知系统包
   ```
2. 报告已**自动剔除设备序列号、Wi-Fi IP、MAC 与个人第三方应用列表**。
3. 提交一个 **Verified Device Report** Issue，或提交 PR 更新 `devices/verified.json` 并新增 `devices/<brand>-<model>.md`！
