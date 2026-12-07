"use client";

import { useEffect, useState } from "react";
import RecentGamesChart, { type Game } from "./recent-games-chart";

const TEAMS = [
  "ATL", "BOS", "BKN", "CHA", "CHI", "CLE", "DAL", "DEN", "DET", "GSW",
  "HOU", "IND", "LAC", "LAL", "MEM", "MIA", "MIL", "MIN", "NOP", "NYK",
  "OKC", "ORL", "PHI", "PHX", "POR", "SAC", "SAS", "TOR", "UTA", "WAS",
];

type PlayerOption = { name: string; team: string };

type Prediction = {
  player: string;
  team: string;
  opponent: string;
  home: boolean;
  game_date: string;
  points: number;
  low: number;
  high: number;
  games_used: number;
};

export default function PredictionForm() {
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [player, setPlayer] = useState("");
  const [opp, setOpp] = useState("ORL");
  const [date, setDate] = useState("");
  const [home, setHome] = useState(true);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Load the player list once, when the page first opens
  useEffect(() => {
    fetch("/api/players")
      .then((response) => response.json())
      .then((body) => setPlayers(body.players ?? []))
      .catch(() => setPlayers([]));
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setPrediction(null);
    setGames([]);

    const predictParams = new URLSearchParams({ player, opp, date, home: String(home) });
    const gamesParams = new URLSearchParams({ player });

    try {
      // Fire both requests at once instead of one after the other
      const [predictResponse, gamesResponse] = await Promise.all([
        fetch(`/api/predict?${predictParams}`),
        fetch(`/api/games?${gamesParams}`),
      ]);
      const predictBody = await predictResponse.json();
      if (!predictResponse.ok) {
        setError(predictBody.error ?? predictBody.message ?? "Something went wrong");
        return;
      }
      setPrediction(predictBody);
      if (gamesResponse.ok) setGames((await gamesResponse.json()).games);
    } catch {
      setError("Could not reach the server");
    } finally {
      setLoading(false);
    }
  }

  const inputClass = "mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2";

  return (
    <div>
      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        <label className="block">
          <span className="text-sm text-zinc-400">Player</span>
          <input
            className={inputClass}
            list="player-options"
            placeholder={players.length ? "Start typing a name..." : "Loading players..."}
            value={player}
            onChange={(e) => setPlayer(e.target.value)}
            required
          />
          <datalist id="player-options">
            {players.map((p) => (
              <option key={p.name} value={p.name}>{p.team}</option>
            ))}
          </datalist>
        </label>

        <div className="flex gap-4">
          <label className="block flex-1">
            <span className="text-sm text-zinc-400">Opponent</span>
            <select className={inputClass} value={opp} onChange={(e) => setOpp(e.target.value)}>
              {TEAMS.map((team) => <option key={team}>{team}</option>)}
            </select>
          </label>
          <label className="block flex-1">
            <span className="text-sm text-zinc-400">Game date</span>
            <input type="date" className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
        </div>

        <label className="flex items-center gap-2">
          <input type="checkbox" checked={home} onChange={(e) => setHome(e.target.checked)} />
          <span>Home game</span>
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-orange-500 py-2 font-semibold text-black disabled:opacity-50"
        >
          {loading ? "Predicting..." : "Predict points"}
        </button>
      </form>

      {error && <p className="mt-6 text-red-400">{error}</p>}
      {prediction && <PredictionCard p={prediction} />}
      {prediction && games.length > 0 && <RecentGamesChart games={games} prediction={prediction} />}
    </div>
  );
}

function PredictionCard({ p }: { p: Prediction }) {
  const scaleMax = Math.max(50, Math.ceil(p.high / 10) * 10);
  const pct = (value: number) => `${(value / scaleMax) * 100}%`;

  return (
    <div className="mt-8 rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
      <p className="text-sm text-zinc-400">
        {p.player} ({p.team}) {p.home ? "vs" : "@"} {p.opponent} · {p.game_date}
      </p>
      <p className="mt-2 text-5xl font-bold">
        {p.points.toFixed(1)} <span className="text-xl font-normal text-zinc-400">pts</span>
      </p>
      <p className="mt-1 text-zinc-400">80% range: {p.low.toFixed(1)} – {p.high.toFixed(1)}</p>

      <div className="relative mt-6 h-3 rounded-full bg-zinc-800">
        <div className="absolute h-3 rounded-full bg-orange-500/40"
             style={{ left: pct(p.low), width: pct(p.high - p.low) }} />
        <div className="absolute -top-1 h-5 w-1 rounded bg-orange-400"
             style={{ left: pct(p.points) }} />
      </div>
      <div className="mt-1 flex justify-between text-xs text-zinc-500">
        <span>0</span><span>{scaleMax}</span>
      </div>

      <p className="mt-4 text-xs text-zinc-500">Based on {p.games_used} games this season</p>
    </div>
  );
}