export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div className="skeleton-lines" aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="skeleton-bar" style={{ width: `${92 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}

export function LoadingPanel({ label = "Loading…", lines = 3 }: { label?: string; lines?: number }) {
  return (
    <div className="panel skeleton-panel" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      <SkeletonLines lines={lines} />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="skeleton-header" aria-hidden>
        <span className="skeleton-bar" style={{ width: 160, height: 18 }} />
        <span className="skeleton-bar" style={{ width: 280 }} />
      </div>
      <div className="panel skeleton-panel" aria-hidden>
        <SkeletonLines lines={4} />
      </div>
      <div className="panel skeleton-panel" aria-hidden>
        <SkeletonLines lines={3} />
      </div>
    </div>
  );
}
