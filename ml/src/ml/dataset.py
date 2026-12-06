"""Building the full feature table for a group of players."""

import time

import pandas as pd

from ml.data import (
    add_missed_games, add_missed_games_league, clean_league_player_games, fetch_league_player_games, fetch_league_team_games, get_player_games
)
from ml.features import add_opponent_defense, add_rolling_features


def build_dataset(player_names: list[str], season: str) -> pd.DataFrame:
    """Fetch, clean, and add every feature for a list of players."""
    team_games = fetch_league_team_games(season)   # one call covers all 30 teams
    team_games["GAME_DATE"] = pd.to_datetime(team_games["GAME_DATE"])

    frames = []
    for name in player_names:
        print(f"Fetching {name}...")
        games = get_player_games(name, season)
        team = games["TEAM"].iloc[0]
        # Reuse the league log for the team's schedule instead of another API call
        team_dates = team_games.loc[team_games["TEAM_ABBREVIATION"] == team, "GAME_DATE"]
        frames.append(add_missed_games(games, team_dates))
        time.sleep(1)

    df = pd.concat(frames, ignore_index=True)
    df = add_rolling_features(df)
    df = add_opponent_defense(df, team_games)
    return df

def build_league_dataset(season: str) -> pd.DataFrame:
    """Every player, every game, every feature for one season (2 API calls)."""
    team_games = fetch_league_team_games(season)
    team_games["GAME_DATE"] = pd.to_datetime(team_games["GAME_DATE"])

    df = clean_league_player_games(fetch_league_player_games(season))
    df = add_missed_games_league(df, team_games)
    df = add_rolling_features(df)
    df = add_opponent_defense(df, team_games)
    df["SEASON"] = season
    return df