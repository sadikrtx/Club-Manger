export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="তথ্য আসছে">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="list-card animate-pulse rounded-[22px] p-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 shrink-0 rounded-full bg-emerald-100/80" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-4 w-2/3 rounded-lg bg-emerald-100/90" />
              <div className="h-3 w-1/2 rounded-lg bg-slate-200/70" />
            </div>
            <div className="h-6 w-14 shrink-0 rounded-full bg-slate-200/70" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3" role="status" aria-label="তথ্য আসছে">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="list-card animate-pulse rounded-[22px] p-4 space-y-3"
        >
          <div className="h-10 w-10 rounded-full bg-emerald-100/80" />
          <div className="h-4 w-3/4 rounded-lg bg-emerald-100/90" />
          <div className="h-6 w-1/2 rounded-lg bg-slate-200/70" />
        </div>
      ))}
    </div>
  );
}
