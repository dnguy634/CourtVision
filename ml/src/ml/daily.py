"""Daily job: grade yesterday's predictions, then predict today's whole slate.

Runs on AWS at 3:30 AM Pacific, 30 minutes after ingest has refreshed the data.
Run locally from ml/ with:  uv run python -m ml.daily
Predict a past date (used for backfill):  uv run python -m ml.daily 2026-11-20
"""

import math
import os
import sys
from pathlib import Path

import pandas as pd

from ml.model import prepare_features
from ml.predict import load_models, player_features, predict_points
from ml.schedule import FINAL

MODEL_DIR = Path(os.environ.get("MODEL_DIR", "models"))
DATA_DIR = Path(os.environ.get("DATA_DIR", "data/current"))
DATA_BUCKET = os.environ.get("DATA_BUCKET")
MODEL_VERSION = os.environ.get("MODEL_VERSION", "v1")      # must exist in the model_versions table
DATABASE_URL_PARAM = os.environ.get("DATABASE_URL_PARAM")  # the secret's NAME in SSM, not the secret

# Who counts as part of a team's rotation on a given day
RECENT_DAYS = 21    # played within the last 3 weeks
MIN_MINUTES = 12    # averages at least 12 minutes over his last 10 games


# ---------- loading ----------

def load_table(name: str) -> pd.DataFrame:
    """Read a Parquet table from S3 on AWS, or from the local folder on your Mac."""
    if DATA_BUCKET:
        import boto3
        local_path = Path("/tmp") / name
        boto3.client("s3").download_file(DATA_BUCKET, f"current/{name}", str(local_path))
        return pd.read_parquet(local_path)
    return pd.read_parquet(DATA_DIR / name)


def database_url() -> str:
    """DATABASE_URL from the environment on your Mac, or from SSM on AWS."""
    if os.environ.get("DATABASE_URL"):
        return os.environ["DATABASE_URL"]
    import boto3
    response = boto3.client("ssm").get_parameter(Name=DATABASE_URL_PARAM, WithDecryption=True)
    return response["Parameter"]["Value"]


def today_eastern() -> pd.Timestamp:
    """Today's date in Eastern time, because the NBA dates its games in Eastern time."""
    return pd.Timestamp.now("America/New_York").tz_localize(None).normalize()


# ---------- pure logic (no database, no network: easy to test) ----------

def slate_players(players: pd.DataFrame, schedule: pd.DataFrame, game_date: pd.Timestamp,
                  include_final: bool = False) -> pd.DataFrame:
    """One row per rotation player in each game on game_date.

    Only games BEFORE game_date are used to pick players, so a backfill never
    peeks at who actually played (that would be leakage).
    """
    games = schedule[schedule["GAME_DATE"] == game_date]
    if not include_final:
        games = games[games["STATUS"] != FINAL]
    if games.empty:
        return pd.DataFrame(columns=["Player_ID", "PLAYER_NAME", "TEAM", "OPP", "HOME", "GAME_ID"])

    history = players[players["GAME_DATE"] < game_date].sort_values("GAME_DATE")
    last10 = history.groupby("Player_ID").tail(10)
    summary = last10.groupby("Player_ID").agg(
        PLAYER_NAME=("PLAYER_NAME", "last"),
        TEAM=("TEAM", "last"),               # current team, so trades are handled
        LAST_GAME=("GAME_DATE", "last"),
        AVG_MIN=("MIN", "mean"),
    ).reset_index()
    rotation = summary[
        (summary["LAST_GAME"] >= game_date - pd.Timedelta(days=RECENT_DAYS))
        & (summary["AVG_MIN"] >= MIN_MINUTES)
    ]
    return rotation.merge(games[["TEAM", "OPP", "HOME", "GAME_ID"]], on="TEAM")


def score_updates(pending: list[tuple], players: pd.DataFrame, schedule: pd.DataFrame) -> tuple[list, list]:
    """Decide what happened to each pending prediction.

    pending: (prediction_id, player_id, game_id) rows from the database.
    Returns (scored, voided):
      scored = [(actual_points, actual_minutes, prediction_id)]  game is final, player played
      voided = [prediction_id]                                   game is final, player didn't play
    Games that aren't final yet (tonight, in progress, postponed) stay pending,
    even if a partial box score already exists, so a half-played game is never graded.
    """
    final_games = set(schedule.loc[schedule["STATUS"] == FINAL, "GAME_ID"].astype(str))
    box = {
        (int(r.Player_ID), str(r.Game_ID)): (int(r.PTS), float(r.MIN))
        for r in players[["Player_ID", "Game_ID", "PTS", "MIN"]].itertuples(index=False)
    }
    scored, voided = [], []
    for prediction_id, player_id, game_id in pending:
        if str(game_id) not in final_games:
            continue                     # not over yet: try again tomorrow
        if (int(player_id), str(game_id)) in box:
            pts, minutes = box[(int(player_id), str(game_id))]
            scored.append((pts, minutes, prediction_id))
        else:
            voided.append(prediction_id)
    return scored, voided


