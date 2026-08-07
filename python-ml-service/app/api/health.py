"""
Health check endpoints
"""

from fastapi import APIRouter, status
from datetime import datetime
import psutil
import os

from app.config import settings
from app.core.model_manager import model_manager

router = APIRouter()

@router.get("/", status_code=status.HTTP_200_OK)
async def health_check():
    """Basic health check"""
    return {
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "service": settings.SERVICE_NAME,
        "version": settings.API_VERSION
    }

@router.get("/ready", status_code=status.HTTP_200_OK)
async def readiness_check():
    """Readiness check - indicates if service is ready to accept requests"""
    
    is_ready = model_manager.initialized
    
    return {
        "ready": is_ready,
        "timestamp": datetime.now().isoformat(),
        "models_loaded": len(model_manager.models)
    }

@router.get("/live", status_code=status.HTTP_200_OK)
async def liveness_check():
    """Liveness check - indicates if service is alive"""
    return {
        "alive": True,
        "timestamp": datetime.now().isoformat()
    }

@router.get("/metrics", status_code=status.HTTP_200_OK)
async def metrics():
    """Service metrics"""
    
    # System metrics
    cpu_percent = psutil.cpu_percent(interval=1)
    memory = psutil.virtual_memory()
    disk = psutil.disk_usage('/')
    
    return {
        "timestamp": datetime.now().isoformat(),
        "system": {
            "cpu_percent": cpu_percent,
            "memory_percent": memory.percent,
            "memory_available_mb": memory.available / (1024 * 1024),
            "disk_percent": disk.percent,
            "disk_free_gb": disk.free / (1024 * 1024 * 1024)
        },
        "service": {
            "models_loaded": len(model_manager.models),
            "model_cache_size": settings.MODEL_CACHE_SIZE,
            "environment": settings.ENVIRONMENT
        }
    }
