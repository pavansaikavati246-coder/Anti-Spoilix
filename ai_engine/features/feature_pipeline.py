from typing import Iterable, List
import numpy as np
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.preprocessing import StandardScaler

from ai_engine.features.embeddings import extract_dense_narrative_matrix
from ai_engine.features.tfidf import build_char_tfidf_vectorizer, build_tfidf_vectorizer
from ai_engine.preprocessing.normalizer import normalize_for_model


class TextNormalizerTransformer(BaseEstimator, TransformerMixin):
    """Scikit-learn transformer applying Anti-Spoilix multilingual normalization."""

    def fit(self, X: Iterable[str], y=None):
        return self

    def transform(self, X: Iterable[str]) -> List[str]:
        return [normalize_for_model(str(text)) for text in X]


class NarrativeFeatureTransformer(BaseEstimator, TransformerMixin):
    """Scikit-learn transformer extracting dense multilingual narrative features."""

    def fit(self, X: Iterable[str], y=None):
        return self

    def transform(self, X: Iterable[str]) -> np.ndarray:
        return extract_dense_narrative_matrix([str(t) for t in X])


def build_feature_union(max_features: int = 12000) -> FeatureUnion:
    """Combine normalized word TF-IDF, char_wb subword TF-IDF, and standardized narrative cues."""
    word_tfidf_branch = Pipeline(
        steps=[
            ("normalize", TextNormalizerTransformer()),
            ("tfidf", build_tfidf_vectorizer(max_features=max_features)),
        ]
    )
    char_tfidf_branch = Pipeline(
        steps=[
            ("normalize", TextNormalizerTransformer()),
            ("char_tfidf", build_char_tfidf_vectorizer(max_features=max_features + 6000)),
        ]
    )
    narrative_branch = Pipeline(
        steps=[
            ("narrative", NarrativeFeatureTransformer()),
            ("scaler", StandardScaler()),
        ]
    )
    return FeatureUnion(
        transformer_list=[
            ("word_tfidf_features", word_tfidf_branch),
            ("char_tfidf_features", char_tfidf_branch),
            ("narrative_features", narrative_branch),
        ]
    )
