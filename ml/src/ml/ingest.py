"""Daily job: download this season's data and save it for the predict API.

Run locally from ml/ with:  uv run python -m ml.ingest
"""

import os
from pathlib import Path

from ml.data import clean_league_player_games, fetch_league_player_games, fetch_league_team_games
from ml.schedule import clean_schedule, fetch_schedule

DATA_BUCKET = os.environ.get("DATA_BUCKET")   # set on AWS, not set on your Mac

SEASON = os.environ.get("SEASON", "2026-27")
DATA_DIR = Path(os.environ.get("DATA_DIR", "data/current"))

NBA_PROXY_PARAM = os.environ.get("NBA_PROXY_PARAM")   # the secret's NAME, not the secret

TABLES = ("players.parquet", "team_games.parquet", "schedule.parquet")


def load_proxy() -> str | None:
    """Fetch the proxy URL from SSM Parameter Store, if one is configured."""
    if not NBA_PROXY_PARAM:
        return None   # on your Mac: connect directly
    import boto3
    response = boto3.client("ssm").get_parameter(Name=NBA_PROXY_PARAM, WithDecryption=True)
    return response["Parameter"]["Value"]


def run_ingest(season: str = SEASON, out_dir: Path = DATA_DIR, proxy: str | None = None) -> dict:
    """Fetch this season's games (played and scheduled) and save them as Parquet."""
    players = clean_league_player_games(fetch_league_player_games(season, proxy=proxy))
    team_games = fetch_league_team_games(season, proxy=proxy)
    schedule = clean_schedule(fetch_schedule(season, proxy=proxy))

    out_dir.mkdir(parents=True, exist_ok=True)
    players.to_parquet(out_dir / "players.parquet", index=False)
    team_games.to_parquet(out_dir / "team_games.parquet", index=False)
    schedule.to_parquet(out_dir / "schedule.parquet", index=False)

    if DATA_BUCKET:
        import boto3   # AWS's Python library; preinstalled on Lambda
        s3 = boto3.client("s3")
        for name in TABLES:
            s3.upload_file(str(out_dir / name), DATA_BUCKET, f"current/{name}")

    return {
        "season": season,
        "player_games": len(players),
        "team_games": len(team_games),
        "schedule_rows": len(schedule),
    }


def handler(event, context):
    """AWS Lambda entry point (EventBridge will call this once a day)."""
    return run_ingest(proxy=load_proxy())


if __name__ == "__main__":
    print(run_ingest())