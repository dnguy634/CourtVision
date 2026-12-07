import PredictionForm from "./prediction-form";

export default function Home() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-3xl font-bold">CourtVision</h1>
        <p className="mt-2 text-zinc-400">NBA player point predictions with confidence ranges.</p>
        <PredictionForm />
      </main>
    </div>
  );
}