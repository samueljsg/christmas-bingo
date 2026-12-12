# Holiday Song & Movie Bingo

Self-hosted, Dockerized **Holiday Song & Movie Bingo** web application with an interactive **Host Dashboard**, synced **Big-Screen Player View**, **Mystery Mode Spoiler Shield**, **Printable & Mobile QR 5x5 Bingo Cards**, and 5 pre-seeded holiday rounds (**80 classic songs & movie clips**).

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` and optionally add your YouTube / Spotify API keys:

```bash
cp .env.example .env
```

2. Build and launch on port `8080`:

```bash
docker compose up --build -d
```

3. Open in your browser:
- **Host Dashboard:** `http://localhost:8080/`
- **Big-Screen Player View (TV / Projector):** `http://localhost:8080/big-screen`
- **Mobile Player Bingo Card (Round 1–5):** `http://localhost:8080/play/1` (also accessible via QR code in the app)
- **API Docs / Health Check:** `http://localhost:8080/docs` and `http://localhost:8080/api/health`

## Pre-Seeded 5-Game Pack (80 Clips)
1. **Round 1:** Classic Crooners & Golden Age Cinema
2. **Round 2:** 80s & 90s Nostalgia Hits & Blockbusters
3. **Round 3:** Modern Holiday Pop & 2000s Favorites
4. **Round 4:** Rock, Soul & Comedy Chaos
5. **Round 5:** Ultimate Holiday Mashup Finale

## Media Sources
- **YouTube Data API v3 + IFrame Player API:** Set `YOUTUBE_API_KEY` in `.env` for live search and one-click **Auto-Resolve YouTube** per round, or paste any YouTube URL/Video ID in the **Manual URL / ID** tab without an API key.
- **Spotify Web API + Web Playback SDK:** Set `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in `.env` for live Spotify track search. Plays 30s previews automatically, embeds tracks, or plays full songs from `start_seconds` with an optional Spotify Premium Web Playback OAuth token.
- **Local Media Fallback (`/app/media`):** Drop `.mp3`, `.mp4`, `.m4a`, `.wav`, `.ogg`, or `.webm` files into `./media` (mounted at `/app/media`) and attach them from the **Local /app/media** tab with exact start & 30–45s duration clipping.

## Host Keyboard Shortcuts
- `Space` or `R` — Reveal / Hide Answer (lifts the Mystery Mode Spoiler Shield)
- `P` — Play / Pause Clip (with automatic 2-second volume fade-out & auto-stop)
- `N` — Draw Next Random Uncalled Clip
- `M` — Toggle Mystery Mode Spoiler Shield
