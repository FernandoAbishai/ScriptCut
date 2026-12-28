"""Physical export regressions using the bundled, non-private sample video."""

import errno
import json
import os
import subprocess
import sys
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from routers import export as export_router
from services.export_delivery import chapter_metadata, deliver_render
from services.job_manager import JobCanceled, JobManager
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
            link = os.link

            def fail_on_caption(source, target):
                if target == dest.with_suffix(".srt"):
                    self.assertEqual(dest.read_text(), "video")
                    raise OSError("simulated disk failure")
                return link(source, target)

            with patch("services.export_delivery.os.link", fail_on_caption):
                with self.assertRaisesRegex(OSError, "disk failure"):
                    deliver_render(video, srt, dest)
            self.assertEqual(set(folder.iterdir()), {video, srt})

    def test_shared_name_across_formats_case_and_recovery_folders(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "Versión.mp4").write_text("first")
            (folder / "VERSIÓN (2).WEBM").write_text("second")
            (folder / "ScriptCut Recovery - versión (3)").mkdir()
            video = folder / "before.mov"
            srt = video.with_suffix(".srt")
            video.write_text("movie")
            srt.write_text("caption")
            actual, captions = deliver_render(video, srt, folder / "Versión.mov")
            self.assertEqual(actual, folder / "Versión (4).mov")
            self.assertEqual(captions, folder / "Versión (4).srt")
            self.assertEqual(captions.read_text(), "caption")
            self.assertEqual((folder / "Versión.mp4").read_text(), "first")

    def test_parallel_mixed_formats_keep_distinct_stems(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)

            def deliver(index):
                with TemporaryDirectory(dir=folder) as stage:
                    video = Path(stage) / "render.mp4"
                    video.write_text(str(index))
                    captions = video.with_suffix(".srt") if index % 2 else None
                    if captions:
                        captions.write_text(str(index))
                    dest = folder / ("Take.mp4" if index % 2 else "take.mov")
                    return deliver_render(video, captions, dest)

            with ThreadPoolExecutor(max_workers=6) as pool:
                results = list(pool.map(deliver, range(12)))
            self.assertEqual(len({path.stem.casefold() for path, _ in results}), 12)
            for index, (video, captions) in enumerate(results):
                self.assertEqual(video.read_text(), str(index))
                self.assertEqual(video.with_suffix(".srt").exists(), bool(captions))
                if captions:
                    self.assertEqual(captions.read_text(), str(index))
            self.assertFalse(list(folder.glob("ScriptCut Recovery*")))

    def test_process_exit_between_video_and_captions_leaves_recoverable_pair(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            child = """
import os, sys
from pathlib import Path
from services import export_delivery as delivery
folder = Path(sys.argv[1])
media = folder / 'staged.mp4'
media.write_text('complete')
sidecar = media.with_suffix('.srt')
sidecar.write_text('captions')
publish = delivery._publish_file
def interrupt(source, target):
    publish(source, target)
    if target.suffix == '.mp4':
        os._exit(42)
delivery._publish_file = interrupt
delivery.deliver_render(media, sidecar, folder / 'edit.mp4')
"""
            result = subprocess.run([sys.executable, "-c", child, tmp], cwd=ROOT, timeout=20)
            self.assertEqual(result.returncode, 42)
            dest = folder / "edit.mp4"
            self.assertEqual(dest.read_text(), "complete")
            self.assertFalse(dest.with_suffix(".srt").exists())
            recovery = folder / "ScriptCut Recovery - edit"
            self.assertEqual((recovery / "edit.mp4").read_text(), "complete")
            new = folder / "next.mov"
            new.write_text("new")
            actual, _ = deliver_render(new, None, dest.with_suffix(".mov"))
            self.assertEqual(actual.name, "edit (2).mov")
            self.assertEqual((recovery / "edit.srt").read_text(), "captions")

    def test_removable_volume_and_external_writer_never_overwrite(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            dest = folder / "take.mp4"
            video, srt = folder / "before.mp4", folder / "before.srt"
            video.write_text("video")
            srt.write_text("captions")

            def unsupported(_source, target):
                if target == dest.with_suffix(".srt"):
                    target.write_text("other app")
                raise OSError(errno.EOPNOTSUPP, "unsupported")

            with patch("services.export_delivery.os.link", unsupported):
                actual, captions = deliver_render(video, srt, dest)
            self.assertEqual(actual.name, "take (2).mp4")
            self.assertEqual(actual.read_text(), "video")
            self.assertEqual(captions.read_text(), "captions")
            self.assertEqual(dest.with_suffix(".srt").read_text(), "other app")
            self.assertFalse(dest.exists())
            self.assertFalse(list(folder.glob("ScriptCut Recovery*")))

    def test_rollback_never_removes_a_replaced_video(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            dest = folder / "done.mp4"
            video, srt = folder / "before.mp4", folder / "before.srt"
            video.write_text("video")
            srt.write_text("captions")
            link = os.link

            def fail(source, target):
                if target.suffix == ".srt":
                    dest.unlink()
                    dest.write_text("other file")
                    raise OSError("disk failure")
                return link(source, target)

            with patch("services.export_delivery.os.link", fail), self.assertRaises(OSError):
                deliver_render(video, srt, dest)
            self.assertEqual(dest.read_text(), "other file")
            self.assertEqual(video.read_text(), "video")

    def test_job_cancellation_before_and_after_export_commit(self):
        for early in (True, False):
            with self.subTest(early=early), TemporaryDirectory() as tmp:
                dest = Path(tmp) / "edit.mp4"
                dest.write_text("original")
                entered, resume = Event(), Event()
                manager = JobManager(max_workers=1)
                issue = export_router.issue_file_capability
                req = request(dest, captions="sidecar", words=[{"word": "A", "start": 2.1, "end": 2.3}])

                def pause():
                    entered.set()
                    if not resume.wait(10):
                        raise TimeoutError("Test did not release export")

                def render(_input, output, *_args, **_kwargs):
                    Path(output).write_text("render")
                    if early:
                        pause()
                    return output

                def capability(output):
                    if not early:
                        pause()
                    return issue(output)

                with patch.object(export_router, "export_reencode", render), \
                        patch.object(export_router, "issue_file_capability", capability):
                    job_id = manager.create("export", lambda progress: export_router.run_export(req, progress))
                    try:
                        self.assertTrue(entered.wait(10), manager.get(job_id))
                        response = manager.cancel(job_id)
                        self.assertEqual(response["cancelRequested"], early)
                        self.assertNotIn("_committing", response)
                        self.assertEqual(response["status"], "canceling" if early else "running")
                    finally:
                        resume.set()
                        manager._executor.shutdown(wait=True)
                job = manager.get(job_id)
                self.assertEqual(dest.read_text(), "original")
                if early:
                    self.assertEqual(job["status"], "canceled")
                    self.assertEqual(list(Path(tmp).iterdir()), [dest])
                else:
                    self.assertEqual(job["status"], "succeeded", job)
                    published = Path(job["result"]["output_path"])
                    self.assertEqual(published.name, "edit (2).mp4")
                    self.assertEqual(published.read_text(), "render")
                    self.assertEqual(Path(job["result"]["srt_path"]), published.with_suffix(".srt"))
                    self.assertTrue(published.with_suffix(".srt").exists())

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
