import html
import time
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select

from backend.config import settings
from backend.database import get_session
from backend.models import ClipItem, Game

router = APIRouter(prefix="/api", tags=["search"])

YOUTUBE_SEARCH_URL = "https://www.googleapis.com/youtube/v3/search"
SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token"
SPOTIFY_SEARCH_URL = "https://api.spotify.com/v1/search"
ITUNES_SEARCH_URL = "https://itunes.apple.com/search"

# Simple in-memory token cache for Spotify Client Credentials OAuth flow
_spotify_token_cache: Dict[str, Any] = {
    "access_token": None,
    "expires_at": 0.0,
}


async def _search_youtube_api(query: str, max_results: int = 8) -> List[Dict[str, Any]]:
    if not settings.youtube_configured:
        raise HTTPException(
            status_code=503,
            detail={
                "configured": False,
                "provider": "youtube",
                "error": "YOUTUBE_API_KEY is not configured on the server.",
                "hint": "Set YOUTUBE_API_KEY in your .env file and restart the container, or paste any YouTube video URL/ID directly in the Manual tab.",
            },
        )

    params = {
        "part": "snippet",
        "type": "video",
        "videoEmbeddable": "true",
        "safeSearch": "moderate",
        "maxResults": max(1, min(max_results, 15)),
        "q": query,
        "key": settings.youtube_api_key,
    }

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(YOUTUBE_SEARCH_URL, params=params)
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "configured": True,
                "provider": "youtube",
                "error": f"Failed to reach YouTube Data API: {exc}",
            },
        ) from exc

    if resp.status_code != 200:
        err_msg = "YouTube Data API returned an error."
        try:
            body = resp.json()
            err_msg = body.get("error", {}).get("message", err_msg)
        except Exception:
            pass
        raise HTTPException(
            status_code=502 if resp.status_code >= 500 else resp.status_code,
            detail={
                "configured": True,
                "provider": "youtube",
                "error": err_msg,
            },
        )

    data = resp.json()
    results: List[Dict[str, Any]] = []
    for item in data.get("items", []):
        video_id = item.get("id", {}).get("videoId")
        snippet = item.get("snippet", {})
        if not video_id:
            continue
        thumbnails = snippet.get("thumbnails", {})
        thumb_url = (
            thumbnails.get("high", {}).get("url")
            or thumbnails.get("medium", {}).get("url")
            or thumbnails.get("default", {}).get("url")
            or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
        )
        results.append(
            {
                "video_id": video_id,
                "title": html.unescape(snippet.get("title", "")),
                "channel_title": html.unescape(snippet.get("channelTitle", "")),
                "description": html.unescape(snippet.get("description", "")),
                "thumbnail": thumb_url,
                "published_at": snippet.get("publishedAt"),
                "embed_url": f"https://www.youtube.com/embed/{video_id}",
            }
        )
    return results


async def _get_spotify_access_token() -> str:
    now = time.time()
    cached_token = _spotify_token_cache.get("access_token")
    if cached_token and now < _spotify_token_cache.get("expires_at", 0.0) - 60:
        return cached_token

    if not settings.spotify_configured:
        raise HTTPException(
            status_code=503,
            detail={
                "configured": False,
                "provider": "spotify",
                "error": "SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET are not configured on the server.",
                "hint": "Add your Spotify Developer credentials to .env to search Spotify tracks.",
            },
        )

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                SPOTIFY_TOKEN_URL,
                data={"grant_type": "client_credentials"},
                auth=(settings.spotify_client_id, settings.spotify_client_secret),
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "configured": True,
                "provider": "spotify",
                "error": f"Failed to reach Spotify OAuth service: {exc}",
            },
        ) from exc

    if resp.status_code != 200:
        err_msg = "Spotify authentication failed. Check SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET."
        try:
            err_msg = resp.json().get("error_description", err_msg)
        except Exception:
            pass
        raise HTTPException(
            status_code=502 if resp.status_code >= 500 else 401,
            detail={
                "configured": True,
                "provider": "spotify",
                "error": err_msg,
            },
        )

    token_data = resp.json()
    access_token = token_data["access_token"]
    expires_in = int(token_data.get("expires_in", 3600))
    _spotify_token_cache["access_token"] = access_token
    _spotify_token_cache["expires_at"] = now + expires_in
    return access_token


@router.get("/search/youtube")
async def search_youtube(
    q: str = Query(..., min_length=1, description="Search query for YouTube videos"),
    max_results: int = Query(default=8, ge=1, le=15),
):
    results = await _search_youtube_api(q, max_results=max_results)
    return {
        "provider": "youtube",
        "query": q,
        "count": len(results),
        "results": results,
    }


