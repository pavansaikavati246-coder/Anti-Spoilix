from typing import Dict, Tuple
import pandas as pd
from sklearn.pipeline import Pipeline

from ai_engine.classification.spoiler_classifier import build_candidate_pipelines
from ai_engine.evaluation.metrics import compute_classification_metrics


def evaluate_candidates(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    max_features: int = 5000,
    random_state: int = 42,
) -> Tuple[str, Pipeline, Dict[str, Dict[str, float]]]:
    """Fit all candidate models strictly on train_df and select best on val_df F1."""
    candidates = build_candidate_pipelines(max_features=max_features, random_state=random_state)
    results: Dict[str, Dict[str, float]] = {}
    best_name = ""
    best_pipeline: Pipeline | None = None
    best_f1 = -1.0

    X_train = train_df["text"].tolist()
    y_train = train_df["label"].tolist()
    X_val = val_df["text"].tolist()
    y_val = val_df["label"].tolist()

    for name, pipe in candidates.items():
        pipe.fit(X_train, y_train)
        preds = [str(p) for p in pipe.predict(X_val)]
        metrics = compute_classification_metrics(y_val, preds)
        results[name] = metrics
        if float(metrics["f1_score"]) > best_f1:
            best_f1 = float(metrics["f1_score"])
            best_name = name
            best_pipeline = pipe

    assert best_pipeline is not None
    return best_name, best_pipeline, results
