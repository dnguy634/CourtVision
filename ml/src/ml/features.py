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

def team_points_allowed(team_games: pd.DataFrame) -> pd.DataFrame:
    """One row per team per game, with the points that team ALLOWED."""
    games = team_games[["GAME_ID", "GAME_DATE", "TEAM_ABBREVIATION", "PTS"]].copy()
    games["GAME_DATE"] = pd.to_datetime(games["GAME_DATE"])

    # The opponent's score in the same game = points allowed
    opp = games[["GAME_ID", "TEAM_ABBREVIATION", "PTS"]].rename(
        columns={"TEAM_ABBREVIATION": "OPP_TEAM", "PTS": "PTS_ALLOWED"}
    )
    paired = games.merge(opp, on="GAME_ID")
    paired = paired[paired["TEAM_ABBREVIATION"] != paired["OPP_TEAM"]]  # drop team-vs-itself
    return paired[["GAME_ID", "GAME_DATE", "TEAM_ABBREVIATION", "PTS_ALLOWED"]]


def add_opponent_defense(
    player_df: pd.DataFrame, team_games: pd.DataFrame, window: int = 10
) -> pd.DataFrame:
    """Add the opponent's recent points allowed, using only games before this one."""
    allowed = team_points_allowed(team_games).sort_values(["TEAM_ABBREVIATION", "GAME_DATE"])
    allowed["OPP_PTS_ALLOWED_AVG"] = allowed.groupby("TEAM_ABBREVIATION")["PTS_ALLOWED"].transform(
        lambda s: s.shift(1).rolling(window, min_periods=1).mean()
    )
    defense = allowed[["GAME_ID", "TEAM_ABBREVIATION", "OPP_PTS_ALLOWED_AVG"]].rename(
        columns={"GAME_ID": "Game_ID", "TEAM_ABBREVIATION": "OPP"}
    )
    # Match each player game to the opponent's defense entering that same game
    return player_df.merge(defense, on=["Game_ID", "OPP"], how="left")