// Shown instantly while the accuracy numbers load from the database
export default function Loading() {
  return (
    <div className="mx-auto flex max-w-6xl animate-pulse flex-col gap-9 px-5 py-7 sm:px-10" role="status" aria-label="Loading accuracy report">
      <div className="h-9 w-40 rounded-full bg-panel" />
      <div className="h-32 max-w-3xl rounded-3xl bg-panel" />
      <div className="flex flex-wrap gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 flex-[1_1_200px] rounded-[20px] bg-panel" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-80 rounded-3xl bg-panel" />
        <div className="h-80 rounded-3xl bg-panel" />
      </div>
    </div>
  );
}
