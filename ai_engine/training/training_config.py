from dataclasses import dataclass
from pathlib import Path

BASE_AI_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class TrainingConfig:
    dataset_path: Path = BASE_AI_DIR / "datasets" / "processed" / "spoilers_dataset.csv"
    models_dir: Path = BASE_AI_DIR / "artifacts" / "models"
    manifests_dir: Path = BASE_AI_DIR / "artifacts" / "manifests"
    test_size: float = 0.20
    val_size: float = 0.15
    random_state: int = 42
    max_features: int = 12000
    model_version: str = "2.0.0"
