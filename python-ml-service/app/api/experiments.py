"""
Experiment Tracking API - REST endpoints for ML experiment tracking
Implements Task 30.1: Set up model versioning
"""

from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel
from typing import Dict, Any, Optional, List
import tempfile
import os

from app.core.model_versioning import experiment_tracker, lineage_tracker
from app.core.security import sanitize_artifact_name

router = APIRouter(prefix="/api/v1/experiments", tags=["Experiment Tracking"])


# Request/Response Models
class CreateExperimentRequest(BaseModel):
    name: str
    description: str = ""
    tags: Optional[Dict[str, str]] = None


class StartRunRequest(BaseModel):
    run_name: Optional[str] = None
    tags: Optional[Dict[str, str]] = None


class LogMetricsRequest(BaseModel):
    metrics: Dict[str, float]
    step: int = 0


class LogParamsRequest(BaseModel):
    params: Dict[str, Any]


class EndRunRequest(BaseModel):
    status: str = "completed"


class RecordLineageRequest(BaseModel):
    model_name: str
    version: int
    training_data: Dict[str, Any]
    parent_model: Optional[Dict[str, Any]] = None
    preprocessing_steps: Optional[List[str]] = None
    feature_engineering: Optional[Dict[str, Any]] = None


# Experiment Endpoints
@router.get("/")
async def list_experiments():
    """List all experiments"""
    experiments = []
    for exp_id, exp_data in experiment_tracker.experiments.items():
        experiments.append({
            "id": exp_id,
            "name": exp_data["name"],
            "description": exp_data["description"],
            "tags": exp_data["tags"],
            "created_at": exp_data["created_at"],
            "run_count": len(exp_data["runs"])
        })
    
    return {"experiments": experiments, "total": len(experiments)}


@router.post("/")
async def create_experiment(request: CreateExperimentRequest):
    """Create a new experiment"""
    # Check if experiment with same name exists
    existing = experiment_tracker.get_experiment_by_name(request.name)
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Experiment with name '{request.name}' already exists"
        )
    
    experiment_id = experiment_tracker.create_experiment(
        name=request.name,
        description=request.description,
        tags=request.tags
    )
    
    return {
        "message": f"Experiment '{request.name}' created",
        "experiment_id": experiment_id
    }


@router.get("/{experiment_id}")
async def get_experiment(experiment_id: str):
    """Get experiment details"""
    experiment = experiment_tracker.get_experiment(experiment_id)
    
    if not experiment:
        raise HTTPException(
            status_code=404,
            detail=f"Experiment {experiment_id} not found"
        )
    
    return {"id": experiment_id, **experiment}


@router.get("/name/{name}")
async def get_experiment_by_name(name: str):
    """Get experiment by name"""
    experiment = experiment_tracker.get_experiment_by_name(name)
    
    if not experiment:
        raise HTTPException(
            status_code=404,
            detail=f"Experiment '{name}' not found"
        )
    
    return experiment


# Run Endpoints
@router.post("/{experiment_id}/runs")
async def start_run(experiment_id: str, request: StartRunRequest):
    """Start a new run in an experiment"""
    try:
        run_id = experiment_tracker.start_run(
            experiment_id=experiment_id,
            run_name=request.run_name,
            tags=request.tags
        )
        
        return {
            "message": "Run started",
            "run_id": run_id,
            "experiment_id": experiment_id
        }
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/{experiment_id}/runs")
async def list_runs(experiment_id: str):
    """List all runs in an experiment"""
    runs = experiment_tracker.list_runs(experiment_id)
    
    return {
        "experiment_id": experiment_id,
        "runs": runs,
        "total": len(runs)
    }


@router.get("/{experiment_id}/runs/{run_id}")
async def get_run(experiment_id: str, run_id: str):
    """Get run details"""
    run = experiment_tracker.get_run(experiment_id, run_id)
    
    if not run:
        raise HTTPException(
            status_code=404,
            detail=f"Run {run_id} not found in experiment {experiment_id}"
        )
    
    return run


@router.post("/{experiment_id}/runs/{run_id}/metrics")
async def log_metrics(experiment_id: str, run_id: str, request: LogMetricsRequest):
    """Log metrics for a run"""
    experiment_tracker.log_metrics(run_id, request.metrics, request.step)
    
    return {
        "message": "Metrics logged",
        "run_id": run_id,
        "metrics": request.metrics,
        "step": request.step
    }


@router.post("/{experiment_id}/runs/{run_id}/params")
async def log_params(experiment_id: str, run_id: str, request: LogParamsRequest):
    """Log parameters for a run"""
    experiment_tracker.log_params(run_id, request.params)
    
    return {
        "message": "Parameters logged",
        "run_id": run_id,
        "params": request.params
    }


@router.post("/{experiment_id}/runs/{run_id}/artifacts")
async def log_artifact(
    experiment_id: str,
    run_id: str,
    artifact: UploadFile = File(...),
    artifact_name: Optional[str] = None
):
    """Log an artifact for a run"""
    # Validate the client-supplied name before touching disk (400 on failure, see main.py).
    name = sanitize_artifact_name(artifact_name or artifact.filename or "")
    # Save uploaded file to temp location
    with tempfile.NamedTemporaryFile(delete=False) as tmp:
        content = await artifact.read()
        tmp.write(content)
        tmp_path = tmp.name
    
    try:
        experiment_tracker.log_artifact(run_id, tmp_path, name)
        
        return {
            "message": "Artifact logged",
            "run_id": run_id,
            "artifact_name": name
        }
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


@router.post("/{experiment_id}/runs/{run_id}/end")
async def end_run(experiment_id: str, run_id: str, request: EndRunRequest):
    """End a run"""
    experiment_tracker.end_run(run_id, request.status)
    
    return {
        "message": "Run ended",
        "run_id": run_id,
        "status": request.status
    }


# Lineage Endpoints
@router.post("/lineage")
async def record_lineage(request: RecordLineageRequest):
    """Record model lineage"""
    lineage_tracker.record_lineage(
        model_name=request.model_name,
        version=request.version,
        training_data=request.training_data,
        parent_model=request.parent_model,
        preprocessing_steps=request.preprocessing_steps,
        feature_engineering=request.feature_engineering
    )
    
    return {
        "message": "Lineage recorded",
        "model_name": request.model_name,
        "version": request.version
    }


@router.get("/lineage/{model_name}/{version}")
async def get_lineage(model_name: str, version: int):
    """Get model lineage"""
    lineage = lineage_tracker.get_lineage(model_name, version)
    
    if not lineage:
        raise HTTPException(
            status_code=404,
            detail=f"Lineage not found for {model_name} v{version}"
        )
    
    return lineage


@router.get("/lineage/{model_name}/{version}/ancestry")
async def get_model_ancestry(model_name: str, version: int):
    """Get full model ancestry chain"""
    ancestry = lineage_tracker.get_model_ancestry(model_name, version)
    
    if not ancestry:
        raise HTTPException(
            status_code=404,
            detail=f"No ancestry found for {model_name} v{version}"
        )
    
    return {
        "model_name": model_name,
        "version": version,
        "ancestry": ancestry,
        "depth": len(ancestry)
    }
