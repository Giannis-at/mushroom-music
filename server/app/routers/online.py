"""/api/online：网易云在线曲库、歌词、MV 与 iTunes 乐馆代理。

三端都不直接访问外部服务，统一由后端解析并做短时缓存，
客户端保持瘦客户端，只消费结构化 JSON。
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import RedirectResponse

from ..lrc import parse_lyrics_text

router = APIRouter(prefix="/api/online", tags=["在线乐馆"])

NETEASE = "https://music.163.com"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)
HEADERS = {
    "User-Agent": USER_AGENT,
    "Referer": "https://music.163.com/",
    "Accept": "application/json, text/plain, */*",
}

CHART_ID = "3778678"  # 网易云热歌榜
HOT_KEYWORDS = [
    "华语热歌", "欧美热歌", "流行热歌", "经典老歌", "粤语热歌",
    "日韩热歌", "抖音热歌", "民谣热歌", "摇滚热歌", "说唱热歌",
]
CANTONESE_KEYWORDS = [
    "粤语经典", "经典粤语老歌", "粤语金曲", "香港经典老歌", "粤语怀旧",
    "粤语情歌", "张国荣", "Beyond", "谭咏麟", "梅艳芳",
    "陈百强", "李克勤", "杨千嬅", "容祖儿", "郑秀文",
    "林子祥", "张学友 粤语", "陈奕迅 粤语", "刘德华 粤语", "王菲 粤语",
]
CACHE: dict[str, tuple[float, object]] = {}
CACHE_LOCK = threading.Lock()

FALLBACK_ARTISTS = [
    "周杰伦", "林俊杰", "陈奕迅", "邓紫棋", "薛之谦",
    "李荣浩", "毛不易", "张学友", "王菲", "Taylor Swift",
]

TOP_ARTISTS = [
    ("周杰伦", "华语"), ("林俊杰", "华语"), ("陈奕迅", "华语"), ("邓紫棋", "华语"),
    ("薛之谦", "华语"), ("李荣浩", "华语"), ("毛不易", "华语"), ("张学友", "华语"),
    ("王菲", "华语"), ("五月天", "华语"), ("Taylor Swift", "欧美"), ("Ed Sheeran", "欧美"),
    ("Adele", "欧美"), ("Bruno Mars", "欧美"),
]


def _https(url: str) -> str:
    if not url:
        return ""
    return url.replace("http://", "https://", 1) if url.startswith("http://") else url


def _fetch_json(url: str, timeout: float = 10.0):
    request = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        raw = response.read()
    return json.loads(raw.decode("utf-8", "ignore"))


def _cached(key: str, ttl: int, producer):
    now = time.time()
    with CACHE_LOCK:
        hit = CACHE.get(key)
        if hit and hit[0] > now:
            return hit[1]
    value = producer()
    with CACHE_LOCK:
        CACHE[key] = (now + ttl, value)
    return value


def _netease_search(keyword: str, kind: int, limit: int) -> dict:
    query = urllib.parse.urlencode(
        {"s": keyword, "type": kind, "limit": limit, "offset": 0}
    )
    return _fetch_json(f"{NETEASE}/api/cloudsearch/pc?{query}")


def _artist_names(obj: dict) -> tuple[str, int]:
    artists = obj.get("ar") or obj.get("artists") or []
    if not artists:
        return "", 0
    first = artists[0] or {}
    names = [item.get("name", "") for item in artists if item]
    return " / ".join(name for name in names if name), int(first.get("id") or 0)


def _album_info(obj: dict) -> tuple[str, str]:
    album = obj.get("al") or obj.get("album") or {}
    return album.get("name", "") or "", _https(album.get("picUrl", "") or "")


def parse_song(obj: dict) -> dict | None:
    song_id = int(obj.get("id") or 0)
    title = obj.get("name") or ""
    if not song_id or not title:
        return None
    artist, artist_id = _artist_names(obj)
    album, cover = _album_info(obj)
    duration = int(obj.get("dt") or obj.get("duration") or 0)
    return {
        "id": song_id,
        "title": title,
        "artist": artist,
        "artist_id": artist_id,
        "album": album,
        "cover_url": cover,
        "online": True,
        "source": "netease",
        "stream_url": f"/api/online/stream/{song_id}",
        "duration": round(duration / 1000) if duration > 1000 else duration,
    }


def parse_songs(items, limit: int) -> list[dict]:
    result: list[dict] = []
    seen: set[int] = set()
    for item in items or []:
        song = parse_song(item or {})
        if not song or song["id"] in seen:
            continue
        seen.add(song["id"])
        result.append(song)
        if len(result) >= limit:
            break
    return result


def _chart_tracks() -> list[dict]:
    def fetch():
        data = _fetch_json(f"{NETEASE}/api/playlist/detail?id={CHART_ID}")
        playlist = (data.get("playlist") or {}).get("tracks") or []
        return parse_songs(playlist, 100)

    try:
        tracks = _cached("chart", 600, fetch)
    except Exception:
        tracks = []
    if tracks:
        return tracks
    try:
        data = _netease_search("热歌", 1, 20)
        return parse_songs((data.get("result") or {}).get("songs") or [], 20)
    except Exception:
        return []


def _hot_catalog(limit: int = 600) -> list[dict]:
    """聚合多个热门关键词的搜索结果，组成 600 首在线热歌目录（缓存 1 小时）。"""

    def fetch():
        from concurrent.futures import ThreadPoolExecutor

        def grab(keyword: str):
            try:
                data = _netease_search(keyword, 1, 100)
                return (data.get("result") or {}).get("songs") or []
            except Exception:
                return []

        result: list[dict] = []
        seen: set[int] = set()
        with ThreadPoolExecutor(max_workers=4) as pool:
            for songs in pool.map(grab, HOT_KEYWORDS):
                for item in songs:
                    song = parse_song(item or {})
                    if not song or song["id"] in seen:
                        continue
                    seen.add(song["id"])
                    result.append(song)
                    if len(result) >= limit:
                        return result
        return result

    try:
        tracks = _cached("hot600", 3600, fetch)
    except Exception:
        tracks = []
    return tracks or _chart_tracks()


def _cantonese_catalog(limit: int = 300) -> list[dict]:
    """聚合经典粤语关键词，组成约 300 首粤语曲库（缓存 6 小时）。"""

    def fetch():
        from concurrent.futures import ThreadPoolExecutor

        def grab(keyword: str):
            try:
                data = _netease_search(keyword, 1, 100)
                return (data.get("result") or {}).get("songs") or []
            except Exception:
                return []

        result: list[dict] = []
        seen: set[int] = set()
        with ThreadPoolExecutor(max_workers=4) as pool:
            for songs in pool.map(grab, CANTONESE_KEYWORDS):
                for item in songs:
                    song = parse_song(item or {})
                    if not song or song["id"] in seen:
                        continue
                    seen.add(song["id"])
                    result.append(song)
                    if len(result) >= limit:
                        return result
        return result

    try:
        tracks = _cached("cantonese300", 21600, fetch)
    except Exception:
        tracks = []
    return tracks or _hot_catalog(limit)


def _top_artists(limit: int = 10) -> list[dict]:
    """知名人气歌手榜：用歌名搜索补全头像，缓存 6 小时。"""

    def fetch():
        from concurrent.futures import ThreadPoolExecutor

        def grab(pair):
            name, region = pair
            item = {
                "id": 0,
                "name": name,
                "region": region,
                "songs": 0,
                "plays": 0,
                "cover_url": "",
            }
            try:
                data = _netease_search(name, 100, 5)
                artists = (data.get("result") or {}).get("artists") or []
                match = next(
                    (a for a in artists if a.get("name") == name),
                    artists[0] if artists else None,
                )
                if match:
                    item["id"] = int(match.get("id") or 0)
                    item["cover_url"] = _https(
                        match.get("picUrl") or match.get("img1v1Url") or ""
                    )
            except Exception:
                pass
            return item

        with ThreadPoolExecutor(max_workers=4) as pool:
            return list(pool.map(grab, TOP_ARTISTS))[:limit]

    try:
        return _cached("top_artists", 21600, fetch)
    except Exception:
        return []


def _online_call(producer):
    try:
        return producer()
    except Exception as exc:  # 外部接口不可用时给出统一错误，客户端可降级
        raise HTTPException(status_code=502, detail=f"在线曲库暂时不可用：{exc}") from exc


def _itunes_items(term: str, limit: int) -> list:
    """iTunes Search 结果（合法 30 秒试听），带 5 分钟缓存。"""

    def resolve():
        query = urllib.parse.urlencode({"term": term, "entity": "song", "limit": limit})
        request = urllib.request.Request(
            f"https://itunes.apple.com/search?{query}",
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=8) as response:
            data = json.loads(response.read().decode("utf-8", "ignore"))
        items = []
        for item in data.get("results") or []:
            preview = _https(item.get("previewUrl") or "")
            if not preview:
                continue
            items.append(
                {
                    "id": f"itunes-{item.get('trackId')}",
                    "title": item.get("trackName") or "",
                    "artist": item.get("artistName") or "",
                    "album": item.get("collectionName") or "",
                    "cover_url": _https(
                        (item.get("artworkUrl100") or "").replace("100x100", "300x300")
                    ),
                    "stream_url": preview,
                    "duration": round(int(item.get("trackTimeMillis") or 0) / 1000),
                    "online": True,
                    "source": "itunes",
                }
            )
        return items

    return _cached(f"itunes:{term}:{limit}", 300, resolve) or []


@router.get("/search")
def online_search(
    q: str = Query(min_length=1, max_length=64),
    type: str = Query(default="song"),
    limit: int = Query(default=20, ge=1, le=50),
):
    keyword = q.strip()

    def run():
        if type == "artist":
            data = _netease_search(keyword, 100, limit)
            artists = (data.get("result") or {}).get("artists") or []
            return {
                "type": "artist",
                "items": [
                    {
                        "id": int(item.get("id") or 0),
                        "name": item.get("name") or "",
                        "cover_url": _https(item.get("picUrl") or ""),
                        "album_size": int(item.get("albumSize") or 0),
                        "brief": item.get("briefDesc") or "",
                        "online": True,
                    }
                    for item in artists[:limit]
                    if item.get("id")
                ],
            }
        if type == "mv":
            return _search_mvs(keyword, limit)
        data = _netease_search(keyword, 1, limit)
        songs = (data.get("result") or {}).get("songs") or []
        items = parse_songs(songs, limit)
        if not items:
            try:
                fallback = _fetch_json(
                    f"{NETEASE}/api/search/get/web?"
                    + urllib.parse.urlencode({"s": keyword, "type": 1, "limit": limit, "offset": 0})
                )
                items = parse_songs((fallback.get("result") or {}).get("songs") or [], limit)
            except Exception:
                pass
        return {"type": "song", "items": items}

    return _online_call(run)


@router.get("/hot")
def online_hot(
    limit: int = Query(default=10, ge=1, le=600),
    offset: int = Query(default=0, ge=0),
):
    def run():
        tracks = _hot_catalog(600)
        page = tracks[offset : offset + limit]
        return {
            "total": len(tracks),
            "items": [
                {
                    **song,
                    "rank": offset + index + 1,
                }
                for index, song in enumerate(page)
            ],
        }

    return _online_call(run)


@router.get("/artists")
def online_artists(limit: int = Query(default=10, ge=1, le=30)):
    def run():
        items = [
            {
                "id": item["id"],
                "name": item["name"],
                "cover_url": item["cover_url"],
                "album_size": 0,
                "brief": item.get("region", ""),
                "online": True,
            }
            for item in _top_artists(limit)
        ]
        if not items:
            items = [
                {"id": 0, "name": name, "cover_url": "", "online": True}
                for name in FALLBACK_ARTISTS[:limit]
            ]
        return {"items": items}

    return _online_call(run)


@router.get("/artist/{artist_id}")
def online_artist(
    artist_id: int,
    name: str = Query(default="", max_length=60),
    limit: int = Query(default=10, ge=1, le=30),
):
    def run():
        real_id = artist_id
        if real_id <= 0 and name.strip():
            data = _netease_search(name.strip(), 100, 1)
            artists = (data.get("result") or {}).get("artists") or []
            if artists:
                real_id = int(artists[0].get("id") or 0)
        if real_id <= 0:
            songs = _search_songs_by_keyword(name, limit)
            return {"id": 0, "name": name, "cover_url": "", "brief": "", "items": songs}

        detail = _fetch_json(f"{NETEASE}/api/artist/{real_id}")
        artist = detail.get("artist") or {}
        items = parse_songs(detail.get("hotSongs") or [], limit)
        if not items:
            items = _search_songs_by_keyword(artist.get("name") or name, limit)
        return {
            "id": real_id,
            "name": artist.get("name") or name,
            "cover_url": _https(artist.get("picUrl") or artist.get("img1v1Url") or ""),
            "brief": artist.get("briefDesc") or "",
            "album_size": int(artist.get("albumSize") or 0),
            "items": items,
        }

    return _online_call(run)


def _search_songs_by_keyword(keyword: str, limit: int) -> list[dict]:
    if not keyword.strip():
        return []
    data = _netease_search(keyword.strip(), 1, limit)
    return parse_songs((data.get("result") or {}).get("songs") or [], limit)


@router.get("/lyrics/{song_id}")
def online_lyrics(song_id: int):
    def run():
        data = _fetch_json(
            f"{NETEASE}/api/song/lyric?"
            + urllib.parse.urlencode({"id": song_id, "lv": 1, "tv": 1, "kv": 1})
        )
        main = (data.get("lrc") or {}).get("lyric") or ""
        trans = (data.get("tlyric") or {}).get("lyric") or ""
        return {"song_id": song_id, "lines": parse_lyrics_text(main, trans)}

    return _online_call(run)


@router.get("/stream/{song_id}")
def online_stream(song_id: int, source: str = Query(default="netease")):
    def resolve() -> str:
        query = urllib.parse.urlencode({"types": "url", "source": source, "br": 128, "id": song_id})
        data = _fetch_json(f"https://music-api.gdstudio.xyz/api.php?{query}", timeout=12)
        return _https((data or {}).get("url") or "")

    def run():
        key = f"stream:{source}:{song_id}"
        url = ""
        # 上游解析偶发 502，失败时清缓存重试一次
        for _ in range(2):
            try:
                url = _cached(key, 300, resolve)
            except Exception:
                url = ""
            if url:
                break
            with CACHE_LOCK:
                CACHE.pop(key, None)
        if not url:
            raise HTTPException(status_code=404, detail="该在线歌曲暂无可用音源")
        return RedirectResponse(url, status_code=307, headers={"Cache-Control": "no-store"})

    # RedirectResponse 不是 JSON，单独处理
    try:
        return run()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"在线音源解析失败：{exc}") from exc


def _search_mvs(keyword: str, limit: int) -> dict:
    data = _netease_search(keyword, 1004, limit)
    mvs = (data.get("result") or {}).get("mvs") or []
    if not mvs:
        try:
            fallback = _fetch_json(
                f"{NETEASE}/api/search/get?"
                + urllib.parse.urlencode({"s": keyword, "type": 1004, "limit": limit, "offset": 0})
            )
            mvs = (fallback.get("result") or {}).get("mvs") or []
        except Exception:
            mvs = []
    items = []
    for item in mvs[:limit]:
        mv_id = int(item.get("id") or 0)
        if not mv_id:
            continue
        artist = item.get("artistName") or ""
        if not artist:
            artist = " / ".join(
                (a or {}).get("name", "") for a in (item.get("artists") or []) if a
            )
        items.append(
            {
                "id": mv_id,
                "name": item.get("name") or "",
                "artist": artist or "未知歌手",
                "cover_url": _https(item.get("cover") or item.get("picUrl") or ""),
                "play_count": int(item.get("playCount") or 0),
                "online": True,
            }
        )
    return {"type": "mv", "items": items}


@router.get("/mv/search")
def mv_search(
    q: str = Query(min_length=1, max_length=64),
    limit: int = Query(default=20, ge=1, le=50),
):
    return _online_call(lambda: _search_mvs(q.strip(), limit))


@router.get("/mv/{mv_id}")
def mv_detail(mv_id: int):
    def run():
        url = ""
        title = ""
        cover = ""
        try:
            detail = _fetch_json(f"{NETEASE}/api/mv/detail?id={mv_id}")
            data = detail.get("data") or {}
            title = data.get("name") or ""
            cover = _https(data.get("cover") or "")
            brs = data.get("brs") or {}
            for quality in ("1080", "720", "480", "240"):
                candidate = _https(brs.get(quality) or "")
                if candidate:
                    url = candidate
                    break
        except Exception:
            pass
        if not url:
            data = _fetch_json(f"{NETEASE}/api/mv/url?id={mv_id}&r=720").get("data") or {}
            url = _https(data.get("url") or "")
            title = title or data.get("name") or ""
        if not url:
            raise HTTPException(status_code=404, detail="该 MV 暂时无法播放")
        return {"id": mv_id, "title": title, "cover_url": cover, "url": url}

    return _online_call(run)


@router.get("/itunes")
def itunes_search(
    q: str = Query(min_length=1, max_length=64),
    limit: int = Query(default=24, ge=1, le=50),
):
    def run():
        return {"items": _itunes_items(q.strip(), limit)}

    return _online_call(run)
