"""AWS Lambda entry point for predictions (called through API Gateway)."""

import json
import os
from pathlib import Path

import pandas as pd

from ml.predict import load_models, predict_for_player

MODEL_DIR = Path(os.environ.get("MODEL_DIR", "models"))
DATA_DIR = Path(os.environ.get("DATA_DIR", "data/current"))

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


def handler(event, context):
    params = event.get("queryStringParameters") or {}
    try:
        player = params["player"]
        opp = params["opp"].upper()
        game_date = params["date"]
        home = params.get("home", "true").lower() == "true"
    except KeyError as missing:
        return _response(400, {"error": f"Missing required parameter: {missing}"})

    players = pd.read_parquet(DATA_DIR / "players.parquet")
    team_games = pd.read_parquet(DATA_DIR / "team_games.parquet")

    try:
        result = predict_for_player(player, opp, home, game_date, players, team_games, MODELS)
    except ValueError as err:
        return _response(404, {"error": str(err)})
    return _response(200, result)