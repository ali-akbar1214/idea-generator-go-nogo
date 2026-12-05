export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-control bg-line/60 ${className}`}
    />
  );
}

export function DossierSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading dossier" role="status">
      <div className="space-y-2 border-b border-line pb-5">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="space-y-3 border-b border-line pb-6">
        <Skeleton className="h-12 w-44" />
        <Skeleton className="h-16 w-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}
