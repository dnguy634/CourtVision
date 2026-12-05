"""Downloading and cleaning NBA game logs.

Fetching (talks to the internet) is kept separate from cleaning
(pure pandas logic) so the cleaning can be tested without network calls.
"""

import pandas as pd
from nba_api.stats.endpoints import leaguegamelog, playergamelog, teamgamelog
from nba_api.stats.static import players, teams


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

def find_team_id(abbreviation: str) -> int:
    """Look up the NBA's numeric ID for a team, e.g. 'BOS'."""
    team = teams.find_team_by_abbreviation(abbreviation)
    if team is None:
        raise ValueError(f"No team found with abbreviation {abbreviation!r}")
    return team["id"]


def fetch_team_game_dates(team_abbr: str, season: str) -> pd.Series:
    """Download the dates of every game a team played in a season."""
    log = teamgamelog.TeamGameLog(team_id=find_team_id(team_abbr), season=season, timeout=60)
    raw = log.get_data_frames()[0]
    return pd.to_datetime(raw["GAME_DATE"], format="%b %d, %Y").sort_values().reset_index(drop=True)


def add_missed_games(player_df: pd.DataFrame, team_dates: pd.Series) -> pd.DataFrame:
    """Count team games the player missed right before each of his games.

    Assumes player_df is sorted oldest-first (clean_game_log does this).
    """
    df = player_df.copy()
    missed = []
    prev_date = None
    for cur_date in df["GAME_DATE"]:
        if prev_date is None:
            # First game of the season: every earlier team game was missed
            in_gap = team_dates < cur_date
        else:
            # Team games strictly between his last game and this one
            in_gap = (team_dates > prev_date) & (team_dates < cur_date)
        missed.append(int(in_gap.sum()))   # True counts as 1, False as 0
        prev_date = cur_date
    df["MISSED_BEFORE"] = missed
    return df

def fetch_league_team_games(season: str) -> pd.DataFrame:
    """Every team's box score for every game in a season (one row per team per game)."""
    log = leaguegamelog.LeagueGameLog(
        season=season, player_or_team_abbreviation="T", timeout=60
    )
    return log.get_data_frames()[0]