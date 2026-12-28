"""Export endpoint for video cutting and rendering."""

import logging
import tempfile
import os
import math
from pathlib import Path
from uuid import uuid4
from typing import List, Literal, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from file_access import issue_file_capability
from services.video_editor import export_stream_copy, export_reencode, export_reencode_with_subs, export_wav, supports_ass_subtitles
from services.audio_cleaner import clean_audio
from services.export_delivery import chapter_metadata, deliver_render, embed_chapters
from services.caption_generator import (
    generate_ass,
    generate_srt,
    project_words_to_export_timeline,
    save_captions,
)
from services.background_removal import remove_background_on_export
from utils.ffmpeg import encoded_audio_args, find_ffmpeg

logger = logging.getLogger(__name__)
router = APIRouter()


def _remove_if_exists(path: Optional[str]) -> None:
    if not path or not os.path.exists(path):
        return
    try:
        os.remove(path)
    except OSError as e:
        logger.warning(f"Failed to remove temporary export file {path}: {e}")


class SegmentModel(BaseModel):
    start: float
    end: float


class AudioEditRangeModel(SegmentModel):
    kind: str = "mute"


class ExportWordModel(BaseModel):
    word: str
    speaker: str | None = None
    start: float
    end: float
    confidence: float = 0.0


class CaptionStyleModel(BaseModel):
    fontName: str = "Arial"
    fontSize: int = 48
    fontColor: str = "#ffffff"
    backgroundColor: str = "#000000"
    position: str = "bottom"
    bold: bool = True
    preset: Optional[str] = None
    highlightColor: Optional[str] = None
    wordsPerLine: int = 8
    animation: str = "none"


class BackgroundRemovalModel(BaseModel):
    enabled: bool = False
    replacement: str = "blur"
    color: str = "#111827"
    imagePath: Optional[str] = None


class ReframeModel(BaseModel):
    x: float = Field(default=50, ge=0, le=100)
    y: float = Field(default=50, ge=0, le=100)


class ChapterMarker(BaseModel):
    start_ms: int = Field(ge=0)
    title: str = Field(min_length=1, max_length=100)


class ExportRequest(BaseModel):
    input_path: str
    output_path: Optional[str] = None
    keep_segments: List[SegmentModel]
    muted_ranges: List[AudioEditRangeModel] = Field(default_factory=list)
    mode: str = "fast"
    resolution: str = "1080p"
    aspectRatio: str = "source"
    reframe: Optional[ReframeModel] = None
    format: str = "mp4"
    enhanceAudio: bool = False
    captions: str = "none"
    captionStyle: Optional[CaptionStyleModel] = None
    backgroundRemoval: Optional[BackgroundRemovalModel] = None
    words: Optional[List[ExportWordModel]] = None
    word_timeline: Literal["source", "export"] = "source"
    deleted_indices: Optional[List[int]] = None
    chapters: List[ChapterMarker] = Field(default_factory=list)


def _preflight_export(req: ExportRequest) -> None:
    input_path = os.path.abspath(req.input_path)
    if not os.path.isfile(input_path):
        raise ValueError(f"Input media file was not found: {req.input_path}")
    if not os.access(input_path, os.R_OK):
        raise ValueError(f"Input media file is not readable: {req.input_path}")

    if not req.keep_segments:
        raise ValueError("No segments to export")

    for index, segment in enumerate(req.keep_segments, start=1):
        if not math.isfinite(segment.start) or not math.isfinite(segment.end):
            raise ValueError(f"Export segment {index} has invalid timestamps")
        if segment.start < 0:
            raise ValueError(f"Export segment {index} starts before 0 seconds")
        if segment.end <= segment.start:
            raise ValueError(f"Export segment {index} must end after it starts")

    if req.format == "wav" and (req.chapters or req.captions != "none" or req.enhanceAudio
                                 or (req.backgroundRemoval and req.backgroundRemoval.enabled)):
        raise ValueError("WAV exports support transcript cuts and audio edits only.")
    if req.output_path:
        output_path = os.path.abspath(req.output_path)
        if output_path == input_path or (os.path.exists(output_path) and os.path.samefile(input_path, output_path)):
            raise ValueError("Output path cannot overwrite the source media file")

        if os.path.islink(output_path) or (os.path.exists(output_path) and not os.path.isfile(output_path)):
            raise ValueError("Choose a regular file for the export destination.")
        output_dir = os.path.dirname(output_path) or os.getcwd()
        if not os.path.isdir(output_dir):
            raise ValueError(f"Export destination folder does not exist: {output_dir}")
        if not os.access(output_dir, os.W_OK):
            raise ValueError(f"Export destination folder is not writable: {output_dir}")

        suffix = os.path.splitext(output_path)[1].lower().lstrip(".")
        if suffix not in {"mp4", "mov", "webm", "wav"}:
            raise ValueError("Export output must use .mp4, .mov, .webm or .wav")
        if (suffix == "wav") != (req.format == "wav"):
            raise ValueError("Choose the WAV format and a .wav filename together.")


