from typing import List
from sklearn.metrics import confusion_matrix

from ai_engine.evaluation.metrics import LABELS


def build_confusion_matrix(y_true: List[str], y_pred: List[str]) -> dict:
    cm = confusion_matrix(y_true, y_pred, labels=LABELS)
    return {
        "labels": LABELS,
        "matrix": cm.tolist(),
    }
