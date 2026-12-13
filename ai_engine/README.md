# Anti-Spoilix AI / NLP Engine

Standalone Machine Learning and Natural Language Processing service for context-aware spoiler classification, narrative category tagging, severity scoring, and offline model training/calibration.

## Modules
- `preprocessing/` — Text cleaning, normalization, tokenization, sentence segmentation
- `nlp/` — Entity extraction, narrative feature engineering, contextual and semantic analysis
- `features/` — TF-IDF and combined feature pipeline
- `classification/` — Spoiler severity & narrative category classifiers
- `training/` — Leak-free dataset splitting, model comparison (LogReg, MultinomialNB, LinearSVC), calibration
- `evaluation/` — Accuracy, Precision, Recall, F1, Confusion Matrix, FPR/FNR reporting
- `inference/` — FastAPI inference microservice (`/health`, `/predict`, `/predict/batch`, `/model/info`)
