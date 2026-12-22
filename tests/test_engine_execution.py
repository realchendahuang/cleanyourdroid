from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import engine  # noqa: E402
import ui_server  # noqa: E402


def _make_shell_telemetry(
    *,
    brand: str = "OPPO",
    manufacturer: str = "",
    model: str = "OPD2515",
    coloros: str = "V17.0.0",
    hyperos: str = "",
    oneui: str = "",
    vivo_os: str = "",
    magicos: str = "",
    characteristics: str = "tablet",
    carrier: str = "wifi-only",
    size: str = "Physical size: 1680x2520",
    density: str = "Physical density: 420",
    installed: list[str] | None = None,
    system: list[str] | None = None,
    thirdparty: list[str] | None = None,
    disabled: list[str] | None = None,
) -> str:
    manufacturer = manufacturer or brand
    installed = installed or [
        "android",
        "com.android.systemui",
        "com.oplus.statistics.rom",
        "com.oplus.metis",
        "com.oplus.cosa",
        "com.heytap.browser",
        "com.oppo.instant.local.service",
        "com.microsoft.emmx",
        "com.tencent.mm",
    ]
    system = system or [p for p in installed if p not in {"com.microsoft.emmx", "com.tencent.mm"}]
    thirdparty = thirdparty or ["com.microsoft.emmx", "com.tencent.mm"]
    disabled = disabled or ["com.oplus.metis"]
    return "\n".join([
        "===PROPS===",
        f"market_name={brand} TestDevice",
        f"brand={brand}",
        f"manufacturer={manufacturer}",
        f"model={model}",
        "device=testdev",
        "android=15",
        "sdk=35",
        f"coloros={coloros}",
        f"hyperos={hyperos}",
        f"oneui={oneui}",
        f"vivo_os={vivo_os}",
        f"magicos={magicos}",
        "perm_monitor=false",
        f"characteristics={characteristics}",
        f"carrier={carrier}",
        "soc=SM8750",
        "===ROLES===",
        "launcher=com.android.launcher",
        "browser=com.microsoft.emmx",
        "===MEM===",
        "MemTotal:       12288000 kB",
        "MemAvailable:    6144000 kB",
        "===DISK===",
        "/dev/data 228G 68G 160G 30% /data",
        "===INSTALLED===",
        *installed,
        "===SYSTEM===",
        *system,
        "===THIRDPARTY===",
        *thirdparty,
        "===DISABLED===",
        *disabled,
        "===PS===",
        "com.oplus.statistics.rom 116736",
        "com.tencent.mm 409600",
        "===SET_GLOBAL===",
        "window_animation_scale=1.0",
        "transition_animation_scale=1.0",
        "animator_duration_scale=1.0",
        "private_dns_mode=opportunistic",
        "===SET_SYSTEM===",
        "peak_refresh_rate=120.0",
        "===SET_SECURE===",
        "default_input_method=com.sohu.inputmethod.sogou/.SogouIME",
        "===PROTECTED_APPOPS===",
        "com.oplus.cosa=RUN_ANY_IN_BACKGROUND: allow",
        "===QUICKAPP_SUSP===",
        "com.oppo.instant.local.service=0",
        "===EXTRAS===",
        f"density={density}|",
        f"size={size}|",
        "wifi_ip=192.168.50.99",
        "uptime=7200",
        "download_apks=2 45",
        "crashes=0",
        "===BATTERY===",
        "level: 85",
        "status: 2",
        "temperature: 315",
        "voltage: 4200",
        "Charge counter: 5000000",
        "Battery current: 1500",
        "USB powered: true",
    ])


