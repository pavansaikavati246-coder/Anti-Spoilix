from pathlib import Path
import pandas as pd

REQUIRED_COLUMNS = {"text", "label", "category"}
ALLOWED_LABELS = {"non_spoiler", "potential_spoiler", "major_spoiler"}


def load_spoiler_dataset(csv_path: Path) -> pd.DataFrame:
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset not found at {csv_path}")
    df = pd.read_csv(csv_path)
    missing = REQUIRED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(f"Dataset missing required columns: {sorted(missing)}")
    df = df.dropna(subset=["text", "label"]).copy()
    df["text"] = df["text"].astype(str).str.strip()
    df["label"] = df["label"].astype(str).str.strip()
    df = df[df["text"].str.len() >= 8]
    df = df.drop_duplicates(subset=["text"]).reset_index(drop=True)
    invalid_labels = set(df["label"].unique()) - ALLOWED_LABELS
    if invalid_labels:
        raise ValueError(f"Dataset contains invalid labels: {sorted(invalid_labels)}")
    return df
