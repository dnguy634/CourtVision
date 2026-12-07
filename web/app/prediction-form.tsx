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

const field =
  "h-12 w-full rounded-2xl border-2 border-edge bg-ink px-3 text-[15px] text-white outline-none focus:border-flame [color-scheme:dark]";

export default function PredictionForm() {
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [player, setPlayer] = useState("");
  const [opp, setOpp] = useState("ORL");
  const [date, setDate] = useState("");
  const [home, setHome] = useState(true);
  const [line, setLine] = useState("");
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dateOptions, setDateOptions] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    const options = upcomingDates();
    setDateOptions(options);
    setDate(options[0].value);
    fetch("/api/players")
      .then((response) => response.json())
      .then((body) => setPlayers(body.players ?? []))
      .catch(() => setPlayers([]));
  }, []);

  const team = players.find((p) => p.name === player)?.team;
  const lineValue = line.trim() === "" || Number.isNaN(Number(line)) ? null : Number(line);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setPrediction(null);
    setGames([]);

    const predictParams = new URLSearchParams({ player, opp, date, home: String(home) });
    try {
      const [predictResponse, gamesResponse] = await Promise.all([
        fetch(`/api/predict?${predictParams}`),
        fetch(`/api/games?${new URLSearchParams({ player })}`),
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
              onChange={(e) => setPlayer(e.target.value)}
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

        <div className="flex gap-3">
          <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium text-muted">
            Opponent
            <select name="opponent" className={field} value={opp} onChange={(e) => setOpp(e.target.value)}>
              {TEAMS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium text-muted">
            Date
            <select name="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} required>
              {dateOptions.length === 0 && <option value="">Loading…</option>}
              {dateOptions.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex gap-2" role="group" aria-label="Home or away">
          {[true, false].map((isHome) => (
            <button
              key={String(isHome)}
              type="button"
              aria-pressed={home === isHome}
              onClick={() => setHome(isHome)}
              className={`h-11 flex-1 rounded-full text-sm font-bold ${
                home === isHome ? "bg-white text-ink" : "border-2 border-edge text-muted"
              }`}
            >
              {isHome ? "Home" : "Away"}
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
          Points line (optional)
          <input name="line" className={field} inputMode="decimal" placeholder="e.g. 22.5" value={line} onChange={(e) => setLine(e.target.value)} />
        </label>

        <button
          type="submit"
          disabled={loading}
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
            {games.length > 0 && <Averages games={games} gamesUsed={prediction.games_used} />}
            {games.length > 0 && <RecentGamesChart games={games} prediction={prediction} />}
          </>
        )}
        <ChatPlaceholder />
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

// The next `days` dates as dropdown options, in the user's local time zone
function upcomingDates(days = 14) {
  const today = new Date();
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const label =
      i === 0 ? "Today" :
      i === 1 ? "Tomorrow" :
      d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    return { value: d.toLocaleDateString("en-CA"), label };
  });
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
      <p className="text-muted">Pick a player, an opponent, and a date. Add a points line to see which way the model leans.</p>
    </div>
  );
}

function ChatPlaceholder() {
  return (
    <div className="flex items-center gap-3 rounded-full border-2 border-dashed border-edge bg-panel py-2 pl-5 pr-2">
      <input
        name="ask"
        disabled
        aria-label="Ask CourtVision (coming soon)"
        placeholder="Ask CourtVision… “Maxey vs ORL, over 22.5?”"
        className="min-w-0 flex-1 bg-transparent text-[15px] text-muted placeholder:text-muted"
      />
      <span className="whitespace-nowrap rounded-full bg-lime px-3.5 py-2 text-xs font-bold text-ink">Agent · coming soon</span>
    </div>
  );
}