import json
from pathlib import Path
from typing import Any, Dict, Generator

from sqlalchemy import text
from sqlmodel import Session, SQLModel, create_engine, select

from backend.config import settings
from backend.models import ClipItem, Game, GameSession
from backend.seed_data import SEED_GAMES

db_url = settings.resolved_database_url()
connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
engine = create_engine(db_url, echo=False, connect_args=connect_args)


def create_db_and_tables() -> None:
    SQLModel.metadata.create_all(engine)
    # Lightweight idempotent SQLite column migration for newly added iTunes fields
    if db_url.startswith("sqlite"):
        with engine.begin() as conn:
            cols = {
                row[1]
                for row in conn.execute(text("PRAGMA table_info(clipitem)")).fetchall()
            }
            for col_name in (
                "itunes_track_id",
                "itunes_preview_url",
                "itunes_track_name",
                "itunes_artwork_url",
            ):
                if col_name not in cols:
                    conn.execute(
                        text(f"ALTER TABLE clipitem ADD COLUMN {col_name} VARCHAR")
                    )


def _load_seed_media_defaults() -> Dict[str, Dict[str, Any]]:
    media_file = Path(__file__).resolve().parent / "seed_media.json"
    if not media_file.exists():
        return {}
    try:
        return json.loads(media_file.read_text(encoding="utf-8"))
    except Exception:
        return {}


def seed_database() -> None:
    media_defaults = _load_seed_media_defaults()
    with Session(engine) as session:
        existing_games = session.exec(select(Game)).all()
        if not existing_games:
            first_game_id = None
            first_clip_id = None
            for game_data in SEED_GAMES:
                game = Game(
                    round_number=game_data["round_number"],
                    title=game_data["title"],
                    subtitle=game_data["subtitle"],
                    theme_color=game_data["theme_color"],
                    icon=game_data["icon"],
                    description=game_data["description"],
                )
                session.add(game)
                session.flush()
                if first_game_id is None:
                    first_game_id = game.id

                for idx, clip_data in enumerate(game_data["clips"], start=1):
                    key = f"{game_data['round_number']}::{clip_data['title']}"
                    preset = media_defaults.get(key, {})
                    duration = preset.get(
                        "duration_seconds",
                        clip_data.get(
                            "duration_seconds", settings.default_clip_duration
                        ),
                    )
                    clip = ClipItem(
                        game_id=game.id,
                        order_index=idx,
                        title=clip_data["title"],
                        artist_or_character=clip_data["artist_or_character"],
                        scene_hint=clip_data.get("scene_hint"),
                        year=clip_data.get("year", 1990),
                        media_type=clip_data.get("media_type", "song"),
                        search_query=clip_data["search_query"],
                        media_source=preset.get(
                            "media_source", clip_data.get("media_source", "unlinked")
                        ),
                        youtube_video_id=preset.get(
                            "youtube_video_id", clip_data.get("youtube_video_id")
                        ),
                        youtube_title=preset.get(
                            "youtube_title", clip_data.get("youtube_title")
                        ),
                        youtube_thumbnail=preset.get(
                            "youtube_thumbnail", clip_data.get("youtube_thumbnail")
                        ),
                        itunes_track_id=preset.get(
                            "itunes_track_id", clip_data.get("itunes_track_id")
                        ),
                        itunes_preview_url=preset.get(
                            "itunes_preview_url", clip_data.get("itunes_preview_url")
                        ),
                        itunes_track_name=preset.get(
                            "itunes_track_name", clip_data.get("itunes_track_name")
                        ),
                        itunes_artwork_url=preset.get(
                            "itunes_artwork_url", clip_data.get("itunes_artwork_url")
                        ),
                        start_seconds=preset.get(
                            "start_seconds", clip_data.get("start_seconds", 30)
                        ),
                        duration_seconds=duration,
                    )
                    session.add(clip)
                    session.flush()
                    if first_clip_id is None:
                        first_clip_id = clip.id

            game_session = GameSession(
                id=1,
                active_game_id=first_game_id,
                current_clip_id=first_clip_id,
                is_revealed=False,
                mystery_mode=True,
                playback_state="idle",
                playback_nonce=0,
            )
            session.add(game_session)
            session.commit()
        else:
            existing_session = session.get(GameSession, 1)
            if not existing_session:
                first_game = session.exec(
                    select(Game).order_by(Game.round_number)
                ).first()
                first_clip = None
                if first_game:
                    first_clip = session.exec(
                        select(ClipItem)
                        .where(ClipItem.game_id == first_game.id)
                        .order_by(ClipItem.order_index)
                    ).first()
                session.add(
                    GameSession(
                        id=1,
                        active_game_id=first_game.id if first_game else None,
                        current_clip_id=first_clip.id if first_clip else None,
                        is_revealed=False,
                        mystery_mode=True,
                        playback_state="idle",
                        playback_nonce=0,
                    )
                )
                session.commit()


def get_session() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session