def _default_export_path(input_path: str, format_hint: str) -> str:
    suffix = f".{format_hint if format_hint in {'mp4', 'mov', 'webm', 'wav'} else 'mp4'}"
    temp_dir = os.path.join(tempfile.gettempdir(), "scriptcut_exports")
    os.makedirs(temp_dir, exist_ok=True)
    stem = os.path.splitext(os.path.basename(input_path))[0] or "scriptcut_export"
    safe_stem = "".join(ch if ch.isalnum() or ch in {"-", "_"} else "_" for ch in stem).strip("_")
    return os.path.join(temp_dir, f"{safe_stem or 'scriptcut_export'}_{uuid4().hex}{suffix}")


def _mux_audio(video_path: str, audio_path: str, output_path: str) -> str:
    """Replace video's audio track with cleaned audio using FFmpeg."""
    import subprocess
    cmd = [
        find_ffmpeg(), "-y",
        "-i", video_path,
        "-i", audio_path,
        "-c:v", "copy",
        *encoded_audio_args(Path(output_path).suffix.lower().lstrip(".")),
        "-map", "0:v:0",
        "-map", "1:a:0",
        "-shortest",
        output_path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"Audio mux failed: {result.stderr[-300:]}")
    return output_path


def run_export(req: ExportRequest, progress_callback=None):
    def progress(percent: int, message: str):
        if progress_callback:
            progress_callback(percent, message)

    progress(5, "Preparing export")
    _preflight_export(req)
    destination = Path(req.output_path or _default_export_path(req.input_path, req.format)).absolute()
    segments = [{"start": s.start, "end": s.end} for s in req.keep_segments]
    metadata = chapter_metadata(
        [(item.start_ms, item.title) for item in req.chapters],
        round(sum(item.end - item.start for item in req.keep_segments) * 1000),
    ) if req.chapters else None

    with tempfile.TemporaryDirectory(prefix=".scriptcut-render-", dir=destination.parent) as staging:
        render_path = str(Path(staging) / ("render" + destination.suffix))
        warnings = []

        container = destination.suffix.lower().lstrip(".")
        use_stream_copy = req.mode == "fast" and len(segments) == 1 and container != "webm"
        words_dicts = [w.model_dump() for w in req.words] if req.words else []
        deleted_set = set(req.deleted_indices or [])
        muted_ranges = [{"start": r.start, "end": r.end, "kind": r.kind} for r in req.muted_ranges]
        effective_captions = req.captions
        caption_words = []
        if req.captions != "none" and words_dicts:
            if req.word_timeline == "source":
                caption_words = project_words_to_export_timeline(words_dicts, segments, deleted_set)
            else:
                caption_words = [
                    word for index, word in enumerate(words_dicts)
                    if index not in deleted_set
                ]
        if req.captions == "burn-in" and words_dicts and not supports_ass_subtitles():
            effective_captions = "sidecar"
            warnings.append(
                "Burn-in captions are unavailable because this FFmpeg build does not include the ASS subtitle filter. "
                "The clip was exported with a sidecar .srt caption file instead."
            )

        needs_reencode_for_subs = effective_captions == "burn-in"
        needs_reencode_for_aspect = req.aspectRatio != "source"
        needs_reencode_for_mutes = bool(req.muted_ranges)

        # Burn-in captions, social aspect transforms, and mute layers require re-encode
        if needs_reencode_for_subs or needs_reencode_for_aspect or needs_reencode_for_mutes:
            use_stream_copy = False

        # Generate ASS file for burn-in
        ass_path = None
        if effective_captions == "burn-in" and caption_words:
            progress(15, "Generating captions")
            caption_style = req.captionStyle.model_dump() if req.captionStyle else None
            words_per_line = req.captionStyle.wordsPerLine if req.captionStyle else 8
            ass_content = generate_ass(caption_words, words_per_line=words_per_line, style=caption_style)
            tmp = tempfile.NamedTemporaryFile(suffix=".ass", delete=False, mode="w", encoding="utf-8")
            tmp.write(ass_content)
            tmp.close()
            ass_path = tmp.name

        try:
            progress(25, "Rendering audio" if container == "wav" else "Rendering video")
            if container == "wav":
                output = export_wav(req.input_path, render_path, segments, muted_ranges, progress_callback)
            elif use_stream_copy:
                output = export_stream_copy(req.input_path, render_path, segments, progress_callback=progress_callback)
            elif ass_path:
                output = export_reencode_with_subs(
                    req.input_path,
                    render_path,
                    segments,
                    ass_path,
                    resolution=req.resolution,
                    format_hint=container,
                    aspect_ratio=req.aspectRatio,
                    reframe=req.reframe.model_dump() if req.reframe else None,
                    muted_ranges=muted_ranges,
                    progress_callback=progress_callback,
                )
            else:
                output = export_reencode(
                    req.input_path,
                    render_path,
                    segments,
                    resolution=req.resolution,
                    format_hint=container,
                    aspect_ratio=req.aspectRatio,
                    reframe=req.reframe.model_dump() if req.reframe else None,
                    muted_ranges=muted_ranges,
                    progress_callback=progress_callback,
                )
        finally:
            if ass_path and os.path.exists(ass_path):
                os.unlink(ass_path)

        # Background removal runs after the edited render so cuts, crops, captions, and mutes are preserved.
        if req.backgroundRemoval and req.backgroundRemoval.enabled:
            progress(72, "Removing background")
            background_output = str(Path(staging) / ("background" + destination.suffix))
            replacement_value = req.backgroundRemoval.imagePath or req.backgroundRemoval.color

            def background_progress(percent: int):
                progress(72 + int(percent * 0.08), "Removing background")

            if progress_callback:
                background_progress.check_canceled = getattr(progress_callback, "check_canceled", None)  # type: ignore[attr-defined]
                background_progress.is_cancel_requested = getattr(progress_callback, "is_cancel_requested", None)  # type: ignore[attr-defined]

            try:
                remove_background_on_export(
                    output,
                    background_output,
                    replacement=req.backgroundRemoval.replacement,
                    replacement_value=replacement_value or "",
                    progress_callback=background_progress,
                )
                os.replace(background_output, output)
                background_output = None
            finally:
                _remove_if_exists(background_output)

        # Audio enhancement: clean, then mux back into the exported video
        if req.enhanceAudio:
            tmp_dir = None
            cleaned_audio = None
            muxed_path = None
            try:
                progress(80, "Enhancing audio")
                tmp_dir = tempfile.mkdtemp(prefix="scriptcut_audio_")
                cleaned_audio = os.path.join(tmp_dir, "cleaned.wav")
                clean_audio(output, cleaned_audio)

                muxed_path = str(Path(staging) / ("enhanced" + destination.suffix))
                _mux_audio(output, cleaned_audio, muxed_path)

                os.replace(muxed_path, output)
                muxed_path = None
                logger.info(f"Audio enhanced and muxed into {output}")
            except Exception as e:
                logger.warning(f"Audio enhancement failed (non-fatal): {e}")
                warnings.append(f"Audio enhancement failed: {e}")
            finally:
                _remove_if_exists(muxed_path)
                _remove_if_exists(cleaned_audio)
                if tmp_dir:
                    try:
                        os.rmdir(tmp_dir)
                    except OSError:
                        pass

        # Sidecar SRT: generate and save alongside video
        srt_path = None
        if effective_captions == "sidecar" and caption_words:
            progress(88, "Writing sidecar captions")
            words_per_line = req.captionStyle.wordsPerLine if req.captionStyle else 8
            srt_content = generate_srt(caption_words, words_per_line=words_per_line)
            srt_path = str(Path(staging) / "render.srt")
            save_captions(srt_content, srt_path)
            logger.info(f"Sidecar SRT saved to {srt_path}")

        final_render = Path(output)
        if metadata:
            progress(92, "Embedding chapters")
            final_render = embed_chapters(final_render, metadata, progress_callback)
        progress(97, "Finishing export")
        begin_commit = getattr(progress_callback, "begin_commit", None)
        if begin_commit:
            begin_commit()
        delivered, subtitle = deliver_render(final_render, Path(srt_path) if srt_path else None, destination)
        if delivered != destination:
            warnings.append(f"An earlier file uses that name. Saved this export as {delivered.name}.")
        output = str(delivered)
        srt_path = str(subtitle) if subtitle else None
        _output_canonical, output_capability = issue_file_capability(output)
        result = {
            "status": "ok",
            "output_path": output,
            "file_capability": output_capability,
        }
        if srt_path:
            result["srt_path"] = srt_path
            if os.path.isfile(srt_path):
                _srt_canonical, srt_capability = issue_file_capability(srt_path)
                result["srt_file_capability"] = srt_capability
        if warnings:
            result["warnings"] = warnings
        progress(100, "Export complete")
        return result


@router.post("/export")
async def export_video(req: ExportRequest):
    try:
        return run_export(req)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except RuntimeError as e:
        logger.error(f"Export failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        logger.error(f"Export error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))
