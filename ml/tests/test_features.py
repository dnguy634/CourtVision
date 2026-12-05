import pandas as pd

from ml.features import add_rolling_features, team_points_allowed, add_opponent_defense


def make_games() -> pd.DataFrame:
    """Player 1 scores 10, 20, 30, 40. Player 2 scores 100, 200."""
    return pd.DataFrame({
        "Player_ID": [1, 1, 1, 1, 2, 2],
        "GAME_DATE": pd.to_datetime([
            "2025-01-01", "2025-01-03", "2025-01-05", "2025-01-07",
            "2025-01-02", "2025-01-04",
        ]),
        "PTS": [10, 20, 30, 40, 100, 200],
    })


def build(df):
    return add_rolling_features(df, stats=["PTS"], windows=[2])


def test_first_game_has_no_history():
    out = build(make_games())
    assert pd.isna(out["PTS_AVG_2"].iloc[0])


def test_uses_only_previous_games():
    p1 = build(make_games()).query("Player_ID == 1")
    # Game 3 (30 pts): previous two were 10, 20 -> 15
    # Game 4 (40 pts): previous two were 20, 30 -> 25
    assert p1["PTS_AVG_2"].tolist()[1:] == [10, 15, 25]
    assert p1["PTS_SEASON_AVG"].tolist()[1:] == [10, 15, 20]


def test_players_do_not_mix():
    p2 = build(make_games()).query("Player_ID == 2")
    # Player 2's first game must NOT see player 1's scores
    assert pd.isna(p2["PTS_AVG_2"].iloc[0])
    assert p2["PTS_AVG_2"].iloc[1] == 100


def test_current_game_does_not_leak():
    original = build(make_games())
    changed = make_games()
    changed.loc[3, "PTS"] = 999          # change the outcome of player 1's last game
    after = build(changed)
    # That game's features must not change, because they only use earlier games
    assert original.loc[3, "PTS_AVG_2"] == after.loc[3, "PTS_AVG_2"]
    assert original.loc[3, "PTS_SEASON_AVG"] == after.loc[3, "PTS_SEASON_AVG"]

def make_team_games() -> pd.DataFrame:
    """MIA allows 110, then 120, then 99."""
    return pd.DataFrame({
        "GAME_ID": ["G1", "G1", "G2", "G2", "G3", "G3"],
        "GAME_DATE": ["2025-01-01"] * 2 + ["2025-01-03"] * 2 + ["2025-01-05"] * 2,
        "TEAM_ABBREVIATION": ["MIA", "BOS", "MIA", "NYK", "MIA", "BOS"],
        "PTS": [100, 110, 95, 120, 105, 99],
    })


def test_points_allowed_pairs_opponents():
    allowed = team_points_allowed(make_team_games())
    mia = allowed[allowed["TEAM_ABBREVIATION"] == "MIA"].sort_values("GAME_DATE")
    assert mia["PTS_ALLOWED"].tolist() == [110, 120, 99]
    assert len(allowed) == 6   # 2 rows per game, self-pairs removed


def test_opponent_defense_uses_only_earlier_games():
    player = pd.DataFrame({"Game_ID": ["G3"], "OPP": ["MIA"], "PTS": [30]})
    out = add_opponent_defense(player, make_team_games())
    # Before G3, MIA allowed 110 and 120 -> 115. G3's own 99 must NOT count.
    assert out["OPP_PTS_ALLOWED_AVG"].iloc[0] == 115
    assert len(out) == 1       # the merge didn't duplicate the player's row