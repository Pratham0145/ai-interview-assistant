from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    openai_api_key: str = ""
    openai_model: str = "gpt-4.1-mini"
    openai_embedding_model: str = "text-embedding-3-small"
    chroma_path: Path = Path("data/chroma")
    cors_origins: str = "http://localhost:8080,http://127.0.0.1:8080"
    max_upload_bytes: int = 8 * 1024 * 1024
    max_questions: int = 10

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
