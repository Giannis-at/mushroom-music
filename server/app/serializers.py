"""统一把数据库行转换为客户端使用的 JSON 结构。"""
from . import config

SECTION_MAP = {item["key"]: item for item in config.SECTIONS}


def song_payload(row) -> dict:
    section = row["section"]
    meta = SECTION_MAP.get(section, {})
    return {
        "id": row["id"],
        "title": row["title"],
        "artist": row["artist"],
        "album": row["album"] or "",
        "cover": row["cover"] or "",
        "section": section,
        "section_name": meta.get("name", section),
        "cover_url": f"/media/covers/{row['cover']}.jpg" if row["cover"] else "",
        "audio_url": f"/api/stream/{row['id']}",
        "lyrics_url": f"/api/songs/{row['id']}/lyrics",
    }


def song_list(rows) -> list[dict]:
    return [song_payload(row) for row in rows]
