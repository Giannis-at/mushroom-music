"""/api/import：本地音乐导入，用户上传自己拥有的音频文件后并入曲库。"""
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from mutagen import File as MutagenFile

from .. import config
from ..db import get_db
from ..deps import require_user
from ..serializers import song_list

router = APIRouter(prefix="/api/import", tags=["本地导入"])

ALLOWED_EXT = {".mp3", ".flac", ".wav", ".m4a", ".aac", ".ogg", ".opus"}
MAX_BYTES = 120 * 1024 * 1024
IMPORT_SUBDIR = "imported"


def _tag_text(tags, *keys) -> str:
    for key in keys:
        value = tags.get(key) if tags else None
        if value:
            return str(value[0]) if isinstance(value, list) else str(value)
    return ""


def _extract_cover(audio, tags) -> bytes | None:
    pictures = getattr(audio, "pictures", None) if audio is not None else None
    if pictures:
        return bytes(pictures[0].data)
    for key, value in (tags or {}).items():
        if str(key).startswith("APIC") and getattr(value, "data", None):
            return bytes(value.data)
    covers = (tags or {}).get("covr")
    if covers:
        return bytes(covers[0])
    return None


def _read_meta(path: Path, original_name: str) -> tuple[str, str, str, str]:
    """返回 (title, artist, album, cover_stem)。优先读取音频标签，失败时用文件名。"""
    title = artist = album = ""
    cover_stem = ""
    try:
        audio = MutagenFile(path)
    except Exception:
        audio = None
    tags = getattr(audio, "tags", None)
    if tags:
        title = _tag_text(tags, "TIT2", "title", "\xa9nam")
        artist = _tag_text(tags, "TPE1", "artist", "\xa9ART")
        album = _tag_text(tags, "TALB", "album", "\xa9alb")
        try:
            data = _extract_cover(audio, tags)
        except Exception:
            data = None
        if data:
            stem = f"import_{uuid.uuid4().hex[:12]}"
            (Path(config.COVERS_DIR) / f"{stem}.jpg").write_bytes(data)
            cover_stem = stem

    stem_name = Path(original_name).stem.strip()
    if not title:
        if " - " in stem_name:
            left, right = stem_name.split(" - ", 1)
            artist = artist or left.strip()
            title = right.strip()
        else:
            title = stem_name or "未命名歌曲"
    artist = artist or "本地导入"
    return title.strip(), artist.strip(), album.strip(), cover_stem


@router.get("/songs")
def imported_songs(conn=Depends(get_db)):
    rows = conn.execute(
        "SELECT * FROM songs WHERE section = 'imported' ORDER BY id DESC"
    ).fetchall()
    return {"items": song_list(rows)}


@router.post("/songs")
async def upload_songs(
    files: list[UploadFile] = File(...),
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    target_dir = Path(config.AUDIO_DIR) / IMPORT_SUBDIR
    target_dir.mkdir(parents=True, exist_ok=True)

    added, skipped = [], []
    for upload in files:
        name = Path(upload.filename or "").name
        ext = Path(name).suffix.lower()
        if ext not in ALLOWED_EXT:
            skipped.append({"name": name, "reason": "不支持的格式"})
            continue

        file_id = uuid.uuid4().hex
        relative = f"{IMPORT_SUBDIR}/{file_id}{ext}"
        dest = Path(config.AUDIO_DIR) / relative

        size = 0
        try:
            with dest.open("wb") as out:
                while True:
                    chunk = await upload.read(1024 * 1024)
                    if not chunk:
                        break
                    size += len(chunk)
                    if size > MAX_BYTES:
                        raise ValueError("文件超过 120MB")
                    out.write(chunk)
        except Exception as exc:
            dest.unlink(missing_ok=True)
            skipped.append({"name": name, "reason": str(exc)})
            continue
        finally:
            await upload.close()

        if size == 0:
            dest.unlink(missing_ok=True)
            skipped.append({"name": name, "reason": "空文件"})
            continue

        title, artist, album, cover_stem = _read_meta(dest, name)
        exists = conn.execute(
            "SELECT id FROM songs WHERE title = ? AND artist = ?", (title, artist)
        ).fetchone()
        if exists:
            dest.unlink(missing_ok=True)
            if cover_stem:
                (Path(config.COVERS_DIR) / f"{cover_stem}.jpg").unlink(missing_ok=True)
            skipped.append({"name": name, "reason": "曲库中已存在"})
            continue

        cursor = conn.execute(
            "INSERT INTO songs(title, artist, album, cover, section, audio_file, lyrics_file) "
            "VALUES(?, ?, ?, ?, 'imported', ?, '')",
            (title, artist, album, cover_stem or None, relative),
        )
        added.append(
            {
                "id": cursor.lastrowid,
                "title": title,
                "artist": artist,
                "album": album,
            }
        )

    conn.commit()
    return {"added": added, "skipped": skipped}


@router.delete("/songs/{song_id}")
def delete_imported_song(
    song_id: int,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute(
        "SELECT * FROM songs WHERE id = ? AND section = 'imported'", (song_id,)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="导入歌曲不存在")

    for table in ("favorites", "recents", "playlist_songs"):
        conn.execute(f"DELETE FROM {table} WHERE song_id = ?", (song_id,))
    conn.execute("DELETE FROM songs WHERE id = ?", (song_id,))
    conn.commit()

    (Path(config.AUDIO_DIR) / row["audio_file"]).unlink(missing_ok=True)
    if row["cover"]:
        (Path(config.COVERS_DIR) / f"{row['cover']}.jpg").unlink(missing_ok=True)
    return {"ok": True}
