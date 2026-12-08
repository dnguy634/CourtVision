"""Making a prediction for a game that hasn't happened yet."""

import json
from pathlib import Path

import lightgbm as lgb
import pandas as pd

from ml.data import add_missed_games
from ml.features import STATS, add_rolling_features, team_points_allowed
from ml.model import prepare_features

MODEL_DIR = Path("models")


def load_models(model_dir: Path = MODEL_DIR) -> tuple[dict, dict]:
    """Load the three saved models and their metadata."""
    models = {
        name: lgb.Booster(model_file=str(model_dir / f"points_{name}.txt"))
        for name in ("median", "p10", "p90")
    }
    metadata = json.loads((model_dir / "metadata.json").read_text())
    return models, metadata


def features_for_next_game(
    player_games: pd.DataFrame,
    team_dates: pd.Series,
    team_games: pd.DataFrame,
    opp: str,
    home: bool,
    game_date: str,
) -> pd.DataFrame:
    """Build ONE row of features for an upcoming game, reusing the training code."""
    game_date = pd.Timestamp(game_date)
    history = player_games[player_games["GAME_DATE"] < game_date]
    if history.empty:
        raise ValueError("Player has no games yet this season")

    # Placeholder row for the upcoming game: its stats are unknown
    upcoming = {"Player_ID": history["Player_ID"].iloc[0], "GAME_DATE": game_date,
                "OPP": opp, "HOME": home}
    for stat in STATS:
        upcoming[stat] = float("nan")
    df = pd.concat([history, pd.DataFrame([upcoming])], ignore_index=True)

    # Same feature functions as training -> no training/serving skew
    df = add_rolling_features(df)
    df["REST_DAYS"] = df["GAME_DATE"].diff().dt.days - 1
    df = add_missed_games(df, team_dates)
    row = df.iloc[[-1]].copy()   # just the upcoming game

    # Opponent's points allowed over its last 10 games before this date
    allowed = team_points_allowed(team_games)
    opp_past = allowed[(allowed["TEAM_ABBREVIATION"] == opp) & (allowed["GAME_DATE"] < game_date)]
    row["OPP_PTS_ALLOWED_AVG"] = opp_past.sort_values("GAME_DATE")["PTS_ALLOWED"].tail(10).mean()
    return row


def predict_points(models: dict, features_row: pd.DataFrame) -> dict:
    """Run the three models on one row of features."""
    X = prepare_features(features_row)
    raw = {name: float(model.predict(X)[0]) for name, model in models.items()}
    low, high = sorted([raw["p10"], raw["p90"]])   # guard: separately trained models can cross
    low = max(low, 0.0)                            # can't score negative points
    points = min(max(raw["median"], low), high)    # keep the prediction inside its own range
    return {"points": round(points, 1), "low": round(low, 1), "high": round(high, 1)}


def player_features(
    player_name: str,
    opp: str,
    home: bool,
    game_date: str,
    league_players: pd.DataFrame,
    team_games: pd.DataFrame,
) -> tuple[str, pd.DataFrame]:
    """The player's current team and one row of features for his upcoming game.

    Shared by the /predict API and the daily job, so both build features the same way.
    """
    games = league_players[league_players["PLAYER_NAME"] == player_name]
    if games.empty:
        raise ValueError(f"No games found this season for {player_name!r}")

    team_games = team_games.assign(GAME_DATE=pd.to_datetime(team_games["GAME_DATE"]))
    team = games.sort_values("GAME_DATE")["TEAM"].iloc[-1]   # his CURRENT team
    team_dates = team_games.loc[team_games["TEAM_ABBREVIATION"] == team, "GAME_DATE"]
    team_dates = team_dates.sort_values().reset_index(drop=True)

    row = features_for_next_game(games, team_dates, team_games, opp, home, game_date)
    return team, row


def predict_for_player(
    player_name: str,
    opp: str,
    home: bool,
    game_date: str,
    league_players: pd.DataFrame,
    team_games: pd.DataFrame,
    models: dict,
) -> dict:
    """Full prediction for one player's upcoming game."""
    team, row = player_features(player_name, opp, home, game_date, league_players, team_games)
    return {
        "player": player_name, "team": team, "opponent": opp, "home": home,
        "game_date": str(pd.Timestamp(game_date).date()),
        **predict_points(models, row),
        "games_used": int(row["GAMES_PLAYED_BEFORE"].iloc[0]),
    }