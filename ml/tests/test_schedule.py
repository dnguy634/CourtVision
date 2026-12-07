import pandas as pd

from ml.schedule import clean_schedule, find_game, upcoming_games


def fake_raw():
    """A tiny schedule in the same shape ScheduleLeagueV2 returns."""
    return pd.DataFrame({
        "gameId": ["0012600001", "0022600001", "0022600002", "0062600001"],
        "gameDateEst": [
            "2026-10-05T00:00:00Z",  # preseason: should be dropped
            "2026-12-06T00:00:00Z",  # ORL @ PHI, already played
            "2026-12-09T00:00:00Z",  # PHI @ BOS, upcoming
            "2026-12-16T00:00:00Z",  # Cup final, upcoming
        ],
        "gameStatus": [3, 3, 1, 1],
        "homeTeam_teamTricode": ["PHI", "PHI", "BOS", "NYK"],
        "awayTeam_teamTricode": ["NYK", "ORL", "PHI", "OKC"],
    })


def test_clean_drops_preseason_and_lists_each_game_twice():
    schedule = clean_schedule(fake_raw())
    assert len(schedule) == 6  # 3 real games x 2 teams
    assert not schedule["GAME_ID"].str.startswith("001").any()


def test_each_side_sees_the_right_opponent_and_venue():
    schedule = clean_schedule(fake_raw())
    phi = schedule[(schedule["TEAM"] == "PHI") & (schedule["OPP"] == "BOS")].iloc[0]
    bos = schedule[(schedule["TEAM"] == "BOS") & (schedule["OPP"] == "PHI")].iloc[0]
    assert not phi["HOME"]
    assert bos["HOME"]


def test_upcoming_skips_finished_games():
    schedule = clean_schedule(fake_raw())
    games = upcoming_games(schedule, "PHI", "2026-12-06")
    assert list(games["OPP"]) == ["BOS"]
    assert games.iloc[0]["GAME_DATE"] == pd.Timestamp("2026-12-09")


def test_upcoming_respects_n_and_date_order():
    schedule = clean_schedule(fake_raw())
    schedule = pd.concat([schedule, schedule.assign(GAME_DATE=schedule["GAME_DATE"] + pd.Timedelta(days=7))])
    games = upcoming_games(schedule, "PHI", "2026-12-06", n=1)
    assert len(games) == 1
    assert games.iloc[0]["GAME_DATE"] == pd.Timestamp("2026-12-09")


def test_upcoming_is_empty_when_season_is_over():
    schedule = clean_schedule(fake_raw())
    assert upcoming_games(schedule, "ORL", "2026-12-07").empty


def test_find_game_rejects_a_matchup_that_isnt_scheduled():
    schedule = clean_schedule(fake_raw())
    assert find_game(schedule, "PHI", "BOS", "2026-12-09") is not None
    assert find_game(schedule, "PHI", "ORL", "2026-12-09") is None
