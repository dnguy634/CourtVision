"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/auth-client";

type PredictionInfo = { player: string; opponent: string; game_date: string; points: number };

// The row under the prediction card: watch this player, and log the model's lean on a line
export default function PredictionActions({ prediction, line }: { prediction: PredictionInfo; line: number | null }) {
  const { data: session, isPending } = useSession();
  if (isPending) return null;

  if (!session) {
    return (
      <p className="rounded-[18px] bg-panel px-4.5 py-3.5 text-sm text-muted">
        Sign in (top right) to save players to a watchlist and track how the model&apos;s leans do.
      </p>
    );
  }

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-[18px] bg-panel px-4.5 py-3.5">
      {/* key = reset the button's state whenever the player changes */}
      <WatchButton key={prediction.player} player={prediction.player} />
      {line !== null && (
        // ...or whenever the game or the line changes
        <LogLeanButton key={`${prediction.player}|${prediction.game_date}|${line}`} prediction={prediction} line={line} />
      )}
      <Link href="/watchlist" className="ml-auto text-xs text-muted hover:text-white">
        My watchlist →
      </Link>
    </section>
  );
}

function WatchButton({ player }: { player: string }) {
  const [watching, setWatching] = useState<boolean | null>(null); // null = still checking

  useEffect(() => {
    let ignore = false;
    fetch("/api/watchlist")
      .then((response) => (response.ok ? response.json() : { players: [] }))
      .then((body) => {
        if (!ignore) setWatching((body.players ?? []).includes(player));
      })
      .catch(() => {
        if (!ignore) setWatching(false);
      });
    return () => {
      ignore = true;
    };
  }, [player]);

  async function toggle() {
    const next = !watching;
    setWatching(next); // update right away; undo below if the server says no
    const response = next
      ? await fetch("/api/watchlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ player }),
        })
      : await fetch(`/api/watchlist?${new URLSearchParams({ player })}`, { method: "DELETE" });
    if (!response.ok) setWatching(!next);
  }

  return (
    <button
      onClick={toggle}
      disabled={watching === null}
      className={`rounded-full px-4 py-2 text-sm font-bold disabled:opacity-60 ${
        watching ? "bg-lime text-ink" : "border-2 border-edge hover:border-lime"
      }`}
    >
      {watching ? "★ Watching" : "☆ Add to watchlist"}
    </button>
  );
}

function LogLeanButton({ prediction, line }: { prediction: PredictionInfo; line: number }) {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function logLean() {
    setState("saving");
    setError(null);
    const response = await fetch("/api/line-checks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ player: prediction.player, opp: prediction.opponent, date: prediction.game_date, line }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(body.error ?? "Could not save");
      setState("idle");
      return;
    }
    setSaved(body.lean === "pass" ? `Pass at ${line} (too close to call)` : `Lean ${body.lean} ${line}`);
    setState("saved");
  }

  if (state === "saved") {
    return <span className="text-sm font-semibold text-lime">✓ Logged: {saved}</span>;
  }
  return (
    <span className="flex items-center gap-2">
      <button
        onClick={logLean}
        disabled={state === "saving"}
        className="rounded-full border-2 border-edge px-4 py-2 text-sm font-bold hover:border-flame disabled:opacity-60"
      >
        {state === "saving" ? "Saving…" : `Track this lean (${line})`}
      </button>
      {error && <span className="text-xs text-[#FFB4A8]">{error}</span>}
    </span>
  );
}
