"""请求体 / 响应模型。"""
from pydantic import BaseModel, Field


class RegisterIn(BaseModel):
    account: str = Field(min_length=6, max_length=32)
    password: str = Field(min_length=6, max_length=64)
    nickname: str = Field(default="", max_length=24)


class LoginIn(BaseModel):
    account: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=64)


class SongIdIn(BaseModel):
    song_id: int


class PlaylistIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)


class PlaylistSongIn(BaseModel):
    song_id: int


class ProfileIn(BaseModel):
    nickname: str | None = Field(default=None, max_length=24)
    signature: str | None = Field(default=None, max_length=80)
    city: str | None = Field(default=None, max_length=24)
    birthday: str | None = Field(default=None, max_length=10)
    avatar: str | None = None


class FollowIn(BaseModel):
    artist: str = Field(min_length=1, max_length=60)


class ListenIn(BaseModel):
    song_id: int
    seconds: int = 0


class PlaylistRenameIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)


class PlaylistBatchIn(BaseModel):
    song_ids: list[int] = Field(default_factory=list)
