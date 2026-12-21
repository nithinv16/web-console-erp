"""
Model Manager - Handles loading, caching, and lifecycle of ML models
"""

import logging
from typing import Dict, Any, Optional
import joblib
import os
from datetime import datetime
import asyncio

from app.config import settings
from app.core.security import (
    validate_model_name,
    safe_join,
    record_trusted_model,
    verify_trusted_model,
)

logger = logging.getLogger(__name__)

class ModelManager:
    """Manages ML model lifecycle"""
    
    def __init__(self):
        self.models: Dict[str, Any] = {}
        self.model_metadata: Dict[str, Dict[str, Any]] = {}
        self.max_cache_size = settings.MODEL_CACHE_SIZE
        self.initialized = False
    
    async def initialize(self):
        """Initialize model manager"""
        if self.initialized:
            return
        
        # Create model directory if it doesn't exist
        os.makedirs(settings.MODEL_PATH, exist_ok=True)
        
        logger.info("Model manager initialized")
        self.initialized = True
    
    async def load_model(
        self,
        model_name: str,
        model_type: str,
        model_path: Optional[str] = None
    ) -> Any:
        """Load a model from disk.

        Only files this service saved itself (sha256 recorded in the model manifest at save
        time) are unpickled: joblib.load executes arbitrary code from the file.
        """
        validate_model_name(model_name)
        # Check if model is already loaded
        if model_name in self.models:
            logger.info(f"Using cached model: {model_name}")
            self.model_metadata[model_name]["last_used"] = datetime.now()
            self.model_metadata[model_name]["usage_count"] += 1
            return self.models[model_name]
        
        # Check cache size
        if len(self.models) >= self.max_cache_size:
            await self._evict_least_used()
        
        # Load model
        try:
            if model_path is None:
                model_path = safe_join(settings.MODEL_PATH, f"{model_name}.pkl")
            else:
                # Explicit paths must still live directly under MODEL_PATH.
                model_path = safe_join(settings.MODEL_PATH, os.path.basename(model_path))
            if not os.path.exists(model_path):
                raise FileNotFoundError(f"Model file not found: {model_name}")
            verify_trusted_model(settings.MODEL_PATH, model_path)
            logger.info(f"Loading model: {model_name} from {model_path}")
            model = joblib.load(model_path)
            
            # Cache model
            self.models[model_name] = model
            self.model_metadata[model_name] = {
                "type": model_type,
                "path": model_path,
                "loaded_at": datetime.now(),
                "last_used": datetime.now(),
                "usage_count": 1
            }
            
            logger.info(f"Model loaded successfully: {model_name}")
            return model
            
        except Exception as e:
            logger.error(f"Failed to load model {model_name}: {e}")
            raise
    
    async def save_model(
        self,
        model: Any,
        model_name: str,
        model_type: str,
        metadata: Optional[Dict[str, Any]] = None
    ) -> str:
        """Save a model to disk and record its sha256 as trusted."""
        validate_model_name(model_name)
        try:
            os.makedirs(settings.MODEL_PATH, exist_ok=True)
            model_path = safe_join(settings.MODEL_PATH, f"{model_name}.pkl")
            logger.info(f"Saving model: {model_name} to {model_path}")
            joblib.dump(model, model_path)
            record_trusted_model(settings.MODEL_PATH, model_path)
            
            # Update cache
            self.models[model_name] = model
            self.model_metadata[model_name] = {
                "type": model_type,
                "path": model_path,
                "loaded_at": datetime.now(),
                "last_used": datetime.now(),
                "usage_count": 0,
                **(metadata or {})
            }
            
            logger.info(f"Model saved successfully: {model_name}")
            return model_path
            
        except Exception as e:
            logger.error(f"Failed to save model {model_name}: {e}")
            raise
    
    async def unload_model(self, model_name: str):
        """Unload a model from cache"""
        if model_name in self.models:
            del self.models[model_name]
            del self.model_metadata[model_name]
            logger.info(f"Model unloaded: {model_name}")
    
    async def _evict_least_used(self):
        """Evict least recently used model"""
        if not self.models:
            return
        
        # Find least recently used model
        lru_model = min(
            self.model_metadata.items(),
            key=lambda x: x[1]["last_used"]
        )
        
        model_name = lru_model[0]
        await self.unload_model(model_name)
        logger.info(f"Evicted least used model: {model_name}")
    
    async def load_default_models(self):
        """Load default models on startup"""
        # This can be customized based on which models should be pre-loaded
        logger.info("Loading default models...")
        # Add default model loading logic here
    
    async def cleanup(self):
        """Cleanup resources"""
        logger.info("Cleaning up model manager...")
        self.models.clear()
        self.model_metadata.clear()
    
    def get_model_info(self, model_name: str) -> Optional[Dict[str, Any]]:
        """Get model metadata"""
        return self.model_metadata.get(model_name)
    
    def list_models(self) -> Dict[str, Dict[str, Any]]:
        """List all loaded models"""
        return self.model_metadata.copy()

# Create singleton instance
model_manager = ModelManager()
