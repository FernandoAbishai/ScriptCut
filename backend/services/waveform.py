"""Bounded peak extraction for the source timeline, including long recordings."""

import asyncio
import math
import sys
from array import array
from pathlib import Path
from typing import Awaitable, Callable

from utils.ffmpeg import find_ffmpeg

_SAMPLE_RATE = 8000
MAX_PEAKS = 16384


def _peak(pcm: bytes) -> int:
    samples = array("h", pcm)
    if sys.byteorder != "little":
        samples.byteswap()
    return min(255, max(abs(min(samples)), max(samples)) // 128)


async def extract_peaks(
    path: Path, duration: float, disconnected: Callable[[], Awaitable[bool]]
) -> list[int]:
    """Downmix locally and send at most MAX_PEAKS unsigned amplitudes.

    Use absolute sample boundaries instead of rounding the samples per column.
    Otherwise the tail of even a short recording can drift by many columns.
    """
    if not math.isfinite(duration) or duration <= 0 or duration > 86400:
        raise ValueError("Invalid waveform duration")
    if await disconnected():
        raise ConnectionAbortedError("Waveform request closed")

    # ASGI does not guarantee request cancellation on a dropped connection.
    # Poll independently of stdout, including during a stalled PCM read.
    reader = asyncio.create_task(_read_peaks(path, duration))
    try:
        while not reader.done():
            done, _ = await asyncio.wait({reader}, timeout=0.2)
            if not done and await disconnected():
                raise ConnectionAbortedError("Waveform request closed")
        return reader.result()
    finally:
        if not reader.done():
            reader.cancel()
        await asyncio.gather(reader, return_exceptions=True)


async def _read_peaks(path: Path, duration: float) -> list[int]:
    total = max(1, round(duration * _SAMPLE_RATE))
    count = min(MAX_PEAKS, total)
    binary = await asyncio.to_thread(find_ffmpeg)
    process = await asyncio.create_subprocess_exec(
        binary, "-nostdin", "-hide_banner", "-loglevel", "error",
        "-protocol_whitelist", "file,pipe", "-i", str(path),
        "-map", "0:a:0", "-vn", "-ac", "1", "-af", "aresample=8000:async=1:first_pts=0",
        "-t", str(duration), "-f", "s16le", "pipe:1",
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL,
    )
    assert process.stdout is not None
    peaks: list[int] = []
    cursor = 0
    try:
        for index in range(count):
            boundary = (index + 1) * total // count
            try:
                data = await process.stdout.readexactly(2 * (boundary - cursor))
            except asyncio.IncompleteReadError as error:
                if error.partial:
                    peaks.append(_peak(error.partial))
                break
            peaks.append(_peak(data))
            cursor = boundary
        # Drain any final resampler padding before waiting for the process.
        while await process.stdout.read(65536):
            pass
        if await process.wait() != 0 or not peaks:
            raise ValueError("No usable audio track")
        peaks.extend([0] * (count - len(peaks)))
        return peaks
    finally:
        if process.returncode is None:
            try:
                process.kill()
            except ProcessLookupError:
                pass
            await process.communicate()
