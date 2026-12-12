import random
import socket
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select

from backend.config import settings
from backend.database import get_session
from backend.models import (
    ClipCreate,
    ClipItem,
    ClipRead,
    ClipUpdate,
    Game,
    GameCreate,
    GameDetail,
    GameSession,
    GameSummary,
    SessionStateResponse,
    SessionUpdate,
    utcnow,
)

router = APIRouter(prefix="/api", tags=["games"])

ALLOWED_MEDIA_EXTENSIONS = {".mp3", ".mp4", ".m4a", ".wav", ".ogg", ".webm"}


def _build_game_summary(game: Game, clips: List[ClipItem]) -> GameSummary:
    linked = sum(1 for c in clips if c.media_source != "unlinked")
    called = sum(1 for c in clips if c.is_called)
    return GameSummary(
        id=game.id,
        round_number=game.round_number,
        title=game.title,
        subtitle=game.subtitle,
        theme_color=game.theme_color,
        icon=game.icon,
        description=game.description,
        total_clips=len(clips),
        linked_clips=linked,
        called_clips=called,
    )


def _get_or_create_session(db: Session) -> GameSession:
    gs = db.get(GameSession, 1)
    if gs is None:
        first_game = db.exec(select(Game).order_by(Game.round_number)).first()
        gs = GameSession(
            id=1,
            active_game_id=first_game.id if first_game else None,
            current_clip_id=None,
            is_revealed=False,
            mystery_mode=True,
            playback_state="idle",
            playback_nonce=0,
        )
        db.add(gs)
        db.commit()
        db.refresh(gs)
    return gs


def _hydrate_session(db: Session, gs: GameSession) -> SessionStateResponse:
    active_game_summary: Optional[GameSummary] = None
    called_clips: List[ClipRead] = []

    if gs.active_game_id is not None:
        game = db.get(Game, gs.active_game_id)
        if game:
            clips = db.exec(
                select(ClipItem)
                .where(ClipItem.game_id == game.id)
                .order_by(ClipItem.order_index, ClipItem.id)
            ).all()
            active_game_summary = _build_game_summary(game, clips)
            called = [c for c in clips if c.is_called]
            called.sort(key=lambda c: (c.called_order or 9999, c.id or 0))
            called_clips = [ClipRead.model_validate(c) for c in called]

    current_clip_read: Optional[ClipRead] = None
    if gs.current_clip_id is not None:
        clip = db.get(ClipItem, gs.current_clip_id)
        if clip:
            current_clip_read = ClipRead.model_validate(clip)

    return SessionStateResponse(
        id=gs.id or 1,
        active_game_id=gs.active_game_id,
        current_clip_id=gs.current_clip_id,
        is_revealed=gs.is_revealed,
        mystery_mode=gs.mystery_mode,
        playback_state=gs.playback_state,
        playback_nonce=gs.playback_nonce,
        updated_at=gs.updated_at,
        active_game=active_game_summary,
        current_clip=current_clip_read,
        called_clips=called_clips,
    )


def _list_local_media_files() -> List[dict]:
    media_dir: Path = settings.resolved_media_dir()
    if not media_dir.exists():
        return []
    files = []
    for path in sorted(media_dir.iterdir()):
        if path.is_file() and path.suffix.lower() in ALLOWED_MEDIA_EXTENSIONS:
            ext = path.suffix.lower()
            is_video = ext in {".mp4", ".webm"}
            files.append(
                {
                    "filename": path.name,
                    "url": f"/media/{path.name}",
                    "media_kind": "video" if is_video else "audio",
                    "size_bytes": path.stat().st_size,
                }
            )
    return files


def _detect_lan_ip() -> Optional[str]:
    for target in (("8.8.8.8", 80), ("1.1.1.1", 80), ("192.168.1.1", 80)):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
                s.settimeout(0.5)
                s.connect(target)
                ip = s.getsockname()[0]
                if ip and not ip.startswith("127."):
                    return ip
        except OSError:
            continue
    try:
        ip = socket.gethostbyname(socket.gethostname())
        if ip and not ip.startswith("127."):
            return ip
    except OSError:
        pass
    return None


def _resolve_lan_url(lan_ip: Optional[str]) -> Optional[str]:
    if settings.public_base_url.strip():
        return settings.public_base_url.strip().rstrip("/")
    if lan_ip:
        return f"http://{lan_ip}:{settings.port}"
    return None


@router.get("/health")
def health_check(db: Session = Depends(get_session)):
    games = db.exec(select(Game)).all()
    clips = db.exec(select(ClipItem)).all()
    local_files = _list_local_media_files()
    lan_ip = _detect_lan_ip()
    return {
        "status": "ok",
        "games_count": len(games),
        "clips_count": len(clips),
        "youtube_configured": settings.youtube_configured,
        "spotify_configured": settings.spotify_configured,
        "local_media_count": len(local_files),
        "default_clip_duration": settings.default_clip_duration,
        "lan_ip": lan_ip,
        "lan_url": _resolve_lan_url(lan_ip),
    }


