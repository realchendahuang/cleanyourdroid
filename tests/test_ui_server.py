from __future__ import annotations

import http.client
import json
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import engine  # noqa: E402
import ui_server  # noqa: E402


def _mock_connected_device() -> dict:
    return {
        "connected": True,
        "adbReady": True,
        "adbBin": "/usr/local/bin/adb",
        "connectionStatus": "connected",
        "unauthorizedCount": 0,
        "hostOs": "darwin",
        "devices": [{"serial": "MOCKDEV01", "model": "OPD2515", "device": "OP6548L1", "transport": "usb"}],
        "activeSerial": "MOCKDEV01",
        "props": {"brand": "OPPO", "model": "OPD2515", "market_name": "OPPO Pad Mini", "coloros": "V17.0.0"},
        "formFactor": "wifi-tablet",
        "hasCellular": False,
        "isOplus": True,
        "vendorFamily": "oplus",
        "osDisplay": "ColorOS V17.0.0",
        "dynamicGuards": ["com.microsoft.emmx"],
        "cellularGuards": [],
        "counts": {"total": 100, "system": 90, "third_party": 10, "disabled": 2, "enabled": 98},
        "memory": {"totalMb": 12000, "availableMb": 6000},
        "disk": {"size": "228G", "used": "68G", "avail": "160G", "pct": "30%"},
        "display": {"refreshHz": 120},
        "procCount": 210,
        "crashCount": 0,
        "physicalDpi": 420,
        "currentDpi": 420,
        "installedPackages": ["com.oplus.statistics.rom", "com.oplus.metis", "com.android.systemui", "com.vendor.custom.overlay"],
        "systemPackages": ["com.oplus.statistics.rom", "com.oplus.metis", "com.android.systemui", "com.vendor.custom.overlay"],
        "disabledPackages": [],
        "runningMb": {"com.oplus.statistics.rom": 114},
        "protectedAppops": {},
        "settings": {"global.window_animation_scale": "1.0"},
        "activeTweaks": [],
        "quickApps": [],
        "thirdPartyApps": [],
        "snapshots": [],
    }


class TestCatalogDeterminismAndPlanValidation(unittest.TestCase):
    def test_catalog_is_deterministic_v2_with_bilingual_and_demo_devices(self) -> None:
        cat1 = ui_server.build_catalog()
        cat2 = ui_server.build_catalog()
        self.assertEqual(ui_server.format_static_catalog(cat1), ui_server.format_static_catalog(cat2))
        self.assertEqual(cat1["schemaVersion"], 2)
        self.assertNotIn("generatedAt", cat1)
        self.assertEqual(len(cat1["contentHash"]), 12)
        self.assertEqual(cat1["stats"]["moduleCount"], 17)
        self.assertEqual(len(cat1["demoDevices"]), 6)
        self.assertGreaterEqual(cat1["stats"]["redlineCount"], 150)
        self.assertGreaterEqual(cat1["stats"]["cautionPackageCount"], 30)
        # Bilingual groupEn on redlines and labelEn/noteEn on packages
        self.assertTrue(all(r.get("groupEn") for r in cat1["redline"]))
        self.assertTrue(all(p.get("labelEn") and p.get("noteEn") for m in cat1["modules"] for p in m["packages"]))
        self.assertTrue(all(m.get("risk") in {"safe", "optional", "caution"} for m in cat1["modules"]))
        self.assertTrue(all("scope" in tw and "settings" in tw for tw in cat1["tweaks"]))

    def test_validate_plan_enforces_wildcard_and_cellular_redline(self) -> None:
        cat = ui_server.build_catalog()
        phone_dev = {**_mock_connected_device(), "hasCellular": True, "formFactor": "phone"}
        res = ui_server.validate_and_save_plan(
            {
                "packageOps": [
                    {"pkg": "com.oplus.statistics.rom", "action": "freeze", "module": "01"},
                    {"pkg": "com.ted.number", "action": "freeze", "module": "01"},
                    {"pkg": "com.vendor.theme.overlay", "action": "freeze", "module": "01"},
                    {"pkg": "com.android.providers.settings", "action": "freeze", "module": "01"},
                ]
            },
            cat,
            phone_dev,
            save=False,
        )
        self.assertTrue(res["ok"])
        self.assertEqual([op["pkg"] for op in res["plan"]["packageOps"]], ["com.oplus.statistics.rom"])
        self.assertEqual(
            set(res["plan"]["blockedRedline"]),
            {"com.ted.number", "com.vendor.theme.overlay", "com.android.providers.settings"},
        )


