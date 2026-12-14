# OPPO Pad Mini (`OPD2515`) — Verified Flagship Baseline

> Auto-generated & real-device verified baseline (serial, IP, and personal apps strictly omitted).

## Device Profile
- **Brand / Model**: OPPO / `OPD2515` (`OP6548L1`)
- **Vendor Family / OS**: `oplus` · ColorOS V17.0.0 (Android 17, SDK 37)
- **Form Factor**: `wifi-tablet` (`hasCellular=False`)
- **Display**: `1680x2520` @ 120Hz (physical DPI `420`)
- **Memory / Storage**: 7464 MB total · 219G user partition
- **Battery Telemetry**: SOH `100%` · Charge Counter `7743 mAh`
- **Permission Unlock**: `persist.sys.permission.enable=false` (unlocked via temporary English switch -> `Disable system optimization`)

## Verified Notes
- **Freeze-Protected Packages (5)**: `com.oplus.cosa`, `com.oplus.gleanerservice`, `com.nearme.instant.platform`, `com.nearme.instant.card`, `com.heytap.openid` bounce `pm disable-user` back to `default` and are automatically handled cleanly via `appops` + `standby-bucket restricted` with 0 crashes.
- **Verified ColorOS 17 Hidden Settings (10)**: `wifi_scan_always_enabled`, `ble_scan_always_enabled`, `upload_apk_enable`, `oplus_customize_apk_prescan_switch`, `oplus_customize_system_stable_plan_switch`, `oplus_customize_cta_user_experience`, `is_mcs_upload`, `operator_service_improve_plan`, `recommend_notification_status`, `keyguard_apk_show_pictorial`.
- **L1 Conservative Result**: 21 packages disabled + 5 freeze-protected packages background-limited, 0 `FATAL EXCEPTION` / `ANR`, full stylus / push (`com.heytap.mcs`) / biometric pay (`com.tencent.soter.soterserver`) / PC engine intact.
