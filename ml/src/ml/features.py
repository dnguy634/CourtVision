"""Turning cleaned game logs into model features.

Every feature for a game must use ONLY games played before it.
The pattern `.shift(1)` before any rolling calculation guarantees that.
"""

import pandas as pd

STATS = ["PTS", "REB", "AST", "MIN"]
WINDOWS = [5, 10]


def add_rolling_features(
    df: pd.DataFrame,
    stats: list[str] = STATS,
    windows: list[int] = WINDOWS,
) -> pd.DataFrame:
    """Add each player's recent averages, using only previous games."""
    df = df.sort_values(["Player_ID", "GAME_DATE"]).reset_index(drop=True)
    by_player = df.groupby("Player_ID")

    for stat in stats:
        for w in windows:
            # shift(1): drop the current game -> rolling(w): average the w games before it
            df[f"{stat}_AVG_{w}"] = by_player[stat].transform(
                lambda s: s.shift(1).rolling(w, min_periods=1).mean()
            )
        # Average of every previous game this season
        df[f"{stat}_SEASON_AVG"] = by_player[stat].transform(
            lambda s: s.shift(1).expanding().mean()
        )

    # How many games each feature is based on (early-season averages are noisy)
    df["GAMES_PLAYED_BEFORE"] = by_player.cumcount()
    return df