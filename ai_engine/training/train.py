from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any, Dict
import joblib

from ai_engine.evaluation.calibration import compute_brier_multiclass
from ai_engine.evaluation.confusion_matrix import build_confusion_matrix
from ai_engine.evaluation.evaluation_report import write_evaluation_report
from ai_engine.evaluation.metrics import compute_classification_metrics
from ai_engine.training.dataset_loader import load_spoiler_dataset
from ai_engine.training.hyperparameter_tuning import evaluate_candidates
from ai_engine.training.train_test_split import split_dataset_leak_free
from ai_engine.training.training_config import TrainingConfig


def run_training(config: TrainingConfig | None = None, include_env_db: bool = True) -> dict:
    cfg = config or TrainingConfig()
    df = load_spoiler_dataset(cfg.dataset_path, include_env_db=include_env_db)
    train_df, val_df, test_df = split_dataset_leak_free(
        df,
        test_size=cfg.test_size,
        val_size=cfg.val_size,
        random_state=cfg.random_state,
    )

    best_name, best_pipe, val_comparison = evaluate_candidates(
        train_df=train_df,
        val_df=val_df,
        max_features=cfg.max_features,
        random_state=cfg.random_state,
    )

    # Evaluate selected model once on held-out test set
    X_test = test_df["text"].tolist()
    y_test = test_df["label"].tolist()
    y_pred = [str(p) for p in best_pipe.predict(X_test)]
    test_metrics = compute_classification_metrics(y_test, y_pred)
    cm = build_confusion_matrix(y_test, y_pred)

    brier = None
    if hasattr(best_pipe, "predict_proba"):
        probs = best_pipe.predict_proba(X_test)
        classes = list(best_pipe.classes_)
        brier = compute_brier_multiclass(y_test, probs, classes)

    cfg.models_dir.mkdir(parents=True, exist_ok=True)
    cfg.manifests_dir.mkdir(parents=True, exist_ok=True)

    artifact_filename = f"spoiler_model_v{cfg.model_version}.joblib"
    artifact_path = cfg.models_dir / artifact_filename
    joblib.dump(best_pipe, artifact_path)

    manifest: Dict[str, Any] = {
        "model_version": cfg.model_version,
        "selected_algorithm": best_name,
        "artifact_file": artifact_filename,
        "artifact_path": str(artifact_path),
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_summary": {
            "total_samples": len(df),
            "train_samples": len(train_df),
            "val_samples": len(val_df),
            "test_samples": len(test_df),
            "label_distribution": df["label"].value_counts().to_dict(),
            "language_distribution": df["language"].value_counts().to_dict() if "language" in df.columns else {},
        },
        "validation_comparison": val_comparison,
        "test_evaluation": {
            **test_metrics,
            "brier_score": brier,
            "confusion_matrix": cm,
        },
    }

    manifest_path = cfg.manifests_dir / "active_model.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    write_evaluation_report(manifest, cfg.manifests_dir / f"eval_v{cfg.model_version}.json")
    return manifest


if __name__ == "__main__":
    result = run_training()
    print(json.dumps(result, indent=2))
