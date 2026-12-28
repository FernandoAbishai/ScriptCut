"""Audio processing endpoint (noise reduction / Studio Sound)."""

import asyncio
import logging
from typing import Optional

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel

from services.audio_cleaner import clean_audio, is_deepfilter_available
from services.waveform import extract_peaks
from file_access import authorize_file_capability

logger = logging.getLogger(__name__)
router = APIRouter()
_waveform_slots = asyncio.Semaphore(2)


@router.get("/audio/waveform")
async def audio_waveform(request: Request, path: str, cap: str, duration: float = Query(gt=0, le=86400)):
    try:
        source = authorize_file_capability(path, cap)
    except PermissionError:
        raise HTTPException(status_code=403, detail="Invalid local file capability") from None
    except ValueError:
        raise HTTPException(status_code=404, detail="File not available") from None
    if source.suffix.lower() in {".srt", ".ass", ".vtt"}:
        raise HTTPException(status_code=422, detail="Waveforms require audio or video")
    try:
        async with _waveform_slots:
            peaks = await asyncio.wait_for(extract_peaks(source, duration, request.is_disconnected), 180)
        return {"peaks": peaks}
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Waveform timed out") from None
    except (ValueError, RuntimeError, OSError):
        raise HTTPException(status_code=422, detail="Waveform unavailable") from None


class AudioCleanRequest(BaseModel):
    input_path: str
    output_path: Optional[str] = None


@router.post("/audio/clean")
async def clean_audio_endpoint(req: AudioCleanRequest):
    try:
        output = clean_audio(req.input_path, req.output_path or "")
        return {
            "status": "ok",
            "output_path": output,
            "engine": "deepfilternet" if is_deepfilter_available() else "ffmpeg_anlmdn",
        }
    except Exception as e:
        logger.error(f"Audio cleaning failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/audio/capabilities")
async def audio_capabilities():
    return {
        "deepfilternet_available": is_deepfilter_available(),
    }
