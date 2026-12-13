import os
from pathlib import Path
from typing import Optional
import pandas as pd

REQUIRED_COLUMNS = {"text", "label", "category"}
ALLOWED_LABELS = {"non_spoiler", "potential_spoiler", "major_spoiler"}


def _load_db_samples(db_url: str) -> pd.DataFrame:
    """Optionally load live-captured & Gemini-verified samples from PostgreSQL."""
    try:
        from sqlalchemy import create_engine, text as sql_text
    except ImportError:
        return pd.DataFrame()

    sync_url = db_url.replace("+asyncpg", "+psycopg")
    try:
        engine = create_engine(sync_url, future=True)
        with engine.connect() as conn:
            result = conn.execute(
                sql_text(
                    "SELECT text, label, category, language FROM spoiler_dataset_samples ORDER BY created_at DESC"
                )
            )
            rows = result.fetchall()
        engine.dispose()
        if not rows:
            return pd.DataFrame()
        return pd.DataFrame(rows, columns=["text", "label", "category", "language"])
    except Exception:
        return pd.DataFrame()


def load_spoiler_dataset(
    csv_path: Path,
    db_url: Optional[str] = None,
    include_env_db: bool = False,
) -> pd.DataFrame:
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset not found at {csv_path}")
    df = pd.read_csv(csv_path)

    effective_db_url = db_url or (os.getenv("DATABASE_SYNC_URL") if include_env_db else None)
    if effective_db_url:
        db_df = _load_db_samples(effective_db_url)
        if not db_df.empty:
            # Prefer verified/live DB rows over static CSV duplicates
            df = pd.concat([db_df, df], ignore_index=True)

    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(f"Dataset missing required columns: {sorted(missing)}")
    df = df.dropna(subset=["text", "label"]).copy()
    df["text"] = df["text"].astype(str).str.strip()
    df["label"] = df["label"].astype(str).str.strip()
    if "language" not in df.columns:
        df["language"] = "en"
    df["language"] = df["language"].fillna("en").astype(str).str.strip()
    df = df[df["text"].str.len() >= 8]
    df = df.drop_duplicates(subset=["text"]).reset_index(drop=True)
    invalid_labels = set(df["label"].unique()) - ALLOWED_LABELS
    if invalid_labels:
        raise ValueError(f"Dataset contains invalid labels: {sorted(invalid_labels)}")
    return df
