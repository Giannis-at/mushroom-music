"""把旧版桌面端 SQLite 中的账号迁移到三端新后端。

旧库 users 表使用明文 password 字段，新库使用 PBKDF2 的 password_hash。
脚本只新增新库中不存在的账号，不会覆盖同名账号。
"""
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SERVER_DIR))

from app import config  # noqa: E402
from app.security import hash_password, verify_password  # noqa: E402

DEFAULT_OLD_DB = SERVER_DIR.parent.parent / "dist" / "MushroomMusic" / "mushroom.db"


def migrate(old_db: Path) -> None:
    if not old_db.is_file():
        raise SystemExit(f"旧数据库不存在：{old_db}")

    old = sqlite3.connect(old_db)
    old.row_factory = sqlite3.Row
    legacy_rows = old.execute("SELECT account, password, nickname, created_at FROM users").fetchall()
    old.close()

    new = sqlite3.connect(config.DB_PATH)
    new.row_factory = sqlite3.Row
    migrated, skipped = [], []

    for row in legacy_rows:
        exists = new.execute("SELECT 1 FROM users WHERE account = ?", (row["account"],)).fetchone()
        if exists:
            skipped.append(row["account"])
            continue
        password_hash = hash_password(row["password"] or "")
        assert verify_password(row["password"] or "", password_hash)
        new.execute(
            "INSERT INTO users(account, password_hash, nickname, created_at) VALUES(?, ?, ?, ?)",
            (
                row["account"],
                password_hash,
                row["nickname"] or f"蘑菇用户{row['account'][-4:]}",
                row["created_at"] or datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            ),
        )
        migrated.append(row["account"])

    new.commit()
    new.close()

    print(f"旧库：{old_db}")
    print(f"新库：{config.DB_PATH}")
    print(f"已迁移：{migrated if migrated else '无'}")
    print(f"已存在跳过：{skipped if skipped else '无'}")


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OLD_DB
    migrate(path)
