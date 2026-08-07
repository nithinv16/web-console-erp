"""
Model Serving Service - Production-grade model serving with auto-scaling and load balancing
Implements Task 30.2: Implement model serving
"""

import logging
import asyncio
import time
from typing import Dict, Any, Optional, List, Callable
from datetime import datetime, timedelta
from enum import Enum
from dataclasses import dataclass, field
from collections import deque
import threading
import hashlib
import json

logger = logging.getLogger(__name__)


class ModelStatus(str, Enum):
    """Model serving status"""
    LOADING = "loading"
    READY = "ready"
    BUSY = "busy"
    ERROR = "error"
    UNLOADING = "unloading"


class ScalingPolicy(str, Enum):
    """Auto-scaling policies"""
    CPU_BASED = "cpu_based"
    LATENCY_BASED = "latency_based"
    REQUEST_BASED = "request_based"
    CUSTOM = "custom"


@dataclass
class ModelEndpoint:
    """Represents a model serving endpoint"""
    model_name: str
    version: int
    endpoint_id: str
    status: ModelStatus = ModelStatus.LOADING
    replicas: int = 1
    min_replicas: int = 1
    max_replicas: int = 10
    target_latency_ms: float = 100.0
    created_at: datetime = field(default_factory=datetime.now)
    last_request_at: Optional[datetime] = None
    total_requests: int = 0
    total_errors: int = 0
    avg_latency_ms: float = 0.0
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "model_name": self.model_name,
            "version": self.version,
            "endpoint_id": self.endpoint_id,
            "status": self.status.value,
            "replicas": self.replicas,
            "min_replicas": self.min_replicas,
            "max_replicas": self.max_replicas,
            "target_latency_ms": self.target_latency_ms,
            "created_at": self.created_at.isoformat(),
            "last_request_at": self.last_request_at.isoformat() if self.last_request_at else None,
            "total_requests": self.total_requests,
            "total_errors": self.total_errors,
            "avg_latency_ms": self.avg_latency_ms
        }


@dataclass
class ModelReplica:
    """Represents a model replica instance"""
    replica_id: str
    endpoint_id: str
    status: ModelStatus = ModelStatus.LOADING
    current_requests: int = 0
    max_concurrent_requests: int = 10
    created_at: datetime = field(default_factory=datetime.now)
    last_health_check: Optional[datetime] = None
    health_check_failures: int = 0


@dataclass
class InferenceRequest:
    """Represents an inference request"""
    request_id: str
    endpoint_id: str
    input_data: Dict[str, Any]
    created_at: datetime = field(default_factory=datetime.now)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    result: Optional[Any] = None
    error: Optional[str] = None


class LoadBalancer:
    """
    Load Balancer for distributing requests across model replicas
    Supports multiple load balancing strategies
    """
    
    def __init__(self, strategy: str = "round_robin"):
        self.strategy = strategy
        self.replica_index: Dict[str, int] = {}  # endpoint_id -> current index
        self.request_counts: Dict[str, int] = {}  # replica_id -> request count
        self._lock = threading.Lock()
    
    def select_replica(
        self,
        endpoint_id: str,
        replicas: List[ModelReplica]
    ) -> Optional[ModelReplica]:
        """Select a replica for handling a request"""
        available_replicas = [
            r for r in replicas 
            if r.status == ModelStatus.READY 
            and r.current_requests < r.max_concurrent_requests
        ]
        
        if not available_replicas:
            return None
        
        with self._lock:
            if self.strategy == "round_robin":
                return self._round_robin(endpoint_id, available_replicas)
            elif self.strategy == "least_connections":
                return self._least_connections(available_replicas)
            elif self.strategy == "weighted":
                return self._weighted(available_replicas)
            else:
                return available_replicas[0]
    
    def _round_robin(
        self,
        endpoint_id: str,
        replicas: List[ModelReplica]
    ) -> ModelReplica:
        """Round-robin load balancing"""
        if endpoint_id not in self.replica_index:
            self.replica_index[endpoint_id] = 0
        
        index = self.replica_index[endpoint_id] % len(replicas)
        self.replica_index[endpoint_id] = index + 1
        return replicas[index]
    
    def _least_connections(self, replicas: List[ModelReplica]) -> ModelReplica:
        """Least connections load balancing"""
        return min(replicas, key=lambda r: r.current_requests)
    
    def _weighted(self, replicas: List[ModelReplica]) -> ModelReplica:
        """Weighted load balancing based on available capacity"""
        weights = [
            (r.max_concurrent_requests - r.current_requests) / r.max_concurrent_requests
            for r in replicas
        ]
        total_weight = sum(weights)
        if total_weight == 0:
            return replicas[0]
        
        # Select based on weight
        import random
        r = random.uniform(0, total_weight)
        cumulative = 0
        for i, w in enumerate(weights):
            cumulative += w
            if r <= cumulative:
                return replicas[i]
        return replicas[-1]


