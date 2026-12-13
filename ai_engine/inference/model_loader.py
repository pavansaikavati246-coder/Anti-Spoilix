import json
from pathlib import Path
from typing import Any, Dict, Optional
import joblib

from ai_engine.training.training_config import TrainingConfig


class LoadedModelBundle:
    def __init__(self, pipeline: Any, manifest: Dict[str, Any]):
        self.pipeline = pipeline
        self.manifest = manifest

    @property
    def version(self) -> str:
        return str(self.manifest.get("model_version", "unknown"))

    @property
    def algorithm(self) -> str:
        return str(self.manifest.get("selected_algorithm", "unknown"))


_cached_bundle: Optional[LoadedModelBundle] = None


def load_active_model(force_reload: bool = False) -> Optional[LoadedModelBundle]:
    global _cached_bundle
    if _cached_bundle is not None and not force_reload:
        return _cached_bundle

    cfg = TrainingConfig()
    manifest_path = cfg.manifests_dir / "active_model.json"
    if not manifest_path.exists():
        return None

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    artifact_file = manifest.get("artifact_file")
    artifact_path = Path(manifest.get("artifact_path", ""))
    if not artifact_path.exists() and artifact_file:
        artifact_path = cfg.models_dir / artifact_file
    if not artifact_path.exists():
        return None

    pipeline = joblib.load(artifact_path)
    _cached_bundle = LoadedModelBundle(pipeline=pipeline, manifest=manifest)
    return _cached_bundle
