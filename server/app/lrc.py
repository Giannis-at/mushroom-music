"""LRC 歌词解析。客户端只拿结构化 JSON，不在端上重复业务逻辑。"""
import re
from pathlib import Path

from . import config

TIME_RE = re.compile(r"\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]")
META_RE = re.compile(r"^\[(ti|ar|al|by|offset|re|ve):", re.IGNORECASE)
CREDIT_RE = re.compile(
    r"^(作词|作曲|编曲|制作人|监制|录音|混音|母带|出品|Lyrics|Composer|Arranger|Producer)\s*[:：]",
    re.IGNORECASE,
)


def _parse(text: str) -> list[tuple[float, str]]:
    lines: list[tuple[float, str]] = []
    for raw in text.splitlines():
        raw = raw.strip()
        if not raw or META_RE.match(raw):
            continue
        stamps = list(TIME_RE.finditer(raw))
        if not stamps:
            continue
        content = raw[stamps[-1].end():].strip()
        if not content or CREDIT_RE.match(content):
            continue
        for match in stamps:
            minute = int(match.group(1))
            second = float(match.group(2).replace(":", "."))
            lines.append((round(minute * 60 + second, 2), content))
    lines.sort(key=lambda item: item[0])
    return lines


def _read(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="ignore")
    except FileNotFoundError:
        return ""


def load_lyrics(stem: str) -> list[dict]:
    return parse_lyrics_text(
        _read(config.LYRICS_DIR / f"{stem}.lrc"),
        _read(config.LYRICS_DIR / f"{stem}.trans.lrc"),
    )


def parse_lyrics_text(main_text: str, trans_text: str = "") -> list[dict]:
    """把 LRC 文本解析成结构化歌词（含翻译合并），本地与在线歌词共用。"""
    main = _parse(main_text)
    trans = _parse(trans_text)

    trans_map: dict[float, str] = {}
    for t, text in trans:
        trans_map.setdefault(t, text)

    result = []
    for t, text in main:
        translated = trans_map.get(t, "")
        if not translated and trans_map:
            nearest = min(trans_map, key=lambda key: abs(key - t))
            if abs(nearest - t) <= 0.6:
                translated = trans_map[nearest]
        result.append({"time": t, "text": text, "trans": translated})
    return result
