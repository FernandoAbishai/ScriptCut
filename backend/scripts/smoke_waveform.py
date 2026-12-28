"""Waveform timing, bounds, cancellation and file authorization."""

import asyncio
import math
import struct
import sys
import tempfile
import unittest
import wave
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi import HTTPException
from file_access import issue_file_capability
from routers.audio import audio_waveform
from services.waveform import MAX_PEAKS, extract_peaks


class WaveformTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "speech with gaps.wav"
        with wave.open(str(self.path), "wb") as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(8000)
            pulse = b"".join(struct.pack("<h", int(20000 * math.sin(i * 0.3))) for i in range(8000))
            output.writeframes(bytes(16000) + pulse + bytes(16000) + pulse)
        self.request = AsyncMock()
        self.request.is_disconnected.return_value = False
        self.cap = issue_file_capability(str(self.path))[1]

    async def test_peak_count_and_alignment(self):
        result = await audio_waveform(self.request, str(self.path), self.cap, 4)
        peaks = result["peaks"]
        self.assertEqual(len(peaks), MAX_PEAKS)
        size = MAX_PEAKS // 4
        self.assertEqual(max(peaks[:size]), 0)
        self.assertGreater(max(peaks[size:size * 2]), 140)
        self.assertEqual(max(peaks[size * 2:size * 3]), 0)
        self.assertGreater(max(peaks[-20:]), 140)
        self.assertLessEqual(max(peaks), 255)

    async def test_invalid_capability(self):
        with self.assertRaises(HTTPException) as raised:
            await audio_waveform(self.request, str(self.path), "unavailable", 4)
        self.assertEqual(raised.exception.status_code, 403)

    async def test_short_audio_silence_padding(self):
        peaks = await extract_peaks(self.path, 8, self.request.is_disconnected)
        self.assertEqual(len(peaks), MAX_PEAKS)
        self.assertEqual(max(peaks[MAX_PEAKS // 2:]), 0)
        self.assertGreater(max(peaks[:MAX_PEAKS // 2]), 140)

    async def test_disconnect_and_timeout(self):
        self.request.is_disconnected.return_value = True
        with self.assertRaises(ConnectionAbortedError):
            await asyncio.wait_for(extract_peaks(self.path, 4, self.request.is_disconnected), timeout=5)

    async def test_stalled_read_is_reaped_when_request_goes_away(self):
        stalled = asyncio.Event()
        process = Mock(returncode=None)
        process.stdout = asyncio.StreamReader()
        process.communicate = AsyncMock(return_value=(b"", None))

        async def disconnected():
            if stalled.is_set():
                return True
            stalled.set()
            return False

        with patch("services.waveform.find_ffmpeg", return_value="ffmpeg"), \
                patch("services.waveform.asyncio.create_subprocess_exec", AsyncMock(return_value=process)):
            with self.assertRaises(ConnectionAbortedError):
                await asyncio.wait_for(extract_peaks(self.path, 4, disconnected), timeout=2)
        process.kill.assert_called_once()
        process.communicate.assert_awaited_once()

    async def test_invalid_duration(self):
        for value in [0, -1, float("nan"), float("inf"), 86401]:
            with self.assertRaises(ValueError):
                await extract_peaks(self.path, value, self.request.is_disconnected)

    async def test_no_audio(self):
        self.path.write_bytes(b"no track")
        with self.assertRaises(ValueError):
            await extract_peaks(self.path, 4, self.request.is_disconnected)
