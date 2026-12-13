from pathlib import Path
from fastapi.testclient import TestClient

from ai_engine.evaluation.metrics import compute_classification_metrics
from ai_engine.inference.main import app
from ai_engine.inference.model_loader import load_active_model
from ai_engine.nlp.context_analysis import analyze_context
from ai_engine.nlp.language_detection import detect_language
from ai_engine.preprocessing.normalizer import normalize_for_model
from ai_engine.training.dataset_loader import load_spoiler_dataset
from ai_engine.training.train import run_training
from ai_engine.training.training_config import TrainingConfig


def test_normalization_and_multilingual_context_extraction():
    norm = normalize_for_model("Check out https://example.com! Walter White died in S05E14!!")
    assert "http" not in norm
    # Ensure Indic characters are preserved cleanly through normalization
    hi_norm = normalize_for_model("मिर्जापुर के अंत में मुन्ना भैया की मौत हो जाती है!")
    assert "मिर्जापुर" in hi_norm

    assert detect_language("मिर्जापुर का ट्रेलर अच्छा है") == "hi"
    assert detect_language("బాహుబలి చివర్లో కట్టప్ప చంపేశాడు") == "te"
    assert detect_language("விக்ரம் படத்தில் வில்லன் யார்") == "ta"
    assert detect_language("ദൃശ്യം സിനിമ വളരെ നല്ലതാണ്") == "ml"

    ctx = analyze_context("In Season 2 Episode 7, Helly discovers her outie is an Eagan.")
    assert ctx["season_ref"] == 2
    assert ctx["episode_ref"] == 7
    assert "Helly" in ctx["entities"] or "Eagan" in ctx["entities"]


def test_dataset_and_training_pipeline(tmp_path: Path):
    cfg = TrainingConfig(
        models_dir=tmp_path / "models",
        manifests_dir=tmp_path / "manifests",
    )
    df = load_spoiler_dataset(cfg.dataset_path)
    assert len(df) >= 1000
    manifest = run_training(cfg)
    assert manifest["selected_algorithm"] in {
        "logistic_regression",
        "calibrated_linear_svm",
        "multinomial_nb",
    }
    assert manifest["test_evaluation"]["accuracy"] >= 0.85
    assert (cfg.models_dir / manifest["artifact_file"]).exists()


def test_metrics_computation():
    m = compute_classification_metrics(
        ["non_spoiler", "major_spoiler", "potential_spoiler", "non_spoiler"],
        ["non_spoiler", "major_spoiler", "non_spoiler", "non_spoiler"],
    )
    assert m["accuracy"] == 0.75
    assert m["false_positive_rate"] == 0.0
    assert m["false_negative_rate"] == 0.5


def test_multilingual_inference_api_endpoints():
    cfg = TrainingConfig()
    if not (cfg.manifests_dir / "active_model.json").exists():
        run_training(cfg)
    load_active_model(force_reload=True)

    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["model_loaded"] is True

        resp = client.post(
            "/predict/batch",
            json={
                "items": [
                    {
                        "element_id": "en_safe",
                        "text": "I really love the cinematography in Breaking Bad!",
                    },
                    {
                        "element_id": "en_spoiler",
                        "text": "Hank Schrader is murdered in the desert right after finding out Walter White is Heisenberg.",
                    },
                    {
                        "element_id": "hi_spoiler",
                        "text": "बड़ा स्पॉइलर: मिर्जापुर के अंत में मुन्ना भैया की गोली मारकर हत्या कर दी गई।",
                    },
                    {
                        "element_id": "te_spoiler",
                        "text": "బాహుబలి చివర్లో కట్టప్ప అమరేంద్ర బాహుబలిని చంపేశాడు!",
                    },
                    {
                        "element_id": "ta_spoiler",
                        "text": "பெரிய ஸ்பாய்லர்: விக்ரம் முடிவில் உண்மையான வில்லன் கொல்லப்பட்டு இறந்துவிட்டார்.",
                    },
                    {
                        "element_id": "ml_spoiler",
                        "text": "വലിയ സ്പോയിലർ: ദൃശ്യം അവസാനം വരുൺ മരിച്ചു, യഥാർത്ഥ വില്ലൻ പുറത്തുവന്നു.",
                    },
                    {
                        "element_id": "te_safe",
                        "text": "ఆర్ఆర్ఆర్ సినిమా సంగీతం అద్భుతంగా ఉంది, స్పాయిలర్ లేకుండా చూడండి!",
                    },
                ]
            },
        )
        assert resp.status_code == 200
        preds = {p["element_id"]: p for p in resp.json()["predictions"]}
        assert preds["en_safe"]["is_spoiler"] is False
        assert preds["te_safe"]["is_spoiler"] is False
        assert preds["en_spoiler"]["is_spoiler"] is True
        assert preds["hi_spoiler"]["is_spoiler"] is True
        assert preds["te_spoiler"]["is_spoiler"] is True
        assert preds["ta_spoiler"]["is_spoiler"] is True
        assert preds["ml_spoiler"]["is_spoiler"] is True
