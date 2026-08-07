"""
Configuration settings for Python ML Service
"""

from pydantic_settings import BaseSettings
from typing import List
import os

class Settings(BaseSettings):
    """Application settings"""
    
    # Environment
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    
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
    API_RATE_LIMIT: int = 100  # requests per minute
    
    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    LOG_FORMAT: str = "json"
    
    # Monitoring
    ENABLE_METRICS: bool = True
    METRICS_PORT: int = 9090
    
    # Security
    SECRET_KEY: str = os.getenv("SECRET_KEY", "your-secret-key-change-in-production")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    
    class Config:
        env_file = ".env"
        case_sensitive = True

# Create settings instance
settings = Settings()
