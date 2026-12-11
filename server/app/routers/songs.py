"""/api/songs、/api/sections、/api/search：曲库与搜索业务。"""
import hashlib
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query

from .. import config
from ..db import get_db, now_text
from ..deps import optional_user, require_user
from ..lrc import load_lyrics
from ..serializers import song_list, song_payload

router = APIRouter(prefix="/api", tags=["曲库"])


def _daily30_rows(conn, limit: int = 30):
    """按日期做确定性洗牌，每天返回不同的热门推荐。"""
    seed = date.today().isoformat()
    rows = conn.execute("SELECT * FROM songs").fetchall()
    ordered = sorted(
        rows, key=lambda row: hashlib.md5(f"{seed}:{row['id']}".encode()).hexdigest()
    )
    return ordered[:limit]


def _daily_for_you_rows(conn, limit: int = 10):
    """每日精选 10 首，避开当天 Daily 30，保证两份推荐不重样。"""
    daily = _daily30_rows(conn, 30)
    used = {row["id"] for row in daily}
    seed = f"{date.today().isoformat()}:foryou"
    rest = [row for row in conn.execute("SELECT * FROM songs").fetchall() if row["id"] not in used]
    rest.sort(key=lambda row: hashlib.md5(f"{seed}:{row['id']}".encode()).hexdigest())
    return rest[:limit]


def _daily_hot_rows(conn, limit: int = 10):
    """在线不可用时的兜底：本地曲库里避开 Daily 30 与 For You 的每日热门。"""
    used = {row["id"] for row in _daily30_rows(conn, 30)}
    used |= {row["id"] for row in _daily_for_you_rows(conn, 10)}
    seed = f"{date.today().isoformat()}:hot"
    rest = [row for row in conn.execute("SELECT * FROM songs").fetchall() if row["id"] not in used]
    rest.sort(key=lambda row: hashlib.md5(f"{seed}:{row['id']}".encode()).hexdigest())
    return rest[:limit]


def _online_daily():
    """从 600 首在线热歌里按日期挑选 For You 10 首与 Daily 30 首，互不重复，不占本地磁盘。"""
    try:
        from .online import _hot_catalog

        catalog = _hot_catalog(600)
    except Exception:
        return None
    if not catalog:
        return None
    seed = date.today().isoformat()
    ordered = sorted(
        catalog, key=lambda song: hashlib.md5(f"{seed}:{song['id']}".encode()).hexdigest()
    )
    daily30 = ordered[:30]
    used = {song["id"] for song in daily30}
    rest = [song for song in ordered if song["id"] not in used]
    rest.sort(key=lambda song: hashlib.md5(f"{seed}:foryou:{song['id']}".encode()).hexdigest())
    foryou = rest[:10]
    hot_used = used | {song["id"] for song in foryou}
    hot = [song for song in ordered if song["id"] not in hot_used]
    hot.sort(key=lambda song: hashlib.md5(f"{seed}:hot:{song['id']}".encode()).hexdigest())
    return {"daily30": daily30, "foryou": foryou, "hot10": hot[:10]}


def _online_cantonese(limit: int = 50):
    """经典粤语每日 50 首：轮转取歌，一轮内不重复，偶尔隔几天再出现。"""
    try:
        from .online import _cantonese_catalog

        catalog = _cantonese_catalog(300)
    except Exception:
        return None
    if not catalog:
        return None
    daily = _online_daily()
    used = set()
    if daily:
        used = {
            song["id"]
            for key in ("daily30", "foryou", "hot10")
            for song in daily[key]
        }
    pool = [song for song in catalog if song["id"] not in used] or catalog
    pool.sort(key=lambda song: hashlib.md5(f"yue:{song['id']}".encode()).hexdigest())
    start = (date.today().toordinal() * limit) % len(pool)
    rotated = [pool[(start + i) % len(pool)] for i in range(len(pool))]
    return rotated[:limit]


