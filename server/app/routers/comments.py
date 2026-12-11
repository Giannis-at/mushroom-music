"""/api/comments：歌曲评论，支持发表、草稿、修改与删除，支持图片。"""
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

from .. import config
from ..db import get_db, now_text
from ..deps import optional_user, require_user

router = APIRouter(prefix="/api/comments", tags=["评论"])

IMAGE_DIR = Path(config.DATA_DIR) / "comment_images"
IMAGE_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
}
MAX_IMAGE_BYTES = 2 * 1024 * 1024


class CommentIn(BaseModel):
    song_key: str = Field(min_length=1, max_length=120)
    content: str = Field(default="", max_length=1000)
    image_url: str = Field(default="", max_length=255)
    published: bool = True


class CommentPatch(BaseModel):
    content: str | None = Field(default=None, max_length=1000)
    image_url: str | None = Field(default=None, max_length=255)
    published: bool | None = None


def _check_image(url: str) -> str:
    if url and not url.startswith("/media/comment_images/"):
        raise HTTPException(status_code=400, detail="图片地址不合法")
    return url


def _payload(row, account: str | None) -> dict:
    return {
        "id": row["id"],
        "song_key": row["song_key"],
        "content": row["content"],
        "image_url": row["image_url"] or "",
        "published": bool(row["published"]),
        "author": row["user_account"],
        "mine": row["user_account"] == account,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@router.post("/upload")
async def upload_image(
    file: UploadFile = File(...),
    account: str = Depends(require_user),
):
    """接收评论配图，限制 2MB，保存在 data/comment_images。"""
    suffix = IMAGE_TYPES.get(file.content_type or "")
    if not suffix:
        raise HTTPException(status_code=400, detail="仅支持 PNG/JPG/GIF/WebP 图片")
    data = await file.read()
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="图片不能超过 2MB")
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{suffix}"
    (IMAGE_DIR / name).write_bytes(data)
    return {"url": f"/media/comment_images/{name}"}


@router.get("")
def list_comments(
    song_key: str = Query(min_length=1, max_length=120),
    account: str | None = Depends(optional_user),
    conn=Depends(get_db),
):
    """已发布评论对所有人生效；未发布的草稿只有作者本人可见。"""
    if account:
        rows = conn.execute(
            "SELECT * FROM comments WHERE song_key = ? AND (published = 1 OR user_account = ?) "
            "ORDER BY published DESC, updated_at DESC, id DESC LIMIT 200",
            (song_key, account),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM comments WHERE song_key = ? AND published = 1 "
            "ORDER BY updated_at DESC, id DESC LIMIT 200",
            (song_key,),
        ).fetchall()
    items = [_payload(row, account) for row in rows]
    return {
        "items": items,
        "published": sum(1 for item in items if item["published"]),
        "mine": sum(1 for item in items if item["mine"]),
    }


@router.post("")
def create_comment(
    body: CommentIn,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    content = body.content.strip()
    image_url = _check_image(body.image_url.strip())
    if not content and not image_url:
        raise HTTPException(status_code=400, detail="评论内容和图片不能同时为空")
    stamp = now_text()
    cursor = conn.execute(
        "INSERT INTO comments(song_key, user_account, content, image_url, published, created_at, updated_at) "
        "VALUES(?, ?, ?, ?, ?, ?, ?)",
        (
            body.song_key.strip(),
            account,
            content,
            image_url,
            1 if body.published else 0,
            stamp,
            stamp,
        ),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM comments WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return _payload(row, account)


@router.patch("/{comment_id}")
def update_comment(
    comment_id: int,
    body: CommentPatch,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute("SELECT * FROM comments WHERE id = ?", (comment_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="评论不存在")
    if row["user_account"] != account:
        raise HTTPException(status_code=403, detail="只能修改自己的评论")
    content = row["content"] if body.content is None else body.content.strip()
    image_url = row["image_url"] or "" if body.image_url is None else _check_image(body.image_url.strip())
    if not content and not image_url:
        raise HTTPException(status_code=400, detail="评论内容和图片不能同时为空")
    published = row["published"] if body.published is None else (1 if body.published else 0)
    conn.execute(
        "UPDATE comments SET content = ?, image_url = ?, published = ?, updated_at = ? WHERE id = ?",
        (content, image_url, published, now_text(), comment_id),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM comments WHERE id = ?", (comment_id,)).fetchone()
    return _payload(row, account)


@router.delete("/{comment_id}")
def delete_comment(
    comment_id: int,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute("SELECT * FROM comments WHERE id = ?", (comment_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="评论不存在")
    if row["user_account"] != account:
        raise HTTPException(status_code=403, detail="只能删除自己的评论")
    conn.execute("DELETE FROM comments WHERE id = ?", (comment_id,))
    conn.commit()
    return {"deleted": comment_id}
