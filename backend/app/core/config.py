import os
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent
TEMP_STORAGE_DIR = BASE_DIR / "storage"
TEMP_CV_DIR = TEMP_STORAGE_DIR / "cv_downloads"
TEMP_TEXT_DIR = TEMP_STORAGE_DIR / "cv_text"
EXPORT_DIR = TEMP_STORAGE_DIR / "exports"
BATCH_STORAGE_DIR = TEMP_STORAGE_DIR / "batches"

for directory in (TEMP_STORAGE_DIR, TEMP_CV_DIR, TEMP_TEXT_DIR, EXPORT_DIR, BATCH_STORAGE_DIR):
    directory.mkdir(parents=True, exist_ok=True)


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    APP_NAME: str = "CV Screening Automation API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = True

    # Gemini AI Configuration
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.8-flash"
    AVAILABLE_GEMINI_MODELS: List[str] = [
        "gemini-3.8-flash",
        "gemini-3.6-flash",
        "gemini-3.1-flash-lite",
        "gemini-3-flash",
    ]

    # Optional Google Drive API Key
    GOOGLE_DRIVE_API_KEY: str = ""

    # CORS Origins
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # Screening Thresholds & Limits
    MIN_TEXT_LENGTH_CHARS: int = 300
    MAX_CONCURRENT_GEMINI_TASKS: int = 4
    DEFAULT_SHORTLIST_THRESHOLD: float = 75.0
    DEFAULT_CONSIDER_THRESHOLD: float = 60.0

    # Default Creative Divisions requiring Portfolio
    CREATIVE_DIVISIONS: List[str] = [
        "Graphic Design",
        "Graphic Designer",
        "Content Creator",
        "UI/UX",
        "UI/UX Design",
        "Creative",
        "Visual Design",
        "Video Editor",
        "Videographer",
        "Social Media Specialist",
    ]

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
