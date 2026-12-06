"""AWS Lambda entry point for predictions (called through API Gateway)."""

import json
import os
from pathlib import Path

import pandas as pd

from ml.predict import load_models, predict_for_player

DATA_BUCKET = os.environ.get("DATA_BUCKET")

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

def _load_table(name: str) -> pd.DataFrame:
    """Read a Parquet table from S3 on AWS, or from the local folder on your Mac."""
    if DATA_BUCKET:
        import boto3
        local_path = Path("/tmp") / name   # /tmp is the only writable folder on Lambda
        boto3.client("s3").download_file(DATA_BUCKET, f"current/{name}", str(local_path))
        return pd.read_parquet(local_path)
    return pd.read_parquet(DATA_DIR / name)

def handler(event, context):
    params = event.get("queryStringParameters") or {}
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