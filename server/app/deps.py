"""鉴权依赖：从 Authorization: Bearer <token> 解析当前用户。"""
import time

from fastapi import Depends, Header, HTTPException

from .db import get_db


def _account_from_token(token: str, conn) -> str | None:
    row = conn.execute(
        "SELECT account, expires_at FROM tokens WHERE token = ?", (token,)
    ).fetchone()
    if not row:
        return None
    if row["expires_at"] < int(time.time()):
        conn.execute("DELETE FROM tokens WHERE token = ?", (token,))
        conn.commit()
        return None
    return row["account"]


def bearer_token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="未登录")
    return authorization[7:].strip()


def require_user(authorization: str | None = Header(default=None), conn=Depends(get_db)) -> str:
    token = bearer_token(authorization)
    account = _account_from_token(token, conn)
    if not account:
        raise HTTPException(status_code=401, detail="登录已失效，请重新登录")
    return account


def optional_user(authorization: str | None = Header(default=None), conn=Depends(get_db)) -> str | None:
    if not authorization:
        return None
    try:
        token = bearer_token(authorization)
    except HTTPException:
        return None
    return _account_from_token(token, conn)
