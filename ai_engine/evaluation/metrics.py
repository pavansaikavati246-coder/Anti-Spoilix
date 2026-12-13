from typing import Dict, List
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)

LABELS = ["non_spoiler", "potential_spoiler", "major_spoiler"]


def compute_classification_metrics(y_true: List[str], y_pred: List[str]) -> Dict[str, object]:
    """Compute multi-class and binary spoiler detection metrics without leakage."""
    acc = float(accuracy_score(y_true, y_pred))
    prec = float(precision_score(y_true, y_pred, average="weighted", zero_division=0))
    rec = float(recall_score(y_true, y_pred, average="weighted", zero_division=0))
    f1 = float(f1_score(y_true, y_pred, average="weighted", zero_division=0))

    # Binary spoiler (potential/major) vs non_spoiler for FPR / FNR
    y_true_bin = np.array([0 if y == "non_spoiler" else 1 for y in y_true])
    y_pred_bin = np.array([0 if y == "non_spoiler" else 1 for y in y_pred])
    cm_bin = confusion_matrix(y_true_bin, y_pred_bin, labels=[0, 1])
    tn, fp, fn, tp = cm_bin.ravel()
    fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else 0.0
    fnr = float(fn / (fn + tp)) if (fn + tp) > 0 else 0.0

    return {
        "accuracy": round(acc, 4),
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1_score": round(f1, 4),
        "false_positive_rate": round(fpr, 4),
        "false_negative_rate": round(fnr, 4),
    }
