"""Run with python -B app/tests/section-frames.test.py."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from summarize_section_frames import device_frames, measure, read_trials, summaries


BLOCK = """---PROFILEDATA---
Flags,IntendedVsync,FrameCompleted,DisplayPresentTime,
1,100,990000001,100000001,
0,10000000,55000000,33000000,
0,26000000,71000001,49000000,
0,42000000,50000000,81000000,
0,58000000,9223372036854775807,0,
---PROFILEDATA---
"""


class SectionFrames(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def dump(self, trial, content=BLOCK):
        path = self.root / f"example-books-{trial}.txt"
        path.write_text(content, encoding="utf-8-sig")
        return path

    def test_excludes_flagged_and_pending_frames_before_rounding(self):
        self.assertEqual(measure(device_frames(self.dump(1))), (3, 1, 45.0, 32.0, 23.0, 71.0))

    def test_never_merges_windows(self):
        for text in ("", BLOCK * 2):
            with self.assertRaises(ValueError):
                device_frames(self.dump(0, text))

    def test_missing_and_nonmonotonic_present_values(self):
        self.assertEqual(measure([(0, 120, 0), (125, 180, 2_000_000_125)])[3:], (None, None, None))
        self.assertIsNone(measure([(0, 100, 200), (101, 115, 180)])[3])

    def test_first_and_repeats(self):
        result = list(summaries([self.dump(x) for x in [2, 0, 1]], True))
        self.assertEqual([r[2] for r in result], [0, "median-2"])
        self.assertEqual(result[1][3:], (6, 2, 45.0, 32.0, 23.0, 71.0))

    def test_duplicate_or_incomplete_measurements(self):
        for ids in ([1, 1], [1, 3]):
            with self.assertRaises(ValueError):
                list(summaries([self.dump(i) for i in ids], True))

    def test_relative_csv(self):
        path = self.root / "frames.csv"
        first = "batch,direction,trial,frame,relative_intended_ns,completed_ns,present_ns\n"
        row = "sample,music,0,1,0,18000000,33000000\n"
        path.write_text(first + row, encoding="utf-8")
        self.assertEqual(list(summaries([path], True))[0][3:], (1, 0, 18.0, None, 33.0, None))
        path.write_text(first + row * 2, encoding="utf-8")
        with self.assertRaises(ValueError):
            read_trials(path)


if __name__ == "__main__":
    unittest.main()
