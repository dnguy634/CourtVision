"""Measuring how good predictions are."""

import pandas as pd


def mae(actual: pd.Series, predicted: pd.Series) -> float:
    """Mean absolute error: on average, how far off are the predictions?"""
    return float((actual - predicted).abs().mean())


def split_by_date(df: pd.DataFrame, cutoff: str) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Games before the cutoff = past (train). On or after = future (test)."""
    cutoff_date = pd.Timestamp(cutoff)
    return df[df["GAME_DATE"] < cutoff_date], df[df["GAME_DATE"] >= cutoff_date]