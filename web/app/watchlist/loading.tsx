// Shown while the watchlist loads (needed because the page reads cookies on each request)
export default function Loading() {
  return (
    <div className="mx-auto flex max-w-6xl animate-pulse flex-col gap-9 px-5 py-7 sm:px-10" role="status" aria-label="Loading watchlist">
      <div className="h-9 w-48 rounded-full bg-panel" />
      <div className="h-16 w-2/3 rounded-3xl bg-panel" />
      <div className="h-48 rounded-3xl bg-panel" />
      <div className="h-64 rounded-3xl bg-panel" />
    </div>
  );
}
