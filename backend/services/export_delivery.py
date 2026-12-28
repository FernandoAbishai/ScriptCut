"""Finish an export beside its destination without overwriting existing work."""

import errno
import hashlib
import os
import unicodedata
from contextlib import suppress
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


# A player may pick up subtitles for *any* same-stem media. This namespace
# also protects imported tracks and manually supplied captions.
_MEDIA_AND_TEXT = {".mp4", ".m4v", ".mov", ".webm", ".avi", ".mkv", ".wav", ".m4a",
                   ".mp3", ".flac", ".srt", ".vtt", ".ass"}


def _stem_key(file: Path) -> str:
    return unicodedata.normalize("NFC", file.stem).casefold()


def _recovery_folder(output: Path) -> Path:
    key = _stem_key(output)
    if len(os.fsencode(key)) > 220:
        key = hashlib.sha256(os.fsencode(key)).hexdigest()[:24]
    return output.parent / f"ScriptCut Recovery - {key}"


def _owns(target: Path, identity: os.stat_result) -> bool:
    try:
        return os.path.samestat(identity, target.lstat())
    except FileNotFoundError:
        return False


def _publish_file(source: Path, target: Path) -> None:
    """Expose a complete file, including on removable volumes without links."""
    try:
        os.link(source, target)
        return
    except OSError as error:
        if error.errno not in (errno.EPERM, errno.EOPNOTSUPP, errno.ENOSYS, errno.EXDEV):
            raise
    # The staged copy remains in the recovery folder until the rename.
    fd = os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    try:
        reservation = os.fstat(fd)
    finally:
        os.close(fd)
    if not _owns(target, reservation):
        raise FileExistsError(str(target))
    try:
        os.replace(source, target)
    except BaseException:
        if _owns(target, reservation):
            target.unlink()
        raise


def _publish_pair(media: Path, output: Path, text: Path | None) -> None:
    identity = media.stat()
    _publish_file(media, output)
    if text is None:
        return
    try:
        _publish_file(text, output.with_suffix(".srt"))
    except BaseException:
        # Keep an unrelated replacement intact, even when caption delivery failed.
        if _owns(output, identity):
            if media.exists():
                output.unlink()
            else:
                os.replace(output, media)
        raise


def deliver_render(render: Path, sidecar: Path | None, destination: Path) -> tuple[Path, Path | None]:
    """Claim a common stem across formats and expose media before captions.

    The claim also serves as a recovery folder. A worker killed between links
    leaves the complete pair together. New jobs never reuse that folder.
    """
    for staged in (render, sidecar):
        if staged is not None and (not staged.is_file() or not staged.stat().st_size):
            raise RuntimeError("The export engine did not produce a complete file.")

    parent = destination.parent
    occupied = {_stem_key(entry) for entry in parent.iterdir() if entry.suffix.lower() in _MEDIA_AND_TEXT}
    for number in range(1, 10001):
        output = destination if number == 1 else destination.with_stem(f"{destination.stem} ({number})")
        key = _stem_key(output)
        if key in occupied:
            continue
        recovery = _recovery_folder(output)
        try:
            recovery.mkdir(mode=0o700)
        except FileExistsError:
            continue
        media = recovery / output.name
        text = media.with_suffix(".srt") if sidecar else None
        complete = False
        try:
            # The previous claimant may have finished since the first scan.
            if any(entry.suffix.lower() in _MEDIA_AND_TEXT and _stem_key(entry) == key
                   for entry in parent.iterdir()):
                continue
            os.replace(render, media)
            if sidecar and text:
                os.replace(sidecar, text)
            try:
                _publish_pair(media, output, text)
            except FileExistsError:
                # An external writer won a race. Retry only with both originals.
                if media.exists() and (text is None or text.exists()):
                    continue
                raise
            complete = True
            return output, output.with_suffix(".srt") if sidecar else None
        finally:
            for staged, original in ((media, render), (text, sidecar)):
                if staged and original and staged.exists():
                    if complete:
                        with suppress(OSError):
                            staged.unlink()
                    else:
                        os.replace(staged, original)
            with suppress(OSError):
                recovery.rmdir()
    raise FileExistsError("Too many exports with this name. Choose another filename.")
