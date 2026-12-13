from typing import List

from ai_engine.classification.category_classifier import classify_category
from ai_engine.classification.severity_classifier import resolve_severity
from ai_engine.inference.model_loader import load_active_model
from ai_engine.inference.response_builder import InferenceItemRequest, InferenceItemResponse
from ai_engine.nlp.context_analysis import analyze_context
from ai_engine.nlp.language_detection import detect_language


class SpoilerPredictor:
    """Runs preprocessing, NLP context extraction, and trained ML classification."""

    def predict_batch(self, items: List[InferenceItemRequest]) -> tuple[str, str, List[InferenceItemResponse]]:
        bundle = load_active_model()
        if bundle is None:
            raise RuntimeError(
                "No trained model artifact found. Run `python -m ai_engine.training.train` first."
            )

        texts = [item.text for item in items]
        raw_labels = bundle.pipeline.predict(texts).tolist()

        if hasattr(bundle.pipeline, "predict_proba"):
            proba_matrix = bundle.pipeline.predict_proba(texts)
            classes = list(bundle.pipeline.classes_)
        else:
            proba_matrix = None
            classes = []

        responses: List[InferenceItemResponse] = []
        for idx, item in enumerate(items):
            ctx = analyze_context(item.text, item.context_title)
            narrative = ctx["narrative_features"]
            lang = detect_language(item.text)
            pred_label = str(raw_labels[idx])

            confidence = 0.75
            spoiler_prob = 0.0
            if proba_matrix is not None and classes:
                row = proba_matrix[idx]
                label_idx = classes.index(pred_label)
                confidence = float(row[label_idx])
                for c_idx, c_name in enumerate(classes):
                    if c_name in ("potential_spoiler", "major_spoiler"):
                        spoiler_prob += float(row[c_idx])

            severity = resolve_severity(pred_label, spoiler_prob, narrative)  # type: ignore[arg-type]
            is_spoiler = severity != "non_spoiler"
            category = classify_category(item.text, is_spoiler=is_spoiler)

            responses.append(
                InferenceItemResponse(
                    element_id=item.element_id,
                    is_spoiler=is_spoiler,
                    severity=severity,
                    category=category,
                    confidence=round(confidence, 4),
                    entities=list(ctx["entities"]),  # type: ignore[arg-type]
                    season_ref=ctx["season_ref"],  # type: ignore[arg-type]
                    episode_ref=ctx["episode_ref"],  # type: ignore[arg-type]
                    language=lang,
                    model_version=bundle.version,
                )
            )

        return bundle.version, bundle.algorithm, responses
