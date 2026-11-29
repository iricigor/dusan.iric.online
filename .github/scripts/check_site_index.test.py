import contextlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


spec = importlib.util.spec_from_file_location(
    "check_site_index", Path(__file__).with_name("check_site_index.py")
)
indexer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(indexer)


class SiteIndexTest(unittest.TestCase):
    def test_config_and_adjacent_images_are_excluded_but_other_files_remain(self):
        with tempfile.TemporaryDirectory() as directory:
            site = Path(directory)
            files = [
                "staticwebapp.config.json", "history/lesson.html",
                "history/lesson-img/topic.webp", "history/lesson-img/manifest.json",
                "history/archive/old.html", "history/archive/old-img/topic.webp",
                "history/orphan-img/topic.webp", "lessons/index.html",
            ]
            for name in files:
                file = site / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text("{}", encoding="utf-8")
            index = site / "i" / "index.html"
            index.parent.mkdir()
            with patch.object(indexer, "SITE", site), patch.object(indexer, "INDEX", index):
                with patch("sys.argv", ["check_site_index.py", "--fix"]):
                    indexer.main()
                html = index.read_text(encoding="utf-8")
                self.assertNotIn("staticwebapp.config.json", html)
                self.assertNotIn("lesson-img", html)
                self.assertNotIn("old-img", html)
                for name in [
                    "history/lesson.html", "history/archive/old.html",
                    "history/orphan-img/topic.webp", "lessons/index.html",
                ]:
                    self.assertIn(f'href="../{name}"', html)
                with patch("sys.argv", ["check_site_index.py"]):
                    output = io.StringIO()
                    with contextlib.redirect_stdout(output):
                        indexer.main()
                    self.assertEqual(output.getvalue(), "")


if __name__ == "__main__":
    unittest.main()
