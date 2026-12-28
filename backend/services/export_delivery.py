"""Finish an export beside its destination without overwriting existing work."""

import os
from pathlib import Path

from services.video_editor import _container_args, _run_ffmpeg
from utils.ffmpeg import find_ffmpeg


def chapter_metadata(chapters: list[tuple[int, str]], duration_ms: int) -> str:
    """Build an FFmetadata document from ordered markers on the edited timeline."""
    lines = [";FFMETADATA1"]
    if chapters and chapters[0][0] > 0:
        chapters = [(0, "Intro"), *chapters]
    for index, (start, title) in enumerate(chapters):
        end = chapters[index + 1][0] if index + 1 < len(chapters) else duration_ms
        title = " ".join(title.replace("\0", "").split())
        if not title or not 0 <= start < end <= duration_ms:
            raise ValueError("Check chapter titles and timing in the edited video.")
        escaped = "".join("\\" + char if char in "\\=;#" else char for char in title)
        lines.extend(("[CHAPTER]", "TIMEBASE=1/1000", f"START={start}", f"END={end}", f"title={escaped}"))
    return "\n".join(lines) + "\n"


def embed_chapters(render: Path, metadata: str, progress_callback=None) -> Path:
    """Add chapters to the final render, after optional audio/background passes."""
    chapter_file = render.with_name("chapters.ffmetadata")
    chapter_file.write_text(metadata, encoding="utf-8")
    tagged = render.with_name("chaptered" + render.suffix)
    cmd = [
        find_ffmpeg(), "-y", "-i", str(render), "-f", "ffmetadata", "-i", str(chapter_file),
        "-map", "0:v:0", "-map", "0:a?", "-map_metadata", "0", "-map_chapters", "1",
        "-c", "copy", *_container_args(render.suffix.lower().lstrip(".")), str(tagged),
    ]
    result = _run_ffmpeg(cmd, progress_callback)
    if result.returncode:
        raise RuntimeError(f"Could not embed chapters. Try exporting without chapters. {result.stderr[-300:]}")
    return tagged


def deliver_render(render: Path, sidecar: Path | None, destination: Path) -> tuple[Path, Path | None]:
    """Reserve a common stem for the pair, even across concurrent export jobs.

    Staging is on the destination volume. Replace each reservation only once the
    files are complete. Move the video last, and roll back our new files on error.
    """
    for staged in (render, sidecar):
        if staged is not None and (not staged.is_file() or not staged.stat().st_size):
            raise RuntimeError("The export engine did not produce a complete file.")

    for number in range(1, 10001):
        output = destination if number == 1 else destination.with_stem(f"{destination.stem} ({number})")
        captions = output.with_suffix(".srt")
        # An orphaned SRT would be picked up automatically by some players.
        if os.path.lexists(captions):
            continue
        reserved: list[Path] = []
        try:
            for target in ([output, captions] if sidecar else [output]):
                fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
                reserved.append(target)
                os.close(fd)
            if sidecar:
                os.replace(sidecar, captions)
            os.replace(render, output)
            reserved.clear()
            return output, captions if sidecar else None
        except FileExistsError:
            continue
        finally:
            for target in reserved:
                target.unlink(missing_ok=True)
    raise FileExistsError("Too many exports with this name. Choose another filename.")
