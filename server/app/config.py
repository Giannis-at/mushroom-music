"""蘑菇音乐服务端配置。所有路径均可通过环境变量覆盖。"""
import os
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parents[1]
PLATFORM_DIR = SERVER_DIR.parent

DATA_DIR = Path(os.getenv("MUSHROOM_DATA_DIR", SERVER_DIR / "data"))
DB_PATH = Path(os.getenv("MUSHROOM_DB", DATA_DIR / "mushroom.db"))
CATALOG_PATH = Path(os.getenv("MUSHROOM_CATALOG", DATA_DIR / "catalog.json"))

MEDIA_DIR = Path(os.getenv("MUSHROOM_MEDIA_DIR", PLATFORM_DIR / "media"))
AUDIO_DIR = Path(os.getenv("MUSHROOM_AUDIO_DIR", MEDIA_DIR / "audio"))
LYRICS_DIR = Path(os.getenv("MUSHROOM_LYRICS_DIR", MEDIA_DIR / "lyrics"))
COVERS_DIR = Path(os.getenv("MUSHROOM_COVERS_DIR", MEDIA_DIR / "covers"))

WEB_DIR = PLATFORM_DIR / "web"
MOBILE_DIR = PLATFORM_DIR / "mobile"

TOKEN_TTL_SECONDS = 7 * 24 * 3600
DEMO_ACCOUNT = "mushroom_studio_2026"
DEMO_PASSWORD = "Mush!Forest2026"

SECTIONS = [
    {"key": "foryou", "name": "For You", "subtitle": "为你精选的欧美经典", "gradient": ["#7C5CFF", "#3AC7FF"]},
    {"key": "daily30", "name": "Daily 30", "subtitle": "每天 30 首，循环好音乐", "gradient": ["#FF7A59", "#FFC65C"]},
    {"key": "radio", "name": "蘑菇粤语", "subtitle": "粤语经典 · 每日 50 首轮换", "gradient": ["#19C37D", "#7C5CFF"]},
    {"key": "imported", "name": "本地导入", "subtitle": "播放你自己拥有的音乐文件", "gradient": ["#4FC3FF", "#19C37D"]},
]
