"""SQLite 数据访问层。业务数据全部在服务端，客户端只通过 API 访问。"""
import json
import sqlite3
import time
from pathlib import Path

from . import config
from .security import hash_password

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    account        TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,
    nickname       TEXT NOT NULL,
    signature      TEXT NOT NULL DEFAULT '',
    city           TEXT NOT NULL DEFAULT '',
    birthday       TEXT NOT NULL DEFAULT '',
    avatar         TEXT NOT NULL DEFAULT '',
    coins          INTEGER NOT NULL DEFAULT 100,
    listen_seconds INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tokens (
    token      TEXT PRIMARY KEY,
    account    TEXT NOT NULL,
    expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS songs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    title      TEXT NOT NULL,
    artist     TEXT NOT NULL,
    album      TEXT,
    cover      TEXT,
    section    TEXT NOT NULL,
    audio_file TEXT NOT NULL,
    lyrics_file TEXT,
    UNIQUE(title, artist)
);

CREATE TABLE IF NOT EXISTS favorites (
    user_account TEXT NOT NULL,
    song_id      INTEGER NOT NULL,
    created_at   TEXT NOT NULL,
    PRIMARY KEY (user_account, song_id)
);

CREATE TABLE IF NOT EXISTS recents (
    user_account TEXT NOT NULL,
    song_id      INTEGER NOT NULL,
    played_at    TEXT NOT NULL,
    PRIMARY KEY (user_account, song_id)
);

CREATE TABLE IF NOT EXISTS search_log (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_account TEXT NOT NULL,
    keyword      TEXT NOT NULL,
    created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlists (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_account TEXT NOT NULL,
    name         TEXT NOT NULL,
    created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playlist_songs (
    playlist_id INTEGER NOT NULL,
    song_id     INTEGER NOT NULL,
    added_at    TEXT NOT NULL,
    PRIMARY KEY (playlist_id, song_id)
);

CREATE TABLE IF NOT EXISTS online_favorites (
    user_account TEXT NOT NULL,
    song_key     TEXT NOT NULL,
    payload      TEXT NOT NULL,
    created_at   TEXT NOT NULL,
    PRIMARY KEY (user_account, song_key)
);

CREATE TABLE IF NOT EXISTS online_playlist_songs (
    playlist_id INTEGER NOT NULL,
    song_key    TEXT NOT NULL,
    payload     TEXT NOT NULL,
    added_at    TEXT NOT NULL,
    PRIMARY KEY (playlist_id, song_key)
);

CREATE TABLE IF NOT EXISTS checkins (
    user_account TEXT NOT NULL,
    day          TEXT NOT NULL,
    created_at   TEXT NOT NULL,
    PRIMARY KEY (user_account, day)
);

CREATE TABLE IF NOT EXISTS follows (
    user_account TEXT NOT NULL,
    artist       TEXT NOT NULL,
    created_at   TEXT NOT NULL,
    PRIMARY KEY (user_account, artist)
);

CREATE TABLE IF NOT EXISTS play_log (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_account TEXT NOT NULL,
    song_id      INTEGER NOT NULL,
    played_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS comments (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    song_key     TEXT NOT NULL,
    user_account TEXT NOT NULL,
    content      TEXT NOT NULL,
    image_url    TEXT NOT NULL DEFAULT '',
    published    INTEGER NOT NULL DEFAULT 1,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_account TEXT NOT NULL,
    content      TEXT NOT NULL,
    published    INTEGER NOT NULL DEFAULT 1,
    created_at   TEXT NOT NULL,
    updated_at   TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reviews_published ON reviews(published, updated_at);

CREATE INDEX IF NOT EXISTS idx_comments_song ON comments(song_key, published);

CREATE INDEX IF NOT EXISTS idx_songs_section ON songs(section);
CREATE INDEX IF NOT EXISTS idx_search_user ON search_log(user_account, created_at);
CREATE INDEX IF NOT EXISTS idx_recents_user ON recents(user_account, played_at);
CREATE INDEX IF NOT EXISTS idx_play_log_user ON play_log(user_account, played_at);
CREATE INDEX IF NOT EXISTS idx_play_log_song ON play_log(song_id);
"""


def now_text() -> str:
    return time.strftime("%Y-%m-%d %H:%M:%S")


def connect() -> sqlite3.Connection:
    # FastAPI 的同步依赖与路由可能在不同线程池线程中执行；
    # 每个请求都是独立连接、不会并发复用，因此允许跨线程使用。
    conn = sqlite3.connect(config.DB_PATH, timeout=15, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def get_db():
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


def _seed_songs(conn: sqlite3.Connection) -> None:
    count = conn.execute("SELECT COUNT(*) FROM songs").fetchone()[0]
    if count:
        return
    catalog = json.loads(Path(config.CATALOG_PATH).read_text(encoding="utf-8"))
    rows = [
        (
            item["title"],
            item["artist"],
            item["album"],
            item["cover"],
            item["section"],
            item["stem"] + ".mp3",
            item["stem"] + ".lrc",
        )
        for item in catalog
    ]
    conn.executemany(
        "INSERT OR IGNORE INTO songs(title, artist, album, cover, section, audio_file, lyrics_file) "
        "VALUES(?, ?, ?, ?, ?, ?, ?)",
        rows,
    )


def _seed_demo_user(conn: sqlite3.Connection) -> None:
    exists = conn.execute(
        "SELECT 1 FROM users WHERE account = ?", (config.DEMO_ACCOUNT,)
    ).fetchone()
    if not exists:
        conn.execute(
            "INSERT INTO users(account, password_hash, nickname, coins, created_at) "
            "VALUES(?, ?, ?, ?, ?)",
            (config.DEMO_ACCOUNT, hash_password(config.DEMO_PASSWORD), "蘑菇小星", 100, now_text()),
        )


USER_COLUMNS = {
    "signature": "TEXT NOT NULL DEFAULT ''",
    "city": "TEXT NOT NULL DEFAULT ''",
    "birthday": "TEXT NOT NULL DEFAULT ''",
    "avatar": "TEXT NOT NULL DEFAULT ''",
    "coins": "INTEGER NOT NULL DEFAULT 100",
    "listen_seconds": "INTEGER NOT NULL DEFAULT 0",
}


def _migrate(conn: sqlite3.Connection) -> None:
    """兼容旧库：为已有 users 表补上个人资料相关列。"""
    existing = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
    for name, ddl in USER_COLUMNS.items():
        if name not in existing:
            conn.execute(f"ALTER TABLE users ADD COLUMN {name} {ddl}")

    comment_cols = {
        row["name"] for row in conn.execute("PRAGMA table_info(comments)").fetchall()
    }
    if comment_cols and "image_url" not in comment_cols:
        conn.execute("ALTER TABLE comments ADD COLUMN image_url TEXT NOT NULL DEFAULT ''")


def init_db() -> None:
    Path(config.DB_PATH).parent.mkdir(parents=True, exist_ok=True)
    conn = connect()
    try:
        conn.execute("PRAGMA journal_mode = WAL")
        conn.executescript(SCHEMA)
        _migrate(conn)
        _seed_songs(conn)
        _seed_demo_user(conn)
        conn.commit()
    finally:
        conn.close()