class TestTelemetryAndVendorDetection(unittest.TestCase):
    def setUp(self) -> None:
        engine.invalidate_probe_cache()

    def test_disconnected_includes_resolved_adb_bin(self) -> None:
        with mock.patch.object(engine, "find_adb_binary", return_value="/opt/homebrew/bin/adb"), \
             mock.patch.object(engine, "run_adb", return_value=(0, "List of devices attached\n")):
            st = engine.collect_live_device_state()
            self.assertFalse(st["connected"])
            self.assertTrue(st["adbReady"])
            self.assertEqual(st["adbBin"], "/opt/homebrew/bin/adb")
            self.assertEqual(st["connectionStatus"], "no-device")

    def test_multi_vendor_and_form_factor_parsing(self) -> None:
        cases = [
            # (kwargs, expected_vendor, expected_ff, expected_cellular)
            ({"brand": "OPPO", "coloros": "V17.0.0", "characteristics": "tablet", "carrier": "wifi-only"}, "oplus", "wifi-tablet", False),
            ({"brand": "Xiaomi", "coloros": "", "hyperos": "OS2.0.1", "characteristics": "default", "carrier": "", "size": "Physical size: 1200x2670", "density": "Physical density: 480"}, "xiaomi", "phone", True),
            ({"brand": "samsung", "manufacturer": "samsung", "coloros": "", "oneui": "70000", "characteristics": "default", "carrier": "", "size": "Physical size: 1440x3120", "density": "Physical density: 600"}, "samsung", "phone", True),
            ({"brand": "vivo", "coloros": "", "vivo_os": "15.0", "characteristics": "default", "carrier": "", "size": "Physical size: 1260x2800", "density": "Physical density: 480"}, "vivo", "phone", True),
            ({"brand": "HONOR", "coloros": "", "magicos": "9.0", "characteristics": "default", "carrier": "", "size": "Physical size: 2248x2480", "density": "Physical density: 480"}, "honor", "foldable", True),
            ({"brand": "Google", "manufacturer": "Google", "coloros": "", "characteristics": "tv", "carrier": "wifi-only", "size": "Physical size: 1920x1080", "density": "Physical density: 320"}, "aosp", "tv", False),
        ]
        for kwargs, exp_vendor, exp_ff, exp_cell in cases:
            engine.invalidate_probe_cache()
            shell_out = _make_shell_telemetry(**kwargs)

            def _fake_adb(args, serial=None, timeout=12):
                if args == ["devices", "-l"]:
                    return 0, "List of devices attached\nABCD1234 device model:TestModel device:testdev\n"
                return 0, shell_out

            with mock.patch.object(engine, "run_adb", side_effect=_fake_adb):
                d = engine.collect_live_device_state()
                self.assertTrue(d["connected"])
                self.assertEqual(d["vendorFamily"], exp_vendor, kwargs)
                self.assertEqual(d["formFactor"], exp_ff, kwargs)
                self.assertEqual(d["hasCellular"], exp_cell, kwargs)
                self.assertEqual(d["memory"]["totalMb"], 12000)
                self.assertEqual(d["memory"]["availableMb"], 6000)
                self.assertIn("com.oplus.statistics.rom", d["systemPackages"])
                self.assertEqual(d["procCount"], 2)
                self.assertEqual(d["crashCount"], 0)


