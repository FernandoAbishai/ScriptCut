"""
Generate caption files (SRT, VTT, ASS) from word-level timestamps.
"""

import logging
import math
import re
from bisect import bisect_left, bisect_right
from html import escape
from itertools import accumulate
from pathlib import Path
from typing import List, Optional, Sequence

logger = logging.getLogger(__name__)


def project_words_to_export_timeline(
    words: Sequence[dict],
    keep_segments: Sequence[dict],
    deleted_indices: Optional[set[int]] = None,
) -> List[dict]:
    """Project source-media word timestamps onto the concatenated export timeline."""
    deleted_indices = deleted_indices or set()
    projected: List[dict] = []
    output_offset = 0.0

    # Find just the overlapping words even when the requested spans are in
    # another order. Cumulative end times also handle overlapping speakers.
    starts = [float(word["start"]) for word in words]
    ordered = all(a <= b for a, b in zip(starts, starts[1:]))
    ends = list(accumulate((float(word["end"]) for word in words), max))
    # A word can straddle a cut in an overlapping speaker's turn. Preserve
    # that word once, extending the newly projected copy across the join.
    continuing: dict[int, dict] = {}
    previous_end = 0.0
    for segment in keep_segments:
        segment_start = float(segment["start"])
        segment_end = float(segment["end"])

        if segment_start < previous_end:
            continuing.clear()  # A reordered or repeated passage is a separate occurrence.
        next_continuing: dict[int, dict] = {}
        first = bisect_right(ends, segment_start) if ordered else 0
        stop = bisect_left(starts, segment_end) if ordered else len(words)
        for index in range(first, stop):
            if index in deleted_indices:
                continue
            word = words[index]

            overlap_start = max(float(word["start"]), segment_start)
            overlap_end = min(float(word["end"]), segment_end)
            if overlap_end <= overlap_start:
                continue

            projected_word = continuing.get(index)
            if projected_word is None:
                projected_word = {**word, "start": round(output_offset + overlap_start - segment_start, 6)}
                projected.append(projected_word)
            projected_word["end"] = round(output_offset + overlap_end - segment_start, 6)
            if float(word["end"]) > segment_end:
                next_continuing[index] = projected_word

        continuing = next_continuing
        previous_end = segment_end
        output_offset += segment_end - segment_start

    return projected


def _time_parts(seconds: float, scale: int) -> tuple[int, int, int, int]:
    whole, fraction = divmod(math.floor(max(0, seconds) * scale + 0.5), scale)
    hours, remainder = divmod(whole, 3600)
    minutes, seconds = divmod(remainder, 60)
    return hours, minutes, seconds, fraction


