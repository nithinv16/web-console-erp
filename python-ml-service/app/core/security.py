"""
Security helpers: API-key auth, safe names/paths, and the trusted-model manifest.
"""
import hashlib
import hmac
import json
import os
import re
import tempfile
from typing import Dict

from fastapi import HTTPException, Request, status

from app.config import settings

# ============================================================================
# API key authentication
# ============================================================================

API_KEY_HEADER = "X-API-Key"

# Unauthenticated endpoints (container/orchestrator health probe only).
_PUBLIC_ENDPOINTS = {("GET", "/health"), ("GET", "/health/"), ("HEAD", "/health"), ("HEAD", "/health/")}


async def require_api_key(request: Request) -> None:
    """
    Global FastAPI dependency. Requires `X-API-Key` to equal ML_SERVICE_API_KEY.
    Fails closed with 503 when the key is not configured.
    """
    if (request.method, request.url.path) in _PUBLIC_ENDPOINTS:
        return

    expected = settings.ML_SERVICE_API_KEY or ""
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Service authentication is not configured",
        )

    provided = request.headers.get(API_KEY_HEADER) or ""
    if not hmac.compare_digest(provided.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing API key",
        )


# ============================================================================
# Name / path validation
# ============================================================================

MODEL_NAME_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
ARTIFACT_NAME_RE = re.compile(r"^[A-Za-z0-9._-]{1,128}$")


class UnsafeNameError(ValueError):
    """A client-supplied name could escape its directory or is malformed."""


class UntrustedModelError(PermissionError):
    """A model file was not written by this service (or was modified since)."""


def validate_model_name(name: str) -> str:
    if not isinstance(name, str) or not MODEL_NAME_RE.fullmatch(name):
        raise UnsafeNameError("Invalid model name (allowed: A-Z a-z 0-9 _ -, max 64 chars)")
    return name


def sanitize_artifact_name(name: str) -> str:
    if not isinstance(name, str) or ".." in name:
        raise UnsafeNameError("Invalid artifact name")
    base = os.path.basename(name.replace("\\", "/"))
    if (
        not base
        or base in (".", "..")
        or ".." in base
        or not ARTIFACT_NAME_RE.fullmatch(base)
    ):
        raise UnsafeNameError("Invalid artifact name (allowed: A-Z a-z 0-9 . _ -, max 128 chars, no '..')")
    return base


def safe_join(base_dir: str, name: str) -> str:
    """Join `name` under `base_dir` and verify the resolved path stays strictly inside it."""
    real_base = os.path.realpath(base_dir)
    candidate = os.path.realpath(os.path.join(real_base, name))
    if candidate == real_base or os.path.commonpath([real_base, candidate]) != real_base:
        raise UnsafeNameError("Path escapes its base directory")
    return candidate


# ============================================================================
# Trusted model manifest (sha256 of every model file this service saved)
# ============================================================================

MANIFEST_FILENAME = ".model_manifest.json"


def _manifest_path(model_dir: str) -> str:
    return os.path.join(model_dir, MANIFEST_FILENAME)


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def read_manifest(model_dir: str) -> Dict[str, str]:
    try:
        with open(_manifest_path(model_dir), "r") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def record_trusted_model(model_dir: str, model_file: str) -> str:
    """Record the sha256 of a model file the service just wrote. Atomic replace of the manifest."""
    digest = sha256_file(model_file)
    manifest = read_manifest(model_dir)
    manifest[os.path.basename(model_file)] = digest
    fd, tmp = tempfile.mkstemp(dir=model_dir, prefix=".manifest-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w") as f:
            json.dump(manifest, f, indent=2, sort_keys=True)
        os.replace(tmp, _manifest_path(model_dir))
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return digest


def verify_trusted_model(model_dir: str, model_file: str) -> None:
    """Raise UntrustedModelError unless model_file matches the digest recorded at save time."""
    expected = read_manifest(model_dir).get(os.path.basename(model_file))
    if not expected:
        raise UntrustedModelError("Model file was not saved by this service; refusing to load it")
    if not hmac.compare_digest(expected, sha256_file(model_file)):
        raise UntrustedModelError("Model file changed since it was saved; refusing to load it")
