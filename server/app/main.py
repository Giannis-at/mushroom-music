"""蘑菇音乐统一后端入口：三端共用的 REST + JSON API。"""
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import config
from .db import get_db, init_db
from .routers import auth, comments, imports, library, media, me, online, reviews, songs


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="蘑菇音乐统一后端",
    description="桌面端 / 网页端 / 移动端共用的 REST API，业务逻辑全部下沉在服务端。",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(songs.router)
app.include_router(library.router)
app.include_router(me.router)
app.include_router(online.router)
app.include_router(comments.router)
app.include_router(reviews.router)
app.include_router(media.router)
app.include_router(imports.router)


@app.get("/api/health", tags=["系统"])
def health(conn=Depends(get_db)):
    total = conn.execute("SELECT COUNT(*) FROM songs").fetchone()[0]
    users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    return {"status": "ok", "version": app.version, "songs": total, "users": users}


# 静态资源：封面由后端统一托管，三端直接引用 /media/covers/<name>.jpg
app.mount("/media/covers", StaticFiles(directory=config.COVERS_DIR), name="covers")
_comment_images = config.DATA_DIR / "comment_images"
_comment_images.mkdir(parents=True, exist_ok=True)
app.mount("/media/comment_images", StaticFiles(directory=_comment_images), name="comment_images")

_downloads = config.DATA_DIR / "downloads"
_downloads.mkdir(parents=True, exist_ok=True)
app.mount("/downloads", StaticFiles(directory=_downloads), name="downloads")
# 移动端 PWA 与网页端分别独立部署目录，前端只通过 API 取数
app.mount("/m", StaticFiles(directory=config.MOBILE_DIR, html=True), name="mobile")
app.mount("/", StaticFiles(directory=config.WEB_DIR, html=True), name="web")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=False)
