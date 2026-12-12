import hashlib
import random
import secrets
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select

from backend.database import get_session
from backend.models import ClipItem, Game

router = APIRouter(prefix="/api", tags=["cards"])


def _seed_to_int(seed_str: str) -> int:
    digest = hashlib.sha256(seed_str.encode("utf-8")).hexdigest()
    return int(digest[:16], 16)


def _winning_lines(grid_size: int) -> List[List[int]]:
    lines: List[List[int]] = []
    # Rows
    for r in range(grid_size):
        lines.append([r * grid_size + c for c in range(grid_size)])
    # Columns
    for c in range(grid_size):
        lines.append([r * grid_size + c for r in range(grid_size)])
    # Diagonals
    lines.append([i * grid_size + i for i in range(grid_size)])
    lines.append([i * grid_size + (grid_size - 1 - i) for i in range(grid_size)])
    return lines


def _build_single_card(
    game: Game,
    game_clips: List[ClipItem],
    all_other_clips: List[ClipItem],
    card_code: str,
    grid_size: int = 5,
    pool_mode: str = "auto",
) -> Dict[str, Any]:
    rng = random.Random(_seed_to_int(card_code))
    total_cells = grid_size * grid_size
    has_free_center = grid_size == 5
    center_idx = 12 if has_free_center else -1
    needed = total_cells - (1 if has_free_center else 0)

    active_pool = list(game_clips)
    other_pool = list(all_other_clips)
    rng.shuffle(active_pool)
    rng.shuffle(other_pool)

    # Select items for the card
    chosen_cells: List[Optional[Tuple[ClipItem, bool]]] = [None] * total_cells

    if pool_mode == "all_games":
        combined = [(c, c.game_id == game.id) for c in active_pool + other_pool]
        rng.shuffle(combined)
        selected = combined[:needed]
        ptr = 0
        for idx in range(total_cells):
            if idx == center_idx:
                continue
            chosen_cells[idx] = selected[ptr]
            ptr += 1
    elif len(active_pool) >= needed:
        selected = [(c, True) for c in active_pool[:needed]]
        ptr = 0
        for idx in range(total_cells):
            if idx == center_idx:
                continue
            chosen_cells[idx] = selected[ptr]
            ptr += 1
    else:
        # When an active round has 15-16 clips and we're generating a 5x5 card (24 squares + FREE),
        # place active-game clips across at least 3 guaranteed winnable center/diagonal lines first,
        # then fill the remaining cells with festive bonus squares from other rounds so every
        # 5x5 card has 24 unique squares and guaranteed winnable lines within the active round!
        active_items = [(c, True) for c in active_pool]
        bonus_needed = max(0, needed - len(active_items))
        bonus_items = [(c, False) for c in other_pool[:bonus_needed]]

        # Priority indices: pick 2-3 random lines through the center (or general lines) to pack active items
        all_lines = _winning_lines(grid_size)
        center_lines = [line for line in all_lines if center_idx in line] if has_free_center else all_lines
        rng.shuffle(center_lines)

        priority_positions: List[int] = []
        for line in center_lines:
            for pos in line:
                if pos != center_idx and pos not in priority_positions:
                    priority_positions.append(pos)

        remaining_positions = [
            i for i in range(total_cells) if i != center_idx and i not in priority_positions
        ]
        rng.shuffle(remaining_positions)

        ordered_positions = priority_positions + remaining_positions
        # Place active items in priority positions (shuffled among themselves so cards look diverse)
        active_slots = ordered_positions[: len(active_items)]
        bonus_slots = ordered_positions[len(active_items) : len(active_items) + len(bonus_items)]
        rng.shuffle(active_slots)
        rng.shuffle(bonus_slots)

        for pos, item in zip(active_slots, active_items):
            chosen_cells[pos] = item
        for pos, item in zip(bonus_slots, bonus_items):
            chosen_cells[pos] = item

    cells_payload: List[Dict[str, Any]] = []
    for idx in range(total_cells):
        row = idx // grid_size
        col = idx % grid_size
        if idx == center_idx:
            cells_payload.append(
                {
                    "index": idx,
                    "row": row,
                    "col": col,
                    "is_free": True,
                    "clip_id": None,
                    "title": "FREE SPACE",
                    "artist_or_character": "Holiday Bonus Star",
                    "media_type": "free",
                    "year": None,
                    "from_active_game": True,
                    "is_called": True,
                }
            )
            continue

        entry = chosen_cells[idx]
        if entry is None:
            cells_payload.append(
                {
                    "index": idx,
                    "row": row,
                    "col": col,
                    "is_free": True,
                    "clip_id": None,
                    "title": "FREE SPACE",
                    "artist_or_character": "Holiday Bonus",
                    "media_type": "free",
                    "year": None,
                    "from_active_game": True,
                    "is_called": True,
                }
            )
        else:
            clip, is_from_active = entry
            cells_payload.append(
                {
                    "index": idx,
                    "row": row,
                    "col": col,
                    "is_free": False,
                    "clip_id": clip.id,
                    "title": clip.title,
                    "artist_or_character": clip.artist_or_character,
                    "media_type": clip.media_type,
                    "year": clip.year,
                    "from_active_game": is_from_active,
                    "is_called": clip.is_called,
                }
            )

    # Check if card currently has a verified bingo based on called clips
    called_indices = {c["index"] for c in cells_payload if c["is_free"] or c["is_called"]}
    winning = [
        line for line in _winning_lines(grid_size) if all(i in called_indices for i in line)
    ]

    return {
        "card_code": card_code,
        "game_id": game.id,
        "round_number": game.round_number,
        "game_title": game.title,
        "grid_size": grid_size,
        "pool_mode": pool_mode,
        "has_bingo": len(winning) > 0,
        "winning_lines": winning,
        "cells": cells_payload,
    }


