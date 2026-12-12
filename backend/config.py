from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


PLACEHOLDER_PREFIXES = ("your_", "changeme", "replace_me", "example_")


def _is_configured(value: str) -> bool:
    cleaned = (value or "").strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return not any(lowered.startswith(prefix) for prefix in PLACEHOLDER_PREFIXES)


class Settings(BaseSettings):
    youtube_api_key: str = ""
    spotify_client_id: str = ""
    spotify_client_secret: str = ""
    default_clip_duration: int = 38
    port: int = 8080
    public_base_url: str = ""
    database_url: str = "sqlite:////app/data/bingo.db"
    media_dir: str = "/app/media"
    static_dir: str = "/app/static"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def youtube_configured(self) -> bool:
        return _is_configured(self.youtube_api_key)

    @property
    def spotify_configured(self) -> bool:
        return _is_configured(self.spotify_client_id) and _is_configured(
            self.spotify_client_secret
        )

    def resolved_database_url(self) -> str:
        url = self.database_url
        if url.startswith("sqlite:///"):
            raw_path = url.replace("sqlite:///", "", 1)
            db_path = Path(raw_path)
            try:
                db_path.parent.mkdir(parents=True, exist_ok=True)
                return url
            except OSError:
                fallback = Path.cwd() / "data" / "bingo.db"
                fallback.parent.mkdir(parents=True, exist_ok=True)
                return f"sqlite:///{fallback}"
        return url

    def resolved_media_dir(self) -> Path:
        configured = Path(self.media_dir)
        if configured.exists():
            return configured
        local_fallback = Path.cwd() / "media"
        local_fallback.mkdir(parents=True, exist_ok=True)
        return local_fallback

    def resolved_static_dir(self) -> Path:
        configured = Path(self.static_dir)
        if configured.exists():
            return configured
        local_dist = Path.cwd() / "frontend" / "dist"
        return local_dist


settings = Settings()
