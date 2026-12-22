from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import check_repo  # noqa: E402


class TestCheckRepoGatekeeper(unittest.TestCase):
    def test_real_repository_passes_all_gates(self) -> None:
        errors, stats = check_repo.run_checks(check_repo.ROOT)
        self.assertEqual(errors, [], f"Repo gate failures: {errors}")
        self.assertEqual(stats["profiles"], 17)
        self.assertGreaterEqual(stats["redline"], 150)
        self.assertGreaterEqual(stats["curated_pkgs"], 300)

    def test_tone_css_raw_color_detector(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "app.css"
            # Comments and CSS variables pass
            p.write_text("/* #ffffff rgb(0,0,0) */\n.a { color: var(--tone-ink); background: transparent; }\n", encoding="utf-8")
            self.assertEqual(check_repo._check_app_css_raw_colors(p), [])

            # Raw hex & rgb literals caught
            p.write_text(".a { color: #ff0000; border-color: rgba(0, 0, 0, 0.5); }\n", encoding="utf-8")
            hits = check_repo._check_app_css_raw_colors(p)
            self.assertEqual(len(hits), 1)

    def test_i18n_parity_detector(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / "i18n.js"
            p.write_text('window.OPLUS_I18N = {\n  zh: { hello: "你好", onlyZh: "仅中文" },\n  en: { hello: "Hello" }\n};\n', encoding="utf-8")
            errs = check_repo._check_i18n_parity(p)
            self.assertTrue(any("onlyZh" in e for e in errs), errs)

            p.write_text('window.OPLUS_I18N = {\n  zh: { hello: "你好" },\n  en: { hello: "Hello" }\n};\n', encoding="utf-8")
            self.assertEqual(check_repo._check_i18n_parity(p), [])


if __name__ == "__main__":
    unittest.main()
