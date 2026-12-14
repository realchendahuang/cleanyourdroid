# Contributing to CleanYourDroid

欢迎为 **CleanYourDroid（净卓）** 提交新机型适配、包名安全核验、多语言翻译或体验改进！

## 1. 提交新机型或 ColorOS / OxygenOS 包名反馈
- **绝不提交个人隐私**：请勿提交 `local-snapshots/`、设备序列号（`ADB_SERIAL`）或个人第三方软件列表。
- 如需报告某个新包在特定机型/系统版本上的安全性，请附上：
  1. 机型代号与系统版本（如 `OPD2515 / ColorOS V17.0.0` 或 `CPH2581 / OxygenOS 15`）
  2. 设备形态（手机 / Wi-Fi 平板 / 蜂窝平板）
  3. 实测验证方式（`freeze` / `limit` 后重启观察与 `logcat` 零崩溃确认）
- **红线优先原则**：凡涉及桌面、输入法、手写笔/键盘、生物支付（微信/支付宝）、国行系统推送（`com.heytap.mcs`）或手机通话/短信/基带组件，一律归入 `profiles/redline-do-not-touch.txt` 或细胞通信护栏，绝不放进精简列表。

## 2. 添加新语言翻译
所有界面文案集中在零构建单文件 `web/i18n.js` 的 `window.OPLUS_I18N` 对象中，复制 `en` 分支并补充对应语言键即可，无需安装 Node 打包链。

## 3. 提交前本地校验
```bash
python3 scripts/ui_server.py --export-static
python3 scripts/check_repo.py
```
在 macOS / Linux 下可额外执行 `bash -n start.sh start.command scripts/*.sh`。
