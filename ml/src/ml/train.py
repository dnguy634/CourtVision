"""Train the production models and save them to disk.

Run from the ml/ folder with:  uv run python -m ml.train
"""

import json
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from ml.evaluate import mae, split_by_date
from ml.model import FEATURES, TARGET, prepare_features, train_model, train_quantile_model

DATA_PATH = Path("data/processed/league_2022-25.parquet")
MODEL_DIR = Path("models")
TEST_CUTOFF = "2025-02-01"


def filter_usable(df: pd.DataFrame) -> pd.DataFrame:
    """Rotation players with some history. Uses only PAST information."""
    return df[(df["GAMES_PLAYED_BEFORE"] >= 5) & (df["MIN_AVG_10"] >= 15)]


def evaluate(past: pd.DataFrame, future: pd.DataFrame) -> dict:
    """Train on the past, score on the future, and return honest metrics."""
    X = prepare_features(future)
    pred = train_model(past).predict(X)
    low = train_quantile_model(past, alpha=0.1).predict(X)
    high = train_quantile_model(past, alpha=0.9).predict(X)
    return {
        "test_mae": round(mae(future[TARGET], pred), 3),
        "baseline_mae": round(mae(future[TARGET], future["PTS_SEASON_AVG"]), 3),
        "coverage_80": round(float(((future[TARGET] >= low) & (future[TARGET] <= high)).mean()), 3),
        "train_rows": len(past),
        "test_rows": len(future),
        "test_cutoff": TEST_CUTOFF,
    }


def main() -> None:
    usable = filter_usable(pd.read_parquet(DATA_PATH))

    # 1. Honest evaluation on games the model never saw
    past, future = split_by_date(usable, TEST_CUTOFF)
    metrics = evaluate(past, future)

    # 2. Retrain on ALL data for the model we actually ship
    final_models = {
        "median": train_model(usable),
        "p10": train_quantile_model(usable, alpha=0.1),
        "p90": train_quantile_model(usable, alpha=0.9),
    }

    MODEL_DIR.mkdir(exist_ok=True)
    for name, model in final_models.items():
        model.booster_.save_model(str(MODEL_DIR / f"points_{name}.txt"))

    metadata = {
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "target": TARGET,
        "features": FEATURES,
        "metrics": metrics,
    }
    (MODEL_DIR / "metadata.json").write_text(json.dumps(metadata, indent=2))
    print(json.dumps(metrics, indent=2))


if __name__ == "__main__":
    main()