"""
Model inference endpoints
"""

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, Field
from typing import Dict, Any, Optional, List
from datetime import datetime
import logging

from app.core.model_manager import model_manager
from app.core.security import UnsafeNameError, UntrustedModelError

router = APIRouter()
logger = logging.getLogger(__name__)

# ============================================================================
# Request/Response Models
# ============================================================================

class InferenceRequest(BaseModel):
    """Inference request"""
    model_name: str = Field(..., description="Name of the model to use")
    model_type: str = Field(..., description="Type of model")
    input_data: Dict[str, Any] = Field(..., description="Input data for prediction")
    context: Optional[Dict[str, Any]] = Field(default=None, description="Additional context")

class InferenceResponse(BaseModel):
    """Inference response"""
    prediction: Any
    confidence: Optional[float] = None
    model_name: str
    model_type: str
    execution_time_ms: float
    timestamp: datetime

class BatchInferenceRequest(BaseModel):
    """Batch inference request"""
    model_name: str
    model_type: str
    inputs: List[Dict[str, Any]]
    context: Optional[Dict[str, Any]] = None

class BatchInferenceResponse(BaseModel):
    """Batch inference response"""
    predictions: List[Any]
    model_name: str
    model_type: str
    total_items: int
    execution_time_ms: float
    timestamp: datetime

# ============================================================================
# Endpoints
# ============================================================================

@router.post("/predict", response_model=InferenceResponse)
async def predict(request: InferenceRequest):
    """Make a single prediction"""
    
    start_time = datetime.now()
    
    try:
        # Load model if not already loaded
        model = await model_manager.load_model(
            request.model_name,
            request.model_type
        )
        
        # TODO: Implement actual prediction logic based on model_type
        # This is a placeholder that should be replaced with real inference code
        
        # Placeholder prediction
        prediction = {
            "result": "placeholder_prediction",
            "input_received": request.input_data
        }
        confidence = 0.85
        
        # Calculate execution time
        execution_time = (datetime.now() - start_time).total_seconds() * 1000
        
        logger.info(f"Prediction completed for model: {request.model_name}")
        
        return InferenceResponse(
            prediction=prediction,
            confidence=confidence,
            model_name=request.model_name,
            model_type=request.model_type,
            execution_time_ms=execution_time,
            timestamp=datetime.now()
        )
        
    except FileNotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except (UnsafeNameError, UntrustedModelError):
        raise  # mapped to 400 / 403 by the handlers in main.py
    except Exception as e:
        logger.error(f"Prediction failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Prediction failed: {str(e)}"
        )

@router.post("/predict/batch", response_model=BatchInferenceResponse)
async def predict_batch(request: BatchInferenceRequest):
    """Make batch predictions"""
    
    start_time = datetime.now()
    
    try:
        # Load model if not already loaded
        model = await model_manager.load_model(
            request.model_name,
            request.model_type
        )
        
        # TODO: Implement actual batch prediction logic
        # This is a placeholder
        
        predictions = [
            {"result": f"prediction_{i}", "input": inp}
            for i, inp in enumerate(request.inputs)
        ]
        
        # Calculate execution time
        execution_time = (datetime.now() - start_time).total_seconds() * 1000
        
        logger.info(f"Batch prediction completed for model: {request.model_name}, items: {len(request.inputs)}")
        
        return BatchInferenceResponse(
            predictions=predictions,
            model_name=request.model_name,
            model_type=request.model_type,
            total_items=len(predictions),
            execution_time_ms=execution_time,
            timestamp=datetime.now()
        )
        
    except FileNotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e)
        )
    except (UnsafeNameError, UntrustedModelError):
        raise  # mapped to 400 / 403 by the handlers in main.py
    except Exception as e:
        logger.error(f"Batch prediction failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Batch prediction failed: {str(e)}"
        )

@router.get("/models/{model_name}/warmup")
async def warmup_model(model_name: str, model_type: str):
    """Warmup a model by loading it into memory"""
    
    try:
        await model_manager.load_model(model_name, model_type)
        
        return {
            "message": f"Model warmed up successfully: {model_name}",
            "model_name": model_name,
            "model_type": model_type
        }
        
    except (UnsafeNameError, UntrustedModelError):
        raise  # mapped to 400 / 403 by the handlers in main.py
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Model warmup failed: {str(e)}"
        )