@router.get("/network")
def network_info():
    lan_ip = _detect_lan_ip()
    return {
        "lan_ip": lan_ip,
        "port": settings.port,
        "lan_url": _resolve_lan_url(lan_ip),
    }


@router.get("/media/local")
def list_local_media():
    files = _list_local_media_files()
    return {
        "media_dir": str(settings.resolved_media_dir()),
        "files": files,
    }


@router.get("/games", response_model=List[GameSummary])
def list_games(db: Session = Depends(get_session)):
    games = db.exec(select(Game).order_by(Game.round_number, Game.id)).all()
    summaries: List[GameSummary] = []
    for game in games:
        clips = db.exec(
            select(ClipItem).where(ClipItem.game_id == game.id)
        ).all()
        summaries.append(_build_game_summary(game, clips))
    return summaries


@router.get("/games/{game_id}", response_model=GameDetail)
def get_game(game_id: int, db: Session = Depends(get_session)):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id == game_id)
        .order_by(ClipItem.order_index, ClipItem.id)
    ).all()
    summary = _build_game_summary(game, clips)
    return GameDetail(
        **summary.model_dump(),
        clips=[ClipRead.model_validate(c) for c in clips],
    )


@router.post("/games", response_model=GameSummary, status_code=201)
def create_game(payload: GameCreate, db: Session = Depends(get_session)):
    existing = db.exec(select(Game)).all()
    next_round = payload.round_number or (
        max((g.round_number for g in existing), default=0) + 1
    )
    game = Game(
        round_number=next_round,
        title=payload.title,
        subtitle=payload.subtitle,
        theme_color=payload.theme_color,
        icon=payload.icon,
        description=payload.description,
    )
    db.add(game)
    db.commit()
    db.refresh(game)
    return _build_game_summary(game, [])


@router.post("/games/{game_id}/clips", response_model=ClipRead, status_code=201)
def add_clip(game_id: int, payload: ClipCreate, db: Session = Depends(get_session)):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    existing = db.exec(
        select(ClipItem).where(ClipItem.game_id == game_id)
    ).all()
    next_order = max((c.order_index for c in existing), default=0) + 1

    search_query = payload.search_query or f"{payload.artist_or_character} {payload.title}"
    media_source = payload.media_source
    if media_source == "unlinked":
        if payload.youtube_video_id:
            media_source = "youtube"
        elif payload.itunes_preview_url:
            media_source = "itunes"
        elif payload.spotify_track_uri or payload.spotify_preview_url:
            media_source = "spotify"
        elif payload.local_file_path:
            media_source = "local"

    clip = ClipItem(
        game_id=game_id,
        order_index=next_order,
        title=payload.title,
        artist_or_character=payload.artist_or_character,
        scene_hint=payload.scene_hint,
        year=payload.year,
        media_type=payload.media_type,
        search_query=search_query,
        media_source=media_source,
        youtube_video_id=payload.youtube_video_id,
        youtube_title=payload.youtube_title,
        youtube_thumbnail=payload.youtube_thumbnail,
        spotify_track_uri=payload.spotify_track_uri,
        spotify_preview_url=payload.spotify_preview_url,
        spotify_track_name=payload.spotify_track_name,
        spotify_album_art=payload.spotify_album_art,
        itunes_track_id=payload.itunes_track_id,
        itunes_preview_url=payload.itunes_preview_url,
        itunes_track_name=payload.itunes_track_name,
        itunes_artwork_url=payload.itunes_artwork_url,
        local_file_path=payload.local_file_path,
        start_seconds=payload.start_seconds,
        duration_seconds=payload.duration_seconds,
        notes=payload.notes,
    )
    db.add(clip)
    db.commit()
    db.refresh(clip)
    return ClipRead.model_validate(clip)


@router.patch("/clips/{clip_id}", response_model=ClipRead)
def update_clip(clip_id: int, payload: ClipUpdate, db: Session = Depends(get_session)):
    clip = db.get(ClipItem, clip_id)
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")

    update_data = payload.model_dump(exclude_unset=True)

    # Handle called flag transitions cleanly
    if "is_called" in update_data:
        new_called = update_data["is_called"]
        if new_called and not clip.is_called:
            siblings = db.exec(
                select(ClipItem).where(
                    ClipItem.game_id == clip.game_id, ClipItem.is_called == True  # noqa: E712
                )
            ).all()
            next_order = max((c.called_order or 0 for c in siblings), default=0) + 1
            clip.called_at = utcnow()
            clip.called_order = next_order
        elif not new_called:
            clip.called_at = None
            clip.called_order = None

    for field, value in update_data.items():
        setattr(clip, field, value)

    db.add(clip)
    db.commit()
    db.refresh(clip)
    return ClipRead.model_validate(clip)


@router.delete("/clips/{clip_id}")
def delete_clip(clip_id: int, db: Session = Depends(get_session)):
    clip = db.get(ClipItem, clip_id)
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")

    gs = _get_or_create_session(db)
    if gs.current_clip_id == clip_id:
        gs.current_clip_id = None
        gs.is_revealed = False
        gs.updated_at = utcnow()
        db.add(gs)

    db.delete(clip)
    db.commit()
    return {"deleted": True, "clip_id": clip_id}


