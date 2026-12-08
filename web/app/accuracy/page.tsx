import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getAccuracySummary, getErrorBuckets, getWeeklyAccuracy } from "@/lib/accuracy";
import AccuracyCharts from "./accuracy-charts";

export const metadata: Metadata = {
  title: "Model accuracy — CourtVision",
  description: "Every prediction CourtVision makes, graded against what actually happened.",
};

const pct = (x: number | null) => (x === null ? "—" : `${(x * 100).toFixed(1)}%`);
const pts = (x: number | null) => (x === null ? "—" : x.toFixed(2));

export default async function AccuracyPage() {
  await connection(); // render on every request: the numbers change each morning

  const [summary, weeks, buckets] = await Promise.all([
    getAccuracySummary(),
    getWeeklyAccuracy(),
    getErrorBuckets(),
  ]);
  const since = summary.since
    ? new Date(`${summary.since}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : null;

  const stats = [
    {
      value: pts(summary.mae),
      label: `avg points off this season${summary.testMae !== null ? ` (test set: ${summary.testMae.toFixed(2)})` : ""}`,
      highlight: true,
    },
    { value: pct(summary.coverage), label: "of results inside the 80% range" },
    { value: pct(summary.withinFive), label: "of predictions within 5 points" },
    { value: summary.graded.toLocaleString(), label: "predictions graded" },
  ];
  const maxBucket = Math.max(1, ...buckets.map((b) => b.count));

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-9 px-5 py-7 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <Link href="/" className="font-display text-xl font-extrabold">CourtVision</Link>
        <nav className="flex gap-6 text-sm font-medium text-muted">
          <Link href="/" className="hover:text-white">Predictions</Link>
          <span className="text-white">Accuracy</span>
        </nav>
      </header>

      <section className="flex max-w-3xl flex-col gap-3.5">
        <h1 className="font-display text-5xl font-extrabold leading-none tracking-tight sm:text-6xl">
          How good is it, <span className="text-lime">really?</span>
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted">
          Every morning the model predicts every rotation player on the slate. After each game goes
          final, the prediction is graded against what actually happened.
          {since && ` Graded results go back to ${since}.`}
        </p>
      </section>

      {summary.graded === 0 ? (
        <p className="rounded-3xl bg-panel p-8 text-muted">No graded predictions yet. Check back tomorrow morning.</p>
      ) : (
        <>
          <section className="flex flex-wrap gap-3">
            {stats.map((s) => (
              <div key={s.label}
                className={`flex-[1_1_200px] rounded-[20px] px-5 py-4 ${s.highlight ? "bg-lime text-ink" : "bg-panel"}`}>
                <div className="font-display text-3xl font-extrabold leading-none">{s.value}</div>
                <div className={`mt-1.5 text-sm ${s.highlight ? "font-medium" : "text-muted"}`}>{s.label}</div>
              </div>
            ))}
          </section>

          <AccuracyCharts weeks={weeks} testMae={summary.testMae} />

          <section className="rounded-3xl bg-panel p-6">
            <h2 className="font-display text-xl font-extrabold">How far off were the predictions?</h2>
            <div className="mt-4 flex flex-col gap-2.5">
              {buckets.map((b) => (
                <div key={b.bucket} className="flex items-center gap-3 text-sm">
                  <span className="w-20 shrink-0 text-muted">{b.bucket} pts</span>
                  <div className="h-6 flex-1 rounded-full bg-ink">
                    <div className="h-6 rounded-full bg-flame" style={{ width: `${(b.count / maxBucket) * 100}%` }} />
                  </div>
                  <span className="w-28 shrink-0 text-right font-semibold">
                    {((b.count / summary.graded) * 100).toFixed(0)}% · {b.count.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <section className="rounded-3xl bg-panel p-6 text-sm leading-relaxed text-muted">
        <h2 className="font-display text-xl font-extrabold text-white">How grading works</h2>
        <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5">
          <li>Predictions are made before tip-off, using only games played before that day.</li>
          <li>A prediction is graded only once its game is final. Players who don&apos;t play are excluded, not counted as misses.</li>
          <li>Earlier games this season were backfilled the same way. The model&apos;s training data ends in spring 2025, so it never saw any of these games.</li>
          <li>{summary.voided.toLocaleString()} predictions were excluded because the player sat out; {summary.pending.toLocaleString()} are waiting for their games to finish.</li>
        </ul>
      </section>

      <footer className="flex flex-wrap justify-between gap-3 border-t-2 border-panel pt-5 text-sm text-muted">
        <span>Built by Daniel Nguyen</span>
        <span>Postgres (Neon) · Drizzle · AWS Lambda · Recharts</span>
      </footer>
    </div>
  );
}