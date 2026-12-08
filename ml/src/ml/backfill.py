"""One-time backfill: predict every game day from START to yesterday, then grade them.

Only run this for dates AFTER the model's training data ends; otherwise the model
has already seen those games and its accuracy would look better than it really is.

Run from ml/ with:  uv run python -m ml.backfill 2026-10-20
"""

import sys

import pandas as pd

from ml.daily import load_table, run_daily, today_eastern


def game_days(start: pd.Timestamp, end: pd.Timestamp) -> list[pd.Timestamp]:
    """Every date between start and end (inclusive) that has at least one game."""
    schedule = load_table("schedule.parquet")
    dates = pd.to_datetime(schedule["GAME_DATE"]).drop_duplicates().sort_values()
    return [d for d in dates if start <= d <= end]


def backfill(start: str) -> None:
    yesterday = today_eastern() - pd.Timedelta(days=1)
    days = game_days(pd.Timestamp(start), yesterday)
    print(f"Backfilling {len(days)} game days from {start} to {yesterday.date()}")
    for day in days:
        result = run_daily(day)
        print(day.date(), result["predictions"])
    # One more run for today: grades everything the loop just predicted
    print("Final grading run:", run_daily()["scoring"])


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: uv run python -m ml.backfill YYYY-MM-DD   (first date to backfill)")
    backfill(sys.argv[1])