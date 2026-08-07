"""
Model Serving API Routes - Production-grade model serving endpoints
Implements Task 30.2: Implement model serving
"""

from fastapi import APIRouter, HTTPException, BackgroundTasks
from pydantic import BaseModel, Field
from typing import Dict, Any, Optional, List
from datetime import datetime
import logging

from app.core.model_serving import (
    model_serving_manager,
    ModelStatus,
    ScalingPolicy
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/serving", tags=["Model Serving"])


# ============================================================================
# Request/Response Models
# ============================================================================

class CreateEndpointRequest(BaseModel):
    """Request to create a model serving endpoint"""
    model_name: str = Field(..., description="Name of the model to serve")
    version: int = Field(..., description="Model version to serve")
    min_replicas: int = Field(default=1, ge=1, le=100, description="Minimum number of replicas")
    max_replicas: int = Field(default=10, ge=1, le=100, description="Maximum number of replicas")
    target_latency_ms: float = Field(default=100.0, ge=1.0, description="Target latency in milliseconds")


class ScaleEndpointRequest(BaseModel):
    """Request to scale an endpoint"""
    target_replicas: int = Field(..., ge=1, le=100, description="Target number of replicas")


class PredictRequest(BaseModel):
    """Request for model prediction"""
    input_data: Dict[str, Any] = Field(..., description="Input data for prediction")
    timeout_seconds: float = Field(default=30.0, ge=1.0, le=300.0, description="Request timeout")


class EndpointResponse(BaseModel):
    """Response containing endpoint information"""
    endpoint_id: str
    model_name: str
    version: int
    status: str
    replicas: int
    min_replicas: int
    max_replicas: int
    target_latency_ms: float
    created_at: str
    last_request_at: Optional[str]
    total_requests: int
    total_errors: int
    avg_latency_ms: float


class PredictResponse(BaseModel):
    """Response from prediction request"""
    request_id: str
    prediction: Any
    latency_ms: float
    replica_id: str


class EndpointMetricsResponse(BaseModel):
    """Detailed metrics for an endpoint"""
    endpoint_id: str
    model_name: str
    version: int
    status: str
    replicas: Dict[str, Any]
    requests: Dict[str, Any]
    latency: Dict[str, Any]
    last_request_at: Optional[str]


# ============================================================================
# Endpoint Management Routes
# ============================================================================

@router.post("/endpoints", response_model=EndpointResponse)
async def create_endpoint(request: CreateEndpointRequest, background_tasks: BackgroundTasks):
    """
    Create a new model serving endpoint
    
    Creates an endpoint with auto-scaling and load balancing capabilities.
    The endpoint will start with min_replicas and scale up to max_replicas based on load.
    """
    try:
        endpoint = await model_serving_manager.create_endpoint(
            model_name=request.model_name,
            version=request.version,
            min_replicas=request.min_replicas,
            max_replicas=request.max_replicas,
            target_latency_ms=request.target_latency_ms
        )
        
        logger.info(f"Created endpoint: {endpoint.endpoint_id}")
        return EndpointResponse(**endpoint.to_dict())
        
    except Exception as e:
        logger.error(f"Failed to create endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/endpoints", response_model=List[EndpointResponse])
async def list_endpoints():
    """
    List all model serving endpoints
    
    Returns a list of all active endpoints with their current status and metrics.
    """
    try:
        endpoints = model_serving_manager.list_endpoints()
        return [EndpointResponse(**ep) for ep in endpoints]
    except Exception as e:
        logger.error(f"Failed to list endpoints: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/endpoints/{endpoint_id}", response_model=EndpointResponse)
async def get_endpoint(endpoint_id: str):
    """
    Get details of a specific endpoint
    
    Returns detailed information about the specified endpoint including
    current status, replica count, and performance metrics.
    """
    endpoint = model_serving_manager.get_endpoint(endpoint_id)
    if not endpoint:
        raise HTTPException(status_code=404, detail=f"Endpoint {endpoint_id} not found")
    
    return EndpointResponse(**endpoint.to_dict())


@router.delete("/endpoints/{endpoint_id}")
async def delete_endpoint(endpoint_id: str):
    """
    Delete a model serving endpoint
    
    Removes the endpoint and all its replicas. Any in-flight requests
    will be completed before the endpoint is fully removed.
    """
    try:
        success = await model_serving_manager.delete_endpoint(endpoint_id)
        if not success:
            raise HTTPException(status_code=404, detail=f"Endpoint {endpoint_id} not found")
        
        logger.info(f"Deleted endpoint: {endpoint_id}")
        return {"message": f"Endpoint {endpoint_id} deleted successfully"}
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to delete endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/endpoints/{endpoint_id}/metrics", response_model=EndpointMetricsResponse)
async def get_endpoint_metrics(endpoint_id: str):
    """
    Get detailed metrics for an endpoint
    
    Returns comprehensive metrics including replica status, request counts,
    error rates, and latency statistics.
    """
    metrics = model_serving_manager.get_endpoint_metrics(endpoint_id)
    if not metrics:
        raise HTTPException(status_code=404, detail=f"Endpoint {endpoint_id} not found")
    
    return EndpointMetricsResponse(**metrics)


# ============================================================================
# Scaling Routes
# ============================================================================

@router.post("/endpoints/{endpoint_id}/scale")
async def scale_endpoint(endpoint_id: str, request: ScaleEndpointRequest):
    """
    Manually scale an endpoint
    
    Adjusts the number of replicas for the endpoint. The target will be
    clamped to the min/max replica limits configured for the endpoint.
    """
    try:
        success = await model_serving_manager.scale_endpoint(
            endpoint_id=endpoint_id,
            target_replicas=request.target_replicas
        )
        
        if not success:
            raise HTTPException(status_code=404, detail=f"Endpoint {endpoint_id} not found")
        
        endpoint = model_serving_manager.get_endpoint(endpoint_id)
        return {
            "message": f"Endpoint scaled to {endpoint.replicas} replicas",
            "endpoint_id": endpoint_id,
            "current_replicas": endpoint.replicas
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to scale endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/endpoints/{endpoint_id}/autoscale")
async def trigger_autoscale(endpoint_id: str):
    """
    Trigger auto-scaling check for an endpoint
    
    Manually triggers the auto-scaling logic to evaluate if the endpoint
    needs to be scaled up or down based on current metrics.
    """
    try:
        endpoint = model_serving_manager.get_endpoint(endpoint_id)
        if not endpoint:
            raise HTTPException(status_code=404, detail=f"Endpoint {endpoint_id} not found")
        
        await model_serving_manager.auto_scale_check()
        
        # Get updated endpoint info
        endpoint = model_serving_manager.get_endpoint(endpoint_id)
        return {
            "message": "Auto-scale check completed",
            "endpoint_id": endpoint_id,
            "current_replicas": endpoint.replicas
        }
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to trigger autoscale: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# Prediction Routes
# ============================================================================

@router.post("/endpoints/{endpoint_id}/predict", response_model=PredictResponse)
async def predict(endpoint_id: str, request: PredictRequest):
    """
    Make a prediction using the specified endpoint
    
    Sends input data to the model and returns the prediction result.
    The request is load-balanced across available replicas.
    """
    try:
        result = await model_serving_manager.predict(
            endpoint_id=endpoint_id,
            input_data=request.input_data,
            timeout_seconds=request.timeout_seconds
        )
        
        return PredictResponse(**result)
        
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.error(f"Prediction failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/predict/{model_name}/v{version}", response_model=PredictResponse)
async def predict_by_model(model_name: str, version: int, request: PredictRequest):
    """
    Make a prediction using model name and version
    
    Alternative endpoint that accepts model name and version directly
    instead of endpoint ID.
    """
    endpoint = model_serving_manager.get_endpoint_by_model(model_name, version)
    if not endpoint:
        raise HTTPException(
            status_code=404,
            detail=f"No endpoint found for model {model_name} v{version}"
        )
    
    try:
        result = await model_serving_manager.predict(
            endpoint_id=endpoint.endpoint_id,
            input_data=request.input_data,
            timeout_seconds=request.timeout_seconds
        )
        
        return PredictResponse(**result)
        
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        logger.error(f"Prediction failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# Health & Status Routes
# ============================================================================

@router.get("/health")
async def serving_health():
    """
    Check model serving health
    
    Returns the overall health status of the model serving system
    including endpoint counts and background task status.
    """
    endpoints = model_serving_manager.list_endpoints()
    ready_count = sum(1 for ep in endpoints if ep.get("status") == "ready")
    
    return {
        "status": "healthy" if ready_count > 0 or len(endpoints) == 0 else "degraded",
        "total_endpoints": len(endpoints),
        "ready_endpoints": ready_count,
        "background_tasks_running": model_serving_manager._running
    }


@router.post("/start-background-tasks")
async def start_background_tasks():
    """
    Start background tasks for auto-scaling and health checks
    
    Starts the background loops that handle automatic scaling
    and replica health monitoring.
    """
    try:
        await model_serving_manager.start_background_tasks()
        return {"message": "Background tasks started"}
    except Exception as e:
        logger.error(f"Failed to start background tasks: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/stop-background-tasks")
async def stop_background_tasks():
    """
    Stop background tasks
    
    Stops the auto-scaling and health check background loops.
    """
    try:
        await model_serving_manager.stop_background_tasks()
        return {"message": "Background tasks stopped"}
    except Exception as e:
        logger.error(f"Failed to stop background tasks: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# Batch Prediction Routes
# ============================================================================

class BatchPredictRequest(BaseModel):
    """Request for batch predictions"""
    inputs: List[Dict[str, Any]] = Field(..., description="List of input data for predictions")
    timeout_seconds: float = Field(default=60.0, ge=1.0, le=600.0, description="Request timeout")


class BatchPredictResponse(BaseModel):
    """Response from batch prediction request"""
    results: List[Dict[str, Any]]
    total_count: int
    success_count: int
    error_count: int
    total_latency_ms: float


@router.post("/endpoints/{endpoint_id}/batch-predict", response_model=BatchPredictResponse)
async def batch_predict(endpoint_id: str, request: BatchPredictRequest):
    """
    Make batch predictions using the specified endpoint
    
    Processes multiple inputs in parallel and returns all results.
    Failed predictions are included in the response with error details.
    """
    import asyncio
    import time
    
    start_time = time.time()
    results = []
    success_count = 0
    error_count = 0
    
    async def predict_single(input_data: Dict[str, Any], index: int):
        nonlocal success_count, error_count
        try:
            result = await model_serving_manager.predict(
                endpoint_id=endpoint_id,
                input_data=input_data,
                timeout_seconds=request.timeout_seconds
            )
            success_count += 1
            return {"index": index, "success": True, **result}
        except Exception as e:
            error_count += 1
            return {"index": index, "success": False, "error": str(e)}
    
    # Process all inputs in parallel
    tasks = [
        predict_single(input_data, i)
        for i, input_data in enumerate(request.inputs)
    ]
    results = await asyncio.gather(*tasks)
    
    # Sort by index to maintain order
    results.sort(key=lambda x: x["index"])
    
    total_latency_ms = (time.time() - start_time) * 1000
    
    return BatchPredictResponse(
        results=results,
        total_count=len(request.inputs),
        success_count=success_count,
        error_count=error_count,
        total_latency_ms=total_latency_ms
    )
