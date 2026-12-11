"""/api/auth 注册、登录、当前用户、退出。"""
import time

from fastapi import APIRouter, Depends, Header, HTTPException

from .. import config
from ..db import get_db, now_text
from ..deps import bearer_token, require_user
from ..schemas import LoginIn, RegisterIn
from ..security import new_token, verify_password, hash_password
from ..userdata import profile_payload

router = APIRouter(prefix="/api/auth", tags=["鉴权"])


def _issue_token(conn, account: str) -> str:
    token = new_token()
    conn.execute(
        "INSERT INTO tokens(token, account, expires_at) VALUES(?, ?, ?)",
        (token, account, int(time.time()) + config.TOKEN_TTL_SECONDS),
    )
    conn.execute("DELETE FROM tokens WHERE expires_at < ?", (int(time.time()),))
    conn.commit()
    return token


def _user_payload(conn, account: str) -> dict:
    return profile_payload(conn, account)


@router.post("/register")
def register(data: RegisterIn, conn=Depends(get_db)):
    exists = conn.execute("SELECT 1 FROM users WHERE account = ?", (data.account,)).fetchone()
    if exists:
        raise HTTPException(status_code=409, detail="该账号已注册")
    nickname = data.nickname.strip() or f"蘑菇用户{data.account[-4:]}"
    conn.execute(
        "INSERT INTO users(account, password_hash, nickname, created_at) VALUES(?, ?, ?, ?)",
        (data.account, hash_password(data.password), nickname, now_text()),
    )
    conn.commit()
    token = _issue_token(conn, data.account)
    return {"token": token, "expires_in": config.TOKEN_TTL_SECONDS, "user": _user_payload(conn, data.account)}


@router.post("/login")
def login(data: LoginIn, conn=Depends(get_db)):
    row = conn.execute(
        "SELECT account, password_hash FROM users WHERE account = ?", (data.account,)
    ).fetchone()
    if not row or not verify_password(data.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="账号或密码错误")
    token = _issue_token(conn, row["account"])
    return {"token": token, "expires_in": config.TOKEN_TTL_SECONDS, "user": _user_payload(conn, row["account"])}


@router.get("/me")
def me(account: str = Depends(require_user), conn=Depends(get_db)):
    return profile_payload(conn, account)


@router.post("/logout")
def logout(authorization: str | None = Header(default=None), conn=Depends(get_db)):
    token = bearer_token(authorization)
    conn.execute("DELETE FROM tokens WHERE token = ?", (token,))
    conn.commit()
    return {"ok": True}
