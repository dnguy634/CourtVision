import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { headers } from "next/headers";
import { getUserId } from "@/lib/session";
import {
  getLeanRecord, getLineChecks, getWatchlist,
  type LineCheckResult, type LineCheckRow, type WatchlistRow,
} from "@/lib/watchlist";
import SiteHeader from "../site-header";
import RemoveButton from "./remove-button";

export const metadata: Metadata = { title: "Watchlist — CourtVision" };

const day = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export default async function WatchlistPage() {
  await connection(); // personal page: render on every request
  const userId = await getUserId(await headers());

  if (!userId) {
    return (
      <Shell>
        <p className="rounded-3xl bg-panel p-8 text-muted">
          Sign in (top right) to save players and track how the model&apos;s leans do against real lines.
        </p>
      </Shell>
    );
  }

  const [watchlist, checks, record] = await Promise.all([
    getWatchlist(userId),
    getLineChecks(userId),
    getLeanRecord(userId),
  ]);
  const decided = record.wins + record.losses;
  const winRate = decided > 0 ? record.wins / decided : null;

  return (
    <Shell>
      <section className="flex flex-wrap gap-3">
        <Stat
          highlight
          value={decided > 0 ? `${record.wins}–${record.losses}` : "—"}
          label={record.pushes > 0 ? `lean record (${record.pushes} push${record.pushes === 1 ? "" : "es"})` : "lean record"}
        />
        <Stat value={winRate === null ? "—" : `${(winRate * 100).toFixed(0)}%`} label="leans won, vs 50% for a coin flip" />
        <Stat value={String(record.pending)} label="waiting on games" />
        <Stat value={String(watchlist.length)} label="players watched" />
      </section>

      <Watched rows={watchlist} />
      <Checks rows={checks} />

      <section className="rounded-3xl bg-panel p-6 text-sm leading-relaxed text-muted">
        <h2 className="font-display text-xl font-extrabold text-white">How leans are graded</h2>
        <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5">
          <li>When you track a line, the model leans over or under. Within 1 point of the line it passes, and passes don&apos;t count.</li>
          <li>After the game goes final, the daily job records the real points and the lean is graded automatically.</li>
          <li>A lean is void if the player sits out, and a push if he scores exactly the line.</li>
          <li>Picking the right side is not the same as making money: real bets have fees that a 50% record doesn&apos;t cover.</li>
        </ul>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-9 px-5 py-7 sm:px-10">
      <SiteHeader active="watchlist" />
      <section className="flex max-w-3xl flex-col gap-3.5">
        <h1 className="font-display text-5xl font-extrabold leading-none tracking-tight sm:text-6xl">
          Your <span className="text-lime">watchlist</span>
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted">
          The model&apos;s official prediction for each player&apos;s next game, and how its leans have done on the lines you checked.
        </p>
      </section>
      {children}
    </div>
  );
}

function Stat({ value, label, highlight }: { value: string; label: string; highlight?: boolean }) {
  return (
    <div className={`flex-[1_1_200px] rounded-[20px] px-5 py-4 ${highlight ? "bg-lime text-ink" : "bg-panel"}`}>
      <div className="font-display text-3xl font-extrabold leading-none">{value}</div>
      <div className={`mt-1.5 text-sm ${highlight ? "font-medium" : "text-muted"}`}>{label}</div>
    </div>
  );
}

function Watched({ rows }: { rows: WatchlistRow[] }) {
  return (
    <section className="rounded-3xl bg-panel p-6">
      <h2 className="font-display text-xl font-extrabold">Next games</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          No players yet. Make a <Link href="/" className="underline">prediction</Link> and click ☆ Add to watchlist.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="pb-2 font-medium">Player</th>
                <th className="pb-2 font-medium">Next game</th>
                <th className="pb-2 font-medium">Predicted</th>
                <th className="pb-2 font-medium">80% range</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.player} className="border-t border-edge">
                  <td className="py-2.5 font-semibold">
                    {r.player} <span className="text-xs text-muted">{r.team}</span>
                  </td>
                  {r.date && r.predicted !== null && r.low !== null && r.high !== null ? (
                    <>
                      <td className="py-2.5">{day(r.date)} {r.home ? "vs" : "@"} {r.opp}</td>
                      <td className="py-2.5 font-display text-lg font-extrabold">{r.predicted.toFixed(1)}</td>
                      <td className="py-2.5 text-muted">{r.low.toFixed(1)}–{r.high.toFixed(1)}</td>
                    </>
                  ) : (
                    <td colSpan={3} className="py-2.5 text-muted">
                      No game today. The next slate is predicted at 3:30 AM PT.
                    </td>
                  )}
                  <td className="py-2.5 text-right"><RemoveButton player={r.player} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const RESULT_STYLE: Record<LineCheckResult, string> = {
  win: "bg-lime text-ink",
  loss: "bg-flame text-ink",
  push: "bg-edge text-white",
  pass: "bg-edge text-muted",
  void: "bg-edge text-muted",
  pending: "border border-edge text-muted",
};

function Checks({ rows }: { rows: LineCheckRow[] }) {
  return (
    <section className="rounded-3xl bg-panel p-6">
      <h2 className="font-display text-xl font-extrabold">Tracked leans</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">
          None yet. Enter a points line on a prediction and click Track this lean.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="pb-2 font-medium">Game</th>
                <th className="pb-2 font-medium">Line</th>
                <th className="pb-2 font-medium">Model</th>
                <th className="pb-2 font-medium">Lean</th>
                <th className="pb-2 font-medium">Actual</th>
                <th className="pb-2 text-right font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.player}|${r.date}`} className="border-t border-edge">
                  <td className="py-2.5">
                    <span className="font-semibold">{r.player}</span>{" "}
                    <span className="text-muted">{r.date.slice(5)} {r.home ? "vs" : "@"} {r.opp}</span>
                  </td>
                  <td className="py-2.5">{r.line.toFixed(1)}</td>
                  <td className="py-2.5 text-muted">{r.predicted.toFixed(1)}</td>
                  <td className="py-2.5 font-bold uppercase">{r.lean}</td>
                  <td className="py-2.5 font-semibold">{r.actual ?? "—"}</td>
                  <td className="py-2.5 text-right">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${RESULT_STYLE[r.result]}`}>
                      {r.result}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
