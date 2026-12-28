"""Physical export regressions using the bundled, non-private sample video."""

import json
import os
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from routers import export as export_router
from services.export_delivery import chapter_metadata, deliver_render
from services.job_manager import JobCanceled
from utils.ffmpeg import find_ffmpeg, find_ffprobe

SAMPLE = ROOT.parent / "samples" / "transcript-basics" / "First-edit.mp4"


def request(destination, **options):
    return export_router.ExportRequest(
        input_path=str(SAMPLE),
        output_path=str(destination),
        keep_segments=[{"start": 0.5, "end": 1.4}, {"start": 2, "end": 3}],
        mode="reencode",
        resolution="720p",
        **options,
    )


class ExportDeliverySmoke(unittest.TestCase):
    def test_parallel_exports_reserve_matching_names_and_preserve_existing(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            destination = folder / "Montaje final.mp4"
            destination.write_text("first export", encoding="utf-8")
            orphan = folder / "Montaje final (2).srt"
            orphan.write_text("earlier captions", encoding="utf-8")

            def deliver(index):
                with TemporaryDirectory(dir=folder) as stage:
                    video = Path(stage) / "render.mp4"
                    captions = video.with_suffix(".srt")
                    for path in (video, captions):
                        path.write_text(str(index), encoding="utf-8")
                    return deliver_render(video, captions, destination)

            with ThreadPoolExecutor(max_workers=4) as pool:
                results = list(pool.map(deliver, range(8)))
            self.assertEqual(len({item[0] for item in results}), 8)
            for index, (video, captions) in enumerate(results):
                self.assertEqual(captions, video.with_suffix(".srt"))
                self.assertEqual(video.read_text(), str(index))
                self.assertEqual(captions.read_text(), str(index))
            self.assertEqual(destination.read_text(), "first export")
            self.assertEqual(orphan.read_text(), "earlier captions")

    def test_late_failure_rolls_back_only_new_outputs(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            video = folder / "before.mp4"
            video.write_text("video")
            srt = folder / "before.srt"
            srt.write_text("captions")
            dest = folder / "done.mp4"
            replace = os.replace

            def fail_on_video(source, target):
                if target == dest:
                    raise OSError("simulated disk failure")
                return replace(source, target)

            with patch("services.export_delivery.os.replace", fail_on_video):
                with self.assertRaisesRegex(OSError, "disk failure"):
                    deliver_render(video, srt, dest)
            self.assertFalse(dest.exists())
            self.assertFalse(dest.with_suffix(".srt").exists())

    def test_empty_video_does_not_reach_destination(self):
        with TemporaryDirectory() as tmp:
            video = Path(tmp) / "empty.mp4"
            video.touch()
            dest = Path(tmp) / "final.mp4"
            with self.assertRaisesRegex(RuntimeError, "complete file"):
                deliver_render(video, None, dest)
            self.assertFalse(dest.exists())

    def test_failed_and_canceled_renders_clean_staging(self):
        with TemporaryDirectory() as tmp:
            dest = Path(tmp) / "important.mp4"
            dest.write_text("keep")
            for failure in (RuntimeError("failed"), JobCanceled("canceled")):
                def fail(_source, output, *_args, **_kwargs):
                    Path(output).write_text("partial")
                    raise failure
                with patch.object(export_router, "export_reencode", fail):
                    with self.assertRaises(type(failure)):
                        export_router.run_export(request(dest))
                self.assertEqual(dest.read_text(), "keep")
                self.assertEqual(list(Path(tmp).iterdir()), [dest])

    def test_preserves_source_through_path_aliases(self):
        with TemporaryDirectory() as tmp:
            alias = Path(tmp) / "link.mp4"
            alias.symlink_to(SAMPLE)
            with self.assertRaisesRegex(ValueError, "cannot overwrite"):
                export_router.run_export(request(alias))

    def test_chapter_boundaries_are_validated_before_render(self):
        for markers in [[(0, "A"), (0, "B")], [(100, "")], [(1, "A"), (200, "B")], [(-1, "A")]]:
            with self.assertRaisesRegex(ValueError, "chapter"):
                chapter_metadata(markers, 200)
        content = chapter_metadata([(20, "Primera\n[CHAPTER]\nSTART=123")], 250)
        self.assertEqual(content.splitlines().count("[CHAPTER]"), 2)
        self.assertIn("title=Intro", content)
        self.assertNotIn("\nSTART=123", content)

    def test_real_edited_chapter_titles_timing_and_decode(self):
        with TemporaryDirectory() as tmp:
            dest = Path(tmp) / "Más de una toma.mp4"
            titles = ["Inicio = prueba #1; toma \\ 2", "Conclusión 日本語"]
            result = export_router.run_export(request(
                dest,
                chapters=[{"start_ms": 135, "title": titles[0]}, {"start_ms": 900, "title": titles[1]}],
                captions="sidecar",
                words=[{"word": "Título", "start": 2.1, "end": 2.3}],
            ))
            self.assertEqual(result["output_path"], str(dest))
            self.assertIn("00:00:01,000", Path(result["srt_path"]).read_text())
            info = json.loads(subprocess.check_output([
                find_ffprobe(), "-v", "error", "-show_chapters", "-show_format", "-of", "json", str(dest),
            ], timeout=20))
            self.assertEqual([item["tags"]["title"] for item in info["chapters"]], ["Intro", *titles])
            for chapter, expected in zip(info["chapters"], [0, 0.135, 0.9]):
                self.assertAlmostEqual(float(chapter["start_time"]), expected, delta=0.002)
            self.assertAlmostEqual(float(info["format"]["duration"]), 1.9, delta=0.1)
            subprocess.run([find_ffmpeg(), "-v", "error", "-xerror", "-i", str(dest), "-f", "null", "-"],
                           timeout=30, check=True)
            self.assertFalse(list(dest.parent.glob(".scriptcut-render-*")))


if __name__ == "__main__":
    unittest.main()