class TestCompanionHttpServer(unittest.TestCase):
    def setUp(self) -> None:
        self._td = tempfile.TemporaryDirectory()
        self.snap_dir = Path(self._td.name)
        self._p1 = mock.patch.object(engine, "SNAP_DIR", self.snap_dir)
        self._p2 = mock.patch.object(ui_server, "SNAP_DIR", self.snap_dir)
        self._p3 = mock.patch.object(engine, "collect_live_device_state", return_value=_mock_connected_device())
        self._p4 = mock.patch.object(
            engine,
            "probe_adb_connection",
            return_value={
                "adbReady": True,
                "adbBin": "/usr/local/bin/adb",
                "connectionStatus": "connected",
                "devices": [{"serial": "MOCKDEV01", "model": "OPD2515", "device": "OP6548L1", "transport": "usb"}],
                "unauthorizedCount": 0,
            },
        )
        for p in (self._p1, self._p2, self._p3, self._p4):
            p.start()

        handler_cls = ui_server.make_handler(0, "MOCKDEV01", None, {}, preload_state=False)
        self.server = ui_server.ReusableThreadingHTTPServer(("127.0.0.1", 0), handler_cls)
        self.port = self.server.server_port
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        for p in (self._p4, self._p3, self._p2, self._p1):
            p.stop()
        self._td.cleanup()

    def _req(self, method: str, path: str, body: dict | None = None, headers: dict[str, str] | None = None) -> tuple[int, bytes]:
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        hdrs = dict(headers or {})
        raw = b""
        if body is not None:
            raw = json.dumps(body).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
            hdrs["Content-Length"] = str(len(raw))
        conn.request(method, path, body=raw if body is not None else None, headers=hdrs)
        resp = conn.getresponse()
        data = resp.read()
        conn.close()
        return resp.status, data

    def _get_token(self) -> str:
        status, data = self._req("GET", "/api/health")
        self.assertEqual(status, 200)
        body = json.loads(data)
        self.assertTrue(body["ok"])
        self.assertIn("preview", body["capabilities"])
        self.assertIn("cancel", body["capabilities"])
        return body["csrfToken"]

    def test_security_host_origin_and_csrf_enforcement(self) -> None:
        # Forged Host blocked on /api/health AND /api/state (DNS rebinding guard)
        st1, _ = self._req("GET", "/api/health", headers={"Host": "evil.example.com"})
        self.assertEqual(st1, 403)
        st2, _ = self._req("GET", "/api/state", headers={"Host": "evil.example.com"})
        self.assertEqual(st2, 403)

        # Missing CSRF blocked on POST /api/preview and /api/execute
        st3, _ = self._req("POST", "/api/preview", body={"packageOps": []})
        self.assertEqual(st3, 403)

        tok = self._get_token()
        # Foreign Origin blocked even with valid CSRF token
        st4, _ = self._req(
            "POST",
            "/api/preview",
            body={"packageOps": []},
            headers={"X-CleanYourDroid-Token": tok, "Origin": "https://attacker.example"},
        )
        self.assertEqual(st4, 403)

    def test_preview_and_dry_run_alias(self) -> None:
        tok = self._get_token()
        payload = {
            "packageOps": [
                {"pkg": "com.oplus.statistics.rom", "action": "freeze", "module": "01"},
                {"pkg": "com.vendor.custom.overlay", "action": "freeze", "module": "01"},
            ],
            "tweaks": ["anim"],
        }
        for ep in ("/api/preview", "/api/dry-run"):
            st, data = self._req("POST", ep, body=payload, headers={"X-CleanYourDroid-Token": tok})
            self.assertEqual(st, 200)
            body = json.loads(data)
            self.assertTrue(body["ok"])
            self.assertEqual(body["summary"]["blockedCount"], 1)
            self.assertEqual(body["summary"]["willRunCount"], 4)  # 1 pkg + 3 anim settings

    def test_snapshot_inspect_endpoint(self) -> None:
        rb = self.snap_dir / "rollback-20261222-120000-balanced.json"
        rb.write_text(
            json.dumps({"schemaVersion": 1, "kind": "balanced", "model": "OPD2515", "ops": [{"type": "enable", "pkg": "com.oplus.statistics.rom"}]}),
            encoding="utf-8",
        )
        st, data = self._req("GET", f"/api/snapshots/{rb.name}")
        self.assertEqual(st, 200)
        body = json.loads(data)
        self.assertTrue(body["ok"])
        self.assertEqual(body["commandsCount"], 1)

        st_bad, _ = self._req("GET", "/api/snapshots/..%2Fsecret.json")
        self.assertEqual(st_bad, 400)

    def test_execute_sse_job_polling_concurrency_conflict_and_cancel(self) -> None:
        tok = self._get_token()
        gate = threading.Event()

        def _slow_exec(plan, serial, emit, dry_run=False, cancel_event=None, preloaded_device=None, event_cb=None):
            if event_cb:
                event_cb({"type": "log", "line": "working...", "pct": 40, "phase": "packages", "status": "ok"})
            gate.wait(timeout=3.0)
            cancelled = bool(cancel_event and cancel_event.is_set())
            return {"ok": not cancelled, "cancelled": cancelled, "rollbackFiles": []}

        with mock.patch.object(engine, "execute_plan_native", side_effect=_slow_exec):
            st1, d1 = self._req(
                "POST",
                "/api/execute",
                body={"packageOps": [{"pkg": "com.oplus.statistics.rom", "action": "freeze", "module": "01"}]},
                headers={"X-CleanYourDroid-Token": tok},
            )
            self.assertEqual(st1, 200)
            job_id = json.loads(d1)["jobId"]

            # Second concurrent mutating execute on same serial MUST return 409 Conflict
            st_conflict, d_conflict = self._req(
                "POST",
                "/api/execute",
                body={"packageOps": [{"pkg": "com.oplus.metis", "action": "freeze", "module": "01"}]},
                headers={"X-CleanYourDroid-Token": tok},
            )
            self.assertEqual(st_conflict, 409)
            self.assertEqual(json.loads(d_conflict)["activeJobId"], job_id)

            # Cancel the running job
            st_can, d_can = self._req("POST", f"/api/jobs/{job_id}/cancel", body={}, headers={"X-CleanYourDroid-Token": tok})
            self.assertEqual(st_can, 200)
            self.assertTrue(json.loads(d_can)["cancelling"])

            # Release worker and consume SSE stream
            gate.set()
            st_sse, sse_bytes = self._req("GET", f"/api/jobs/{job_id}/stream")
            self.assertEqual(st_sse, 200)
            sse_text = sse_bytes.decode("utf-8")
            self.assertIn('"type": "start"', sse_text)
            self.assertIn('"type": "done"', sse_text)

            # Poll JSON job status endpoint
            time.sleep(0.05)
            st_job, d_job = self._req("GET", f"/api/jobs/{job_id}")
            self.assertEqual(st_job, 200)
            job_body = json.loads(d_job)
            self.assertTrue(job_body["done"])
            self.assertTrue(job_body["cancelled"])


if __name__ == "__main__":
    unittest.main()
