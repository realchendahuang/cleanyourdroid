# 前置准备：Oplus / ColorOS 17 开启 ADB 与解除权限监控

> 适用于 OPPO / 一加 / 真我全系 ColorOS 17 手机与平板（图文实拍基于 OPPO Pad Mini `OPD2515`；在本地网页版顶部点击「权限受限 · 点此解锁」也可一键直达设备对应设置页）。

## 1. 开启开发者选项与 USB 调试

1. 打开平板 **设置 → 关于本机 → 版本信息**，连续点击 **版本号** 7 次开启开发者模式。
2. 返回 **设置 → 系统与更新 → 开发者选项**，打开 **USB 调试**。
3. 使用数据线连接电脑，在平板弹窗中勾选允许调试，电脑端执行 `adb devices` 看到 `device` 状态即就绪。

---

## 2. ColorOS 17 独家避坑：开启「禁用系统优化」（原「禁止权限监控」）

在早期 ColorOS 版本中，开发者选项底部有 **「禁止权限监控」** 开关，用于放行 ADB 的 `pm grant` 授权与部分受保护配置。

在 **OPPO Pad Mini（ColorOS V17.0.0 / Android 17）** 中，该选项发生了两个重要变化：
1. **名称变更**：更名为 **「禁用系统优化」**（`Disable system optimization`），位于「停止限制子进程」正下方、「自动填充」上方，底层仍控制 `OplusActivityManager.setPermissionInterceptEnable()`（对应属性 `persist.sys.permission.enable`）。
2. **简体中文下默认隐藏**：在中文语言且权限监控默认开启时，设置页面不会渲染该条目，搜索也无法搜到。

### 开启步骤

1. 进入 **设置 → 系统与更新 → 语言与地区**，临时将系统语言切换为 **English**。
2. 进入 **Settings → System & update → Developer Options**，滑动到底部附近，在 **Disable child process restrictions** 正下方即可看到 **Disable system optimization**。
3. 打开开关，在风险确认页等待 5 秒倒计时结束后点击确认。
4. 切回简体中文即可（权限监控关闭后，该开关在中文界面下也会保持显示，方便日后随时恢复）。

### 实机对比图

**简体中文界面（该选项默认隐藏在「停止限制子进程」下方）：**

![简体中文下默认隐藏](images/coloros17-hidden-option-zh.png)

**切换为 English 后（出现 `Disable system optimization`）：**

![英文下显示 Disable system optimization](images/coloros17-disable-system-optimization-en.png)

### 验证是否生效

```bash
adb shell getprop persist.sys.permission.enable
# 返回 false 即表示已解除权限监控
```

> [!NOTE]
> 如果你只做普通的冻结/卸载（`pm disable-user` / `pm uninstall --user 0`），通常不一定必须打开此开关；若后续遇到 `SecurityException`、权限授权被拒或需使用 Shizuku / 深度系统配置，再按上述步骤开启即可。
