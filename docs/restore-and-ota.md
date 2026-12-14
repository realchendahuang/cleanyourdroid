# 还原、回滚与 OTA 升级前必读

## 为什么本项目所有操作都是 100% 可逆的？

- **`freeze`（`pm disable-user --user 0`）**：仅对当前用户停用，只读系统分区内的 APK 完好无损，`pm enable` 秒级恢复。
- **`limit`（`appops ignore` + `standby-bucket restricted`）**：仅限制后台策略，恢复为 `allow` + `active` 即还原。
- **`suspend`（`pm suspend --user 0`）**：仅暂停拉起，`pm unsuspend --user 0` 即解除。
- **`uninstall`（仅用于 `09` 用户分区预装）**：通过欢太商店或「设置 → 系统应用恢复」即可重新装回。

## 常用还原命令

### 1. 一键恢复整套预设（推荐）

```bash
# 预览恢复
./scripts/apply.sh restore-preset conservative
./scripts/apply.sh restore-preset balanced
./scripts/apply.sh restore-preset aggressive

# 执行恢复（同时解冻、解除挂起、恢复 appops 与 standby bucket）
./scripts/apply.sh restore-preset balanced --execute
```

### 2. 一键恢复指定单个或多个模块

```bash
./scripts/apply.sh restore profiles/04-l2-app-market.txt --execute
./scripts/apply.sh restore profiles/01-l1-safe-freeze.txt profiles/02-l1-protected-limit.txt --execute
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

## OTA 系统升级注意事项

1. **大版本 OTA 升级前建议先恢复**：执行 `./scripts/apply.sh restore-preset <你选的预设> --execute`，确保系统更新迁移数据时依赖完整。
2. **OTA 后部分组件可能自动复活**：ColorOS 更新后可能重新启用部分系统包或重置 `appops`，升级完成后按需重跑一次预设即可。
3. **极端情况兜底**：由于免 Root 不会改动系统只读分区，任何时候通过 ADB 恢复或恢复出厂设置均可 100% 回到出厂状态。
