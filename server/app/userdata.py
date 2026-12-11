"""个人中心数据：资料、签到、关注、听歌统计。"""
import datetime as dt

from fastapi import HTTPException

CHECKIN_REWARD = 20
MAKEUP_COST = 50


def _date_set(conn, account: str) -> set[str]:
    rows = conn.execute(
        "SELECT day FROM checkins WHERE user_account = ? ORDER BY day DESC LIMIT 120",
        (account,),
    ).fetchall()
    return {row["day"] for row in rows}


def checkin_state(conn, account: str, coins: int | None = None) -> dict:
    if coins is None:
        row = conn.execute("SELECT coins FROM users WHERE account = ?", (account,)).fetchone()
        coins = row["coins"] if row else 0
    days = _date_set(conn, account)
    today = dt.date.today()
    today_text = today.isoformat()

    cursor = today if today_text in days else today - dt.timedelta(days=1)
    streak = 0
    while cursor.isoformat() in days:
        streak += 1
        cursor -= dt.timedelta(days=1)

    recent = []
    for offset in range(6, -1, -1):
        day = (today - dt.timedelta(days=offset)).isoformat()
        recent.append({"date": day, "checked": day in days, "today": day == today_text})

    yesterday = (today - dt.timedelta(days=1)).isoformat()
    return {
        "checked_today": today_text in days,
        "streak": streak,
        "coins": coins,
        "days": recent,
        "makeup_available": yesterday not in days,
        "makeup_cost": MAKEUP_COST,
        "reward": CHECKIN_REWARD,
    }


def profile_payload(conn, account: str) -> dict:
    row = conn.execute("SELECT * FROM users WHERE account = ?", (account,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="用户不存在")

    def count(sql: str) -> int:
        return conn.execute(sql, (account,)).fetchone()[0]

    listen_days = conn.execute(
        "SELECT COUNT(DISTINCT substr(played_at, 1, 10)) FROM play_log WHERE user_account = ?",
        (account,),
    ).fetchone()[0]
    stats = {
        "favorites": count("SELECT COUNT(*) FROM favorites WHERE user_account = ?"),
        "recents": count("SELECT COUNT(*) FROM recents WHERE user_account = ?"),
        "playlists": count("SELECT COUNT(*) FROM playlists WHERE user_account = ?"),
        "following": 0,
        "fans": 0,
        "followed_artists": count("SELECT COUNT(*) FROM follows WHERE user_account = ?"),
        "listen_days": listen_days,
        "plays": count("SELECT COUNT(*) FROM play_log WHERE user_account = ?"),
        "listen_minutes": int(row["listen_seconds"] or 0) // 60,
    }
    return {
        "account": row["account"],
        "nickname": row["nickname"],
        "signature": row["signature"] or "",
        "city": row["city"] or "",
        "birthday": row["birthday"] or "",
        "avatar": row["avatar"] or "",
        "coins": int(row["coins"] or 0),
        "listen_seconds": int(row["listen_seconds"] or 0),
        "created_at": row["created_at"],
        "stats": stats,
        "checkin": checkin_state(conn, account, int(row["coins"] or 0)),
    }