@router.post("/games/{game_id}/call/{clip_id}", response_model=SessionStateResponse)
def call_clip(
    game_id: int,
    clip_id: int,
    auto_play: bool = Query(default=False),
    db: Session = Depends(get_session),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    clip = db.get(ClipItem, clip_id)
    if not clip or clip.game_id != game_id:
        raise HTTPException(status_code=404, detail="Clip not found in game")

    if not clip.is_called:
        siblings = db.exec(
            select(ClipItem).where(
                ClipItem.game_id == game_id, ClipItem.is_called == True  # noqa: E712
            )
        ).all()
        next_order = max((c.called_order or 0 for c in siblings), default=0) + 1
        clip.is_called = True
        clip.called_at = utcnow()
        clip.called_order = next_order
        db.add(clip)

    gs = _get_or_create_session(db)
    gs.active_game_id = game_id
    gs.current_clip_id = clip_id
    gs.is_revealed = False
    if auto_play:
        gs.playback_state = "playing"
        gs.playback_nonce += 1
    else:
        gs.playback_state = "idle"
    gs.updated_at = utcnow()
    db.add(gs)
    db.commit()
    db.refresh(gs)
    return _hydrate_session(db, gs)


@router.post("/games/{game_id}/next-random", response_model=SessionStateResponse)
def next_random_clip(
    game_id: int,
    mark_called: bool = Query(default=True),
    prefer_linked: bool = Query(default=False),
    db: Session = Depends(get_session),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")

    uncalled = db.exec(
        select(ClipItem).where(
            ClipItem.game_id == game_id, ClipItem.is_called == False  # noqa: E712
        )
    ).all()
    if not uncalled:
        raise HTTPException(
            status_code=409,
            detail="All clips in this round have already been called. Reset the round to play again.",
        )

    pool = uncalled
    if prefer_linked:
        linked_uncalled = [c for c in uncalled if c.media_source != "unlinked"]
        if linked_uncalled:
            pool = linked_uncalled

    chosen = random.choice(pool)

    if mark_called:
        already_called = db.exec(
            select(ClipItem).where(
                ClipItem.game_id == game_id, ClipItem.is_called == True  # noqa: E712
            )
        ).all()
        next_order = max((c.called_order or 0 for c in already_called), default=0) + 1
        chosen.is_called = True
        chosen.called_at = utcnow()
        chosen.called_order = next_order
        db.add(chosen)

    gs = _get_or_create_session(db)
    gs.active_game_id = game_id
    gs.current_clip_id = chosen.id
    gs.is_revealed = False
    gs.playback_state = "idle"
    gs.updated_at = utcnow()
    db.add(gs)
    db.commit()
    db.refresh(gs)
    return _hydrate_session(db, gs)


@router.post("/games/{game_id}/reset", response_model=GameDetail)
def reset_game_round(game_id: int, db: Session = Depends(get_session)):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")

    clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id == game_id)
        .order_by(ClipItem.order_index, ClipItem.id)
    ).all()
    for clip in clips:
        clip.is_called = False
        clip.called_at = None
        clip.called_order = None
        db.add(clip)

    gs = _get_or_create_session(db)
    if gs.active_game_id == game_id:
        gs.is_revealed = False
        gs.playback_state = "idle"
        gs.updated_at = utcnow()
        db.add(gs)

    db.commit()
    return get_game(game_id, db)


@router.get("/session", response_model=SessionStateResponse)
def get_live_session(db: Session = Depends(get_session)):
    gs = _get_or_create_session(db)
    return _hydrate_session(db, gs)


@router.patch("/session", response_model=SessionStateResponse)
def update_live_session(
    payload: SessionUpdate, db: Session = Depends(get_session)
):
    gs = _get_or_create_session(db)

    if payload.active_game_id is not None:
        game = db.get(Game, payload.active_game_id)
        if not game:
            raise HTTPException(status_code=404, detail="Active game not found")
        gs.active_game_id = payload.active_game_id

    if payload.clear_current_clip:
        gs.current_clip_id = None
        gs.is_revealed = False
    elif payload.current_clip_id is not None:
        clip = db.get(ClipItem, payload.current_clip_id)
        if not clip:
            raise HTTPException(status_code=404, detail="Clip not found")
        gs.current_clip_id = payload.current_clip_id
        gs.active_game_id = clip.game_id

    if payload.is_revealed is not None:
        gs.is_revealed = payload.is_revealed
    if payload.mystery_mode is not None:
        gs.mystery_mode = payload.mystery_mode
    if payload.playback_state is not None:
        gs.playback_state = payload.playback_state
    if payload.trigger_playback:
        gs.playback_nonce += 1

    gs.updated_at = utcnow()
    db.add(gs)
    db.commit()
    db.refresh(gs)
    return _hydrate_session(db, gs)
