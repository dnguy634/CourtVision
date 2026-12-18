"use client";

import { useEffect, useState } from "react";
import AgentChat from "./agent-chat";
import PredictionActions from "./prediction-actions";
import RecentGamesChart, { type Game } from "./recent-games-chart";
import type { TrackRecordRow } from "@/lib/accuracy";

type PlayerOption = { name: string; team: string };

type UpcomingGame = { date: string; opp: string; home: boolean };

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

const field =
  "h-12 w-full rounded-2xl border-2 border-edge bg-ink px-3 text-[15px] text-white outline-none focus:border-flame [color-scheme:dark]";

export default function PredictionForm() {
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [player, setPlayer] = useState("");
  const [upcoming, setUpcoming] = useState<UpcomingGame[] | null>(null); // null = not loaded yet
  const [gameDate, setGameDate] = useState("");
  const [line, setLine] = useState("");
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [trackRecord, setTrackRecord] = useState<TrackRecordRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/players")
      .then((response) => response.json())
      .then((body) => setPlayers(body.players ?? []))
      .catch(() => setPlayers([]));
  }, []);

  const team = players.find((p) => p.name === player)?.team;
  const selectedGame = upcoming?.find((g) => g.date === gameDate);
  const lineValue = line.trim() === "" || Number.isNaN(Number(line)) ? null : Number(line);

  // A new name means the old player's games no longer apply
  function choosePlayer(name: string) {
    setPlayer(name);
    setUpcoming(null);
    setGameDate("");
  }

  // Once the name matches a real player, load their team's next games
  useEffect(() => {
    if (!team) return;
    let ignore = false; // set if the user picks someone else before this finishes
    fetch(`/api/upcoming?${new URLSearchParams({ player })}`)
      .then((response) => (response.ok ? response.json() : { games: [] }))
      .then((body) => {
        if (ignore) return;
        const next: UpcomingGame[] = body.games ?? [];
        setUpcoming(next);
        setGameDate(next[0]?.date ?? "");
      })
      .catch(() => {
        if (!ignore) setUpcoming([]);
      });
    return () => {
      ignore = true;
    };
  }, [player, team]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedGame) return;
    setLoading(true);
    setError(null);
    setPrediction(null);
    setGames([]);
    setTrackRecord([]);

    const predictParams = new URLSearchParams({ player, opp: selectedGame.opp, date: selectedGame.date });
    try {
      const [predictResponse, gamesResponse, recordResponse] = await Promise.all([
        fetch(`/api/predict?${predictParams}`),
        fetch(`/api/games?${new URLSearchParams({ player })}`),
        fetch(`/api/track-record?${new URLSearchParams({ player })}`),
      ]);
      const predictBody = await predictResponse.json();
      if (!predictResponse.ok) {
        setError(predictBody.error ?? predictBody.message ?? "Something went wrong");
        return;
      }
      setPrediction(predictBody);
      if (gamesResponse.ok) setGames((await gamesResponse.json()).games);
      if (recordResponse.ok) setTrackRecord((await recordResponse.json()).predictions ?? []);
    } catch {
      setError("Could not reach the server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex flex-wrap items-start gap-6">
      <form onSubmit={handleSubmit} className="flex flex-[1_1_320px] flex-col gap-4 rounded-3xl bg-panel p-6">
        <h2 className="font-display text-2xl font-extrabold">Pick a matchup</h2>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
          Player
          <div className="relative">
            <input
              name="player"
              className={`${field} pr-16`}
              list="player-options"
              placeholder={players.length ? "Start typing a name..." : "Loading players..."}
              value={player}
              onChange={(e) => choosePlayer(e.target.value)}
              required
            />
            {team && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-flame px-2.5 py-0.5 text-xs font-bold text-ink">
                {team}
              </span>
            )}
          </div>
          <datalist id="player-options">
            {players.map((p) => (
              <option key={p.name} value={p.name}>{p.team}</option>
            ))}
          </datalist>
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
          Matchup
          <select
            name="matchup"
            className={field}
            value={gameDate}
            onChange={(e) => setGameDate(e.target.value)}
            disabled={!upcoming?.length}
            required
          >
            {!team && <option value="">Pick a player first</option>}
            {team && upcoming === null && <option value="">Loading games…</option>}
            {upcoming?.length === 0 && <option value="">No upcoming games</option>}
            {upcoming?.map((g) => (
              <option key={g.date} value={g.date}>{matchupLabel(g)}</option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
          Points line (optional)
          <input name="line" className={field} inputMode="decimal" placeholder="e.g. 22.5" value={line} onChange={(e) => setLine(e.target.value)} />
        </label>

        <button
          type="submit"
          disabled={loading || !selectedGame}
          className="h-13 rounded-full bg-flame font-display text-lg font-extrabold text-ink disabled:opacity-60"
        >
          {loading ? "Crunching..." : "Predict it →"}
        </button>
      </form>

      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
        {loading && <ResultsSkeleton />}
        {error && <p className="rounded-3xl bg-panel p-6 text-[#FFB4A8]">{error}</p>}
        {!loading && !error && !prediction && <EmptyState />}
        {prediction && (
          <>
            <PredictionCard p={prediction} line={lineValue} />
            <PredictionActions prediction={prediction} line={lineValue} />
            {games.length > 0 && <Averages games={games} gamesUsed={prediction.games_used} />}
            {games.length > 0 && <RecentGamesChart games={games} prediction={prediction} />}
            {trackRecord.length > 0 && <TrackRecord rows={trackRecord} player={prediction.player} />}
          </>
        )}
        <AgentChat />
      </div>
    </main>
  );
}

function PredictionCard({ p, line }: { p: Prediction; line: number | null }) {
  const scaleMax = Math.max(50, Math.ceil(Math.max(p.high, line ?? 0) / 10) * 10);
  const pct = (value: number) => `${(value / scaleMax) * 100}%`;
  const diff = line === null ? null : p.points - line;
  const gameDay = new Date(`${p.game_date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
  });

  return (
    <section className="rounded-3xl bg-flame p-7 text-ink">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">
            {p.player} · {p.team} {p.home ? "vs" : "@"} {p.opponent} · {gameDay}
          </p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-7xl font-extrabold leading-none tracking-tight sm:text-8xl">
              {p.points.toFixed(1)}
            </span>
            <span className="text-xl font-bold">pts</span>
          </p>
          <p className="mt-2 font-semibold">80% range {p.low.toFixed(1)} – {p.high.toFixed(1)}</p>
        </div>
        {diff !== null && line !== null && (
          <div className="flex flex-col items-end gap-1.5">
            <span className="rounded-full bg-ink px-3.5 py-2 text-sm font-extrabold tracking-wide text-lime">
              LEAN {diff >= 0 ? "OVER" : "UNDER"} {line}
            </span>
            <span className="text-xs font-semibold">
              {Math.abs(diff).toFixed(1)} pts {diff >= 0 ? "above" : "below"} the line · {edgeLabel(diff)}
            </span>
          </div>
        )}
      </div>

      <div className="relative mt-6 h-3.5 rounded-full bg-ink/20">
        <div className="absolute h-3.5 rounded-full bg-ink" style={{ left: pct(p.low), width: pct(p.high - p.low) }} />
        <div className="absolute -top-1.5 h-6 w-1.5 rounded bg-lime ring-2 ring-ink" style={{ left: pct(p.points) }} />
        {line !== null && (
          <div className="absolute -top-1.5 h-6 border-l-2 border-dashed border-white" style={{ left: pct(line) }} />
        )}
      </div>
      <div className="mt-2 flex justify-between text-xs font-semibold">
        <span>0</span>
        <span>Lime = prediction{line !== null ? " · dashed = line" : ""}</span>
        <span>{scaleMax}</span>
      </div>
    </section>
  );
}

// How far the prediction is from the line, in plain words
function edgeLabel(diff: number) {
  const distance = Math.abs(diff);
  if (distance < 1) return "toss-up";
  if (distance < 3) return "slight edge";
  return "clear edge";
}

// "Thu, Dec 10, DET" for a home game, "Thu, Dec 10, @DET" for an away game
function matchupLabel(game: UpcomingGame) {
  const day = new Date(`${game.date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
  });
  return `${day}, ${game.home ? "" : "@"}${game.opp}`;
}

function Averages({ games, gamesUsed }: { games: Game[]; gamesUsed: number }) {
  const average = (list: Game[]) => (list.reduce((sum, g) => sum + g.pts, 0) / list.length).toFixed(1);
  const stats = [
    { label: "Last 5 avg", value: average(games.slice(-5)) },
    { label: `Last ${games.length} avg`, value: average(games) },
    { label: "Games this season", value: String(gamesUsed) },
  ];
  return (
    <section className="flex flex-wrap gap-3">
      {stats.map((s) => (
        <div key={s.label} className="flex-[1_1_140px] rounded-[18px] bg-panel px-4.5 py-3.5">
          <div className="text-xs text-muted">{s.label}</div>
          <div className="mt-0.5 font-display text-3xl font-extrabold">{s.value}</div>
        </div>
      ))}
    </section>
  );
}

// The model's last graded predictions for this player, next to what actually happened
function TrackRecord({ rows, player }: { rows: TrackRecordRow[]; player: string }) {
  const hits = rows.filter((r) => r.inRange).length;
  const avgError = rows.reduce((sum, r) => sum + Math.abs(r.actual - r.predicted), 0) / rows.length;
  return (
    <section className="rounded-3xl bg-panel p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold">Track record on {player}</h2>
        <a href="/accuracy" className="text-xs text-muted hover:text-white">Full accuracy report</a>
      </div>
      <p className="mt-1 text-sm text-muted">
        {hits} of {rows.length} landed inside the range · {avgError.toFixed(1)} pts off on average
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="pb-2 font-medium">Game</th>
              <th className="pb-2 font-medium">Predicted</th>
              <th className="pb-2 font-medium">Range</th>
              <th className="pb-2 font-medium">Actual</th>
              <th className="pb-2 text-right font-medium">Result</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.date} className="border-t border-edge">
                <td className="py-2">{r.date.slice(5)} {r.home ? "vs" : "@"} {r.opp}</td>
                <td className="py-2 font-semibold">{r.predicted.toFixed(1)}</td>
                <td className="py-2 text-muted">{r.low.toFixed(1)}–{r.high.toFixed(1)}</td>
                <td className="py-2 font-semibold">{r.actual}</td>
                <td className="py-2 text-right">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.inRange ? "bg-lime text-ink" : "bg-edge text-muted"}`}>
                    {r.inRange ? "In range" : "Missed"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ResultsSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-4" role="status" aria-label="Loading prediction">
      <div className="h-64 rounded-3xl bg-panel" />
      <div className="h-24 rounded-[18px] bg-panel" />
      <div className="h-80 rounded-3xl bg-panel" />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex min-h-64 flex-col justify-center gap-2 rounded-3xl bg-panel p-8">
      <p className="font-display text-2xl font-extrabold">No prediction yet</p>
      <p className="text-muted">Pick a player and one of their upcoming games. Add a points line to see which way the model leans.</p>
    </div>
  );
}
