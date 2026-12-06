"""Daily job: download this season's data and save it for the predict API.

Run locally from ml/ with:  uv run python -m ml.ingest
"""

import os
from pathlib import Path

from ml.data import clean_league_player_games, fetch_league_player_games, fetch_league_team_games

DATA_BUCKET = os.environ.get("DATA_BUCKET")   # set on AWS, not set on your Mac

SEASON = os.environ.get("SEASON", "2026-27")
DATA_DIR = Path(os.environ.get("DATA_DIR", "data/current"))


def run_ingest(season: str = SEASON, out_dir: Path = DATA_DIR) -> dict:
    """Fetch every player's and team's games this season and save them as Parquet."""
    players = clean_league_player_games(fetch_league_player_games(season))
    team_games = fetch_league_team_games(season)

    out_dir.mkdir(parents=True, exist_ok=True)
    players.to_parquet(out_dir / "players.parquet", index=False)
    team_games.to_parquet(out_dir / "team_games.parquet", index=False)

    if DATA_BUCKET:
        import boto3   # AWS's Python library; preinstalled on Lambda
        s3 = boto3.client("s3")
        for name in ("players.parquet", "team_games.parquet"):
            s3.upload_file(str(out_dir / name), DATA_BUCKET, f"current/{name}")

    return {"season": season, "player_games": len(players), "team_games": len(team_games)}


def handler(event, context):
    """AWS Lambda entry point (EventBridge will call this once a day)."""
    return run_ingest()


if __name__ == "__main__":
    print(run_ingest())