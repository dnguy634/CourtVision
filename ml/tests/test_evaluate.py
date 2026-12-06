import pandas as pd

from ml.evaluate import mae, split_by_date


def test_mae():
    # Off by 2 and by 3 -> average 2.5
    assert mae(pd.Series([10, 20]), pd.Series([12, 17])) == 2.5


def test_split_by_date_has_no_overlap():
    df = pd.DataFrame({"GAME_DATE": pd.to_datetime(["2025-01-30", "2025-02-01", "2025-02-03"])})
    past, future = split_by_date(df, "2025-02-01")
    assert len(past) == 1 and len(future) == 2
    assert past["GAME_DATE"].max() < future["GAME_DATE"].min()