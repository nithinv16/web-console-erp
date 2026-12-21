"""
Python ML Service - Main Application
FastAPI-based microservice for AI/ML model training and inference
"""

from fastapi import FastAPI, HTTPException, Depends, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager
import logging
from typing import Dict, Any
import os

from app.config import settings
from app.api import training, inference, models, health, model_registry, experiments, serving
from app.core.logging_config import setup_logging
from app.core.security import require_api_key, UnsafeNameError, UntrustedModelError
from app.core.model_manager import model_manager
from app.core.model_versioning import model_registry as registry, experiment_tracker
from app.core.model_serving import model_serving_manager

# Setup logging
setup_logging()
logger = logging.getLogger(__name__)

# ============================================================================
# Lifespan Events
# ============================================================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Lifespan context manager for startup and shutdown events
    """
    # Startup
    logger.info("Starting Python ML Service...")
    logger.info(f"Environment: {settings.ENVIRONMENT}")
    logger.info(f"Model path: {settings.MODEL_PATH}")
    
    # Initialize model manager
    await model_manager.initialize()
    
    # Load default models
    try:
        await model_manager.load_default_models()
        logger.info("Default models loaded successfully")
    except Exception as e:
        logger.error(f"Failed to load default models: {e}")
    
    # Start model serving background tasks
    try:
        await model_serving_manager.start_background_tasks()
        logger.info("Model serving background tasks started")
    except Exception as e:
        logger.error(f"Failed to start model serving tasks: {e}")
    
    yield
    
    # Shutdown
    logger.info("Shutting down Python ML Service...")
    await model_serving_manager.stop_background_tasks()
    await model_manager.cleanup()

# ============================================================================
# FastAPI Application
# ============================================================================

app = FastAPI(
    title="Python ML Service",
    description="AI/ML microservice for ERP system - handles model training and inference",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.docs_enabled else None,
    redoc_url="/redoc" if settings.docs_enabled else None,
    openapi_url="/openapi.json" if settings.docs_enabled else None,
    # Every route requires X-API-Key (see app/core/security.py); only GET /health is exempt.
    dependencies=[Depends(require_api_key)],
)

# ============================================================================
# Middleware
# ============================================================================

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ============================================================================
# Exception Handlers
# ============================================================================

@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc):
    """Handle HTTP exceptions"""
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": exc.status_code,
                "message": exc.detail,
                "type": "http_error"
            }
        }
    )

@app.exception_handler(UnsafeNameError)
async def unsafe_name_handler(request: Request, exc: UnsafeNameError):
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"error": {"code": 400, "message": str(exc), "type": "invalid_name"}},
    )
@app.exception_handler(UntrustedModelError)
async def untrusted_model_handler(request: Request, exc: UntrustedModelError):
    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={"error": {"code": 403, "message": str(exc), "type": "untrusted_model"}},
    )
@app.exception_handler(Exception)
async def general_exception_handler(request, exc):
    """Handle general exceptions"""
    logger.error(f"Unhandled exception: {exc}", exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "error": {
                "code": 500,
                "message": "Internal server error",
                "type": "server_error"
            }
        }
    )

# ============================================================================
# Routes
# ============================================================================

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "service": "Python ML Service",
        "version": "1.0.0",
        "status": "running",
        "environment": settings.ENVIRONMENT
    }

# Include routers
app.include_router(health.router, prefix="/health", tags=["Health"])
app.include_router(models.router, prefix="/api/v1/models", tags=["Models"])
app.include_router(training.router, prefix="/api/v1/training", tags=["Training"])
app.include_router(inference.router, prefix="/api/v1/inference", tags=["Inference"])
app.include_router(model_registry.router, tags=["Model Registry"])
app.include_router(experiments.router, tags=["Experiments"])
app.include_router(serving.router, tags=["Model Serving"])

# ============================================================================
# Main Entry Point
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.ENVIRONMENT == "development",
        log_level="info"
    )
