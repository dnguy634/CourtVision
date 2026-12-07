"""AWS Lambda entry point (called through API Gateway).

Routes:
  GET /predict?player=...&opp=...&date=...&home=...
  GET /players
  GET /games?player=...
"""

import json
import os
from pathlib import Path

import pandas as pd

from ml.predict import load_models, predict_for_player

MODEL_DIR = Path(os.environ.get("MODEL_DIR", "models"))
DATA_DIR = Path(os.environ.get("DATA_DIR", "data/current"))
DATA_BUCKET = os.environ.get("DATA_BUCKET")

# Runs ONCE when a new Lambda container starts (a "cold start"),
# then stays in memory and gets reused for every later request.
MODELS, METADATA = load_models(MODEL_DIR)


def _response(status: int, body: dict) -> dict:
    """Format a reply the way API Gateway expects."""
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body),
    }


def _load_table(name: str) -> pd.DataFrame:
    """Read a Parquet table from S3 on AWS, or from the local folder on your Mac."""
    if DATA_BUCKET:
        import boto3
        local_path = Path("/tmp") / name   # /tmp is the only writable folder on Lambda
        boto3.client("s3").download_file(DATA_BUCKET, f"current/{name}", str(local_path))
        return pd.read_parquet(local_path)
    return pd.read_parquet(DATA_DIR / name)


def _predict(params: dict) -> dict:
    """GET /predict?player=...&opp=...&date=...&home=..."""
    try:
        player = params["player"]
        opp = params["opp"].upper()
        game_date = params["date"]
        home = params.get("home", "true").lower() == "true"
    except KeyError as missing:
        return _response(400, {"error": f"Missing required parameter: {missing}"})

    players = _load_table("players.parquet")
    team_games = _load_table("team_games.parquet")

    try:
        result = predict_for_player(player, opp, home, game_date, players, team_games, MODELS)
    except ValueError as err:
        return _response(404, {"error": str(err)})
    return _response(200, result)


def _players(params: dict) -> dict:
    """GET /players: every player this season and their current team."""
    games = _load_table("players.parquet")
    latest = games.sort_values("GAME_DATE").groupby("PLAYER_NAME").tail(1)   # each player's most recent game
    roster = latest.sort_values("PLAYER_NAME", key=lambda names: names.str.lower())  # A–Z, ignoring case
    return _response(200, {
        "players": [{"name": name, "team": team}
                    for name, team in zip(roster["PLAYER_NAME"], roster["TEAM"])]
    })


def _games(params: dict) -> dict:
    """GET /games?player=...: the player's last 15 games, oldest first."""
    name = params.get("player")
    if not name:
        return _response(400, {"error": "Missing required parameter: 'player'"})

    games = _load_table("players.parquet")
    recent = games[games["PLAYER_NAME"] == name].sort_values("GAME_DATE").tail(15)
    if recent.empty:
        return _response(404, {"error": f"No games found this season for {name!r}"})

    return _response(200, {
        "player": name,
        "games": [
            {
                "date": row.GAME_DATE.strftime("%Y-%m-%d"),
                "opp": row.OPP,
                "home": bool(row.HOME),
                "min": float(row.MIN),
                "pts": int(row.PTS),
                "reb": int(row.REB),
                "ast": int(row.AST),
            }
            for row in recent.itertuples()
        ],
    })


# Which function handles which URL path
ROUTES = {"/predict": _predict, "/players": _players, "/games": _games}


def handler(event, context):
    path = event.get("rawPath", "/predict")   # API Gateway puts the URL path here
    params = event.get("queryStringParameters") or {}
    route = ROUTES.get(path)
    if route is None:
        return _response(404, {"error": f"Unknown route: {path}"})
    return route(params)