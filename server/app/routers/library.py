"""/api/favorites、/api/recents、/api/playlists、/api/me/stats：用户音乐库。"""
import json

from fastapi import APIRouter, Depends, HTTPException, Query

from ..db import get_db, now_text
from ..deps import require_user
from ..schemas import (
    PlaylistBatchIn,
    PlaylistIn,
    PlaylistRenameIn,
    PlaylistSongIn,
    SongIdIn,
)
from ..serializers import song_payload

router = APIRouter(prefix="/api", tags=["音乐库"])


def _require_song(conn, song_id: int):
    row = conn.execute("SELECT * FROM songs WHERE id = ?", (song_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌曲不存在")
    return row


def _online_key(song: dict) -> str:
    return f"{song.get('source') or 'online'}:{song.get('id')}"


def _clean_online_song(song) -> dict:
    if not isinstance(song, dict) or not song.get("id") or not song.get("title"):
        raise HTTPException(status_code=400, detail="在线歌曲信息不完整")
    keys = ("id", "title", "artist", "album", "cover_url", "duration", "source", "stream_url", "artist_id")
    payload = {key: song.get(key) for key in keys}
    payload["online"] = True
    payload["source"] = song.get("source") or "online"
    return payload


# ---------------- 收藏 ----------------
@router.get("/favorites")
def list_favorites(account: str = Depends(require_user), conn=Depends(get_db)):
    rows = conn.execute(
        "SELECT s.*, f.created_at AS favorite_at FROM favorites f "
        "JOIN songs s ON s.id = f.song_id WHERE f.user_account = ? "
        "ORDER BY f.created_at DESC",
        (account,),
    ).fetchall()
    items = [{**song_payload(row), "favorite_at": row["favorite_at"]} for row in rows]
    online = conn.execute(
        "SELECT payload, created_at FROM online_favorites WHERE user_account = ?",
        (account,),
    ).fetchall()
    for row in online:
        try:
            song = json.loads(row["payload"])
        except (TypeError, ValueError):
            continue
        items.append({**song, "favorite_at": row["created_at"]})
    items.sort(key=lambda item: item.get("favorite_at") or "", reverse=True)
    return {"items": items}


@router.post("/favorites/online")
def add_online_favorite(data: dict, account: str = Depends(require_user), conn=Depends(get_db)):
    song = _clean_online_song(data.get("song"))
    conn.execute(
        "INSERT OR REPLACE INTO online_favorites(user_account, song_key, payload, created_at) "
        "VALUES(?, ?, ?, ?)",
        (account, _online_key(song), json.dumps(song, ensure_ascii=False), now_text()),
    )
    conn.commit()
    return {"ok": True, "favorited": True}


@router.delete("/favorites/online")
def remove_online_favorite(
    song_key: str = Query(min_length=1),
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    conn.execute(
        "DELETE FROM online_favorites WHERE user_account = ? AND song_key = ?",
        (account, song_key),
    )
    conn.commit()
    return {"ok": True, "favorited": False}


@router.post("/favorites")
def add_favorite(data: SongIdIn, account: str = Depends(require_user), conn=Depends(get_db)):
    _require_song(conn, data.song_id)
    conn.execute(
        "INSERT OR IGNORE INTO favorites(user_account, song_id, created_at) VALUES(?, ?, ?)",
        (account, data.song_id, now_text()),
    )
    conn.commit()
    return {"ok": True, "favorited": True}


@router.delete("/favorites/{song_id}")
def remove_favorite(song_id: int, account: str = Depends(require_user), conn=Depends(get_db)):
    conn.execute(
        "DELETE FROM favorites WHERE user_account = ? AND song_id = ?", (account, song_id)
    )
    conn.commit()
    return {"ok": True, "favorited": False}


# ---------------- 最近播放 ----------------
@router.get("/recents")
def list_recents(
    limit: int = Query(default=30, ge=1, le=100),
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    rows = conn.execute(
        "SELECT s.*, r.played_at FROM recents r JOIN songs s ON s.id = r.song_id "
        "WHERE r.user_account = ? ORDER BY r.played_at DESC LIMIT ?",
        (account, limit),
    ).fetchall()
    return {"items": [{**song_payload(row), "played_at": row["played_at"]} for row in rows]}


@router.post("/recents")
def add_recent(data: SongIdIn, account: str = Depends(require_user), conn=Depends(get_db)):
    _require_song(conn, data.song_id)
    conn.execute(
        "INSERT INTO recents(user_account, song_id, played_at) VALUES(?, ?, ?) "
        "ON CONFLICT(user_account, song_id) DO UPDATE SET played_at = excluded.played_at",
        (account, data.song_id, now_text()),
    )
    conn.execute(
        "INSERT INTO play_log(user_account, song_id, played_at) VALUES(?, ?, ?)",
        (account, data.song_id, now_text()),
    )
    conn.execute(
        "DELETE FROM recents WHERE user_account = ? AND song_id NOT IN "
        "(SELECT song_id FROM recents WHERE user_account = ? ORDER BY played_at DESC LIMIT 100)",
        (account, account),
    )
    conn.commit()
    return {"ok": True}


# ---------------- 自建歌单 ----------------
@router.get("/playlists")
def list_playlists(account: str = Depends(require_user), conn=Depends(get_db)):
    rows = conn.execute(
        "SELECT p.id, p.name, p.created_at, "
        "(SELECT COUNT(*) FROM playlist_songs ps WHERE ps.playlist_id = p.id) + "
        "(SELECT COUNT(*) FROM online_playlist_songs ops WHERE ops.playlist_id = p.id) AS count "
        "FROM playlists p WHERE p.user_account = ? ORDER BY p.id DESC",
        (account,),
    ).fetchall()
    return {"items": [dict(row) for row in rows]}


@router.post("/playlists")
def create_playlist(data: PlaylistIn, account: str = Depends(require_user), conn=Depends(get_db)):
    cur = conn.execute(
        "INSERT INTO playlists(user_account, name, created_at) VALUES(?, ?, ?)",
        (account, data.name.strip(), now_text()),
    )
    conn.commit()
    return {"ok": True, "id": cur.lastrowid, "name": data.name.strip(), "count": 0}


@router.put("/playlists/{playlist_id}")
def rename_playlist(
    playlist_id: int,
    data: PlaylistRenameIn,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    name = data.name.strip()
    conn.execute("UPDATE playlists SET name = ? WHERE id = ?", (name, playlist_id))
    conn.commit()
    return {"ok": True, "id": playlist_id, "name": name}


@router.delete("/playlists/{playlist_id}")
def delete_playlist(playlist_id: int, account: str = Depends(require_user), conn=Depends(get_db)):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    conn.execute("DELETE FROM playlist_songs WHERE playlist_id = ?", (playlist_id,))
    conn.execute("DELETE FROM online_playlist_songs WHERE playlist_id = ?", (playlist_id,))
    conn.execute("DELETE FROM playlists WHERE id = ?", (playlist_id,))
    conn.commit()
    return {"ok": True}


@router.get("/playlists/{playlist_id}")
def playlist_detail(playlist_id: int, account: str = Depends(require_user), conn=Depends(get_db)):
    row = conn.execute(
        "SELECT * FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    songs = conn.execute(
        "SELECT s.*, ps.added_at FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id "
        "WHERE ps.playlist_id = ? ORDER BY ps.added_at ASC",
        (playlist_id,),
    ).fetchall()
    items = [{**song_payload(song), "added_at": song["added_at"]} for song in songs]
    online = conn.execute(
        "SELECT payload, added_at FROM online_playlist_songs WHERE playlist_id = ?",
        (playlist_id,),
    ).fetchall()
    for entry in online:
        try:
            song = json.loads(entry["payload"])
        except (TypeError, ValueError):
            continue
        items.append({**song, "added_at": entry["added_at"]})
    items.sort(key=lambda item: item.get("added_at") or "")
    return {
        "id": row["id"],
        "name": row["name"],
        "created_at": row["created_at"],
        "items": items,
    }


@router.post("/playlists/{playlist_id}/songs")
def add_playlist_song(
    playlist_id: int,
    data: PlaylistSongIn,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    _require_song(conn, data.song_id)
    conn.execute(
        "INSERT OR IGNORE INTO playlist_songs(playlist_id, song_id, added_at) VALUES(?, ?, ?)",
        (playlist_id, data.song_id, now_text()),
    )
    conn.commit()
    return {"ok": True}


@router.post("/playlists/{playlist_id}/online-songs")
def add_online_playlist_song(
    playlist_id: int,
    data: dict,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    song = _clean_online_song(data.get("song"))
    conn.execute(
        "INSERT OR REPLACE INTO online_playlist_songs(playlist_id, song_key, payload, added_at) "
        "VALUES(?, ?, ?, ?)",
        (playlist_id, _online_key(song), json.dumps(song, ensure_ascii=False), now_text()),
    )
    conn.commit()
    return {"ok": True}


@router.delete("/playlists/{playlist_id}/online-songs")
def remove_online_playlist_song(
    playlist_id: int,
    song_key: str = Query(min_length=1),
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    conn.execute(
        "DELETE FROM online_playlist_songs WHERE playlist_id = ? AND song_key = ?",
        (playlist_id, song_key),
    )
    conn.commit()
    return {"ok": True}


@router.post("/playlists/{playlist_id}/songs/batch")
def add_playlist_songs(
    playlist_id: int,
    data: PlaylistBatchIn,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    added = 0
    for song_id in dict.fromkeys(data.song_ids):
        exists = conn.execute("SELECT 1 FROM songs WHERE id = ?", (song_id,)).fetchone()
        if not exists:
            continue
        cur = conn.execute(
            "INSERT OR IGNORE INTO playlist_songs(playlist_id, song_id, added_at) VALUES(?, ?, ?)",
            (playlist_id, song_id, now_text()),
        )
        added += cur.rowcount
    conn.commit()
    return {"ok": True, "added": added}


@router.post("/playlists/{playlist_id}/sync-favorites")
def sync_favorites(playlist_id: int, account: str = Depends(require_user), conn=Depends(get_db)):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    cur = conn.execute(
        "INSERT OR IGNORE INTO playlist_songs(playlist_id, song_id, added_at) "
        "SELECT ?, song_id, ? FROM favorites WHERE user_account = ?",
        (playlist_id, now_text(), account),
    )
    added = cur.rowcount
    online = conn.execute(
        "SELECT song_key, payload FROM online_favorites WHERE user_account = ?",
        (account,),
    ).fetchall()
    for entry in online:
        extra = conn.execute(
            "INSERT OR IGNORE INTO online_playlist_songs(playlist_id, song_key, payload, added_at) "
            "VALUES(?, ?, ?, ?)",
            (playlist_id, entry["song_key"], entry["payload"], now_text()),
        )
        added += extra.rowcount
    conn.commit()
    return {"ok": True, "added": added}


@router.delete("/playlists/{playlist_id}/songs/{song_id}")
def remove_playlist_song(
    playlist_id: int, song_id: int, account: str = Depends(require_user), conn=Depends(get_db)
):
    row = conn.execute(
        "SELECT id FROM playlists WHERE id = ? AND user_account = ?", (playlist_id, account)
    ).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌单不存在")
    conn.execute(
        "DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?", (playlist_id, song_id)
    )
    conn.commit()
    return {"ok": True}


@router.get("/me/stats")
def stats(account: str = Depends(require_user), conn=Depends(get_db)):
    return {
        "favorites": conn.execute(
            "SELECT COUNT(*) FROM favorites WHERE user_account = ?", (account,)
        ).fetchone()[0]
        + conn.execute(
            "SELECT COUNT(*) FROM online_favorites WHERE user_account = ?", (account,)
        ).fetchone()[0],
        "recents": conn.execute("SELECT COUNT(*) FROM recents WHERE user_account = ?", (account,)).fetchone()[0],
        "playlists": conn.execute("SELECT COUNT(*) FROM playlists WHERE user_account = ?", (account,)).fetchone()[0],
        "search": conn.execute("SELECT COUNT(*) FROM search_log WHERE user_account = ?", (account,)).fetchone()[0],
    }