@router.get("/search/spotify")
async def search_spotify(
    q: str = Query(..., min_length=1, description="Search query for Spotify tracks"),
    limit: int = Query(default=8, ge=1, le=15),
):
    token = await _get_spotify_access_token()
    params = {"q": q, "type": "track", "limit": limit}

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                SPOTIFY_SEARCH_URL,
                params=params,
                headers={"Authorization": f"Bearer {token}"},
            )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "configured": True,
                "provider": "spotify",
                "error": f"Failed to reach Spotify Web API: {exc}",
            },
        ) from exc

    if resp.status_code == 401:
        # Clear cached token and retry once
        _spotify_token_cache["access_token"] = None
        token = await _get_spotify_access_token()
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                SPOTIFY_SEARCH_URL,
                params=params,
                headers={"Authorization": f"Bearer {token}"},
            )

    if resp.status_code != 200:
        err_msg = "Spotify search API returned an error."
        try:
            err_msg = resp.json().get("error", {}).get("message", err_msg)
        except Exception:
            pass
        raise HTTPException(
            status_code=502 if resp.status_code >= 500 else resp.status_code,
            detail={
                "configured": True,
                "provider": "spotify",
                "error": err_msg,
            },
        )

    tracks = resp.json().get("tracks", {}).get("items", [])
    results = []
    for track in tracks:
        album = track.get("album", {})
        images = album.get("images", [])
        album_art = images[0]["url"] if images else None
        artists = ", ".join(a.get("name", "") for a in track.get("artists", []))
        results.append(
            {
                "track_id": track.get("id"),
                "uri": track.get("uri"),
                "name": track.get("name"),
                "artists": artists,
                "album": album.get("name", ""),
                "album_art": album_art,
                "preview_url": track.get("preview_url"),
                "duration_ms": track.get("duration_ms", 0),
                "external_url": track.get("external_urls", {}).get("spotify"),
            }
        )

    return {
        "provider": "spotify",
        "query": q,
        "count": len(results),
        "results": results,
    }


async def _search_itunes_api(
    query: str, media: str = "music", limit: int = 8
) -> List[Dict[str, Any]]:
    entity = "movie" if media == "movie" else "song"
    params = {
        "term": query,
        "media": "movie" if media == "movie" else "music",
        "entity": entity,
        "country": "US",
        "limit": max(1, min(limit, 15)),
    }
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(ITUNES_SEARCH_URL, params=params)
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "configured": True,
                "provider": "itunes",
                "error": f"Failed to reach Apple iTunes Search API: {exc}",
            },
        ) from exc

    if resp.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail={
                "configured": True,
                "provider": "itunes",
                "error": f"Apple iTunes Search API returned HTTP {resp.status_code}.",
            },
        )

    items = resp.json().get("results", [])
    results: List[Dict[str, Any]] = []
    for item in items:
        preview_url = item.get("previewUrl")
        if not preview_url:
            continue
        artwork = item.get("artworkUrl100") or item.get("artworkUrl60")
        if artwork and "100x100bb" in artwork:
            artwork = artwork.replace("100x100bb", "600x600bb")
        results.append(
            {
                "track_id": str(item.get("trackId", "")),
                "name": item.get("trackName", ""),
                "artist": item.get("artistName", ""),
                "album": item.get("collectionName", ""),
                "artwork_url": artwork,
                "preview_url": preview_url,
                "kind": item.get("kind", entity),
                "release_date": item.get("releaseDate"),
                "duration_ms": item.get("trackTimeMillis", 0),
                "is_video": preview_url.lower().endswith((".m4v", ".mp4")),
            }
        )
    return results


@router.get("/search/itunes")
async def search_itunes(
    q: str = Query(..., min_length=1, description="Search query for Apple iTunes"),
    media: str = Query(default="music", pattern="^(music|movie)$"),
    limit: int = Query(default=8, ge=1, le=15),
):
    results = await _search_itunes_api(q, media=media, limit=limit)
    return {
        "provider": "itunes",
        "media": media,
        "query": q,
        "count": len(results),
        "results": results,
    }


