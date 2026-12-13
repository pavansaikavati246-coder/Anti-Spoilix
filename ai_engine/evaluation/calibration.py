import numpy as np


def compute_brier_multiclass(y_true: list[str], y_proba: np.ndarray, classes: list[str]) -> float:
    """Compute multi-class Brier score for probability calibration quality."""
    class_to_idx = {c: i for i, c in enumerate(classes)}
    one_hot = np.zeros_like(y_proba)
    for row_idx, label in enumerate(y_true):
        if label in class_to_idx:
            one_hot[row_idx, class_to_idx[label]] = 1.0
    return round(float(np.mean(np.sum((y_proba - one_hot) ** 2, axis=1))), 4)
