"""
FFmpeg-based video cutting engine.
Uses stream copy for fast, lossless cuts and falls back to re-encode when needed.
"""

import json
import logging
import re
import subprocess
from fractions import Fraction
from functools import lru_cache
from pathlib import Path
from typing import List

from utils.ffmpeg import encoded_audio_args
from utils.ffmpeg import find_ffmpeg as _find_ffmpeg
from utils.ffmpeg import find_ffprobe as _find_ffprobe

logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def supports_ass_subtitles() -> bool:
    """Whether the selected FFmpeg binary can render ASS burn-in captions."""
    try:
        result = subprocess.run(
            [_find_ffmpeg(), "-hide_banner", "-filters"],
            capture_output=True,
            text=True,
            check=False,
        )
    except OSError:
        return False

    return any(
        re.match(r"^\s*[.A-Z]{2,3}\s+ass\s+V->V\b", line)
        for line in (result.stdout or "").splitlines()
    )


def _media_tracks(input_path: str) -> tuple[bool, bool]:
    """Return video/audio presence. An embedded album cover is not a video track."""
    cmd = [_find_ffprobe(), "-v", "error", "-of", "json", "-show_streams", input_path]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True, timeout=30)
        streams = json.loads(result.stdout).get("streams", [])
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        raise ValueError("Could not read the source media tracks.") from exc
    has_video = any(s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")
                    for s in streams)
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    if not (has_video or has_audio):
        raise ValueError("The source has no playable audio or video track.")
    return has_video, has_audio


def _container_args(format_hint: str) -> list[str]:
    return ["-movflags", "+faststart"] if format_hint in {"mp4", "mov"} else []


def export_stream_copy(
    input_path: str,
    output_path: str,
    keep_segments: List[dict],
    progress_callback=None,
) -> str:
    """
    Remux compatible video, with a re-encoding fallback for edits and audio sources.

    Args:
        input_path: source video file
        output_path: destination file
        keep_segments: list of {"start": float, "end": float} to keep

    Returns:
        output_path on success
    """
    ffmpeg = _find_ffmpeg()
    input_path = str(Path(input_path).resolve())
    output_path = str(Path(output_path).resolve())

    if not keep_segments:
        raise ValueError("No segments to export")

    # Remux an untrimmed source directly. A transport-stream intermediate can
    # shift AAC timestamps, lose metadata or produce unusable audio-only files.
    format_hint = Path(output_path).suffix.lower().lstrip(".")
    has_video, _ = _media_tracks(input_path)
    if has_video and len(keep_segments) == 1 and keep_segments[0]["start"] == 0:
        cmd = [
            ffmpeg, "-y", "-i", input_path, "-t", str(keep_segments[0]["end"]),
            "-map", "0:V:0", "-map", "0:a:0?", "-map_chapters", "-1",
            "-c", "copy", *_container_args(format_hint), output_path,
        ]
        result = _run_ffmpeg(cmd, progress_callback)
        if result.returncode == 0:
            return output_path
        logger.warning("Stream copy failed. Re-encoding the source: %s", result.stderr[-200:])
    return export_reencode(input_path, output_path, keep_segments, format_hint=format_hint,
                           progress_callback=progress_callback)


def _audio_edit_graph(segments: list[dict], muted_ranges: list[dict]) -> str:
    trims = "".join(_build_audio_trim_filter(index, segment, muted_ranges)
                    for index, segment in enumerate(segments))
    inputs = "".join(f"[a{i}]" for i in range(len(segments)))
    return f"{trims}{inputs}concat=n={len(segments)}:v=0:a=1[edited]"


def export_wav(input_path: str, output_path: str, segments: list[dict],
               muted_ranges: list[dict], progress_callback=None) -> str:
    if not _media_tracks(input_path)[1]:
        raise ValueError("This recording has no audio track to export.")
    graph = _audio_edit_graph(segments, muted_ranges)
    cmd = [
        _find_ffmpeg(), "-y", "-i", input_path, "-filter_complex", graph, "-map", "[edited]",
        "-map_metadata", "-1", "-map_chapters", "-1", "-ar", "48000", "-c:a", "pcm_s16le",
        "-rf64", "auto", output_path,
    ]
    result = _run_ffmpeg(cmd, progress_callback)
    if result.returncode != 0:
        raise RuntimeError(f"WAV export failed: {result.stderr[-300:]}")
    return output_path