class AutoScaler:
    """
    Auto-scaler for dynamically adjusting model replicas
    Supports multiple scaling policies
    """
    
    def __init__(
        self,
        policy: ScalingPolicy = ScalingPolicy.LATENCY_BASED,
        scale_up_threshold: float = 0.8,
        scale_down_threshold: float = 0.3,
        cooldown_seconds: int = 60
    ):
        self.policy = policy
        self.scale_up_threshold = scale_up_threshold
        self.scale_down_threshold = scale_down_threshold
        self.cooldown_seconds = cooldown_seconds
        self.last_scale_time: Dict[str, datetime] = {}
        self.metrics_history: Dict[str, deque] = {}
        self._lock = threading.Lock()
    
    def should_scale(
        self,
        endpoint: ModelEndpoint,
        replicas: List[ModelReplica],
        current_metrics: Dict[str, float]
    ) -> tuple[bool, int]:
        """
        Determine if scaling is needed
        Returns: (should_scale, target_replicas)
        """
        with self._lock:
            # Check cooldown
            if endpoint.endpoint_id in self.last_scale_time:
                elapsed = (datetime.now() - self.last_scale_time[endpoint.endpoint_id]).total_seconds()
                if elapsed < self.cooldown_seconds:
                    return False, endpoint.replicas
            
            # Store metrics history
            if endpoint.endpoint_id not in self.metrics_history:
                self.metrics_history[endpoint.endpoint_id] = deque(maxlen=60)
            self.metrics_history[endpoint.endpoint_id].append(current_metrics)
            
            # Calculate scaling decision based on policy
            if self.policy == ScalingPolicy.LATENCY_BASED:
                return self._latency_based_scaling(endpoint, current_metrics)
            elif self.policy == ScalingPolicy.REQUEST_BASED:
                return self._request_based_scaling(endpoint, replicas, current_metrics)
            elif self.policy == ScalingPolicy.CPU_BASED:
                return self._cpu_based_scaling(endpoint, current_metrics)
            else:
                return False, endpoint.replicas
    
    def _latency_based_scaling(
        self,
        endpoint: ModelEndpoint,
        metrics: Dict[str, float]
    ) -> tuple[bool, int]:
        """Scale based on latency"""
        current_latency = metrics.get("avg_latency_ms", 0)
        target_latency = endpoint.target_latency_ms
        
        if current_latency > target_latency * 1.5:
            # Scale up
            new_replicas = min(endpoint.replicas + 1, endpoint.max_replicas)
            if new_replicas > endpoint.replicas:
                return True, new_replicas
        elif current_latency < target_latency * 0.5 and endpoint.replicas > endpoint.min_replicas:
            # Scale down
            new_replicas = max(endpoint.replicas - 1, endpoint.min_replicas)
            if new_replicas < endpoint.replicas:
                return True, new_replicas
        
        return False, endpoint.replicas
    
    def _request_based_scaling(
        self,
        endpoint: ModelEndpoint,
        replicas: List[ModelReplica],
        metrics: Dict[str, float]
    ) -> tuple[bool, int]:
        """Scale based on request queue depth"""
        total_capacity = sum(r.max_concurrent_requests for r in replicas)
        current_load = sum(r.current_requests for r in replicas)
        utilization = current_load / total_capacity if total_capacity > 0 else 0
        
        if utilization > self.scale_up_threshold:
            new_replicas = min(endpoint.replicas + 1, endpoint.max_replicas)
            if new_replicas > endpoint.replicas:
                return True, new_replicas
        elif utilization < self.scale_down_threshold and endpoint.replicas > endpoint.min_replicas:
            new_replicas = max(endpoint.replicas - 1, endpoint.min_replicas)
            if new_replicas < endpoint.replicas:
                return True, new_replicas
        
        return False, endpoint.replicas
    
    def _cpu_based_scaling(
        self,
        endpoint: ModelEndpoint,
        metrics: Dict[str, float]
    ) -> tuple[bool, int]:
        """Scale based on CPU utilization"""
        cpu_utilization = metrics.get("cpu_utilization", 0)
        
        if cpu_utilization > self.scale_up_threshold:
            new_replicas = min(endpoint.replicas + 1, endpoint.max_replicas)
            if new_replicas > endpoint.replicas:
                return True, new_replicas
        elif cpu_utilization < self.scale_down_threshold and endpoint.replicas > endpoint.min_replicas:
            new_replicas = max(endpoint.replicas - 1, endpoint.min_replicas)
            if new_replicas < endpoint.replicas:
                return True, new_replicas
        
        return False, endpoint.replicas
    
    def record_scale_event(self, endpoint_id: str):
        """Record a scaling event for cooldown tracking"""
        with self._lock:
            self.last_scale_time[endpoint_id] = datetime.now()




