"""Delivery regressions for the voice recording and the soundtrack of a video."""
import json
import subprocess
import sys
import unittest
import wave
from array import array
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from routers.export import ExportRequest, run_export
from utils.ffmpeg import find_ffmpeg, find_ffprobe

SAMPLE = ROOT.parent / "samples" / "transcript-basics" / "First-edit.mp4"


def ffmpeg(*args):
    return subprocess.check_output([find_ffmpeg(), "-v", "error", "-xerror", "-nostdin", *args], timeout=60)


def inspect(path):
    ffmpeg("-i", str(path), "-f", "null", "-")
    return json.loads(subprocess.check_output([
        find_ffprobe(), "-v", "error", "-of", "json", "-show_streams", "-show_format",
        "-show_chapters", str(path),
    ], timeout=20))


class SpokenMediaDelivery(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.voice = self.folder / "Locución de prueba.wav"
        ffmpeg("-i", str(SAMPLE), "-vn", "-ac", "1", "-ar", "16000", str(self.voice))

    def render(self, source, name, **kwargs):
        dest = self.folder / name
        options = dict(
            input_path=str(source), output_path=str(dest), resolution="720p",
            format=dest.suffix[1:], mode="reencode",
            keep_segments=[{"start": 0.5, "end": 1.5}, {"start": 2.5, "end": 3.5}],
        )
        collision = dest.exists()
        result = run_export(ExportRequest(**(options | kwargs)))
        if collision:
            self.assertIn("An earlier file", result["warnings"][0])
        else:
            self.assertEqual(result.get("warnings", []), [])
        return Path(result["output_path"])

    def test_low_rate_speech_decodes_in_apple_players_after_trim(self):
        # The source is 16 kHz mono. FFmpeg alone could read the AAC export
        # even when Apple's native decoder failed with ExtAudioFileRead -50.
        for suffix in ("mp4", "mov"):
            with self.subTest(format=suffix):
                output = self.render(SAMPLE, f"Montaje-{suffix}.{suffix}",
                                     keep_segments=[{"start": 0.28, "end": 8.583333}],
                                     chapters=[{"start_ms": 2980, "title": "Historia"}])
                info = inspect(output)
                audio = next(s for s in info["streams"] if s["codec_type"] == "audio")
                if sys.platform == "darwin":
                    pcm = output.with_name(f"native-{suffix}.wav")
                    subprocess.run(["/usr/bin/afconvert", "-f", "WAVE", "-d", "LEI16", str(output), str(pcm)],
                                   timeout=30, check=True)
                    # afconvert can emit WAVE_FORMAT_EXTENSIBLE on recent macOS.
                    decoded = inspect(pcm)
                    self.assertEqual(decoded["streams"][0]["codec_name"], "pcm_s16le")
                    self.assertAlmostEqual(float(decoded["format"]["duration"]), 8.232, delta=0.06)
                self.assertEqual((audio["codec_name"], audio["sample_rate"]), ("aac", "48000"))
                self.assertEqual(info["chapters"][1]["tags"]["title"], "Historia")

    def test_edited_wav_matches_cuts_and_mute(self):
        output = self.render(self.voice, "Entrevista.wav", muted_ranges=[{"start": 2.5, "end": 3.5}])
        with wave.open(str(output)) as audio:
            self.assertEqual(audio.getframerate(), 48000)
            self.assertEqual(audio.getnchannels(), 1)
            self.assertEqual(audio.getsampwidth(), 2)
            self.assertAlmostEqual(audio.getnframes(), 96000, delta=3)
            samples = array("h", audio.readframes(audio.getnframes()))
            self.assertGreater(max(samples[:47000]), 300)
            self.assertEqual(max(abs(v) for v in samples[49000:]), 0)

    def test_video_soundtrack_to_wav_preserves_earlier_take(self):
        old = self.folder / "Master.wav"
        old.write_bytes(b"Keep this")
        output = self.render(SAMPLE, old.name)
        self.assertEqual(output.name, "Master (2).wav")
        self.assertEqual(old.read_bytes(), b"Keep this")
        info = inspect(output)
        self.assertEqual([s["codec_name"] for s in info["streams"]], ["pcm_s16le"])
        self.assertAlmostEqual(float(info["format"]["duration"]), 2, delta=0.002)

    def test_voice_becomes_playable_square_clip_with_chapters_and_captions(self):
        output = self.render(self.voice, "Voz.mp4", aspectRatio="square", captions="sidecar",
                             chapters=[{"start_ms": 1000, "title": "Segunda parte"}],
                             words=[{"word": "Locución", "start": 2.6, "end": 2.9}])
        info = inspect(output)
        video = next(s for s in info["streams"] if s["codec_type"] == "video")
        self.assertEqual((video["width"], video["height"]), (720, 720))
        self.assertTrue(any(s["codec_name"] == "aac" for s in info["streams"]))
        self.assertAlmostEqual(float(info["format"]["duration"]), 2, delta=0.06)
        self.assertEqual(info["chapters"][1]["tags"]["title"], "Segunda parte")
        self.assertIn("00:00:01,100", output.with_suffix(".srt").read_text())
        frames = ffmpeg("-i", str(output), "-vf", "scale=48:48", "-pix_fmt", "gray", "-f", "rawvideo", "-")
        self.assertGreater(len({frames[i:i + 2304] for i in range(0, len(frames), 2304)}), 5)

    def test_fast_voice_export_produces_video_even_without_cuts(self):
        output = self.render(self.voice, "Full.mp4", mode="fast", keep_segments=[{"start": 0, "end": 1.1}])
        info = inspect(output)
        self.assertEqual({s["codec_type"] for s in info["streams"]}, {"video", "audio"})
        self.assertAlmostEqual(float(info["format"]["duration"]), 1.1, delta=0.06)

    def test_enhanced_webm_remains_webm(self):
        with patch("services.audio_cleaner.DEEPFILTER_AVAILABLE", False):
            output = self.render(SAMPLE, "Entrevista.webm", aspectRatio="square", enhanceAudio=True,
                                 chapters=[{"start_ms": 250, "title": "Segunda parte"}],
                                 keep_segments=[{"start": 0, "end": 0.8}])
        info = inspect(output)
        self.assertIn("webm", info["format"]["format_name"])
        self.assertEqual(info["chapters"][1]["tags"]["title"], "Segunda parte")
        self.assertEqual({s["codec_name"] for s in info["streams"]}, {"vp9", "opus"})
        self.assertAlmostEqual(float(info["format"]["duration"]), 0.8, delta=0.08)

    def test_caption_delivery_matches_installed_filter_and_reaches_output(self):
        # Exercise a real render. The bottom quarter of this waveform is a
        # plain dark background until the white subtitle comes into view.
        listing = ffmpeg("-filters").decode()
        can_burn = any(line.split()[1:3] == ["ass", "V->V"] for line in listing.splitlines())
        output = self.folder / "Subtítulos.mp4"
        result = run_export(ExportRequest(
            input_path=str(self.voice), output_path=str(output), resolution="720p", aspectRatio="square",
            keep_segments=[{"start": 0.5, "end": 2.0}], captions="burn-in", mode="reencode",
            words=[{"word": "Edición local", "start": 1, "end": 1.8}],
            captionStyle={"fontSize": 64, "position": "bottom", "fontColor": "#ffffff"},
        ))
        if not can_burn:
            self.assertIn("sidecar", result["warnings"][0])
            self.assertIn("Edición local", Path(result["srt_path"]).read_text())
            return
        self.assertFalse(result.get("srt_path"))
        self.assertFalse(result.get("warnings"))

        def bright_pixels(time):
            frame = ffmpeg("-ss", time, "-i", str(output), "-frames:v", "1", "-vf",
                           "crop=iw:ih/4:0:ih*0.75", "-pix_fmt", "gray", "-f", "rawvideo", "-")
            self.assertEqual(len(frame), 720 * 180)
            return sum(value >= 190 for value in frame)

        self.assertLess(bright_pixels("0.15"), 10)
        self.assertGreater(bright_pixels("0.90"), 200)

    def test_invalid_wav_options_fail_before_delivery(self):
        with self.assertRaisesRegex(ValueError, "WAV"):
            self.render(SAMPLE, "Master.wav", chapters=[{"start_ms": 0, "title": "Intro"}])
        self.assertFalse((self.folder / "Master.wav").exists())


if __name__ == "__main__":
    unittest.main()
