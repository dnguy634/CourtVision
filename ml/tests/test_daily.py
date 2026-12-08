import pandas as pd

from ml.daily import score_updates, slate_players
from ml.schedule import FINAL

D = pd.Timestamp


def _players():
    rows = []
    # Starter on BOS: plays 34 min every other day
    for i in range(10):
        rows.append({"Player_ID": 1, "PLAYER_NAME": "Starter", "TEAM": "BOS", "Game_ID": f"g{i}",
                     "GAME_DATE": D("2026-11-01") + pd.Timedelta(days=2 * i), "MIN": 34.0, "PTS": 20})
    # Bench player on BOS: only 5 minutes a game
    for i in range(10):
        rows.append({"Player_ID": 2, "PLAYER_NAME": "Bench", "TEAM": "BOS", "Game_ID": f"g{i}",
                     "GAME_DATE": D("2026-11-01") + pd.Timedelta(days=2 * i), "MIN": 5.0, "PTS": 2})
    # Injured player: hasn't played in over a month
    rows.append({"Player_ID": 3, "PLAYER_NAME": "Injured", "TEAM": "BOS", "Game_ID": "old",
                 "GAME_DATE": D("2026-10-01"), "MIN": 30.0, "PTS": 15})
    return pd.DataFrame(rows)


def _schedule(status):
    return pd.DataFrame([
        {"GAME_ID": "today", "GAME_DATE": D("2026-11-25"), "TEAM": "BOS", "OPP": "MIA", "HOME": True, "STATUS": status},
        {"GAME_ID": "today", "GAME_DATE": D("2026-11-25"), "TEAM": "MIA", "OPP": "BOS", "HOME": False, "STATUS": status},
    ])


def test_slate_keeps_only_rotation_players():
    slate = slate_players(_players(), _schedule(1), D("2026-11-25"))
    assert list(slate["PLAYER_NAME"]) == ["Starter"]
    assert slate.iloc[0]["OPP"] == "MIA" and bool(slate.iloc[0]["HOME"])


def test_slate_skips_finished_games_unless_backfilling():
    assert slate_players(_players(), _schedule(FINAL), D("2026-11-25")).empty
    assert len(slate_players(_players(), _schedule(FINAL), D("2026-11-25"), include_final=True)) == 1


def test_slate_ignores_games_on_or_after_the_date():
    # A huge game ON the date must not decide who is in the rotation (no peeking)
    players = pd.concat([_players(), pd.DataFrame([{
        "Player_ID": 2, "PLAYER_NAME": "Bench", "TEAM": "BOS", "Game_ID": "today",
        "GAME_DATE": D("2026-11-25"), "MIN": 48.0, "PTS": 40}])])
    slate = slate_players(players, _schedule(1), D("2026-11-25"))
    assert "Bench" not in set(slate["PLAYER_NAME"])


def test_scoring_played_voided_and_pending():
    players = pd.DataFrame([
        {"Player_ID": 1, "Game_ID": "done", "PTS": 27, "MIN": 35.5},
        {"Player_ID": 1, "Game_ID": "live", "PTS": 9, "MIN": 14.0},   # partial box score
    ])
    schedule = pd.DataFrame([
        {"GAME_ID": "done", "STATUS": FINAL},
        {"GAME_ID": "live", "STATUS": 2},       # in progress
        {"GAME_ID": "tonight", "STATUS": 1},    # not started
    ])
    pending = [(10, 1, "done"),      # final and played -> scored
               (11, 2, "done"),      # final, not in box score -> void (DNP)
               (12, 1, "live"),      # in progress -> stays pending despite a box score
               (13, 1, "tonight")]   # not played yet -> stays pending
    scored, voided = score_updates(pending, players, schedule)
    assert scored == [(27, 35.5, 10)]
    assert voided == [11]