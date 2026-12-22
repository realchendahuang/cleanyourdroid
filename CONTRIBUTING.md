# Contributing to CleanYourDroid

欢迎为 **CleanYourDroid（净卓）** 提交全品牌新机型实测验证、包名安全核验、多语言翻译或工程优化！  
Contributions are welcome for any Android phone, foldable, tablet, or Android TV!

---

## 1. 提交新机型实测报告（10 秒匿名贡献）

1. **绝不提交个人隐私**：严禁提交 `local-snapshots/`、设备序列号（`ADB_SERIAL`）、Wi-Fi IP 或个人第三方软件列表。
2. 连接设备后运行跨平台导出命令：
   ```bash
   python3 scripts/ui_server.py --export-device-report
   python3 scripts/ui_server.py --match --json
   ```
3. 通过 GitHub Issue 模板 **Verified Device Report** 提交脱敏报告，或直接 PR 更新 `devices/verified.json` 并新增 `devices/<brand>-<model>.md`。

---

## 2. 维护分层包库与红线清单（`profiles/*`）

- **100% MIT 原创干净**：仅提交自行核验或公认安全的包名，严禁复制非 MIT 许可证来源的描述文本。
- **零重复、零冲突**：同一包名不得出现在多个 profile 文件中，且绝不能与 `profiles/redline-do-not-touch.txt` 或通配符红线（`*overlay*`、`*rro*`、`com.android.providers.*`）冲突。
- **双语内联格式规范**：
  - 默认可清项：
    ```text
    com.example.ads     # 中文短名（简明备注） | English Label — Concise English note
    ```
  - 谨慎项（默认未勾选，供用户按需勾选 — 如 NFC 钱包、云服务、温控调度、用户可能自装的常用 App）：
    ```text
    # com.example.pay   # [谨慎] 中文短名（风险提示） | English Label — Caution note
    ```
  - 红线分组标题（`profiles/redline-do-not-touch.txt`）：
    ```text
    # 1. 中文分组名 | English Group Name
    ```
- **红线优先原则**：凡涉及桌面、输入法、手势导航、手写笔/键盘、生物支付（Soter / Knox / Samsung Pass）、国行系统推送（`heytap.mcs` / `xiaomi.xmsf` / `vivo.pushservice` / `hihonor.pushagent`）、VPN 弹窗或通话/短信/基带组件，一律归入 `profiles/redline-do-not-touch.txt`。

---

## 3. UI、Tone UI v12.0 与多语言翻译

- 前端坚持 **零构建（vanilla HTML/CSS/JS）**，`web/app.css` 严禁出现任何原始颜色字面量（必须使用 `web/tone.css` 的 `--tone-*` tokens），并保持明暗双主题一致。
- 界面文案全部集中在 `web/i18n.js`，提交前确保 `zh` 与 `en` 键 100% 对等，不留硬编码双语三元式。

---

## 4. 提交前必跑本地校验门禁

修改 `profiles/*` 或 `devices/verified.json` 后务必先重新导出确定性静态目录，再跑全套测试与门禁：

```bash
python3 scripts/ui_server.py --export-static
python3 -m unittest discover -s tests -v
python3 scripts/ui_server.py --check-static
python3 scripts/check_repo.py
node --check web/i18n.js && node --check web/app.js
```

在 macOS / Linux 下额外校验 Shell 语法：
```bash
bash -n start.sh start.command scripts/*.sh
```
