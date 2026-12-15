/** Loading placeholders shaped like the tracker, so the page doesn't jump when data lands. */
export function TrackerSkeleton({ view }: { view: "board" | "table" }) {
  return (
    <div className="space-y-4" role="status" aria-label="Loading your tracker">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-slate-100" />
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-slate-100 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 animate-pulse bg-alu-50" />
        ))}
      </div>
      {view === "board" ? (
        <div className="grid gap-3 md:grid-cols-5">
          {[3, 4, 2, 1, 2].map((n, c) => (
            <div key={c} className="space-y-2 rounded-xl bg-alu-100/60 p-2">
              <div className="h-4 w-20 animate-pulse rounded bg-slate-100" />
              {Array.from({ length: n }).map((_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-lg bg-alu-50" />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-white/70 bg-alu-50">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 border-t border-slate-100 px-5 py-4 first:border-t-0">
              <div className="h-9 w-9 animate-pulse rounded-lg bg-slate-100" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-1/4 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="hidden h-6 w-24 animate-pulse rounded-full bg-slate-100 sm:block" />
            </div>
          ))}
        </div>
      )}
      <span className="sr-only">Loading</span>
    </div>
  );
}
