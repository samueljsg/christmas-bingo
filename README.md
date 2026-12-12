# Holiday Song & Movie Bingo

Self-hosted, Dockerized **Holiday Song & Movie Bingo** web application with an interactive **Host Dashboard**, synced **Big-Screen Player View**, **Mystery Mode Spoiler Shield**, **Printable & Mobile QR 5×5 Bingo Cards**, festive Christmas lights & snowfall UI, and **5 pre-seeded holiday rounds (80 clips — 44 Apple iTunes songs + 36 verified YouTube movie scenes)** ready out of the box with zero API keys required.

---

## Quick Start with Docker (Recommended)

```bash
git clone https://github.com/samueljsg/christmas-bingo.git
cd christmas-bingo
cp .env.example .env
docker compose up -d --build
```

Open in your browser:
- **Host Dashboard:** `http://<your-server-ip>:8080/`
- **Big-Screen Player View (TV / Projector):** `http://<your-server-ip>:8080/big-screen`
- **Mobile Player Bingo Card (Rounds 1–5):** `http://<your-server-ip>:8080/play/1` (or scan the in-app QR code)
- **Health Check & API Docs:** `http://<your-server-ip>:8080/api/health` and `/docs`

---

## Deploying on CachyOS (Arch Linux) with Docker

### 1. Install and Enable Docker on CachyOS
```bash
sudo pacman -Syu docker docker-compose
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
```
Log out and back in (or run `newgrp docker`) so your user can run `docker` without `sudo`.

Verify Docker is working:
```bash
docker --version && docker compose version
```

### 2. Clone & Configure the App
```bash
git clone https://github.com/samueljsg/christmas-bingo.git
cd christmas-bingo
cp .env.example .env
```

