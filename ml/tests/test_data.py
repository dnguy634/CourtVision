import pandas as pd

from ml.data import clean_game_log, add_missed_games, clean_league_player_games


def make_raw() -> pd.DataFrame:
    """A tiny fake game log, newest-first like the real API returns it."""
    return pd.DataFrame({
        "GAME_DATE": ["Mar 24, 2025", "Mar 23, 2025", "Mar 18, 2025"],
        "MATCHUP": ["BOS @ SAC", "BOS vs. POR", "BOS @ MIA"],
        "PTS": [25, 30, 20],
    })


def test_sorts_oldest_first():
    df = clean_game_log(make_raw())
    assert df["GAME_DATE"].is_monotonic_increasing


def test_home_team_and_opponent():
    df = clean_game_log(make_raw())
    # After sorting: Mar 18 @ MIA, Mar 23 vs POR, Mar 24 @ SAC
    assert df["HOME"].tolist() == [False, True, False]
    assert df["TEAM"].tolist() == ["BOS", "BOS", "BOS"]
    assert df["OPP"].tolist() == ["MIA", "POR", "SAC"]


def test_rest_days():
    df = clean_game_log(make_raw())
    assert pd.isna(df["REST_DAYS"].iloc[0])           # first game: nothing before it
    assert df["REST_DAYS"].tolist()[1:] == [4, 0]     # 4 days off, then a back-to-back


def test_does_not_modify_input():
    raw = make_raw()
    original = raw.copy()
    clean_game_log(raw)
    pd.testing.assert_frame_equal(raw, original)      # input is untouched

def test_missed_games():
    df = clean_game_log(make_raw())   # player played Mar 18, Mar 23, Mar 24
    team_dates = pd.Series(pd.to_datetime([
        "2025-03-16", "2025-03-18", "2025-03-20",
        "2025-03-22", "2025-03-23", "2025-03-24",
    ]))
    df = add_missed_games(df, team_dates)
    # Mar 18: missed Mar 16 -> 1
    # Mar 23: missed Mar 20 and Mar 22 -> 2
    # Mar 24: back-to-back, missed nothing -> 0
    assert df["MISSED_BEFORE"].tolist() == [1, 2, 0]

def test_league_rest_days_do_not_mix_players():
    raw = pd.DataFrame({
        "PLAYER_ID": [1, 1, 2, 2],
        "GAME_ID": ["a", "b", "c", "d"],
        "GAME_DATE": ["2025-01-01", "2025-01-03", "2025-01-10", "2025-01-11"],
        "MATCHUP": ["BOS vs. MIA", "BOS @ NYK", "LAL vs. GSW", "LAL @ PHX"],
        "TEAM_ABBREVIATION": ["BOS", "BOS", "LAL", "LAL"],
    })
    df = clean_league_player_games(raw)
    p2 = df[df["Player_ID"] == 2]
    assert pd.isna(p2["REST_DAYS"].iloc[0])   # NOT "9 days after player 1's game"
    assert p2["REST_DAYS"].iloc[1] == 0       # back-to-back