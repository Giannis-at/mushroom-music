"""/api/stream/{song_id}：支持 HTTP Range 的音频流，三端共用。"""
import re
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, StreamingResponse

from .. import config
from ..db import get_db

router = APIRouter(prefix="/api", tags=["媒体"])

RANGE_RE = re.compile(r"bytes=(\d*)-(\d*)")
CHUNK = 256 * 1024
MEDIA_TYPES = {
    ".mp3": "audio/mpeg",
    ".flac": "audio/flac",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".ogg": "audio/ogg",
    ".opus": "audio/ogg",
}


@router.get("/stream/{song_id}")
def stream_audio(song_id: int, request: Request, conn=Depends(get_db)):
    row = conn.execute("SELECT audio_file FROM songs WHERE id = ?", (song_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌曲不存在")
    path = Path(config.AUDIO_DIR) / row["audio_file"]
    if not path.is_file():
        raise HTTPException(status_code=404, detail="音频文件缺失")

    size = path.stat().st_size
    media_type = MEDIA_TYPES.get(path.suffix.lower(), "application/octet-stream")
    range_header = request.headers.get("range")
    if not range_header:
        return FileResponse(
            path, media_type=media_type, headers={"Accept-Ranges": "bytes", "Cache-Control": "public, max-age=3600"}
        )

    match = RANGE_RE.fullmatch(range_header.strip())
    if not match:
        raise HTTPException(status_code=416, detail="Range 不合法")

    start_text, end_text = match.groups()
    if start_text == "":
        length = int(end_text or 0)
        start = max(size - length, 0)
        end = size - 1
    else:
        start = int(start_text)
        end = int(end_text) if end_text else size - 1
        end = min(end, size - 1)

    if start >= size or start > end:
        raise HTTPException(
            status_code=416, detail="Range 超出范围", headers={"Content-Range": f"bytes */{size}"}
        )

    length = end - start + 1

    def iterator():
        with open(path, "rb") as fh:
            fh.seek(start)
            remaining = length
            while remaining > 0:
                chunk = fh.read(min(CHUNK, remaining))
                if not chunk:
                    break
                remaining -= len(chunk)
                yield chunk

    headers = {
        "Content-Range": f"bytes {start}-{end}/{size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(length),
        "Cache-Control": "public, max-age=3600",
    }
    return StreamingResponse(iterator(), status_code=206, media_type=media_type, headers=headers)
