"""
Model Versioning Service - MLflow-based model versioning, tracking, and registry
Implements Task 30.1: Set up model versioning
"""

import logging
import os
import json
from typing import Dict, Any, Optional, List
from datetime import datetime
from enum import Enum
import hashlib
import shutil
from app.core.security import validate_model_name, sanitize_artifact_name, safe_join

logger = logging.getLogger(__name__)


class ModelStage(str, Enum):
    """Model lifecycle stages"""
    DEVELOPMENT = "development"
    STAGING = "staging"
    PRODUCTION = "production"
    ARCHIVED = "archived"


class ModelVersion:
    """Represents a specific version of a model"""
    
    def __init__(
        self,
        model_name: str,
        version: int,
        stage: ModelStage = ModelStage.DEVELOPMENT,
        metrics: Optional[Dict[str, float]] = None,
        parameters: Optional[Dict[str, Any]] = None,
        tags: Optional[Dict[str, str]] = None,
        description: str = "",
        created_at: Optional[datetime] = None,
        artifact_path: Optional[str] = None
    ):
        self.model_name = model_name
        self.version = version
        self.stage = stage
        self.metrics = metrics or {}
        self.parameters = parameters or {}
        self.tags = tags or {}
        self.description = description
        self.created_at = created_at or datetime.now()
        self.artifact_path = artifact_path
        self.run_id = self._generate_run_id()
    
    def _generate_run_id(self) -> str:
        """Generate unique run ID"""
        data = f"{self.model_name}_{self.version}_{self.created_at.isoformat()}"
        return hashlib.sha256(data.encode()).hexdigest()[:16]
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary"""
        return {
            "model_name": self.model_name,
            "version": self.version,
            "stage": self.stage.value,
            "metrics": self.metrics,
            "parameters": self.parameters,
            "tags": self.tags,
            "description": self.description,
            "created_at": self.created_at.isoformat(),
            "artifact_path": self.artifact_path,
            "run_id": self.run_id
        }
    
    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ModelVersion":
        """Create from dictionary"""
        return cls(
            model_name=data["model_name"],
            version=data["version"],
            stage=ModelStage(data["stage"]),
            metrics=data.get("metrics", {}),
            parameters=data.get("parameters", {}),
            tags=data.get("tags", {}),
            description=data.get("description", ""),
            created_at=datetime.fromisoformat(data["created_at"]),
            artifact_path=data.get("artifact_path")
        )


class ModelRegistry:
    """
    Model Registry - Central repository for model versions
    Provides MLflow-like functionality for model versioning
    """
    
    def __init__(self, registry_path: str = "/app/model_registry"):
        self.registry_path = registry_path
        self.models: Dict[str, Dict[int, ModelVersion]] = {}
        self.metadata_file = os.path.join(registry_path, "registry_metadata.json")
        self._initialize()
    
    def _initialize(self):
        """Initialize registry directory and load existing metadata"""
        os.makedirs(self.registry_path, exist_ok=True)
        os.makedirs(os.path.join(self.registry_path, "models"), exist_ok=True)
        os.makedirs(os.path.join(self.registry_path, "artifacts"), exist_ok=True)
        
        if os.path.exists(self.metadata_file):
            self._load_metadata()
        else:
            self._save_metadata()
        
        logger.info(f"Model registry initialized at {self.registry_path}")
    
    def _load_metadata(self):
        """Load registry metadata from disk"""
        try:
            with open(self.metadata_file, "r") as f:
                data = json.load(f)
            
            for model_name, versions in data.get("models", {}).items():
                self.models[model_name] = {}
                for version_str, version_data in versions.items():
                    version = ModelVersion.from_dict(version_data)
                    self.models[model_name][int(version_str)] = version
            
            logger.info(f"Loaded {len(self.models)} models from registry")
        except Exception as e:
            logger.error(f"Failed to load registry metadata: {e}")
            self.models = {}
    
    def _save_metadata(self):
        """Save registry metadata to disk"""
        try:
            data = {
                "models": {},
                "updated_at": datetime.now().isoformat()
            }
            
            for model_name, versions in self.models.items():
                data["models"][model_name] = {}
                for version_num, version in versions.items():
                    data["models"][model_name][str(version_num)] = version.to_dict()
            
            with open(self.metadata_file, "w") as f:
                json.dump(data, f, indent=2)
            
            logger.debug("Registry metadata saved")
        except Exception as e:
            logger.error(f"Failed to save registry metadata: {e}")

    def register_model(
        self,
        model_name: str,
        artifact_path: str,
        metrics: Optional[Dict[str, float]] = None,
        parameters: Optional[Dict[str, Any]] = None,
        tags: Optional[Dict[str, str]] = None,
        description: str = ""
    ) -> ModelVersion:
        """
        Register a new model version
        
        Args:
            model_name: Name of the model
            artifact_path: Path to model artifacts
            metrics: Model performance metrics
            parameters: Training parameters
            tags: Custom tags
            description: Model description
        
        Returns:
            ModelVersion: The registered model version
        """
        validate_model_name(model_name)
        # Get next version number
        if model_name not in self.models:
            self.models[model_name] = {}
        
        existing_versions = list(self.models[model_name].keys())
        next_version = max(existing_versions, default=0) + 1
        
        # Create model version
        version = ModelVersion(
            model_name=model_name,
            version=next_version,
            stage=ModelStage.DEVELOPMENT,
            metrics=metrics,
            parameters=parameters,
            tags=tags,
            description=description
        )
        
        # Copy artifacts to registry (path verified to stay inside registry/artifacts).
        registry_artifact_path = safe_join(
            os.path.join(self.registry_path, "artifacts"),
            os.path.join(model_name, f"v{next_version}"),
        )
        os.makedirs(registry_artifact_path, exist_ok=True)
        
        if os.path.isfile(artifact_path):
            shutil.copy2(artifact_path, registry_artifact_path)
        elif os.path.isdir(artifact_path):
            shutil.copytree(artifact_path, registry_artifact_path, dirs_exist_ok=True)
        
        version.artifact_path = registry_artifact_path
        
        # Store version
        self.models[model_name][next_version] = version
        self._save_metadata()
        
        logger.info(f"Registered model {model_name} version {next_version}")
        return version
    
    def get_model_version(
        self,
        model_name: str,
        version: Optional[int] = None,
        stage: Optional[ModelStage] = None
    ) -> Optional[ModelVersion]:
        """
        Get a specific model version
        
        Args:
            model_name: Name of the model
            version: Specific version number (optional)
            stage: Get latest version in stage (optional)
        
        Returns:
            ModelVersion or None
        """
        if model_name not in self.models:
            return None
        
        versions = self.models[model_name]
        
        if version is not None:
            return versions.get(version)
        
        if stage is not None:
            # Get latest version in specified stage
            stage_versions = [
                v for v in versions.values() if v.stage == stage
            ]
            if stage_versions:
                return max(stage_versions, key=lambda v: v.version)
            return None
        
        # Return latest version
        if versions:
            return versions[max(versions.keys())]
        return None
    
    def get_production_model(self, model_name: str) -> Optional[ModelVersion]:
        """Get the production version of a model"""
        return self.get_model_version(model_name, stage=ModelStage.PRODUCTION)
    
    def transition_model_stage(
        self,
        model_name: str,
        version: int,
        stage: ModelStage,
        archive_existing: bool = True
    ) -> bool:
        """
        Transition a model version to a new stage
        
        Args:
            model_name: Name of the model
            version: Version number
            stage: Target stage
            archive_existing: Archive existing production model
        
        Returns:
            bool: Success status
        """
        if model_name not in self.models:
            logger.error(f"Model {model_name} not found")
            return False
        
        if version not in self.models[model_name]:
            logger.error(f"Version {version} not found for model {model_name}")
            return False
        
        # Archive existing production model if transitioning to production
        if stage == ModelStage.PRODUCTION and archive_existing:
            for v in self.models[model_name].values():
                if v.stage == ModelStage.PRODUCTION:
                    v.stage = ModelStage.ARCHIVED
                    logger.info(f"Archived {model_name} v{v.version}")
        
        # Update stage
        self.models[model_name][version].stage = stage
        self._save_metadata()
        
        logger.info(f"Transitioned {model_name} v{version} to {stage.value}")
        return True
    
    def list_models(self) -> List[str]:
        """List all registered model names"""
        return list(self.models.keys())
    
    def list_versions(
        self,
        model_name: str,
        stage: Optional[ModelStage] = None
    ) -> List[ModelVersion]:
        """List all versions of a model"""
        if model_name not in self.models:
            return []
        
        versions = list(self.models[model_name].values())
        
        if stage is not None:
            versions = [v for v in versions if v.stage == stage]
        
        return sorted(versions, key=lambda v: v.version, reverse=True)
    
    def delete_model_version(self, model_name: str, version: int) -> bool:
        """Delete a specific model version"""
        if model_name not in self.models:
            return False
        
        if version not in self.models[model_name]:
            return False
        
        model_version = self.models[model_name][version]
        
        # Remove artifacts
        if model_version.artifact_path and os.path.exists(model_version.artifact_path):
            shutil.rmtree(model_version.artifact_path)
        
        # Remove from registry
        del self.models[model_name][version]
        
        # Remove model entry if no versions left
        if not self.models[model_name]:
            del self.models[model_name]
        
        self._save_metadata()
        logger.info(f"Deleted {model_name} v{version}")
        return True
    
    def update_model_metrics(
        self,
        model_name: str,
        version: int,
        metrics: Dict[str, float]
    ) -> bool:
        """Update metrics for a model version"""
        if model_name not in self.models:
            return False
        
        if version not in self.models[model_name]:
            return False
        
        self.models[model_name][version].metrics.update(metrics)
        self._save_metadata()
        return True
    
    def compare_versions(
        self,
        model_name: str,
        version1: int,
        version2: int
    ) -> Optional[Dict[str, Any]]:
        """Compare two model versions"""
        v1 = self.get_model_version(model_name, version1)
        v2 = self.get_model_version(model_name, version2)
        
        if not v1 or not v2:
            return None
        
        return {
            "model_name": model_name,
            "version1": {
                "version": v1.version,
                "stage": v1.stage.value,
                "metrics": v1.metrics,
                "parameters": v1.parameters,
                "created_at": v1.created_at.isoformat()
            },
            "version2": {
                "version": v2.version,
                "stage": v2.stage.value,
                "metrics": v2.metrics,
                "parameters": v2.parameters,
                "created_at": v2.created_at.isoformat()
            },
            "metric_diff": {
                k: v2.metrics.get(k, 0) - v1.metrics.get(k, 0)
                for k in set(v1.metrics.keys()) | set(v2.metrics.keys())
            }
        }


class ExperimentTracker:
    """
    Experiment Tracker - Track ML experiments and runs
    Provides MLflow-like experiment tracking functionality
    """
    
    def __init__(self, tracking_path: str = "/app/experiments"):
        self.tracking_path = tracking_path
        self.experiments: Dict[str, Dict[str, Any]] = {}
        self.active_runs: Dict[str, Dict[str, Any]] = {}
        self.metadata_file = os.path.join(tracking_path, "experiments_metadata.json")
        self._initialize()
    
    def _initialize(self):
        """Initialize experiment tracking directory"""
        os.makedirs(self.tracking_path, exist_ok=True)
        
        if os.path.exists(self.metadata_file):
            self._load_metadata()
        else:
            self._save_metadata()
        
        logger.info(f"Experiment tracker initialized at {self.tracking_path}")
    
    def _load_metadata(self):
        """Load experiments metadata"""
        try:
            with open(self.metadata_file, "r") as f:
                data = json.load(f)
            self.experiments = data.get("experiments", {})
            logger.info(f"Loaded {len(self.experiments)} experiments")
        except Exception as e:
            logger.error(f"Failed to load experiments: {e}")
            self.experiments = {}
    
    def _save_metadata(self):
        """Save experiments metadata"""
        try:
            data = {
                "experiments": self.experiments,
                "updated_at": datetime.now().isoformat()
            }
            with open(self.metadata_file, "w") as f:
                json.dump(data, f, indent=2)
        except Exception as e:
            logger.error(f"Failed to save experiments: {e}")
    
    def create_experiment(
        self,
        name: str,
        description: str = "",
        tags: Optional[Dict[str, str]] = None
    ) -> str:
        """Create a new experiment"""
        experiment_id = hashlib.sha256(
            f"{name}_{datetime.now().isoformat()}".encode()
        ).hexdigest()[:16]
        
        self.experiments[experiment_id] = {
            "name": name,
            "description": description,
            "tags": tags or {},
            "created_at": datetime.now().isoformat(),
            "runs": []
        }
        
        # Create experiment directory
        exp_path = os.path.join(self.tracking_path, experiment_id)
        os.makedirs(exp_path, exist_ok=True)
        
        self._save_metadata()
        logger.info(f"Created experiment: {name} ({experiment_id})")
        return experiment_id
    
    def get_experiment(self, experiment_id: str) -> Optional[Dict[str, Any]]:
        """Get experiment by ID"""
        return self.experiments.get(experiment_id)
    
    def get_experiment_by_name(self, name: str) -> Optional[Dict[str, Any]]:
        """Get experiment by name"""
        for exp_id, exp in self.experiments.items():
            if exp["name"] == name:
                return {"id": exp_id, **exp}
        return None
    
    def start_run(
        self,
        experiment_id: str,
        run_name: Optional[str] = None,
        tags: Optional[Dict[str, str]] = None
    ) -> str:
        """Start a new run within an experiment"""
        if experiment_id not in self.experiments:
            raise ValueError(f"Experiment {experiment_id} not found")
        
        run_id = hashlib.sha256(
            f"{experiment_id}_{datetime.now().isoformat()}".encode()
        ).hexdigest()[:16]
        
        run_data = {
            "run_id": run_id,
            "experiment_id": experiment_id,
            "run_name": run_name or f"run_{run_id[:8]}",
            "status": "running",
            "start_time": datetime.now().isoformat(),
            "end_time": None,
            "metrics": {},
            "parameters": {},
            "tags": tags or {},
            "artifacts": []
        }
        
        self.active_runs[run_id] = run_data
        
        # Create run directory
        run_path = os.path.join(self.tracking_path, experiment_id, run_id)
        os.makedirs(run_path, exist_ok=True)
        
        logger.info(f"Started run {run_id} in experiment {experiment_id}")
        return run_id
    
    def log_metric(self, run_id: str, key: str, value: float, step: int = 0):
        """Log a metric for a run"""
        if run_id not in self.active_runs:
            logger.warning(f"Run {run_id} not found or not active")
            return
        
        if key not in self.active_runs[run_id]["metrics"]:
            self.active_runs[run_id]["metrics"][key] = []
        
        self.active_runs[run_id]["metrics"][key].append({
            "value": value,
            "step": step,
            "timestamp": datetime.now().isoformat()
        })
    
    def log_metrics(self, run_id: str, metrics: Dict[str, float], step: int = 0):
        """Log multiple metrics"""
        for key, value in metrics.items():
            self.log_metric(run_id, key, value, step)
    
    def log_param(self, run_id: str, key: str, value: Any):
        """Log a parameter for a run"""
        if run_id not in self.active_runs:
            logger.warning(f"Run {run_id} not found or not active")
            return
        
        self.active_runs[run_id]["parameters"][key] = value
    
    def log_params(self, run_id: str, params: Dict[str, Any]):
        """Log multiple parameters"""
        for key, value in params.items():
            self.log_param(run_id, key, value)
    
    def log_artifact(self, run_id: str, artifact_path: str, artifact_name: str = None):
        """Log an artifact for a run"""
        if run_id not in self.active_runs:
            logger.warning(f"Run {run_id} not found or not active")
            return
        
        experiment_id = self.active_runs[run_id]["experiment_id"]
        run_artifacts_path = os.path.join(
            self.tracking_path, experiment_id, run_id, "artifacts"
        )
        os.makedirs(run_artifacts_path, exist_ok=True)
        
        # Copy artifact. The name is client-controlled: basename + strict charset, and the
        # resolved destination must stay inside this run's artifacts directory.
        artifact_name = sanitize_artifact_name(artifact_name or os.path.basename(artifact_path))
        dest_path = safe_join(run_artifacts_path, artifact_name)
        
        if os.path.isfile(artifact_path):
            shutil.copy2(artifact_path, dest_path)
        elif os.path.isdir(artifact_path):
            shutil.copytree(artifact_path, dest_path, dirs_exist_ok=True)
        
        self.active_runs[run_id]["artifacts"].append({
            "name": artifact_name,
            "path": dest_path,
            "logged_at": datetime.now().isoformat()
        })
    
    def end_run(self, run_id: str, status: str = "completed"):
        """End a run"""
        if run_id not in self.active_runs:
            logger.warning(f"Run {run_id} not found or not active")
            return
        
        run_data = self.active_runs[run_id]
        run_data["status"] = status
        run_data["end_time"] = datetime.now().isoformat()
        
        # Save run data
        experiment_id = run_data["experiment_id"]
        run_file = os.path.join(
            self.tracking_path, experiment_id, run_id, "run_data.json"
        )
        with open(run_file, "w") as f:
            json.dump(run_data, f, indent=2)
        
        # Add to experiment runs
        self.experiments[experiment_id]["runs"].append(run_id)
        self._save_metadata()
        
        # Remove from active runs
        del self.active_runs[run_id]
        
        logger.info(f"Ended run {run_id} with status {status}")
    
    def get_run(self, experiment_id: str, run_id: str) -> Optional[Dict[str, Any]]:
        """Get run data"""
        # Check active runs first
        if run_id in self.active_runs:
            return self.active_runs[run_id]
        
        # Load from disk: only runs that belong to a known experiment (both ids are
        # client-supplied path segments).
        experiment = self.experiments.get(experiment_id)
        if not experiment or run_id not in experiment.get("runs", []):
            return None
        run_file = safe_join(
            self.tracking_path, os.path.join(experiment_id, run_id, "run_data.json")
        )
        if os.path.exists(run_file):
            with open(run_file, "r") as f:
                return json.load(f)
        
        return None
    
    def list_runs(self, experiment_id: str) -> List[Dict[str, Any]]:
        """List all runs in an experiment"""
        if experiment_id not in self.experiments:
            return []
        
        runs = []
        for run_id in self.experiments[experiment_id]["runs"]:
            run_data = self.get_run(experiment_id, run_id)
            if run_data:
                runs.append(run_data)
        
        return runs


class ModelLineageTracker:
    """
    Model Lineage Tracker - Track model lineage and dependencies
    """
    
    def __init__(self, lineage_path: str = "/app/model_lineage"):
        self.lineage_path = lineage_path
        self.lineage: Dict[str, Dict[str, Any]] = {}
        self.metadata_file = os.path.join(lineage_path, "lineage_metadata.json")
        self._initialize()
    
    def _initialize(self):
        """Initialize lineage tracking"""
        os.makedirs(self.lineage_path, exist_ok=True)
        
        if os.path.exists(self.metadata_file):
            self._load_metadata()
        else:
            self._save_metadata()
    
    def _load_metadata(self):
        """Load lineage metadata"""
        try:
            with open(self.metadata_file, "r") as f:
                self.lineage = json.load(f)
        except Exception as e:
            logger.error(f"Failed to load lineage: {e}")
            self.lineage = {}
    
    def _save_metadata(self):
        """Save lineage metadata"""
        try:
            with open(self.metadata_file, "w") as f:
                json.dump(self.lineage, f, indent=2)
        except Exception as e:
            logger.error(f"Failed to save lineage: {e}")
    
    def record_lineage(
        self,
        model_name: str,
        version: int,
        training_data: Dict[str, Any],
        parent_model: Optional[Dict[str, Any]] = None,
        preprocessing_steps: Optional[List[str]] = None,
        feature_engineering: Optional[Dict[str, Any]] = None
    ):
        """Record model lineage information"""
        lineage_key = f"{model_name}_v{version}"
        
        self.lineage[lineage_key] = {
            "model_name": model_name,
            "version": version,
            "training_data": training_data,
            "parent_model": parent_model,
            "preprocessing_steps": preprocessing_steps or [],
            "feature_engineering": feature_engineering or {},
            "recorded_at": datetime.now().isoformat()
        }
        
        self._save_metadata()
        logger.info(f"Recorded lineage for {lineage_key}")
    
    def get_lineage(self, model_name: str, version: int) -> Optional[Dict[str, Any]]:
        """Get lineage for a model version"""
        lineage_key = f"{model_name}_v{version}"
        return self.lineage.get(lineage_key)
    
    def get_model_ancestry(self, model_name: str, version: int) -> List[Dict[str, Any]]:
        """Get full ancestry chain for a model"""
        ancestry = []
        current = self.get_lineage(model_name, version)
        
        while current:
            ancestry.append(current)
            parent = current.get("parent_model")
            if parent:
                current = self.get_lineage(
                    parent["model_name"],
                    parent["version"]
                )
            else:
                break
        
        return ancestry


# Create singleton instances
model_registry = ModelRegistry()
experiment_tracker = ExperimentTracker()
lineage_tracker = ModelLineageTracker()
