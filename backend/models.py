from datetime import datetime, timezone
from typing import List, Optional

from pydantic import BaseModel, Field as PydanticField
from sqlmodel import Field, Relationship, SQLModel


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Game(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    round_number: int = Field(index=True)
    title: str
    subtitle: str = ""
    theme_color: str = "#d93848"
    icon: str = "sparkles"
    description: str = ""
    created_at: datetime = Field(default_factory=utcnow)

    clips: List["ClipItem"] = Relationship(back_populates="game")


class ClipItem(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    game_id: int = Field(foreign_key="game.id", index=True)
    order_index: int = Field(default=1)

    title: str
    artist_or_character: str
    scene_hint: Optional[str] = None
    year: int = 1990
    media_type: str = Field(default="song")  # "song" | "movie"

    search_query: str
    media_source: str = Field(default="unlinked")  # "youtube" | "spotify" | "itunes" | "local" | "unlinked"

    youtube_video_id: Optional[str] = None
    youtube_title: Optional[str] = None
    youtube_thumbnail: Optional[str] = None

    spotify_track_uri: Optional[str] = None
    spotify_preview_url: Optional[str] = None
    spotify_track_name: Optional[str] = None
    spotify_album_art: Optional[str] = None

    itunes_track_id: Optional[str] = None
    itunes_preview_url: Optional[str] = None
    itunes_track_name: Optional[str] = None
    itunes_artwork_url: Optional[str] = None

    local_file_path: Optional[str] = None

    start_seconds: int = Field(default=30, ge=0)
    duration_seconds: int = Field(default=38, ge=10, le=90)

    is_called: bool = Field(default=False)
    called_at: Optional[datetime] = None
    called_order: Optional[int] = None
    notes: Optional[str] = None

    game: Optional[Game] = Relationship(back_populates="clips")


class GameSession(SQLModel, table=True):
    id: Optional[int] = Field(default=1, primary_key=True)
    active_game_id: Optional[int] = Field(default=None, foreign_key="game.id")
    current_clip_id: Optional[int] = Field(default=None, foreign_key="clipitem.id")
    is_revealed: bool = Field(default=False)
    mystery_mode: bool = Field(default=True)
    playback_state: str = Field(default="idle")  # "idle" | "playing" | "paused"
    playback_nonce: int = Field(default=0)
    updated_at: datetime = Field(default_factory=utcnow)


# --- API Request / Response Schemas ---


class ClipRead(BaseModel):
    id: int
    game_id: int
    order_index: int
    title: str
    artist_or_character: str
    scene_hint: Optional[str] = None
    year: int
    media_type: str
    search_query: str
    media_source: str
    youtube_video_id: Optional[str] = None
    youtube_title: Optional[str] = None
    youtube_thumbnail: Optional[str] = None
    spotify_track_uri: Optional[str] = None
    spotify_preview_url: Optional[str] = None
    spotify_track_name: Optional[str] = None
    spotify_album_art: Optional[str] = None
    itunes_track_id: Optional[str] = None
    itunes_preview_url: Optional[str] = None
    itunes_track_name: Optional[str] = None
    itunes_artwork_url: Optional[str] = None
    local_file_path: Optional[str] = None
    start_seconds: int
    duration_seconds: int
    is_called: bool
    called_at: Optional[datetime] = None
    called_order: Optional[int] = None
    notes: Optional[str] = None

    model_config = {"from_attributes": True}


class GameSummary(BaseModel):
    id: int
    round_number: int
    title: str
    subtitle: str
    theme_color: str
    icon: str
    description: str
    total_clips: int
    linked_clips: int
    called_clips: int


class GameDetail(GameSummary):
    clips: List[ClipRead]


class GameCreate(BaseModel):
    round_number: Optional[int] = None
    title: str
    subtitle: str = ""
    theme_color: str = "#d93848"
    icon: str = "sparkles"
    description: str = ""


class ClipCreate(BaseModel):
    title: str
    artist_or_character: str
    scene_hint: Optional[str] = None
    year: int = 2000
    media_type: str = "song"
    search_query: Optional[str] = None
    media_source: str = "unlinked"
    youtube_video_id: Optional[str] = None
    youtube_title: Optional[str] = None
    youtube_thumbnail: Optional[str] = None
    spotify_track_uri: Optional[str] = None
    spotify_preview_url: Optional[str] = None
    spotify_track_name: Optional[str] = None
    spotify_album_art: Optional[str] = None
    itunes_track_id: Optional[str] = None
    itunes_preview_url: Optional[str] = None
    itunes_track_name: Optional[str] = None
    itunes_artwork_url: Optional[str] = None
    local_file_path: Optional[str] = None
    start_seconds: int = PydanticField(default=30, ge=0)
    duration_seconds: int = PydanticField(default=38, ge=10, le=90)
    notes: Optional[str] = None


class ClipUpdate(BaseModel):
    title: Optional[str] = None
    artist_or_character: Optional[str] = None
    scene_hint: Optional[str] = None
    year: Optional[int] = None
    media_type: Optional[str] = None
    search_query: Optional[str] = None
    media_source: Optional[str] = None
    youtube_video_id: Optional[str] = None
    youtube_title: Optional[str] = None
    youtube_thumbnail: Optional[str] = None
    spotify_track_uri: Optional[str] = None
    spotify_preview_url: Optional[str] = None
    spotify_track_name: Optional[str] = None
    spotify_album_art: Optional[str] = None
    itunes_track_id: Optional[str] = None
    itunes_preview_url: Optional[str] = None
    itunes_track_name: Optional[str] = None
    itunes_artwork_url: Optional[str] = None
    local_file_path: Optional[str] = None
    start_seconds: Optional[int] = PydanticField(default=None, ge=0)
    duration_seconds: Optional[int] = PydanticField(default=None, ge=10, le=90)
    is_called: Optional[bool] = None
    notes: Optional[str] = None


class SessionUpdate(BaseModel):
    active_game_id: Optional[int] = None
    current_clip_id: Optional[int] = None
    clear_current_clip: bool = False
    is_revealed: Optional[bool] = None
    mystery_mode: Optional[bool] = None
    playback_state: Optional[str] = None
    trigger_playback: bool = False


class SessionStateResponse(BaseModel):
    id: int
    active_game_id: Optional[int] = None
    current_clip_id: Optional[int] = None
    is_revealed: bool
    mystery_mode: bool
    playback_state: str
    playback_nonce: int
    updated_at: datetime
    active_game: Optional[GameSummary] = None
    current_clip: Optional[ClipRead] = None
    called_clips: List[ClipRead] = []
