from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import engine  # noqa: E402


class TestFourLayerRedlineSafety(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.static_redline = engine.load_static_redline()

    def test_static_redline_loaded_and_comprehensive(self) -> None:
        self.assertGreaterEqual(len(self.static_redline), 150)
        for core_pkg in (
            "android",
            "com.android.systemui",
            "com.android.settings",
            "com.heytap.mcs",
            "com.miui.securitycenter",
            "com.samsung.android.lool",
            "com.bbk.launcher2",
        ):
            self.assertIn(core_pkg, self.static_redline)

    def test_layer1_wildcard_redline(self) -> None:
        for pkg in (
            "com.android.providers.settings",
            "com.android.providers.telephony",
            "com.vendor.theme.overlay.dark",
            "com.oplus.systemui.rro.custom",
        ):
            blocked, reason = engine.is_package_redlined(pkg, set(), set(), has_cellular=False)
            self.assertTrue(blocked, f"Expected wildcard block for {pkg}")
            self.assertIn("wildcard", reason)

    def test_layer2_cellular_protection_respects_form_factor(self) -> None:
        # On phones / cellular tablets, telephony packages and wildcards are hard-locked
        for pkg in ("com.ted.number", "com.android.phone", "com.qualcomm.qti.ims.helper", "com.vendor.telephony.app"):
            blocked, reason = engine.is_package_redlined(pkg, set(), set(), has_cellular=True)
            self.assertTrue(blocked, f"Expected cellular block on phone for {pkg}")
            self.assertIn("cellular", reason)

        # On Wi-Fi-only tablets, cellular leftovers like com.ted.number are NOT cellular-blocked
        blocked, _ = engine.is_package_redlined("com.ted.number", self.static_redline, set(), has_cellular=False)
        self.assertFalse(blocked)

    def test_layer3_static_redline(self) -> None:
        blocked, reason = engine.is_package_redlined("com.miui.securitycenter", self.static_redline, set(), has_cellular=False)
        self.assertTrue(blocked)
        self.assertIn("redline", reason)

    def test_layer4_dynamic_active_role_guards(self) -> None:
        dynamic = {"com.microsoft.emmx", "com.sohu.inputmethod.sogou"}
        blocked, reason = engine.is_package_redlined("com.microsoft.emmx", self.static_redline, dynamic, has_cellular=False)
        self.assertTrue(blocked)
        self.assertIn("active device role", reason)

        blocked2, _ = engine.is_package_redlined("com.heytap.browser", self.static_redline, dynamic, has_cellular=False)
        self.assertFalse(blocked2)


class TestInputValidationAndShellSafety(unittest.TestCase):
    def test_strict_pkg_regex_rejects_shell_injection(self) -> None:
        valid = ["com.oplus.statistics.rom", "org.localsend.localsend_app", "andes.oplus.documentsreader"]
        invalid = [
            "com.foo; rm -rf /",
            "com.foo$(id)",
            "com.foo && echo pwn",
            "../etc/passwd",
            "singleword",
            "com.foo\ncom.bar",
            "",
        ]
        for p in valid:
            self.assertIsNotNone(engine.STRICT_PKG_RE.match(p), p)
        for p in invalid:
            self.assertIsNone(engine.STRICT_PKG_RE.match(p), p)

    def test_safe_rollback_regex_blocks_traversal(self) -> None:
        self.assertIsNotNone(engine.SAFE_ROLLBACK_RE.match("rollback-20261222-120000-balanced.json"))
        self.assertIsNotNone(engine.SAFE_ROLLBACK_RE.match("rollback-20261222-120000-balanced.sh"))
        for bad in (
            "../rollback-20261222-120000-balanced.json",
            "rollback-foo.py",
            "/etc/passwd",
            "rollback-a/b.json",
            "approved-plan.json",
        ):
            self.assertIsNone(engine.SAFE_ROLLBACK_RE.match(bad), bad)

    def test_undo_op_shell_quoting_and_validation(self) -> None:
        # Quotes values with spaces, quotes, and shell metacharacters safely
        cmd, _ = engine._undo_op_to_shell_cmd({
            "type": "setting-put",
            "ns": "global",
            "key": "private_dns_specifier",
            "val": "foo'bar; touch /tmp/pwn",
        })
        self.assertIsNotNone(cmd)
        assert cmd is not None
        self.assertIn("settings put global private_dns_specifier", cmd)
        self.assertIn("'\"'\"'", cmd)  # shlex.quote preserves single quote safely

        sh_line = engine._undo_op_to_sh({
            "type": "setting-put",
            "ns": "global",
            "key": "window_animation_scale",
            "val": "1.0",
        })
        self.assertTrue(sh_line.startswith("$ADB_CMD shell "))

        # Rejects invalid namespace, key, pkg, or out-of-range DPI
        bad_ops = [
            {"type": "enable", "pkg": "com.bad;id"},
            {"type": "setting-put", "ns": "evil", "key": "k", "val": "1"},
            {"type": "setting-del", "ns": "global", "key": "bad;key"},
            {"type": "device-config-del", "ns": "other", "key": "k"},
            {"type": "dpi-set", "dpi": 9999},
            {"type": "unknown-op"},
        ]
        for op in bad_ops:
            cmd_bad, _ = engine._undo_op_to_shell_cmd(op)
            self.assertIsNone(cmd_bad, f"Should reject unsafe op: {op}")

    def test_inspect_rollback_file_security_and_parsing(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            snap_dir = Path(td)
            rb_path = snap_dir / "rollback-20261222-101010-balanced.json"
            rb_path.write_text(
                json.dumps({
                    "schemaVersion": 1,
                    "kind": "balanced",
                    "model": "OPD2515",
                    "createdAt": "2026-12-22 10:10:10",
                    "summary": "balanced (2 undo ops)",
                    "ops": [
                        {"type": "enable", "pkg": "com.oplus.statistics.rom"},
                        {"type": "setting-put", "ns": "global", "key": "window_animation_scale", "val": "1.0"},
                    ],
                }),
                encoding="utf-8",
            )
            with mock.patch.object(engine, "SNAP_DIR", snap_dir):
                res = engine.inspect_rollback_file(rb_path.name)
                self.assertTrue(res["ok"])
                self.assertEqual(res["commandsCount"], 2)
                # Ops returned in execution (reversed) order
                self.assertEqual(res["ops"][0]["type"], "setting-put")
                self.assertEqual(res["ops"][1]["type"], "enable")
                self.assertIn("adb shell pm enable com.oplus.statistics.rom", res["ops"][1]["commandPreview"])

                # Path traversal & missing file rejected
                bad = engine.inspect_rollback_file("../rollback-20261222-101010-balanced.json")
                self.assertFalse(bad["ok"])
                self.assertEqual(bad["status"], 400)

                missing = engine.inspect_rollback_file("rollback-20990101-000000-none.json")
                self.assertFalse(missing["ok"])
                self.assertEqual(missing["status"], 404)


if __name__ == "__main__":
    unittest.main()
