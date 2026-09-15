import type { ReactNode } from "react";

export function EmptyState({
  title,
  hint,
  actions,
}: {
  title: string;
  hint?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="empty-state panel">
      <h3 className="empty-state-title">{title}</h3>
      {hint ? <p className="empty-state-hint muted">{hint}</p> : null}
      {actions ? <div className="empty-state-actions">{actions}</div> : null}
    </div>
  );
}