@router.post("/games/{game_id}/auto-resolve-itunes")
async def auto_resolve_game_itunes(
    game_id: int,
    overwrite: bool = Query(default=False),
    db: Session = Depends(get_session),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")

    clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id == game_id)
        .order_by(ClipItem.order_index, ClipItem.id)
    ).all()

    resolved_count = 0
    skipped_count = 0
    failed_count = 0
    item_results: List[Dict[str, Any]] = []

    for clip in clips:
        if not overwrite and clip.media_source != "unlinked":
            skipped_count += 1
            item_results.append(
                {
                    "clip_id": clip.id,
                    "title": clip.title,
                    "status": "skipped",
                    "media_source": clip.media_source,
                }
            )
            continue

        media_kind = "movie" if clip.media_type == "movie" else "music"
        clean_query = (
            f"{clip.title} {clip.artist_or_character}"
            if clip.media_type == "song"
            else clip.title.split("(")[0].strip()
        )
        try:
            matches = await _search_itunes_api(clean_query, media=media_kind, limit=3)
            if matches:
                top = matches[0]
                clip.itunes_track_id = top["track_id"]
                clip.itunes_preview_url = top["preview_url"]
                clip.itunes_track_name = f"{top['name']} — {top['artist']}"
                clip.itunes_artwork_url = top["artwork_url"]
                clip.media_source = "itunes"
                clip.start_seconds = 0
                clip.duration_seconds = 30
                db.add(clip)
                resolved_count += 1
                item_results.append(
                    {
                        "clip_id": clip.id,
                        "title": clip.title,
                        "status": "resolved",
                        "track_name": clip.itunes_track_name,
                        "preview_url": clip.itunes_preview_url,
                    }
                )
            else:
                failed_count += 1
                item_results.append(
                    {"clip_id": clip.id, "title": clip.title, "status": "no_match"}
                )
        except HTTPException as exc:
            failed_count += 1
            item_results.append(
                {
                    "clip_id": clip.id,
                    "title": clip.title,
                    "status": "error",
                    "error": str(exc.detail),
                }
            )

    db.commit()
    return {
        "game_id": game_id,
        "game_title": game.title,
        "resolved_count": resolved_count,
        "skipped_count": skipped_count,
        "failed_count": failed_count,
        "results": item_results,
    }


@router.post("/games/{game_id}/auto-resolve")
async def auto_resolve_game_clips(
    game_id: int,
    overwrite: bool = Query(default=False),
    db: Session = Depends(get_session),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")

    if not settings.youtube_configured:
        raise HTTPException(
            status_code=503,
            detail={
                "configured": False,
                "provider": "youtube",
                "error": "YOUTUBE_API_KEY is not configured. Auto-resolve requires a YouTube Data API v3 key.",
                "hint": "Set YOUTUBE_API_KEY in .env or link clips manually via YouTube URL, Spotify, or local /app/media files.",
            },
        )

    clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id == game_id)
        .order_by(ClipItem.order_index, ClipItem.id)
    ).all()

    resolved_count = 0
    skipped_count = 0
    failed_count = 0
    item_results: List[Dict[str, Any]] = []

    for clip in clips:
        if not overwrite and clip.media_source != "unlinked":
            skipped_count += 1
            item_results.append(
                {
                    "clip_id": clip.id,
                    "title": clip.title,
                    "status": "skipped",
                    "media_source": clip.media_source,
                }
            )
            continue

        try:
            matches = await _search_youtube_api(clip.search_query, max_results=1)
            if matches:
                top = matches[0]
                clip.youtube_video_id = top["video_id"]
                clip.youtube_title = top["title"]
                clip.youtube_thumbnail = top["thumbnail"]
                clip.media_source = "youtube"
                db.add(clip)
                resolved_count += 1
                item_results.append(
                    {
                        "clip_id": clip.id,
                        "title": clip.title,
                        "status": "resolved",
                        "video_id": top["video_id"],
                        "youtube_title": top["title"],
                    }
                )
            else:
                failed_count += 1
                item_results.append(
                    {
                        "clip_id": clip.id,
                        "title": clip.title,
                        "status": "no_match",
                    }
                )
        except HTTPException as exc:
            failed_count += 1
            err_detail: Optional[Any] = exc.detail
            item_results.append(
                {
                    "clip_id": clip.id,
                    "title": clip.title,
                    "status": "error",
                    "error": err_detail.get("error")
                    if isinstance(err_detail, dict)
                    else str(err_detail),
                }
            )
            # Stop early on quota/auth errors to avoid hammering the API
            if exc.status_code in (401, 403):
                break

    db.commit()
    return {
        "game_id": game_id,
        "game_title": game.title,
        "resolved_count": resolved_count,
        "skipped_count": skipped_count,
        "failed_count": failed_count,
        "results": item_results,
    }
