"""/api/reviews：软件评价，支持发表、草稿、修改与删除。"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..db import get_db, now_text
from ..deps import optional_user, require_user

router = APIRouter(prefix="/api/reviews", tags=["软件评价"])


class ReviewIn(BaseModel):
    content: str = Field(min_length=1, max_length=1000)
    published: bool = True


class ReviewPatch(BaseModel):
    content: str | None = Field(default=None, max_length=1000)
    published: bool | None = None


def _payload(row, account: str | None) -> dict:
    return {
        "id": row["id"],
        "content": row["content"],
        "published": bool(row["published"]),
        "author": row["user_account"],
        "mine": row["user_account"] == account,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@router.get("")
def list_reviews(
    account: str | None = Depends(optional_user),
    conn=Depends(get_db),
):
    """已发布评价对所有人可见；未发布草稿仅作者本人可见。"""
    if account:
        rows = conn.execute(
            "SELECT * FROM reviews WHERE published = 1 OR user_account = ? "
            "ORDER BY published DESC, updated_at DESC, id DESC LIMIT 200",
            (account,),
        ).fetchall()
    else:
        rows = conn.execute(
            "SELECT * FROM reviews WHERE published = 1 "
            "ORDER BY updated_at DESC, id DESC LIMIT 200"
        ).fetchall()
    items = [_payload(row, account) for row in rows]
    return {
        "items": items,
        "published": sum(1 for item in items if item["published"]),
        "mine": sum(1 for item in items if item["mine"]),
    }


@router.post("")
def create_review(
    body: ReviewIn,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    content = body.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="评价内容不能为空")
    stamp = now_text()
    cursor = conn.execute(
        "INSERT INTO reviews(user_account, content, published, created_at, updated_at) "
        "VALUES(?, ?, ?, ?, ?)",
        (account, content, 1 if body.published else 0, stamp, stamp),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM reviews WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return _payload(row, account)


@router.patch("/{review_id}")
def update_review(
    review_id: int,
    body: ReviewPatch,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute("SELECT * FROM reviews WHERE id = ?", (review_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="评价不存在")
    if row["user_account"] != account:
        raise HTTPException(status_code=403, detail="只能修改自己的评价")
    content = row["content"] if body.content is None else body.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="评价内容不能为空")
    published = row["published"] if body.published is None else (1 if body.published else 0)
    conn.execute(
        "UPDATE reviews SET content = ?, published = ?, updated_at = ? WHERE id = ?",
        (content, published, now_text(), review_id),
    )
    conn.commit()
    row = conn.execute("SELECT * FROM reviews WHERE id = ?", (review_id,)).fetchone()
    return _payload(row, account)


@router.delete("/{review_id}")
def delete_review(
    review_id: int,
    account: str = Depends(require_user),
    conn=Depends(get_db),
):
    row = conn.execute("SELECT * FROM reviews WHERE id = ?", (review_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="评价不存在")
    if row["user_account"] != account:
        raise HTTPException(status_code=403, detail="只能删除自己的评价")
    conn.execute("DELETE FROM reviews WHERE id = ?", (review_id,))
    conn.commit()
    return {"deleted": review_id}
