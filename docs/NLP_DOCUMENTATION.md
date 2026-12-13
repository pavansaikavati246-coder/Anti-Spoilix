# Anti-Spoilix — NLP Pipeline Documentation

- **Cleaning & Normalization (`ai_engine/preprocessing/`):** NFKC Unicode normalization, HTML unescaping, URL/mention stripping, tokenization, and irregular/suffix lemmatization (`died -> die`, `killed -> kill`, `betrayed -> betray`).
- **Entity & Episode Extraction (`ai_engine/nlp/entity_extraction.py`):** Extracts capitalized proper-noun entities (characters/titles) and season/episode references (`S03E09`, `Season 2 Episode 7`, `Ep 5`).
- **Narrative & Context Cues (`ai_engine/nlp/narrative_features.py`, `context_analysis.py`):** Quantifies character death cues, ending revelations, plot twist markers, identity revelations, hypothetical/theory negations, and multi-sentence cue density.
- **Category Classification (`ai_engine/nlp/semantic_analysis.py`):** Assigns `character_death`, `identity_revelation`, `ending_revelation`, `plot_twist`, `episode_revelation`, or `none`.
