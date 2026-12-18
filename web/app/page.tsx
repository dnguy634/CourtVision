import PredictionForm from "./prediction-form";
import HowItWorks from "./how-it-works";
import SiteHeader from "./site-header";

const STATS = [
  { value: "5.05", label: "avg error (pts) vs 5.19 baseline", highlight: true },
  { value: "78.3%", label: "of results inside the 80% range" },
  { value: "78K", label: "player-games, 3 seasons" },
  { value: "3 AM", label: "daily data refresh (PT)" },
];

export default function Home() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-9 px-5 py-7 sm:px-10">
      <SiteHeader active="predictions">
        <HowItWorks />
      </SiteHeader>

      <section className="flex max-w-3xl flex-col gap-3.5">
        <h1 className="font-display text-5xl font-extrabold leading-none tracking-tight sm:text-6xl">
          Who&apos;s going off <span className="text-lime">tonight?</span>
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted">
          Point predictions for every NBA player, with honest 80% ranges, from a model trained on
          78K games and refreshed every morning.
        </p>
      </section>

      <section id="how" className="flex flex-wrap gap-3">
        {STATS.map((s) => (
          <div
            key={s.label}
            className={`flex-[1_1_200px] rounded-[20px] px-5 py-4 ${s.highlight ? "bg-lime text-ink" : "bg-panel"}`}
          >
            <div className="font-display text-3xl font-extrabold leading-none">{s.value}</div>
            <div className={`mt-1.5 text-sm ${s.highlight ? "font-medium" : "text-muted"}`}>{s.label}</div>
          </div>
        ))}
      </section>

      <PredictionForm />

      <footer className="flex flex-wrap justify-between gap-3 border-t-2 border-panel pt-5 text-sm text-muted">
        <span>
          Built by Daniel Nguyen ·{" "}
          <a href="https://github.com/dnguy634/CourtVision" className="hover:text-white">GitHub</a>
        </span>
        <span>Next.js · AWS Lambda · LightGBM · CDK</span>
      </footer>
    </div>
  );
}