@router.get("/games/{game_id}/cards")
def generate_bingo_cards(
    game_id: int,
    count: int = Query(default=4, ge=1, le=36),
    seed: Optional[str] = Query(default=None),
    grid_size: int = Query(default=5, ge=4, le=5),
    pool_mode: str = Query(default="auto", pattern="^(auto|all_games)$"),
    db: Session = Depends(get_session),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")

    game_clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id == game_id)
        .order_by(ClipItem.order_index, ClipItem.id)
    ).all()
    other_clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id != game_id)
        .order_by(ClipItem.game_id, ClipItem.order_index, ClipItem.id)
    ).all()

    if not game_clips:
        raise HTTPException(
            status_code=400, detail="This game has no clips to build Bingo cards."
        )

    cards = []
    base_seed = seed.strip() if seed and seed.strip() else None

    for idx in range(count):
        if base_seed:
            card_code = base_seed if count == 1 else f"{base_seed}-{idx + 1}"
        else:
            token = secrets.token_hex(2).upper()
            card_code = f"R{game.round_number}-{token}"
        cards.append(
            _build_single_card(
                game=game,
                game_clips=game_clips,
                all_other_clips=other_clips,
                card_code=card_code,
                grid_size=grid_size,
                pool_mode=pool_mode,
            )
        )

    return {
        "game_id": game.id,
        "round_number": game.round_number,
        "game_title": game.title,
        "grid_size": grid_size,
        "pool_mode": pool_mode,
        "count": len(cards),
        "cards": cards,
    }


@router.get("/games/{game_id}/verify-card")
def verify_bingo_card(
    game_id: int,
    card_code: str = Query(..., min_length=1),
    grid_size: int = Query(default=5, ge=4, le=5),
    pool_mode: str = Query(default="auto", pattern="^(auto|all_games)$"),
    db: Session = Depends(get_session),
):
    game = db.get(Game, game_id)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")

    game_clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id == game_id)
        .order_by(ClipItem.order_index, ClipItem.id)
    ).all()
    other_clips = db.exec(
        select(ClipItem)
        .where(ClipItem.game_id != game_id)
        .order_by(ClipItem.game_id, ClipItem.order_index, ClipItem.id)
    ).all()

    card = _build_single_card(
        game=game,
        game_clips=game_clips,
        all_other_clips=other_clips,
        card_code=card_code.strip(),
        grid_size=grid_size,
        pool_mode=pool_mode,
    )
    return card
