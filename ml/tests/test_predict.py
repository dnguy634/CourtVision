import pandas as pd

from ml.features import add_rolling_features
from ml.predict import features_for_next_game

DATES = pd.to_datetime(["2025-01-01", "2025-01-03", "2025-01-05",
                        "2025-01-07", "2025-01-08", "2025-01-11"])


def make_season() -> pd.DataFrame:
    return pd.DataFrame({
        "Player_ID": [1] * 6,
        "GAME_DATE": DATES,
        "PTS": [10, 20, 30, 40, 25, 35],
        "REB": [5, 6, 7, 8, 9, 10],
        "AST": [1, 2, 3, 4, 5, 6],
        "MIN": [30, 32, 34, 36, 28, 31],
        "OPP": ["MIA"] * 6,
        "HOME": [True, False] * 3,
    })


def test_prediction_features_match_training_features():
    season = make_season()
    # Training path: features for game 6, computed with the full season
    training_row = add_rolling_features(season).iloc[5]

    # Prediction path: pretend game 6 hasn't happened yet
    team_games = pd.DataFrame({"GAME_ID": ["g"] * 2, "GAME_DATE": ["2025-01-01"] * 2,
                               "TEAM_ABBREVIATION": ["MIA", "BOS"], "PTS": [100, 110]})
    serving_row = features_for_next_game(season, pd.Series(DATES), team_games,
                                         opp="MIA", home=False, game_date="2025-01-11").iloc[0]

    for col in ["PTS_AVG_5", "PTS_SEASON_AVG", "MIN_AVG_10", "AST_AVG_5", "GAMES_PLAYED_BEFORE"]:
        assert serving_row[col] == training_row[col], col
    assert serving_row["REST_DAYS"] == 2   # Jan 8 -> Jan 11