def _online_station(limit: int = 100):
    """蘑菇电台：汇总 For You + Daily 30 + 蘑菇粤语，随每日更新而变化。"""
    daily = _online_daily()
    cantonese = _online_cantonese()
    if not daily and not cantonese:
        return None
    items: list[dict] = []
    if daily:
        items.extend(daily["foryou"])
        items.extend(daily["daily30"])
    if cantonese:
        items.extend(cantonese)
    seen: set[int] = set()
    result: list[dict] = []
    for song in items:
        if song["id"] in seen:
            continue
        seen.add(song["id"])
        result.append(song)
        if len(result) >= limit:
            break
    return result or None


def _daily_section_cover(conn, key: str) -> str:
    """每个板块每天随机挑一首歌，用它的专辑封面作为卡片图。"""
    if key == "foryou":
        rows = _daily_for_you_rows(conn)
    elif key == "daily30":
        rows = _daily30_rows(conn)
    elif key == "imported":
        rows = conn.execute(
            "SELECT * FROM songs WHERE section = 'imported' ORDER BY id DESC"
        ).fetchall()
    else:
        rows = conn.execute("SELECT * FROM songs WHERE section = ?", (key,)).fetchall()
        seed = f"{date.today().isoformat()}:{key}"
        rows = sorted(
            rows, key=lambda row: hashlib.md5(f"{seed}:{row['id']}".encode()).hexdigest()
        )
    covers = [row for row in rows if row["cover"]]
    if not covers:
        return ""
    pick = covers[int(hashlib.md5(f"{date.today().isoformat()}:pick:{key}".encode()).hexdigest(), 16) % len(covers)]
    return f"/media/covers/{pick['cover']}.jpg"


@router.get("/sections")
def sections(conn=Depends(get_db)):
    result = []
    total_songs = conn.execute("SELECT COUNT(*) FROM songs").fetchone()[0]
    online_daily = _online_daily()
    cantonese = _online_cantonese()
    for meta in config.SECTIONS:
        row = conn.execute(
            "SELECT COUNT(*) AS total FROM songs WHERE section = ?",
            (meta["key"],),
        ).fetchone()
        count = row["total"]
        cover_url = ""
        if meta["key"] in ("daily30", "foryou") and online_daily:
            picks = online_daily[meta["key"]]
            count = len(picks)
            covers = [song["cover_url"] for song in picks if song.get("cover_url")]
            if covers:
                seed = f"{date.today().isoformat()}:pick:{meta['key']}"
                cover_url = covers[int(hashlib.md5(seed.encode()).hexdigest(), 16) % len(covers)]
        elif meta["key"] == "daily30":
            count = min(30, total_songs)
        elif meta["key"] == "foryou":
            count = min(10, max(total_songs - 30, 0))
        elif meta["key"] == "radio" and cantonese:
            count = len(cantonese)
            covers = [song["cover_url"] for song in cantonese if song.get("cover_url")]
            if covers:
                seed = f"{date.today().isoformat()}:pick:radio"
                cover_url = covers[int(hashlib.md5(seed.encode()).hexdigest(), 16) % len(covers)]
        if not cover_url:
            cover_url = _daily_section_cover(conn, meta["key"])
        result.append({**meta, "count": count, "cover_url": cover_url})
    return {"sections": result}


