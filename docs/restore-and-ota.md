# 还原、原子回滚与 OTA 升级前必读

## 为什么本项目所有操作都是 100% 可逆的？

- **`freeze`（`pm disable-user --user 0`）**：仅对当前用户停用，只读系统分区内的 APK 完好无损，`pm enable` 秒级恢复。
- **`limit`（`appops ignore` + `standby-bucket restricted`）**：仅限制后台策略，恢复为 `allow` + `active` 即还原。
- **`suspend`（`pm suspend --user 0`）**：仅暂停拉起，`pm unsuspend --user 0` 即解除。
- **`uninstall`（仅用于 `09` 用户分区预装）**：通过 `pm install-existing --user 0` 或「设置 → 系统应用恢复」即可重新装回。
- **精准原子回滚点**：每次通过 CleanYourDroid 执行实机改动时，引擎仅对**真实发生状态变更的项**记录精准逆操作到 `local-snapshots/rollback-<timestamp>.json`（同时生成 Unix `.sh` 镜像），绝不污染未变更项。

---

## 常用还原命令（Windows / macOS / Linux 全平台通用）

### 1. 一键原子回滚最近一次执行（最推荐）

- **网页端**：打开 `http://127.0.0.1:8765/` → **恢复与工具（Recovery）** → 点击快照可先预览每条逆操作，再一键 **回滚（Rollback）**。
- **跨平台命令行**：
  ```bash
  # 列出本地全部原子回滚点
  python3 scripts/ui_server.py --list-snapshots

  # Dry-Run 预览回滚动作（零写入）
  python3 scripts/ui_server.py --rollback rollback-20261222-120000.json

  # 执行精准原子回滚
  python3 scripts/ui_server.py --rollback rollback-20261222-120000.json --execute
  ```

### 2. OTA 大版本升级前一键全量还原

```bash
# Dry-Run 预览
python3 scripts/ui_server.py --tool restore-all

# 实机一键全量还原（解冻包、解除挂起、恢复 appops/standby-bucket 及系统调优键）
python3 scripts/ui_server.py --tool restore-all --execute
```

### 3. 手动恢复单个应用

```bash
adb shell pm unsuspend --user 0 <包名>
adb shell pm enable <包名>
adb shell cmd appops set <包名> RUN_IN_BACKGROUND allow
adb shell cmd appops set <包名> RUN_ANY_IN_BACKGROUND allow
adb shell cmd appops set <包名> WAKE_LOCK allow
adb shell am set-standby-bucket <包名> active
```

<details>
<summary>macOS / Linux Shell 脚本还原方式（兼容旧命令）</summary>

```bash
# 按预设恢复
./scripts/apply.sh restore-preset balanced --execute

# 恢复指定模块（例如临时恢复欢太商店更新系统自带 App）
./scripts/apply.sh restore profiles/04-l2-app-market.txt --execute
```

</details>

---

## OTA 系统升级注意事项

1. **大版本 OTA 升级前务必先全量还原**：执行 `python3 scripts/ui_server.py --tool restore-all --execute`，确保系统跨代更新迁移数据时所有依赖完整。
2. **OTA 后部分组件可能自动复活**：系统更新后可能重新启用部分系统包或重置 `appops`，升级完成后运行 `python3 scripts/ui_server.py --tool reapply --execute` 即可幂等补冻，或配合 `maintain --dexopt` 做一次官方 ART 编译养护。
3. **极端情况兜底**：由于免 Root 不会改动只读系统分区，任何时候按 **急救顺序**（`--doctor` → `--rollback <最新快照> --execute` → `--tool restore-all --execute` + 重启）均可 100% 恢复如初。
