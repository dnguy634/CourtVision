"""NBA schedule: fetch it, reshape it to one row per team per game, look games up."""

import pandas as pd
from nba_api.stats.endpoints import ScheduleLeagueV2

# First 3 digits of gameId: 001 preseason, 002 regular season, 006 NBA Cup final
GAME_TYPES = ["002", "006"]
FINAL = 3  # gameStatus: 1 scheduled, 2 in progress, 3 final


def fetch_schedule(season, proxy=None):
    """The whole season's schedule (past and future games) in one call."""
    endpoint = ScheduleLeagueV2(season=season, proxy=proxy, timeout=60)
    return endpoint.season_games.get_data_frame()


def clean_schedule(raw):
    """Keep real games, then list each game twice: once from each team's side."""
    games = raw[raw["gameId"].str[:3].isin(GAME_TYPES)]
    games = pd.DataFrame({
        "GAME_ID": games["gameId"],
        "GAME_DATE": pd.to_datetime(games["gameDateEst"].str[:10]),  # NBA dates games in Eastern time
        "HOME_TEAM": games["homeTeam_teamTricode"],
        "AWAY_TEAM": games["awayTeam_teamTricode"],
        "STATUS": games["gameStatus"].astype(int),
    })
    home = games.assign(TEAM=games["HOME_TEAM"], OPP=games["AWAY_TEAM"], HOME=True)
    away = games.assign(TEAM=games["AWAY_TEAM"], OPP=games["HOME_TEAM"], HOME=False)
    return (
        pd.concat([home, away])[["GAME_ID", "GAME_DATE", "TEAM", "OPP", "HOME", "STATUS"]]
        .sort_values(["TEAM", "GAME_DATE"])
        .reset_index(drop=True)
    )


def upcoming_games(schedule, team, today, n=6):
    """The team's next n games that aren't finished yet (empty if none).

    "Not final" handles late-night games: the schedule refreshes at 3 AM, so
    tonight's game stays "scheduled" until tomorrow morning. The one-day floor
    stops an old postponed game (stuck as "scheduled") from showing up.
    """
    today = pd.Timestamp(today)
    upcoming = schedule[
        (schedule["TEAM"] == team)
        & (schedule["STATUS"] != FINAL)
        & (schedule["GAME_DATE"] >= today - pd.Timedelta(days=1))
    ]
    return upcoming.sort_values("GAME_DATE").head(n)


def find_game(schedule, team, opp, date):
    """The scheduled game between team and opp on date, or None if it doesn't exist."""
    match = schedule[
        (schedule["TEAM"] == team)
        & (schedule["OPP"] == opp)
        & (schedule["GAME_DATE"] == pd.Timestamp(date))
    ]
    return None if match.empty else match.iloc[0]