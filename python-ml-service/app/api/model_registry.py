"""
Model Registry API - REST endpoints for model versioning and registry
Implements Task 30.1: Set up model versioning
"""

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from pydantic import BaseModel
from typing import Dict, Any, Optional, List
from datetime import datetime
import os
import tempfile
import shutil

from app.core.model_versioning import (
    model_registry,
    experiment_tracker,
    lineage_tracker,
    ModelStage,
    ModelVersion
)
from app.core.security import validate_model_name

router = APIRouter(prefix="/api/v1/models", tags=["Model Registry"])


# Request/Response Models
class RegisterModelRequest(BaseModel):
    model_name: str
    metrics: Optional[Dict[str, float]] = None
    parameters: Optional[Dict[str, Any]] = None
    tags: Optional[Dict[str, str]] = None
    description: str = ""


class TransitionStageRequest(BaseModel):
    stage: str
    archive_existing: bool = True


class UpdateMetricsRequest(BaseModel):
    metrics: Dict[str, float]


class ModelVersionResponse(BaseModel):
    model_name: str
    version: int
    stage: str
    metrics: Dict[str, float]
    parameters: Dict[str, Any]
    tags: Dict[str, str]
    description: str
    created_at: str
    artifact_path: Optional[str]
    run_id: str


class CompareVersionsRequest(BaseModel):
    version1: int
    version2: int


# Model Registry Endpoints
@router.get("/")
async def list_models():
    """List all registered models"""
    models = model_registry.list_models()
    result = []
    
    for model_name in models:
        versions = model_registry.list_versions(model_name)
        production = model_registry.get_production_model(model_name)
        
        result.append({
            "name": model_name,
            "total_versions": len(versions),
            "latest_version": versions[0].version if versions else None,
            "production_version": production.version if production else None
        })
    
    return {"models": result, "total": len(result)}


@router.get("/{model_name}")
async def get_model(model_name: str):
    """Get model details and all versions"""
    versions = model_registry.list_versions(model_name)
    
    if not versions:
        raise HTTPException(status_code=404, detail=f"Model {model_name} not found")
    
    return {
        "model_name": model_name,
        "versions": [v.to_dict() for v in versions],
        "total_versions": len(versions)
    }


@router.get("/{model_name}/versions/{version}")
async def get_model_version(model_name: str, version: int):
    """Get specific model version"""
    model_version = model_registry.get_model_version(model_name, version)
    
    if not model_version:
        raise HTTPException(
            status_code=404,
            detail=f"Model {model_name} version {version} not found"
        )
    
    return model_version.to_dict()


@router.get("/{model_name}/production")
async def get_production_model(model_name: str):
    """Get production version of a model"""
    production = model_registry.get_production_model(model_name)
    
    if not production:
        raise HTTPException(
            status_code=404,
            detail=f"No production version found for model {model_name}"
        )
    
    return production.to_dict()


@router.post("/{model_name}/register")
async def register_model(
    model_name: str,
    artifact: UploadFile = File(...),
    metrics: str = Form(default="{}"),
    parameters: str = Form(default="{}"),
    tags: str = Form(default="{}"),
    description: str = Form(default="")
):
    """Register a new model version.

    Uploaded artifacts are stored only; they are never unpickled. The model manager loads
    only files it saved itself (see app/core/security.py manifest).
    """
    import json
    validate_model_name(model_name)
    
    try:
        metrics_dict = json.loads(metrics)
        parameters_dict = json.loads(parameters)
        tags_dict = json.loads(tags)
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON: {e}")
    
    # Save uploaded artifact to temp location
    with tempfile.NamedTemporaryFile(delete=False, suffix=".pkl") as tmp:
        content = await artifact.read()
        tmp.write(content)
        tmp_path = tmp.name
    
    try:
        version = model_registry.register_model(
            model_name=model_name,
            artifact_path=tmp_path,
            metrics=metrics_dict,
            parameters=parameters_dict,
            tags=tags_dict,
            description=description
        )
        
        return {
            "message": f"Model {model_name} version {version.version} registered",
            "version": version.to_dict()
        }
    finally:
        # Cleanup temp file
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


@router.post("/{model_name}/versions/{version}/transition")
async def transition_model_stage(
    model_name: str,
    version: int,
    request: TransitionStageRequest
):
    """Transition model to a new stage"""
    try:
        stage = ModelStage(request.stage)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid stage: {request.stage}. Valid stages: {[s.value for s in ModelStage]}"
        )
    
    success = model_registry.transition_model_stage(
        model_name=model_name,
        version=version,
        stage=stage,
        archive_existing=request.archive_existing
    )
    
    if not success:
        raise HTTPException(
            status_code=404,
            detail=f"Model {model_name} version {version} not found"
        )
    
    return {
        "message": f"Model {model_name} version {version} transitioned to {stage.value}",
        "model_name": model_name,
        "version": version,
        "stage": stage.value
    }


@router.put("/{model_name}/versions/{version}/metrics")
async def update_model_metrics(
    model_name: str,
    version: int,
    request: UpdateMetricsRequest
):
    """Update metrics for a model version"""
    success = model_registry.update_model_metrics(
        model_name=model_name,
        version=version,
        metrics=request.metrics
    )
    
    if not success:
        raise HTTPException(
            status_code=404,
            detail=f"Model {model_name} version {version} not found"
        )
    
    return {
        "message": "Metrics updated",
        "model_name": model_name,
        "version": version,
        "metrics": request.metrics
    }


@router.post("/{model_name}/compare")
async def compare_model_versions(model_name: str, request: CompareVersionsRequest):
    """Compare two model versions"""
    comparison = model_registry.compare_versions(
        model_name=model_name,
        version1=request.version1,
        version2=request.version2
    )
    
    if not comparison:
        raise HTTPException(
            status_code=404,
            detail=f"One or both versions not found for model {model_name}"
        )
    
    return comparison


@router.delete("/{model_name}/versions/{version}")
async def delete_model_version(model_name: str, version: int):
    """Delete a model version"""
    # Check if it's production
    model_version = model_registry.get_model_version(model_name, version)
    if model_version and model_version.stage == ModelStage.PRODUCTION:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete production model. Transition to another stage first."
        )
    
    success = model_registry.delete_model_version(model_name, version)
    
    if not success:
        raise HTTPException(
            status_code=404,
            detail=f"Model {model_name} version {version} not found"
        )
    
    return {"message": f"Model {model_name} version {version} deleted"}


# Stage-specific endpoints
@router.get("/{model_name}/stages/{stage}")
async def get_models_by_stage(model_name: str, stage: str):
    """Get all versions of a model in a specific stage"""
    try:
        model_stage = ModelStage(stage)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid stage: {stage}"
        )
    
    versions = model_registry.list_versions(model_name, stage=model_stage)
    
    return {
        "model_name": model_name,
        "stage": stage,
        "versions": [v.to_dict() for v in versions]
    }