class TestBatchedExecutionAndRollbackAtomicity(unittest.TestCase):
    def _sample_device(self) -> dict:
        pkgs = [f"com.test.bloat{i}" for i in range(20)] + [
            "com.test.protected",
            "com.test.already.disabled",
            "com.test.sysapp",
            "com.android.systemui",
            "com.vendor.theme.overlay",
        ]
        return {
            "connected": True,
            "activeSerial": "MOCKSERIAL99",
            "props": {"brand": "OPPO", "model": "OPD2515"},
            "formFactor": "wifi-tablet",
            "hasCellular": False,
            "isOplus": True,
            "dynamicGuards": ["com.microsoft.emmx"],
            "installedPackages": pkgs,
            "systemPackages": pkgs,
            "disabledPackages": ["com.test.already.disabled"],
            "runningMb": {"com.test.bloat0": 120, "com.test.protected": 80},
            "protectedAppops": {},
            "settings": {
                "global.window_animation_scale": "1.0",
                "global.transition_animation_scale": "1.0",
                "global.animator_duration_scale": "1.0",
            },
            "display": {"refreshHz": 120},
            "physicalDpi": 420,
            "currentDpi": 420,
            "quickApps": [],
            "wifiIp": "192.168.1.99",
        }

    def test_preview_is_non_mutating_and_enforces_all_redlines(self) -> None:
        cat = ui_server.build_catalog()
        dev = self._sample_device()
        plan = {
            "packageOps": [
                {"pkg": "com.test.bloat0", "action": "freeze", "module": "01"},
                {"pkg": "com.test.already.disabled", "action": "freeze", "module": "01"},
                {"pkg": "com.test.missing", "action": "freeze", "module": "01"},
                {"pkg": "com.android.systemui", "action": "freeze", "module": "01"},
                {"pkg": "com.vendor.theme.overlay", "action": "freeze", "module": "01"},
            ],
            "tweaks": ["anim"],
            "dpi": "compact",
        }
        with mock.patch.object(engine, "run_adb", side_effect=AssertionError("Preview must never call ADB!")):
            prev = engine.build_plan_preview(plan, cat, dev)

        self.assertTrue(prev["ok"])
        self.assertEqual(prev["summary"]["blockedCount"], 2)
        self.assertEqual({b["pkg"] for b in prev["blockedRedline"]}, {"com.android.systemui", "com.vendor.theme.overlay"})
        statuses = {p["pkg"]: p["status"] for p in prev["packageDiffs"]}
        self.assertEqual(statuses["com.test.bloat0"], "will-apply")
        self.assertEqual(statuses["com.test.already.disabled"], "already-applied")
        self.assertEqual(statuses["com.test.missing"], "not-installed")
        self.assertEqual(len(prev["settingDiffs"]), 3)
        self.assertEqual(prev["miscDiffs"]["dpi"]["target"], 380)

    def test_batched_execution_accurate_undo_and_rollback(self) -> None:
        dev = self._sample_device()
        plan = {
            "preset": "balanced",
            "packageOps": [
                *[{"pkg": f"com.test.bloat{i}", "action": "freeze"} for i in range(18)],
                {"pkg": "com.test.protected", "action": "auto"},       # fallback to AUTO_LIMITED
                {"pkg": "com.test.already.disabled", "action": "freeze"},  # skipped (no undo op!)
                {"pkg": "com.test.sysapp", "action": "uninstall"},     # PROTECTED_SYS (no undo op!)
                {"pkg": "com.android.systemui", "action": "freeze"},   # REDLINE blocked (no undo op!)
            ],
            "tweaks": ["anim"],
        }
        batch_calls: list[str] = []
        events: list[dict] = []

        def _fake_stream(script, serial=None, timeout=120, on_line=None, cancel_event=None):
            batch_calls.append(script)
            out_lines: list[str] = []
            for raw in script.splitlines():
                if "@@CYD|" not in raw:
                    continue
                # Extract first index token after @@CYD|
                idx_str = raw.split("@@CYD|", 1)[1].split("|", 1)[0]
                if "com.test.protected" in raw:
                    line = f"@@CYD|{idx_str}|AUTO_LIMITED|OK"
                elif "com.test.sysapp" in raw:
                    line = f"@@CYD|{idx_str}|PROTECTED_SYS|only root can delete system app"
                elif "settings put" in raw:
                    line = f"@@CYD|{idx_str}|OK|"
                else:
                    line = f"@@CYD|{idx_str}|FROZEN|new state: disabled-user"
                out_lines.append(line)
                if on_line:
                    on_line(line)
            return 0, out_lines, False

        with tempfile.TemporaryDirectory() as td:
            snap_dir = Path(td)
            with mock.patch.object(engine, "SNAP_DIR", snap_dir), \
                 mock.patch.object(engine, "create_snapshot", return_value={"ok": True, "prefix": "snap"}), \
                 mock.patch.object(engine, "run_adb_shell_stream", side_effect=_fake_stream), \
                 mock.patch.object(engine, "run_adb", side_effect=AssertionError("Should batch without serial run_adb!")):
                res = engine.execute_plan_native(
                    plan,
                    "MOCKSERIAL99",
                    lambda _l, _p: None,
                    dry_run=False,
                    preloaded_device=dev,
                    event_cb=events.append,
                )

            self.assertTrue(res["ok"])
            self.assertFalse(res["cancelled"])
            # 20 runnable pkgs in chunks of 14 -> 2 package batches + 1 settings batch = 3 total!
            self.assertEqual(len(batch_calls), 3)
            self.assertEqual(len(res["rollbackFiles"]), 1)

            rb_file = snap_dir / res["rollbackFiles"][0]
            rb_data = json.loads(rb_file.read_text(encoding="utf-8"))
            ops = rb_data["ops"]
            # Exactly 18 enable + 1 allow-bg (NOT enable!) + 3 setting-put = 22 ops
            self.assertEqual(len(ops), 22)
            op_types = [o["type"] for o in ops]
            self.assertEqual(op_types.count("enable"), 18)
            self.assertEqual(op_types.count("allow-bg"), 1)
            self.assertEqual(op_types.count("setting-put"), 3)
            # Protected/already-disabled/redline apps must NOT appear in undo ops
            undo_pkgs = {o.get("pkg") for o in ops if o.get("pkg")}
            self.assertNotIn("com.test.already.disabled", undo_pkgs)
            self.assertNotIn("com.test.sysapp", undo_pkgs)
            self.assertNotIn("com.android.systemui", undo_pkgs)
            # Structured events emitted
            self.assertTrue(any(e.get("phase") == "packages" and e.get("status") == "ok" for e in events))

            # Now test batched rollback execution against the generated rollback JSON
            rb_batches: list[str] = []

            def _fake_rb_stream(script, serial=None, timeout=120, on_line=None, cancel_event=None):
                rb_batches.append(script)
                out_lines = []
                for raw in script.splitlines():
                    idx_str = raw.split("@@CYD|", 1)[1].split("|", 1)[0]
                    line = f"@@CYD|{idx_str}|OK|"
                    out_lines.append(line)
                    if on_line:
                        on_line(line)
                return 0, out_lines, False

            with mock.patch.object(engine, "SNAP_DIR", snap_dir), \
                 mock.patch.object(engine, "run_adb_shell_stream", side_effect=_fake_rb_stream):
                rb_res = engine.execute_rollback_native(rb_file.name, "MOCKSERIAL99", lambda _l, _p: None)
                self.assertTrue(rb_res["ok"])
                # 22 undo ops in chunks of 14 -> 2 batched shell calls (instead of 22!)
                self.assertEqual(len(rb_batches), 2)
                # Reversed order: settings restored in first chunk, enable in second
                self.assertIn("settings put global animator_duration_scale", rb_batches[0])

    def test_dry_run_makes_zero_mutations_and_no_rollback(self) -> None:
        dev = self._sample_device()
        plan = {"packageOps": [{"pkg": "com.test.bloat0", "action": "freeze"}], "tweaks": ["anim"]}
        with tempfile.TemporaryDirectory() as td:
            snap_dir = Path(td)
            with mock.patch.object(engine, "SNAP_DIR", snap_dir), \
                 mock.patch.object(engine, "run_adb", side_effect=AssertionError("Dry-run must not invoke run_adb")), \
                 mock.patch.object(engine, "run_adb_shell_stream", side_effect=AssertionError("Dry-run must not invoke stream")):
                res = engine.execute_plan_native(plan, "MOCKSERIAL99", lambda _l, _p: None, dry_run=True, preloaded_device=dev)
                self.assertTrue(res["ok"])
                self.assertEqual(res["rollbackFiles"], [])
                self.assertEqual(list(snap_dir.iterdir()), [])

    def test_cancellation_preserves_rollback_for_completed_ops(self) -> None:
        dev = self._sample_device()
        plan = {"packageOps": [{"pkg": f"com.test.bloat{i}", "action": "freeze"} for i in range(18)]}
        cancel_ev = threading.Event()
        calls = 0

        def _fake_stream(script, serial=None, timeout=120, on_line=None, cancel_event=None):
            nonlocal calls
            calls += 1
            for raw in script.splitlines():
                idx_str = raw.split("@@CYD|", 1)[1].split("|", 1)[0]
                if on_line:
                    on_line(f"@@CYD|{idx_str}|FROZEN|ok")
            # Trigger cancellation right after chunk 1 finishes
            cancel_ev.set()
            return 0, [], False

        with tempfile.TemporaryDirectory() as td:
            snap_dir = Path(td)
            with mock.patch.object(engine, "SNAP_DIR", snap_dir), \
                 mock.patch.object(engine, "create_snapshot", return_value={"ok": True, "prefix": "snap"}), \
                 mock.patch.object(engine, "run_adb_shell_stream", side_effect=_fake_stream):
                res = engine.execute_plan_native(
                    plan, "MOCKSERIAL99", lambda _l, _p: None, cancel_event=cancel_ev, preloaded_device=dev
                )
            self.assertTrue(res["cancelled"])
            self.assertFalse(res["ok"])
            self.assertEqual(calls, 1)  # Stopped before chunk 2!
            self.assertEqual(len(res["rollbackFiles"]), 1)
            rb = json.loads((snap_dir / res["rollbackFiles"][0]).read_text(encoding="utf-8"))
            self.assertEqual(len(rb["ops"]), engine.BATCH_CHUNK_SIZE)

    def test_anonymized_report_has_zero_privacy_leaks(self) -> None:
        dev = {
            **self._sample_device(),
            "activeSerial": "DEADBEEF1234",
            "wifiIp": "192.168.77.88",
            "osDisplay": "ColorOS V17.0.0",
            "vendorFamily": "oplus",
            "counts": {"system": 250, "disabled": 10},
            "memory": {"totalMb": 12000, "availableMb": 6000},
            "disk": {"avail": "160G"},
            "thirdPartyApps": [{"pkg": "com.secret.personal.banking", "name": "SecretBank"}],
        }
        with mock.patch.object(engine, "collect_live_device_state", return_value=dev):
            rep = engine.build_anonymized_device_report()
            self.assertTrue(rep["ok"])
            md = rep["markdown"]
            self.assertNotIn("DEADBEEF1234", md)
            self.assertNotIn("192.168.77.88", md)
            self.assertNotIn("com.secret.personal.banking", md)
            self.assertNotIn("SecretBank", md)

    def test_match_offline_and_live_reuses_system_packages(self) -> None:
        sample_file = engine.DATA_DIR / "opd2515-coloros17-system-packages.txt"
        rep = engine.match_device_packages(pkg_file=str(sample_file))
        self.assertTrue(rep["ok"])
        self.assertGreater(rep["counts"]["redline"], 90)
        self.assertGreater(rep["counts"]["knownBloat"], 40)

        # Live match must NOT invoke run_adb when systemPackages is already present
        dev = self._sample_device()
        dev["systemPackages"] = ["android", "com.oplus.statistics.rom", "com.vendor.unknown.adservice"]
        with mock.patch.object(engine, "collect_live_device_state", return_value=dev), \
             mock.patch.object(engine, "run_adb", side_effect=AssertionError("Should reuse systemPackages!")):
            live_rep = engine.match_device_packages()
            self.assertTrue(live_rep["ok"])
            self.assertEqual(live_rep["counts"]["redline"], 1)
            self.assertEqual(live_rep["counts"]["knownBloat"], 1)
            self.assertEqual(live_rep["counts"]["suspectReview"], 1)


if __name__ == "__main__":
    unittest.main()