def _json_safe(value):
    """numpy numbers -> plain Python numbers, NaN -> None, so it can be stored as JSON."""
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and math.isnan(value):
        return None
    return value


# ---------- database steps ----------

def upsert_players(conn, players: pd.DataFrame) -> int:
    latest = players.sort_values("GAME_DATE").groupby("Player_ID").tail(1)
    rows = [(int(r.Player_ID), r.PLAYER_NAME, r.TEAM) for r in latest.itertuples()]
    with conn.cursor() as cur:
        cur.executemany(
            """INSERT INTO players (player_id, full_name, team) VALUES (%s, %s, %s)
               ON CONFLICT (player_id) DO UPDATE
               SET full_name = EXCLUDED.full_name, team = EXCLUDED.team""",
            rows,
        )
    return len(rows)


def score_pending(conn, players: pd.DataFrame, schedule: pd.DataFrame) -> dict:
    pending = conn.execute(
        "SELECT id, player_id, game_id FROM predictions WHERE status = 'pending'"
    ).fetchall()
    scored, voided = score_updates(pending, players, schedule)
    with conn.cursor() as cur:
        cur.executemany(
            """UPDATE predictions SET status = 'scored', actual_points = %s,
               actual_minutes = %s, scored_at = now() WHERE id = %s""",
            scored,
        )
        cur.executemany(
            "UPDATE predictions SET status = 'void', scored_at = now() WHERE id = %s",
            [(i,) for i in voided],
        )
    return {"scored": len(scored), "voided": len(voided), "still_pending": len(pending) - len(scored) - len(voided)}


def predict_slate(conn, models: dict, players: pd.DataFrame, team_games: pd.DataFrame,
                  schedule: pd.DataFrame, game_date: pd.Timestamp, include_final: bool) -> dict:
    from psycopg.types.json import Jsonb

    slate = slate_players(players, schedule, game_date, include_final)
    history = players[players["GAME_DATE"] < game_date]   # nothing from game day or later
    rows, failed = [], 0
    for p in slate.itertuples():
        try:
            _, features_row = player_features(
                p.PLAYER_NAME, p.OPP, bool(p.HOME), game_date.strftime("%Y-%m-%d"), history, team_games
            )
            result = predict_points(models, features_row)
        except ValueError:
            failed += 1          # e.g. not enough history; skip this player, keep going
            continue
        X = prepare_features(features_row)
        features = {col: _json_safe(v) for col, v in X.iloc[0].items()}
        rows.append((
            int(p.Player_ID), str(p.GAME_ID), game_date.date(), p.OPP, bool(p.HOME), MODEL_VERSION,
            result["points"], result["low"], result["high"], Jsonb(features),
        ))
    with conn.cursor() as cur:
        cur.executemany(
            """INSERT INTO predictions (player_id, game_id, game_date, opponent, is_home, model_version,
                                        predicted_points, range_low, range_high, features)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (player_id, game_id, model_version) DO NOTHING""",
            rows,
        )
    return {"date": str(game_date.date()), "slate_players": len(slate), "predicted": len(rows), "failed": failed}


# ---------- entry points ----------

def run_daily(game_date: pd.Timestamp | None = None) -> dict:
    import psycopg

    today = today_eastern()
    game_date = today if game_date is None else pd.Timestamp(game_date).normalize()
    models, _ = load_models(MODEL_DIR)
    players = load_table("players.parquet")
    team_games = load_table("team_games.parquet")
    schedule = load_table("schedule.parquet")
    for df in (players, team_games, schedule):
        df["GAME_DATE"] = pd.to_datetime(df["GAME_DATE"])

    # One transaction: if anything fails, nothing is half-written
    with psycopg.connect(database_url()) as conn:
        result = {"players_synced": upsert_players(conn, players)}
        result["scoring"] = score_pending(conn, players, schedule)
        result["predictions"] = predict_slate(
            conn, models, players, team_games, schedule, game_date, include_final=game_date < today
        )
    return result


def handler(event, context):
    """AWS Lambda entry point. EventBridge sends {}; send {"date": "2026-11-20"} to backfill a day."""
    return run_daily((event or {}).get("date"))


if __name__ == "__main__":
    print(run_daily(sys.argv[1] if len(sys.argv) > 1 else None))