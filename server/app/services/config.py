from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from functools import lru_cache

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    firebase_credentials_path: str = "serviceAccountKey.json"
    firebase_storage_bucket: str = ""
    frontend_url: str = "http://localhost:5173"
    vercel_team_slugs: str = "reinforce3,aryan-mishra-s-projects1"
    yuvi_bot_url: str = "http://localhost:8001"
    bot_internal_secret: str = ""
    # Closed by default: Swagger/ReDoc/openapi.json hand an anonymous caller the
    # full route map. Set DOCS_ENABLED=true locally to turn them back on.
    docs_enabled: bool = False

    def bot_endpoint(self, path: str) -> str:
        """Build a YUVI bot endpoint URL, tolerating legacy /internal/verify-success base values."""
        base = self.yuvi_bot_url.rstrip("/")
        legacy_verify_path = "/internal/verify-success"
        if base.endswith(legacy_verify_path):
            base = base[: -len(legacy_verify_path)]
        return f"{base}/{path.lstrip('/')}"

    model_config = SettingsConfigDict(
        env_file=[str(BASE_DIR / ".env"), ".env"], extra="ignore"
    )


@lru_cache
def get_settings():
    return Settings()