def _format_srt_time(seconds: float) -> str:
    h, m, s, ms = _time_parts(seconds, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _format_vtt_time(seconds: float) -> str:
    return _format_srt_time(seconds).replace(",", ".")


def _format_ass_time(seconds: float) -> str:
    h, m, s, cs = _time_parts(seconds, 100)
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def _caption_chunks(words: List[dict], deleted: Optional[set], limit: int):
    """Break at sentences, pauses and speaker changes before the hard cap."""
    chunk = []
    length = 0
    for index, word in enumerate(words):
        if deleted and index in deleted:
            continue
        text = " ".join(word["word"].split())
        if not text or word["end"] <= word["start"]:
            continue
        if chunk:
            previous = chunk[-1][1]
            if (len(chunk) >= max(1, limit) or length + len(text) >= 44
                    or word["start"] - previous["end"] > 0.65
                    or word["end"] - chunk[0][1]["start"] > 4.5
                    or word.get("speaker") != previous.get("speaker")
                    or re.search(r'''[.!?…。！？]["')”’»]*$''', previous["word"])):
                yield chunk
                chunk = []
                length = 0
        length += len(text) + int(bool(chunk))
        chunk.append((index, {**word, "word": text}))
    if chunk:
        yield chunk


def _hex_to_ass_color(value: str, alpha: str = "00") -> str:
    """Convert #RRGGBB into ASS &HAABBGGRR format."""
    if not value:
        return "&H00FFFFFF"

    if value.startswith("&H"):
        return value

    hex_value = value.strip().lstrip("#")
    if len(hex_value) != 6:
        return "&H00FFFFFF"

    rr = hex_value[0:2]
    gg = hex_value[2:4]
    bb = hex_value[4:6]
    return f"&H{alpha}{bb}{gg}{rr}"


def _caption_alignment(position: str) -> int:
    if position == "top":
        return 8
    if position == "center":
        return 5
    return 2


def _escape_ass_text(text: str) -> str:
    return text.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")


def generate_srt(
    words: List[dict],
    deleted_indices: Optional[set] = None,
    words_per_line: int = 8,
) -> str:
    """Generate SRT caption content from word-level timestamps."""

    lines = []
    counter = 1
    for chunk in _caption_chunks(words, deleted_indices, words_per_line):
        start_time = chunk[0][1]["start"]
        end_time = max(word["end"] for _, word in chunk)
        text = escape(" ".join(w["word"] for _, w in chunk), quote=False)

        lines.append(str(counter))
        lines.append(f"{_format_srt_time(start_time)} --> {_format_srt_time(end_time)}")
        lines.append(text)
        lines.append("")
        counter += 1

    return "\n".join(lines)


def generate_vtt(
    words: List[dict],
    deleted_indices: Optional[set] = None,
    words_per_line: int = 8,
) -> str:
    """Generate WebVTT caption content."""

    lines = ["WEBVTT", ""]
    for chunk in _caption_chunks(words, deleted_indices, words_per_line):
        start_time = chunk[0][1]["start"]
        end_time = max(word["end"] for _, word in chunk)
        text = escape(" ".join(w["word"] for _, w in chunk), quote=False)

        lines.append(f"{_format_vtt_time(start_time)} --> {_format_vtt_time(end_time)}")
        lines.append(text)
        lines.append("")

    return "\n".join(lines)


def generate_ass(
    words: List[dict],
    deleted_indices: Optional[set] = None,
    words_per_line: int = 8,
    style: Optional[dict] = None,
) -> str:
    """Generate ASS subtitle content with styling."""

    s = style or {}
    font = s.get("fontName", "Arial")
    size = s.get("fontSize", 48)
    color = _hex_to_ass_color(s.get("fontColor", "#ffffff"))
    highlight = _hex_to_ass_color(s.get("highlightColor", s.get("fontColor", "#ffffff")))
    background = _hex_to_ass_color(s.get("backgroundColor", "#000000"), "80")
    bold = "-1" if s.get("bold", True) else "0"
    alignment = _caption_alignment(s.get("position", "bottom"))
    margin_v = 80 if alignment in {2, 5} else 60
    animation = s.get("animation", "karaoke" if s.get("preset") == "karaoke" else "none")
    use_word_highlight = animation == "karaoke"

    header = f"""[Script Info]
Title: ScriptCut Captions
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font},{size},{color},{highlight},&H00000000,{background},{bold},0,0,0,100,100,0,0,3,2,0,{alignment},40,40,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    events = []
    for chunk in _caption_chunks(words, deleted_indices, words_per_line):
        start_time = chunk[0][1]["start"]
        end_time = max(word["end"] for _, word in chunk)
        if use_word_highlight:
            text = " ".join(
                f"{{\\k{max(1, int((w['end'] - w['start']) * 100))}}}{_escape_ass_text(w['word'])}"
                for _, w in chunk
            )
        else:
            text = " ".join(_escape_ass_text(w["word"]) for _, w in chunk)

        if animation == "pop":
            text = "{\\fad(70,70)\\fscx112\\fscy112\\t(0,120,\\fscx100\\fscy100)}" + text

        events.append(
            f"Dialogue: 0,{_format_ass_time(start_time)},{_format_ass_time(end_time)},Default,,0,0,0,,{text}"
        )

    return header + "\n".join(events) + "\n"


def save_captions(
    content: str,
    output_path: str,
) -> str:
    """Write caption content to a file."""
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(content, encoding="utf-8")
    logger.info(f"Saved captions to {output_path}")
    return str(output_path)
