"""
Configuration settings for Python ML Service
"""

from pydantic_settings import BaseSettings
from typing import List
import os

DEFAULT_SECRET_KEY = "your-secret-key-change-in-production"


class Settings(BaseSettings):
    """Application settings"""
    
    # Environment
    # Defaults to production so a missing variable never enables dev-only behaviour (docs, reload).
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "production")
    
    # Service
    SERVICE_NAME: str = "python-ml-service"
    API_VERSION: str = "v1"
    
    # Paths
    MODEL_PATH: str = os.getenv("MODEL_PATH", "/app/models")
    DATA_PATH: str = os.getenv("DATA_PATH", "/app/data")
    LOG_PATH: str = os.getenv("LOG_PATH", "/app/logs")
    
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://user:password@localhost:5432/erp_db")
    
    # Redis
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    REDIS_CACHE_TTL: int = 3600  # 1 hour
    
    # CORS
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:8000",
        "https://app.dukaaon.com"
    ]
    
    # Model settings
    DEFAULT_BATCH_SIZE: int = 32
    MAX_PREDICTION_BATCH_SIZE: int = 1000
    MODEL_CACHE_SIZE: int = 5
    MODEL_WARMUP_ENABLED: bool = True
    
    # Training settings
    MAX_TRAINING_TIME: int = 3600  # 1 hour
    TRAINING_CHECKPOINT_INTERVAL: int = 300  # 5 minutes
    
    # API settings
    API_KEY_HEADER: str = "X-API-Key"
    # Shared secret callers must send in X-API-Key. Unset => every endpoint except
    # GET /health returns 503 (fail closed).
    ML_SERVICE_API_KEY: str = os.getenv("ML_SERVICE_API_KEY", "")
    API_RATE_LIMIT: int = 100  # requests per minute
    
    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    LOG_FORMAT: str = "json"
    
    # Monitoring
    ENABLE_METRICS: bool = True
    METRICS_PORT: int = 9090
    
    # Security
    SECRET_KEY: str = os.getenv("SECRET_KEY", DEFAULT_SECRET_KEY)
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    
    class Config:
        env_file = ".env"
        case_sensitive = True

    @property
    def docs_enabled(self) -> bool:
        """Swagger/ReDoc/OpenAPI are only served in development."""
        return self.ENVIRONMENT == "development"


# Create settings instance
settings = Settings()

if settings.ENVIRONMENT == "production" and settings.SECRET_KEY in ("", DEFAULT_SECRET_KEY):
    raise RuntimeError("SECRET_KEY must be set to a non-default value when ENVIRONMENT=production")