def _voice_frame(resolution: str, aspect_ratio: str) -> str:
    """Draw a centered speech waveform at 25 fps using the edited audio.

    The visual branch receives 960 mono samples per frame. Keep the mix on its
    own branch so the visualization cannot change its channels or sample rate.
    """
    side = {"720p": 720, "1080p": 1080, "4k": 2160}.get(resolution, 1080)
    width, height, bars = {
        "vertical": (side, side * 16 // 9, 96),
        "square": (side, side, 120),
    }.get(aspect_ratio, (side * 16 // 9, side, 192))
    step = max(4, round(width * 0.8 / bars))
    wave_width = bars * step
    wave_height = round(side * 0.46)
    return (
        "[edited]asplit=2[outa][voice];"
        "[voice]aresample=24000,aformat=channel_layouts=mono,"
        f"showwaves=s={bars}x200:mode=cline:n={960 // bars}:scale=sqrt:draw=full:colors=0x89e5d1,"
        r"format=rgb24,lutrgb=r=max(val\,20):g=max(val\,22):b=max(val\,34),"
        f"scale={wave_width}:{wave_height}:flags=neighbor,"
        f"drawgrid=w={step}:h=0:t={max(1, step // 3)}:color=0x141622,"
        f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:color=0x141622,setsar=1,setpts=PTS-STARTPTS,format=yuv420p[outv]"
    )


def export_reencode(
    input_path: str,
    output_path: str,
    keep_segments: List[dict],
    resolution: str = "1080p",
    format_hint: str = "mp4",
    aspect_ratio: str = "source",
    reframe: dict | None = None,
    muted_ranges: List[dict] | None = None,
    progress_callback=None,
) -> str:
    return _encode_edit(input_path, output_path, keep_segments, resolution, format_hint,
                        aspect_ratio, reframe, muted_ranges, progress_callback)


def export_reencode_with_subs(
    input_path: str,
    output_path: str,
    keep_segments: List[dict],
    subtitle_path: str,
    resolution: str = "1080p",
    format_hint: str = "mp4",
    aspect_ratio: str = "source",
    reframe: dict | None = None,
    muted_ranges: List[dict] | None = None,
    progress_callback=None,
) -> str:
    return _encode_edit(input_path, output_path, keep_segments, resolution, format_hint,
                        aspect_ratio, reframe, muted_ranges, progress_callback, subtitle_path)


def _encode_edit(input_path, output_path, keep_segments, resolution, format_hint, aspect_ratio,
                 reframe, muted_ranges, progress_callback, subtitle_path=None) -> str:
    if not keep_segments:
        raise ValueError("No segments to export")
    input_path = str(Path(input_path).resolve())
    output_path = str(Path(output_path).resolve())
    muted_ranges = muted_ranges or []
    has_video, has_audio = _media_tracks(input_path)
    filters = []
    if not has_video:
        graph = _audio_edit_graph(keep_segments, muted_ranges) + ";" + _voice_frame(resolution, aspect_ratio)
    else:
        parts = []
        labels = []
        for i, seg in enumerate(keep_segments):
            parts.append(f"[0:V:0]trim=start={seg['start']}:end={seg['end']},setpts=PTS-STARTPTS[v{i}];")
            if has_audio:
                parts.append(_build_audio_trim_filter(i, seg, muted_ranges))
            labels.append(f"[v{i}][a{i}]" if has_audio else f"[v{i}]")
        graph = "".join(parts + labels) + f"concat=n={len(keep_segments)}:v=1:a={int(has_audio)}[outv]"
        if has_audio:
            graph += "[outa]"
        transform = _build_video_filter(resolution, aspect_ratio, reframe)
        if transform:
            filters.append(transform)

    if subtitle_path:
        escaped = (str(Path(subtitle_path).resolve()).replace("\\", "/")
                   .replace(":", "\\:").replace("'", "\\'").replace(",", "\\,"))
        filters.append(f"ass=filename='{escaped}'")

    video_map = "[outv]"
    if filters:
        graph += ";[outv]" + ",".join(filters) + "[final]"
        video_map = "[final]"
    codec_args = ["-c:v", "libx264", "-preset", "medium", "-crf", "18"]
    if format_hint == "webm":
        codec_args = ["-c:v", "libvpx-vp9", "-crf", "30", "-b:v", "0"]
    cmd = [
        _find_ffmpeg(), "-y", "-i", input_path, "-map_chapters", "-1",
        "-filter_complex", graph, "-map", video_map, *(["-map", "[outa]"] if has_audio else []),
        *codec_args, *(encoded_audio_args(format_hint) if has_audio else []),
        "-pix_fmt", "yuv420p", *_container_args(format_hint), output_path,
    ]
    logger.info("Re-encoding %d segments (%s, %s)", len(keep_segments), resolution, aspect_ratio)
    result = _run_ffmpeg(cmd, progress_callback)
    if result.returncode != 0:
        raise RuntimeError(f"FFmpeg re-encode failed: {result.stderr[-500:]}")
    return output_path


def _build_audio_trim_filter(index: int, segment: dict, muted_ranges: List[dict]) -> str:
    segment_duration = max(0, segment["end"] - segment["start"])
    chain = (
        f"[0:a]atrim=start={segment['start']}:end={segment['end']},"
        f"asetpts=PTS-STARTPTS[a{index}base];"
    )
    current_label = f"a{index}base"
    step = 0

    for muted in muted_ranges:
        start = max(segment["start"], muted["start"])
        end = min(segment["end"], muted["end"])
        if end <= start:
            continue

        local_start = max(0, start - segment["start"])
        local_end = max(local_start, end - segment["start"])
        next_label = f"a{index}m{step}"
        chain += (
            f"[{current_label}]volume=0:enable='between(t,{local_start:.3f},{local_end:.3f})'"
            f"[{next_label}];"
        )
        current_label = next_label

        if muted.get("kind") == "room-tone" and segment_duration > 0:
            noise_label = f"a{index}n{step}"
            mixed_label = f"a{index}r{step}"
            chain += (
                f"anoisesrc=color=pink:duration={segment_duration:.3f}:amplitude=0.006,"
                f"volume='if(between(t,{local_start:.3f},{local_end:.3f}),1,0)':eval=frame"
                f"[{noise_label}];"
                f"[{current_label}][{noise_label}]amix=inputs=2:duration=first:normalize=0"
                f"[{mixed_label}];"
            )
            current_label = mixed_label

        step += 1

    if current_label != f"a{index}":
        chain += f"[{current_label}]anull[a{index}];"
    return chain


def _build_video_filter(resolution: str, aspect_ratio: str, reframe: dict | None = None) -> str:
    source_height = {
        "720p": 720,
        "1080p": 1080,
        "4k": 2160,
    }.get(resolution)

    if not source_height:
        return ""

    x = _clamp_percent((reframe or {}).get("x", 50)) / 100
    y = _clamp_percent((reframe or {}).get("y", 50)) / 100
    crop_x = f"(iw-ow)*{x:.4f}"
    crop_y = f"(ih-oh)*{y:.4f}"

    if aspect_ratio == "vertical":
        width = source_height
        height = int(source_height * 16 / 9)
        return (
            f"scale={width}:{height}:force_original_aspect_ratio=increase,"
            f"crop={width}:{height}:{crop_x}:{crop_y}"
        )

    if aspect_ratio == "square":
        return (
            f"scale={source_height}:{source_height}:force_original_aspect_ratio=increase,"
            f"crop={source_height}:{source_height}:{crop_x}:{crop_y}"
        )

    return f"scale=-2:{source_height}"


def _clamp_percent(value: object) -> float:
    try:
        percent = float(value)
    except (TypeError, ValueError):
        return 50.0
    return max(0.0, min(100.0, percent))


def _check_canceled(progress_callback=None) -> None:
    check = getattr(progress_callback, "check_canceled", None)
    if callable(check):
        check()


def _run_ffmpeg(cmd: list[str], progress_callback=None) -> subprocess.CompletedProcess[str]:
    # FFmpeg can fill a pipe with progress diagnostics during long renders.
    # Drain both streams while polling, including when cancellation races exit.
    quiet_cmd = [cmd[0], "-nostdin", "-hide_banner", "-loglevel", "error", "-nostats", *cmd[1:]]
    with subprocess.Popen(quiet_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          text=True, errors="replace") as process:
        try:
            while True:
                _check_canceled(progress_callback)
                try:
                    stdout, stderr = process.communicate(timeout=0.25)
                    break
                except subprocess.TimeoutExpired:
                    continue
        except BaseException:
            if process.poll() is None:
                process.terminate()
            try:
                process.communicate(timeout=3)
            except subprocess.TimeoutExpired:
                process.kill()
                process.communicate()
            raise
        return subprocess.CompletedProcess(cmd, process.returncode, stdout, stderr)


def get_video_info(input_path: str) -> dict:
    """Get basic video metadata using ffprobe."""
    ffprobe = _find_ffprobe()

    cmd = [
        ffprobe, "-v", "quiet",
        "-print_format", "json",
        "-show_format", "-show_streams",
        str(input_path),
    ]

    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        data = json.loads(result.stdout)
        fmt = data.get("format", {})
        video_stream = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), {})

        return {
            "duration": float(fmt.get("duration", 0)),
            "size": int(fmt.get("size", 0)),
            "format": fmt.get("format_name", ""),
            "width": int(video_stream.get("width", 0)),
            "height": int(video_stream.get("height", 0)),
            "codec": video_stream.get("codec_name", ""),
            "fps": float(Fraction(rate)) if (rate := video_stream.get("r_frame_rate")) and not rate.endswith("/0") else 0,
        }
    except Exception as e:
        logger.error(f"Failed to get video info: {e}")
        return {}
