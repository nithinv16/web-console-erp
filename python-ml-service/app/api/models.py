"""
Model management endpoints
"""

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from typing import Dict, Any, Optional, List
from datetime import datetime

from app.core.model_manager import model_manager
from app.core.security import validate_model_name, UnsafeNameError, UntrustedModelError

router = APIRouter()

# ============================================================================
# Request/Response Models
# ============================================================================

class ModelInfo(BaseModel):
    """Model information"""
    name: str
    type: str
    loaded_at: datetime
    last_used: datetime
    usage_count: int
    path: str

class ModelListResponse(BaseModel):
    """List of models"""
    models: List[ModelInfo]
    total: int

# ============================================================================
# Endpoints
# ============================================================================

@router.get("/", response_model=ModelListResponse)
async def list_models():
    """List all loaded models"""
    
    models_data = model_manager.list_models()
    
    models_list = [
        ModelInfo(
            name=name,
            type=info["type"],
            loaded_at=info["loaded_at"],
            last_used=info["last_used"],
            usage_count=info["usage_count"],
            path=info["path"]
        )
        for name, info in models_data.items()
    ]
    
    return ModelListResponse(
        models=models_list,
        total=len(models_list)
    )

@router.get("/{model_name}")
async def get_model_info(model_name: str):
    """Get information about a specific model"""
    
    info = model_manager.get_model_info(model_name)
    
    if not info:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Model not found: {model_name}"
        )
    
    return {
        "name": model_name,
        **info
    }

@router.post("/{model_name}/load")
async def load_model(model_name: str, model_type: str):
    """Load a model into memory"""
    validate_model_name(model_name)
    try:
        await model_manager.load_model(model_name, model_type)
        return {
            "message": f"Model loaded successfully: {model_name}",
            "model_name": model_name,
            "model_type": model_type
        }
    except FileNotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except (UnsafeNameError, UntrustedModelError):
        raise  # mapped to 400 / 403 by the handlers in main.py
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to load model: {str(e)}"
        )

@router.delete("/{model_name}")
async def unload_model(model_name: str):
    """Unload a model from memory"""
    
    info = model_manager.get_model_info(model_name)
    
    if not info:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Model not found: {model_name}"
        )
    
    await model_manager.unload_model(model_name)
    
    return {
        "message": f"Model unloaded successfully: {model_name}",
        "model_name": model_name
    }