class ModelServingManager:
    """
    Model Serving Manager - Central orchestrator for model serving
    Manages endpoints, replicas, load balancing, and auto-scaling
    """
    
    def __init__(
        self,
        load_balancer_strategy: str = "least_connections",
        scaling_policy: ScalingPolicy = ScalingPolicy.LATENCY_BASED
    ):
        self.endpoints: Dict[str, ModelEndpoint] = {}
        self.replicas: Dict[str, List[ModelReplica]] = {}  # endpoint_id -> replicas
        self.load_balancer = LoadBalancer(strategy=load_balancer_strategy)
        self.auto_scaler = AutoScaler(policy=scaling_policy)
        self.request_queue: Dict[str, deque] = {}
        self.model_loaders: Dict[str, Callable] = {}
        self._lock = threading.Lock()
        self._running = False
        self._scaling_task: Optional[asyncio.Task] = None
        self._health_check_task: Optional[asyncio.Task] = None
        
        logger.info("Model Serving Manager initialized")
    
    def register_model_loader(self, model_type: str, loader: Callable):
        """Register a model loader function for a model type"""
        self.model_loaders[model_type] = loader
        logger.info(f"Registered model loader for type: {model_type}")
    
    async def create_endpoint(
        self,
        model_name: str,
        version: int,
        min_replicas: int = 1,
        max_replicas: int = 10,
        target_latency_ms: float = 100.0
    ) -> ModelEndpoint:
        """Create a new model serving endpoint"""
        endpoint_id = self._generate_endpoint_id(model_name, version)
        
        with self._lock:
            if endpoint_id in self.endpoints:
                logger.warning(f"Endpoint {endpoint_id} already exists")
                return self.endpoints[endpoint_id]
            
            endpoint = ModelEndpoint(
                model_name=model_name,
                version=version,
                endpoint_id=endpoint_id,
                min_replicas=min_replicas,
                max_replicas=max_replicas,
                target_latency_ms=target_latency_ms
            )
            
            self.endpoints[endpoint_id] = endpoint
            self.replicas[endpoint_id] = []
            self.request_queue[endpoint_id] = deque()
        
        # Create initial replicas
        for i in range(min_replicas):
            await self._create_replica(endpoint_id)
        
        endpoint.status = ModelStatus.READY
        endpoint.replicas = min_replicas
        
        logger.info(f"Created endpoint {endpoint_id} with {min_replicas} replicas")
        return endpoint
    
    async def delete_endpoint(self, endpoint_id: str) -> bool:
        """Delete a model serving endpoint"""
        with self._lock:
            if endpoint_id not in self.endpoints:
                return False
            
            # Mark endpoint as unloading
            self.endpoints[endpoint_id].status = ModelStatus.UNLOADING
            
            # Remove all replicas
            for replica in self.replicas.get(endpoint_id, []):
                await self._delete_replica(endpoint_id, replica.replica_id)
            
            # Clean up
            del self.endpoints[endpoint_id]
            del self.replicas[endpoint_id]
            if endpoint_id in self.request_queue:
                del self.request_queue[endpoint_id]
        
        logger.info(f"Deleted endpoint {endpoint_id}")
        return True
    
    async def _create_replica(self, endpoint_id: str) -> ModelReplica:
        """Create a new replica for an endpoint"""
        replica_id = f"{endpoint_id}_replica_{len(self.replicas.get(endpoint_id, []))}"
        
        replica = ModelReplica(
            replica_id=replica_id,
            endpoint_id=endpoint_id,
            status=ModelStatus.LOADING
        )
        
        with self._lock:
            if endpoint_id not in self.replicas:
                self.replicas[endpoint_id] = []
            self.replicas[endpoint_id].append(replica)
        
        # Simulate model loading (in production, this would load the actual model)
        await asyncio.sleep(0.1)  # Simulated loading time
        replica.status = ModelStatus.READY
        replica.last_health_check = datetime.now()
        
        logger.info(f"Created replica {replica_id}")
        return replica
    
    async def _delete_replica(self, endpoint_id: str, replica_id: str) -> bool:
        """Delete a replica"""
        with self._lock:
            if endpoint_id not in self.replicas:
                return False
            
            self.replicas[endpoint_id] = [
                r for r in self.replicas[endpoint_id] 
                if r.replica_id != replica_id
            ]
        
        logger.info(f"Deleted replica {replica_id}")
        return True
    
    async def predict(
        self,
        endpoint_id: str,
        input_data: Dict[str, Any],
        timeout_seconds: float = 30.0
    ) -> Dict[str, Any]:
        """Make a prediction using the specified endpoint"""
        if endpoint_id not in self.endpoints:
            raise ValueError(f"Endpoint {endpoint_id} not found")
        
        endpoint = self.endpoints[endpoint_id]
        if endpoint.status != ModelStatus.READY:
            raise RuntimeError(f"Endpoint {endpoint_id} is not ready: {endpoint.status}")
        
        # Create request
        request_id = self._generate_request_id()
        request = InferenceRequest(
            request_id=request_id,
            endpoint_id=endpoint_id,
            input_data=input_data
        )
        
        start_time = time.time()
        
        try:
            # Select replica using load balancer
            replica = self.load_balancer.select_replica(
                endpoint_id,
                self.replicas.get(endpoint_id, [])
            )
            
            if not replica:
                raise RuntimeError("No available replicas")
            
            # Execute prediction
            replica.current_requests += 1
            request.started_at = datetime.now()
            
            try:
                # Simulate prediction (in production, this would call the actual model)
                result = await self._execute_prediction(replica, input_data)
                request.result = result
                request.completed_at = datetime.now()
                
                # Update metrics
                latency_ms = (time.time() - start_time) * 1000
                self._update_metrics(endpoint, latency_ms, success=True)
                
                return {
                    "request_id": request_id,
                    "prediction": result,
                    "latency_ms": latency_ms,
                    "replica_id": replica.replica_id
                }
                
            finally:
                replica.current_requests -= 1
                
        except Exception as e:
            request.error = str(e)
            self._update_metrics(endpoint, 0, success=False)
            raise
    
    async def _execute_prediction(
        self,
        replica: ModelReplica,
        input_data: Dict[str, Any]
    ) -> Any:
        """Execute prediction on a replica (placeholder for actual model inference)"""
        # Simulate inference time
        await asyncio.sleep(0.01)
        
        # Return placeholder result
        return {
            "prediction": "placeholder_result",
            "confidence": 0.95,
            "input_processed": True
        }
    
    def _update_metrics(self, endpoint: ModelEndpoint, latency_ms: float, success: bool):
        """Update endpoint metrics"""
        endpoint.total_requests += 1
        endpoint.last_request_at = datetime.now()
        
        if not success:
            endpoint.total_errors += 1
        else:
            # Update rolling average latency
            alpha = 0.1  # Smoothing factor
            endpoint.avg_latency_ms = (
                alpha * latency_ms + (1 - alpha) * endpoint.avg_latency_ms
            )
    
    async def scale_endpoint(self, endpoint_id: str, target_replicas: int) -> bool:
        """Manually scale an endpoint to target replicas"""
        if endpoint_id not in self.endpoints:
            return False
        
        endpoint = self.endpoints[endpoint_id]
        current_replicas = len(self.replicas.get(endpoint_id, []))
        
        target_replicas = max(endpoint.min_replicas, min(target_replicas, endpoint.max_replicas))
        
        if target_replicas > current_replicas:
            # Scale up
            for _ in range(target_replicas - current_replicas):
                await self._create_replica(endpoint_id)
        elif target_replicas < current_replicas:
            # Scale down
            replicas_to_remove = current_replicas - target_replicas
            for replica in self.replicas[endpoint_id][-replicas_to_remove:]:
                await self._delete_replica(endpoint_id, replica.replica_id)
        
        endpoint.replicas = target_replicas
        self.auto_scaler.record_scale_event(endpoint_id)
        
        logger.info(f"Scaled endpoint {endpoint_id} to {target_replicas} replicas")
        return True
    
    async def auto_scale_check(self):
        """Check all endpoints for auto-scaling needs"""
        for endpoint_id, endpoint in self.endpoints.items():
            if endpoint.status != ModelStatus.READY:
                continue
            
            replicas = self.replicas.get(endpoint_id, [])
            metrics = {
                "avg_latency_ms": endpoint.avg_latency_ms,
                "total_requests": endpoint.total_requests,
                "error_rate": endpoint.total_errors / max(endpoint.total_requests, 1)
            }
            
            should_scale, target = self.auto_scaler.should_scale(endpoint, replicas, metrics)
            
            if should_scale:
                await self.scale_endpoint(endpoint_id, target)
    
    async def health_check(self):
        """Perform health checks on all replicas"""
        for endpoint_id, replicas in self.replicas.items():
            for replica in replicas:
                # Simulate health check
                replica.last_health_check = datetime.now()
                
                # Check for unhealthy replicas
                if replica.health_check_failures >= 3:
                    logger.warning(f"Replica {replica.replica_id} unhealthy, replacing...")
                    await self._delete_replica(endpoint_id, replica.replica_id)
                    await self._create_replica(endpoint_id)
    
    async def start_background_tasks(self):
        """Start background tasks for auto-scaling and health checks"""
        self._running = True
        
        async def scaling_loop():
            while self._running:
                try:
                    await self.auto_scale_check()
                except Exception as e:
                    logger.error(f"Auto-scaling error: {e}")
                await asyncio.sleep(10)  # Check every 10 seconds
        
        async def health_check_loop():
            while self._running:
                try:
                    await self.health_check()
                except Exception as e:
                    logger.error(f"Health check error: {e}")
                await asyncio.sleep(30)  # Check every 30 seconds
        
        self._scaling_task = asyncio.create_task(scaling_loop())
        self._health_check_task = asyncio.create_task(health_check_loop())
        
        logger.info("Background tasks started")
    
    async def stop_background_tasks(self):
        """Stop background tasks"""
        self._running = False
        
        if self._scaling_task:
            self._scaling_task.cancel()
        if self._health_check_task:
            self._health_check_task.cancel()
        
        logger.info("Background tasks stopped")
    
    def get_endpoint(self, endpoint_id: str) -> Optional[ModelEndpoint]:
        """Get endpoint by ID"""
        return self.endpoints.get(endpoint_id)
    
    def get_endpoint_by_model(self, model_name: str, version: int) -> Optional[ModelEndpoint]:
        """Get endpoint by model name and version"""
        endpoint_id = self._generate_endpoint_id(model_name, version)
        return self.endpoints.get(endpoint_id)
    
    def list_endpoints(self) -> List[Dict[str, Any]]:
        """List all endpoints"""
        return [endpoint.to_dict() for endpoint in self.endpoints.values()]
    
    def get_endpoint_metrics(self, endpoint_id: str) -> Optional[Dict[str, Any]]:
        """Get detailed metrics for an endpoint"""
        if endpoint_id not in self.endpoints:
            return None
        
        endpoint = self.endpoints[endpoint_id]
        replicas = self.replicas.get(endpoint_id, [])
        
        return {
            "endpoint_id": endpoint_id,
            "model_name": endpoint.model_name,
            "version": endpoint.version,
            "status": endpoint.status.value,
            "replicas": {
                "current": len(replicas),
                "min": endpoint.min_replicas,
                "max": endpoint.max_replicas,
                "ready": sum(1 for r in replicas if r.status == ModelStatus.READY),
                "busy": sum(1 for r in replicas if r.current_requests > 0)
            },
            "requests": {
                "total": endpoint.total_requests,
                "errors": endpoint.total_errors,
                "error_rate": endpoint.total_errors / max(endpoint.total_requests, 1)
            },
            "latency": {
                "avg_ms": endpoint.avg_latency_ms,
                "target_ms": endpoint.target_latency_ms
            },
            "last_request_at": endpoint.last_request_at.isoformat() if endpoint.last_request_at else None
        }
    
    def _generate_endpoint_id(self, model_name: str, version: int) -> str:
        """Generate unique endpoint ID"""
        return f"{model_name}_v{version}"
    
    def _generate_request_id(self) -> str:
        """Generate unique request ID"""
        data = f"{datetime.now().isoformat()}_{id(self)}"
        return hashlib.sha256(data.encode()).hexdigest()[:16]


# Create singleton instance
model_serving_manager = ModelServingManager()
