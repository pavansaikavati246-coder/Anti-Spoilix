from ai_engine.nlp.semantic_analysis import infer_narrative_category


def classify_category(text: str, is_spoiler: bool) -> str:
    return infer_narrative_category(text=text, is_spoiler=is_spoiler)