@router.get("/songs")
def list_songs(
    section: str | None = None,
    q: str | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    conn=Depends(get_db),
):
    if section in ("daily30", "foryou") and not (q and q.strip()):
        online_daily = _online_daily()
        if online_daily:
            items = online_daily[section]
            return {
                "total": len(items),
                "limit": limit,
                "offset": offset,
                "items": items[offset : offset + limit],
            }
        items = _daily30_rows(conn) if section == "daily30" else _daily_for_you_rows(conn)
        return {
            "total": len(items),
            "limit": limit,
            "offset": offset,
            "items": song_list(items[offset : offset + limit]),
        }

    if section == "hot" and not (q and q.strip()):
        online_daily = _online_daily()
        if online_daily:
            items = online_daily["hot10"]
            return {
                "total": len(items),
                "limit": limit,
                "offset": offset,
                "items": items[offset : offset + limit],
            }
        items = _daily_hot_rows(conn)
        return {
            "total": len(items),
            "limit": limit,
            "offset": offset,
            "items": song_list(items[offset : offset + limit]),
        }

    if section == "radio" and not (q and q.strip()):
        cantonese = _online_cantonese()
        if cantonese:
            return {
                "total": len(cantonese),
                "limit": limit,
                "offset": offset,
                "items": cantonese[offset : offset + limit],
            }

    if section == "station" and not (q and q.strip()):
        station = _online_station()
        if station:
            return {
                "total": len(station),
                "limit": limit,
                "offset": offset,
                "items": station[offset : offset + limit],
            }
        items = (
            _daily_for_you_rows(conn)
            + _daily30_rows(conn)
            + conn.execute("SELECT * FROM songs WHERE section = 'radio'").fetchall()
        )
        return {
            "total": len(items),
            "limit": limit,
            "offset": offset,
            "items": song_list(items[offset : offset + limit]),
        }

    where, args = [], []
    if section:
        where.append("section = ?")
        args.append(section)
    if q and q.strip():
        where.append("(title LIKE ? OR artist LIKE ? OR album LIKE ?)")
        like = f"%{q.strip()}%"
        args.extend([like, like, like])
    clause = (" WHERE " + " AND ".join(where)) if where else ""

    total = conn.execute(f"SELECT COUNT(*) FROM songs{clause}", args).fetchone()[0]
    rows = conn.execute(
        f"SELECT * FROM songs{clause} ORDER BY id LIMIT ? OFFSET ?", (*args, limit, offset)
    ).fetchall()
    return {"total": total, "limit": limit, "offset": offset, "items": song_list(rows)}


