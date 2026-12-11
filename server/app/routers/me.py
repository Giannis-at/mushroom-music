"""/api/me：个人资料、签到、关注歌手、听歌统计与排行。"""
import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Query

from ..db import get_db, now_text
from ..deps import require_user
from ..schemas import FollowIn, ListenIn, ProfileIn
from ..userdata import CHECKIN_REWARD, MAKEUP_COST, checkin_state, profile_payload

router = APIRouter(prefix="/api/me", tags=["个人中心"])


@router.get("/profile")
def get_profile(account: str = Depends(require_user), conn=Depends(get_db)):
    return profile_payload(conn, account)


@router.put("/profile")
def update_profile(data: ProfileIn, account: str = Depends(require_user), conn=Depends(get_db)):
    fields: dict[str, str] = {}
    if data.nickname is not None and data.nickname.strip():
        fields["nickname"] = data.nickname.strip()[:24]
    if data.signature is not None:
        fields["signature"] = data.signature.strip()[:80]
    if data.city is not None:
        fields["city"] = data.city.strip()[:24]
    if data.birthday is not None:
        fields["birthday"] = data.birthday.strip()[:10]
    if data.avatar is not None:
        if len(data.avatar) > 2_000_000:
            raise HTTPException(status_code=413, detail="头像图片过大，请选择小于 1.5MB 的图片")
        fields["avatar"] = data.avatar
    if fields:
        assignments = ", ".join(f"{key} = ?" for key in fields)
        conn.execute(
            f"UPDATE users SET {assignments} WHERE account = ?",
            (*fields.values(), account),
        )
        conn.commit()
    return profile_payload(conn, account)


@router.get("/checkin")
def get_checkin(account: str = Depends(require_user), conn=Depends(get_db)):
    return checkin_state(conn, account)


@router.post("/checkin")
def do_checkin(account: str = Depends(require_user), conn=Depends(get_db)):
    today = dt.date.today().isoformat()
    exists = conn.execute(
        "SELECT 1 FROM checkins WHERE user_account = ? AND day = ?", (account, today)
    ).fetchone()
    if exists:
        return {"ok": True, "already": True, **checkin_state(conn, account)}
    conn.execute(
        "INSERT INTO checkins(user_account, day, created_at) VALUES(?, ?, ?)",
        (account, today, now_text()),
    )
    conn.execute("UPDATE users SET coins = coins + ? WHERE account = ?", (CHECKIN_REWARD, account))
    conn.commit()
    return {"ok": True, "already": False, "reward": CHECKIN_REWARD, **checkin_state(conn, account)}


@router.post("/checkin/makeup")
def makeup_checkin(account: str = Depends(require_user), conn=Depends(get_db)):
    yesterday = (dt.date.today() - dt.timedelta(days=1)).isoformat()
    exists = conn.execute(
        "SELECT 1 FROM checkins WHERE user_account = ? AND day = ?", (account, yesterday)
    ).fetchone()
    if exists:
        raise HTTPException(status_code=409, detail="昨天已经签到过了")
    row = conn.execute("SELECT coins FROM users WHERE account = ?", (account,)).fetchone()
    if not row or row["coins"] < MAKEUP_COST:
        raise HTTPException(status_code=400, detail=f"蘑菇币不足，补签需要 {MAKEUP_COST} 蘑菇币")
    conn.execute(
        "INSERT INTO checkins(user_account, day, created_at) VALUES(?, ?, ?)",
        (account, yesterday, now_text()),
    )
    conn.execute("UPDATE users SET coins = coins - ? WHERE account = ?", (MAKEUP_COST, account))
    conn.commit()
    return {"ok": True, "cost": MAKEUP_COST, "day": yesterday, **checkin_state(conn, account)}


@router.post("/listen")
def add_listen(data: ListenIn, account: str = Depends(require_user), conn=Depends(get_db)):
    seconds = max(0, min(int(data.seconds), 600))
    if seconds:
        conn.execute(
            "UPDATE users SET listen_seconds = listen_seconds + ? WHERE account = ?",
            (seconds, account),
        )
        conn.commit()
    row = conn.execute(
        "SELECT listen_seconds FROM users WHERE account = ?", (account,)
    ).fetchone()
    return {"ok": True, "listen_seconds": int(row["listen_seconds"] or 0)}


@router.get("/ranking")
def listen_ranking(
    limit: int = Query(default=20, ge=1, le=100),
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    rows = conn.execute(
        "SELECT s.*, COUNT(p.id) AS plays FROM play_log p JOIN songs s ON s.id = p.song_id "
        "WHERE p.user_account = ? GROUP BY p.song_id ORDER BY plays DESC, s.id ASC LIMIT ?",
        (account, limit),
    ).fetchall()
    total = conn.execute(
        "SELECT COUNT(*) FROM play_log WHERE user_account = ?", (account,)
    ).fetchone()[0]
    return {
        "total_plays": total,
        "items": [
            {
                "id": row["id"],
                "title": row["title"],
                "artist": row["artist"],
                "album": row["album"] or "",
                "cover": row["cover"] or "",
                "cover_url": f"/media/covers/{row['cover']}.jpg" if row["cover"] else "",
                "section": row["section"],
                "audio_url": f"/api/stream/{row['id']}",
                "plays": row["plays"],
            }
            for row in rows
        ],
    }


@router.get("/follows")
def list_follows(account: str = Depends(require_user), conn=Depends(get_db)):
    rows = conn.execute(
        "SELECT artist, created_at FROM follows WHERE user_account = ? ORDER BY created_at DESC",
        (account,),
    ).fetchall()
    return {"items": [dict(row) for row in rows], "total": len(rows)}


@router.post("/follows")
def follow_artist(data: FollowIn, account: str = Depends(require_user), conn=Depends(get_db)):
    artist = data.artist.strip()
    if not artist:
        raise HTTPException(status_code=400, detail="歌手名不能为空")
    conn.execute(
        "INSERT OR IGNORE INTO follows(user_account, artist, created_at) VALUES(?, ?, ?)",
        (account, artist[:60], now_text()),
    )
    conn.commit()
    return {"ok": True, "artist": artist, "followed": True}


@router.delete("/follows/{artist}")
def unfollow_artist(artist: str, account: str = Depends(require_user), conn=Depends(get_db)):
    conn.execute(
        "DELETE FROM follows WHERE user_account = ? AND artist = ?", (account, artist)
    )
    conn.commit()
    return {"ok": True, "artist": artist, "followed": False}
