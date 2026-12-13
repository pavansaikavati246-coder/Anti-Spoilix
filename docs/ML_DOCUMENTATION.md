# Anti-Spoilix — Machine Learning Documentation

## Pipeline Overview
1. **Dataset (`ai_engine/datasets/processed/spoilers_dataset.csv`):** Balanced 3-class entertainment spoiler dataset (`non_spoiler`, `potential_spoiler`, `major_spoiler`) including hard-negative discussions mentioning characters/shows without plot reveals.
2. **Leak-Free Splitting (`ai_engine/training/train_test_split.py`):** Stratified 65% train / 15% validation / 20% held-out test split executed strictly prior to feature fitting.
3. **Feature Pipeline (`ai_engine/features/feature_pipeline.py`):** Combines normalized 1–2 gram TF-IDF vectors with standardized dense narrative/contextual cues.
4. **Model Benchmarking (`ai_engine/training/hyperparameter_tuning.py`):** Compares `LogisticRegression`, `CalibratedClassifierCV(LinearSVC)`, and `MultinomialNB`, selecting the best model on validation weighted F1-score.
5. **Artifacts (`ai_engine/artifacts/`):** Saves versioned `.joblib` pipeline and JSON manifest (`active_model.json`, `eval_v1.0.0.json`) containing real validation comparison, test accuracy, precision, recall, F1, FPR, FNR, Brier calibration score, and confusion matrix.
