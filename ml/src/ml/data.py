"""Downloading and cleaning NBA game logs.

Fetching (talks to the internet) is kept separate from cleaning
(pure pandas logic) so the cleaning can be tested without network calls.
"""

import pandas as pd
from nba_api.stats.endpoints import playergamelog
from nba_api.stats.static import players


def find_player_id(player_name: str) -> int:
    """Look up the NBA's numeric ID for a player by full name."""
    matches = players.find_players_by_full_name(player_name)
    if not matches:
        raise ValueError(f"No player found named {player_name!r}")
    return matches[0]["id"]


def fetch_player_game_log(player_id: int, season: str) -> pd.DataFrame:
    """Download one player's raw game log for one season, e.g. '2024-25'."""
    log = playergamelog.PlayerGameLog(player_id=player_id, season=season, timeout=60)
    return log.get_data_frames()[0]


def clean_game_log(raw: pd.DataFrame) -> pd.DataFrame:
    """Turn a raw game log into a tidy, oldest-first table with helper columns."""
    df = raw.copy()  # never modify the DataFrame that was passed in
    df["GAME_DATE"] = pd.to_datetime(df["GAME_DATE"], format="%b %d, %Y")
    df = df.sort_values("GAME_DATE").reset_index(drop=True)
    df["HOME"] = df["MATCHUP"].str.contains("vs.", regex=False)
    df["TEAM"] = df["MATCHUP"].str[:3]
    df["OPP"] = df["MATCHUP"].str[-3:]
    df["REST_DAYS"] = df["GAME_DATE"].diff().dt.days - 1
    return df


def get_player_games(player_name: str, season: str) -> pd.DataFrame:
    """Fetch and clean one player's season in a single call."""
    player_id = find_player_id(player_name)
    df = clean_game_log(fetch_player_game_log(player_id, season))
    df["PLAYER_NAME"] = player_name
    return df