Edit `.env` (`nano .env`) and set **`PUBLIC_BASE_URL`** to the address players will use to reach your server—this ensures every QR code generated in **Bingo Cards & QR** and **`/big-screen`** points directly to your public domain or LAN IP (instead of the container's internal bridge IP):

```env
# Set this to your domain, Tailscale URL, or server LAN IP:
PUBLIC_BASE_URL=http://192.168.1.50:8080
# Or when hosted behind HTTPS / reverse proxy / Cloudflare Tunnel:
# PUBLIC_BASE_URL=https://bingo.yourdomain.com

# Optional (app works out-of-the-box without these via Apple iTunes + pre-linked clips):
YOUTUBE_API_KEY=
SPOTIFY_CLIENT_ID=
SPOTIFY_CLIENT_SECRET=
DEFAULT_CLIP_DURATION=38
DATABASE_URL=sqlite:////app/data/bingo.db
```

### 3. Build & Start the Container
```bash
docker compose up -d --build
```

Check that the container is healthy:
```bash
docker compose ps
curl http://localhost:8080/api/health
```

### 4. Allow Port 8080 Through the CachyOS Firewall (UFW)
If you want devices on your local network to reach port `8080` directly (CachyOS ships with `ufw` enabled by default):
```bash
sudo ufw allow 8080/tcp
sudo ufw status
```
*(If you use a reverse proxy or Cloudflare Tunnel on the same machine, you do **not** need to expose port `8080` publicly.)*

---

## Accessing Your Server From Anywhere (HTTPS)

To let friends and family scan QR codes and play from **anywhere** (including over cellular data), pick one of these three setups and set `PUBLIC_BASE_URL` in `.env` to match your HTTPS URL:

### Option A: Cloudflare Tunnel (Recommended — Custom Domain, Free HTTPS, No Port Forwarding)
1. Install `cloudflared` on CachyOS (`sudo pacman -S cloudflared`) or run it as a Docker container.
2. In the **Cloudflare Zero Trust Dashboard → Networks → Tunnels**, create a tunnel and point a public hostname (e.g., `bingo.yourdomain.com`) to `http://localhost:8080`.
3. Set `PUBLIC_BASE_URL=https://bingo.yourdomain.com` in `.env` and restart:
   ```bash
   docker compose up -d
   ```

### Option B: Caddy Reverse Proxy (Automatic Let's Encrypt HTTPS)
If ports `80` and `443` are forwarded to your CachyOS server:
```caddyfile
bingo.yourdomain.com {
    reverse_proxy localhost:8080
}
```
Set `PUBLIC_BASE_URL=https://bingo.yourdomain.com` in `.env` and run `docker compose up -d`.

### Option C: Tailscale (Private Access or Tailscale Funnel)
```bash
sudo pacman -S tailscale
sudo systemctl enable --now tailscaled
sudo tailscale up
```
- **Private (Tailnet devices):** Access via `http://<tailscale-ip>:8080` (or `https://<machine-name>.<tailnet>.ts.net` using `sudo tailscale serve --bg 8080`).
- **Public link (anyone can scan the QR code):** Run `sudo tailscale funnel --bg 8080` and set `PUBLIC_BASE_URL=https://<machine-name>.<tailnet>.ts.net` in `.env`, then restart with `docker compose up -d`.

---

## Updating, Logs & Persistence

- **Persistent Data:** Your SQLite database is stored in `./data/bingo.db` and custom local `.mp3`/`.mp4` files live in `./media/`—both survive container rebuilds and restarts.
- **View Logs:**
  ```bash
  docker compose logs -f
  ```
- **Update to Latest Code:**
  ```bash
  git pull
  docker compose up -d --build
  ```
- **Stop / Restart:**
  ```bash
  docker compose down
  docker compose up -d
  ```
- **Reset to Fresh Pre-Seeded Database:** Stop the container, remove `./data/bingo.db`, and start again—all 5 rounds (80 pre-linked clips) re-seed automatically from `backend/seed_media.json`.

---

## Local Non-Docker Development Setup

If you want to run directly without Docker (requires Python 3.11+ and Node.js 20+):

```bash
# 1. Build the React frontend
cd frontend
npm install
npm run build
cd ..

# 2. Install Python dependencies & start FastAPI
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.main:app --host 0.0.0.0 --port 8080
```

---

## Pre-Seeded 5-Game Pack (80 Clips)
1. **Round 1:** Classic Crooners & Golden Age Cinema
2. **Round 2:** 80s & 90s Nostalgia Hits & Blockbusters
3. **Round 3:** Modern Holiday Pop & 2000s Favorites
4. **Round 4:** Rock, Soul & Comedy Chaos
5. **Round 5:** Ultimate Holiday Mashup Finale

## Media Sources
- **Apple iTunes Search API (Free, No Key Required):** All 44 songs come pre-linked with 30-second previews and 600×600 album art, and you can search or auto-link more anytime in **Swap Media → Apple iTunes (Free)**.
- **YouTube IFrame Player & Data API v3:** All 36 iconic movie scenes come pre-linked to verified YouTube clips. Paste any YouTube URL/ID in **Manual URL / ID** without an API key, or add `YOUTUBE_API_KEY` in `.env` for live YouTube search & one-click **Auto-Resolve YouTube**.
- **Spotify Web API + Web Playback SDK (Optional):** Add `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` in `.env` for Spotify track search (supports 30s previews, embeds, or full tracks with a Spotify Premium Web Playback token).
- **Local Media Fallback (`/app/media`):** Drop `.mp3`, `.mp4`, `.m4a`, `.wav`, `.ogg`, or `.webm` files into `./media` and attach them via **Swap Media → Local /app/media**.

## Host Keyboard Shortcuts
- `Space` or `R` — Reveal / Hide Answer (lifts the Mystery Mode Spoiler Shield)
- `P` — Play / Pause Clip (with automatic 2-second volume fade-out & auto-stop)
- `N` — Draw Next Random Uncalled Clip
- `M` — Toggle Mystery Mode Spoiler Shield
