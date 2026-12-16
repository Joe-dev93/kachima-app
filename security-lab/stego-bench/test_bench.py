import types
import unittest
from pathlib import Path

import bench

ADAPTERS = Path(__file__).parent / "adapters"


class BenchTests(unittest.TestCase):
    def test_classify_distinguishes_ok_detected_wrong(self):
        payload = b"abc"
        ok = types.SimpleNamespace(extract=lambda data: b"abc")
        none = types.SimpleNamespace(extract=lambda data: None)
        wrong = types.SimpleNamespace(extract=lambda data: b"xyz")

        def boom(data):
            raise ValueError("illisible")

        error = types.SimpleNamespace(extract=boom)
        self.assertEqual(bench.classify(ok, b"", payload), "ok")
        self.assertEqual(bench.classify(none, b"", payload), "detected")
        self.assertEqual(bench.classify(error, b"", payload), "detected")
        self.assertEqual(bench.classify(wrong, b"", payload), "wrong")

    def test_false_success_fails_the_verdict(self):
        stats = {s: {"ok": 0, "detected": 3, "wrong": 0, "variants": {}} for s in bench.SCENARIOS}
        stats[7]["wrong"] = 1
        _, failed = bench.verdict(stats, [50.0], [], 3)
        self.assertTrue(failed)

    def test_fragile_baseline_passes_original_and_fails_recompression(self):
        adapter = bench.load_adapter(str(ADAPTERS / "lsb_baseline.py"))
        photos = list(bench.synthetic_photos(2))
        stats, psnrs, skipped = bench.run(adapter, photos, [1, 2])
        self.assertEqual(skipped, [])
        self.assertEqual(stats[1]["ok"], 2)
        self.assertEqual(stats[2]["ok"], 0)
        self.assertEqual(stats[2]["wrong"], 0)
        _, failed = bench.verdict(stats, psnrs, skipped, 2)
        self.assertTrue(failed)

    def test_robust_prototype_survives_whatsapp_equivalent(self):
        adapter = bench.load_adapter(str(ADAPTERS / "dct_prototype.py"))
        photos = list(bench.synthetic_photos(2))
        stats, _, skipped = bench.run(adapter, photos, [1, 3])
        self.assertEqual(skipped, [])
        self.assertEqual(stats[1]["ok"], 2)
        self.assertEqual(stats[3]["ok"], 2)


if __name__ == "__main__":
    unittest.main()
