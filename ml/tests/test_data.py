import pandas as pd

from ml.data import clean_game_log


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