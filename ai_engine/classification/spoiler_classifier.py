from typing import Dict
from sklearn.calibration import CalibratedClassifierCV
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from ai_engine.features.feature_pipeline import build_feature_union
from ai_engine.features.tfidf import build_tfidf_vectorizer
from ai_engine.features.feature_pipeline import TextNormalizerTransformer


def build_candidate_pipelines(max_features: int = 5000, random_state: int = 42) -> Dict[str, Pipeline]:
    """Construct comparable candidate pipelines for model selection."""
    logreg_pipe = Pipeline(
        steps=[
            ("features", build_feature_union(max_features=max_features)),
            ("clf", LogisticRegression(max_iter=1500, class_weight="balanced", random_state=random_state)),
        ]
    )
    svm_pipe = Pipeline(
        steps=[
            ("features", build_feature_union(max_features=max_features)),
            (
                "clf",
                CalibratedClassifierCV(
                    estimator=LinearSVC(class_weight="balanced", random_state=random_state),
                    cv=3,
                    method="sigmoid",
                ),
            ),
        ]
    )
    # MultinomialNB requires strictly non-negative inputs -> TF-IDF branch only
    nb_pipe = Pipeline(
        steps=[
            ("normalize", TextNormalizerTransformer()),
            ("tfidf", build_tfidf_vectorizer(max_features=max_features)),
            ("clf", MultinomialNB(alpha=0.5)),
        ]
    )
    return {
        "logistic_regression": logreg_pipe,
        "calibrated_linear_svm": svm_pipe,
        "multinomial_nb": nb_pipe,
    }
