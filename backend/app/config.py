from pydantic_settings import BaseSettings
class Settings(BaseSettings):
    database_url: str = "sqlite:///./shelf_rakshak.db"
    secret_key: str = "dev-only-change-me"
    access_token_minutes: int = 720
    cors_origins: str = "http://localhost:5173"
    scheduler_interval_seconds: int = 60  # 0 disables the background loop
    notification_mode: str = "development"  # simulated only; no real delivery
    model_config = {"env_file": ".env"}
settings = Settings()
