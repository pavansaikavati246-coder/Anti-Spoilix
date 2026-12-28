from sklearn.feature_extraction.text import TfidfVectorizer

from ai_engine.preprocessing.tokenizer import tokenize


def build_tfidf_vectorizer(max_features: int = 12000) -> TfidfVectorizer:
    """Unicode-aware word n-gram TF-IDF vectorizer supporting Indic, CJK, and Latin scripts."""
    return TfidfVectorizer(
        tokenizer=tokenize,
        token_pattern=None,  # type: ignore[arg-type]
        ngram_range=(1, 2),
        max_features=max_features,
        min_df=1,
        sublinear_tf=True,
    )


def build_char_tfidf_vectorizer(max_features: int = 18000) -> TfidfVectorizer:
    """Subword character n-gram TF-IDF vectorizer capturing cross-script morphology & transliteration."""
    return TfidfVectorizer(
        analyzer="char_wb",
        ngram_range=(3, 5),
        max_features=max_features,
        min_df=2,
        sublinear_tf=True,
    )
