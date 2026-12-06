"""Training the LightGBM model."""

import lightgbm as lgb
import pandas as pd

FEATURES = [
    "PTS_AVG_5", "PTS_AVG_10", "PTS_SEASON_AVG",
    "REB_AVG_5", "REB_SEASON_AVG",
    "AST_AVG_5", "AST_SEASON_AVG",
    "MIN_AVG_5", "MIN_AVG_10", "MIN_SEASON_AVG",
    "GAMES_PLAYED_BEFORE", "REST_DAYS", "MISSED_BEFORE",
    "HOME", "OPP_PTS_ALLOWED_AVG",
]
TARGET = "PTS"


def prepare_features(df: pd.DataFrame) -> pd.DataFrame:
    """Select model inputs and convert them to numbers."""
    X = df[FEATURES].copy()
    X["HOME"] = X["HOME"].astype(int)   # True/False -> 1/0
    return X


# Shared settings for every model we train
BASE_PARAMS = dict(
    n_estimators=300,       # number of trees
    learning_rate=0.03,     # how much each tree corrects the last (small = careful)
    num_leaves=15,          # max size of each tree (small = less overfitting)
    min_child_samples=20,   # each final group needs 20+ games (prevents memorizing)
    subsample=0.8,          # each tree sees a random 80% of games...
    subsample_freq=1,
    colsample_bytree=0.8,   # ...and a random 80% of features
    random_state=42,        # same results every run
    verbose=-1,
)


def train_model(train_df: pd.DataFrame, target: str = TARGET) -> lgb.LGBMRegressor:
    """Predict the typical outcome (the median, by minimizing absolute error)."""
    model = lgb.LGBMRegressor(objective="regression_l1", **BASE_PARAMS)
    model.fit(prepare_features(train_df), train_df[target])
    return model


def train_quantile_model(
    train_df: pd.DataFrame, alpha: float, target: str = TARGET
) -> lgb.LGBMRegressor:
    """Predict a percentile of the outcome, e.g. alpha=0.1 -> the low end."""
    model = lgb.LGBMRegressor(objective="quantile", alpha=alpha, **BASE_PARAMS)
    model.fit(prepare_features(train_df), train_df[target])
    return model