@router.get("/songs/{song_id}")
def song_detail(song_id: int, conn=Depends(get_db)):
    row = conn.execute("SELECT * FROM songs WHERE id = ?", (song_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌曲不存在")
    return song_payload(row)


@router.get("/songs/{song_id}/lyrics")
def song_lyrics(song_id: int, conn=Depends(get_db)):
    row = conn.execute("SELECT * FROM songs WHERE id = ?", (song_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="歌曲不存在")
    stem = (row["lyrics_file"] or "").removesuffix(".lrc") or row["audio_file"].removesuffix(".mp3")
    return {"song_id": song_id, "lines": load_lyrics(stem)}


@router.get("/search")
def search(
    q: str = Query(min_length=1, max_length=64),
    limit: int = Query(default=30, ge=1, le=100),
    account: str | None = Depends(optional_user),
    conn=Depends(get_db),
):
    keyword = q.strip()
    like = f"%{keyword}%"
    rows = conn.execute(
        "SELECT * FROM songs WHERE title LIKE ? OR artist LIKE ? OR album LIKE ? "
        "ORDER BY id LIMIT ?",
        (like, like, like, limit),
    ).fetchall()
    if account:
        conn.execute(
            "INSERT INTO search_log(user_account, keyword, created_at) VALUES(?, ?, ?)",
            (account, keyword, now_text()),
        )
        conn.commit()
    return {"keyword": keyword, "items": song_list(rows)}


FALLBACK_KEYWORDS = [
    "周杰伦", "林俊杰", "陈奕迅", "邓紫棋", "薛之谦", "李荣浩",
    "毛不易", "张学友", "王菲", "Taylor Swift", "Ed Sheeran", "Adele",
]


@router.get("/search/suggest")
def search_suggest(
    q: str = Query(min_length=1, max_length=64),
    limit: int = Query(default=6, ge=1, le=10),
    conn=Depends(get_db),
):
    """输入联想：只查询本地曲库，不写入搜索历史。"""
    like = f"%{q.strip()}%"
    rows = conn.execute(
        "SELECT * FROM songs WHERE title LIKE ? OR artist LIKE ? OR album LIKE ? "
        "ORDER BY id LIMIT ?",
        (like, like, like, limit),
    ).fetchall()
    artists = [
        row["artist"]
        for row in conn.execute(
            "SELECT DISTINCT artist FROM songs WHERE artist LIKE ? ORDER BY artist LIMIT 4",
            (like,),
        ).fetchall()
    ]
    return {"keyword": q.strip(), "songs": song_list(rows), "artists": artists}


@router.get("/search/overview")
def search_overview(
    account: str | None = Depends(optional_user), conn=Depends(get_db)
):
    """搜索页推荐：历史、热门搜索、热歌榜、热门歌手。"""
    history: list[str] = []
    if account:
        rows = conn.execute(
            "SELECT keyword, MAX(created_at) AS t FROM search_log WHERE user_account = ? "
            "GROUP BY keyword ORDER BY t DESC LIMIT 10",
            (account,),
        ).fetchall()
        history = [row["keyword"] for row in rows]

    keyword_rows = conn.execute(
        "SELECT keyword, COUNT(*) AS c FROM search_log GROUP BY keyword "
        "ORDER BY c DESC, MAX(created_at) DESC LIMIT 12"
    ).fetchall()
    hot_keywords = [row["keyword"] for row in keyword_rows]
    for keyword in FALLBACK_KEYWORDS:
        if keyword not in hot_keywords:
            hot_keywords.append(keyword)
    hot_keywords = hot_keywords[:12]

    song_rows = conn.execute(
        "SELECT s.*, COUNT(p.id) AS plays FROM songs s "
        "LEFT JOIN play_log p ON p.song_id = s.id "
        "GROUP BY s.id ORDER BY plays DESC, s.id ASC LIMIT 10"
    ).fetchall()
    artist_rows = conn.execute(
        "SELECT s.artist AS artist, COUNT(DISTINCT s.id) AS songs, COUNT(p.id) AS plays, "
        "MIN(s.cover) AS cover FROM songs s LEFT JOIN play_log p ON p.song_id = s.id "
        "GROUP BY s.artist ORDER BY plays DESC, songs DESC LIMIT 10"
    ).fetchall()

    # 热歌榜与热门歌手优先取在线榜单，保证与时俱进且所有账号一致；失败时回退本地统计。
    online_songs: list[dict] = []
    daily = _online_daily()
    if daily:
        online_songs = [
            {**song, "rank": index + 1} for index, song in enumerate(daily["hot10"])
        ]
    try:
        from .online import _top_artists

        top_artists = _top_artists(10)
    except Exception:
        top_artists = []

    return {
        "history": history,
        "hot_keywords": hot_keywords,
        "hot_songs": online_songs
        or [
            {**song_payload(row), "rank": index + 1, "plays": row["plays"]}
            for index, row in enumerate(song_rows)
        ],
        "hot_artists": top_artists
        or [
            {
                "name": row["artist"],
                "songs": row["songs"],
                "plays": row["plays"],
                "cover_url": f"/media/covers/{row['cover']}.jpg" if row["cover"] else "",
            }
            for row in artist_rows
        ],
    }


@router.get("/search/history")
def search_history(account: str = Depends(require_user), conn=Depends(get_db)):
    rows = conn.execute(
        "SELECT keyword, MAX(created_at) AS t FROM search_log WHERE user_account = ? "
        "GROUP BY keyword ORDER BY t DESC LIMIT 10",
        (account,),
    ).fetchall()
    return {"items": [row["keyword"] for row in rows]}


@router.delete("/search/history")
def clear_history(account: str = Depends(require_user), conn=Depends(get_db)):
    conn.execute("DELETE FROM search_log WHERE user_account = ?", (account,))
    conn.commit()
    return {"ok": True}


@router.delete("/search/history/{keyword}")
def delete_history(keyword: str, account: str = Depends(require_user), conn=Depends(get_db)):
    conn.execute(
        "DELETE FROM search_log WHERE user_account = ? AND keyword = ?", (account, keyword)
    )
    conn.commit()
    return {"ok": True}
