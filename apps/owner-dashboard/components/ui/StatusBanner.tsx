import type { ReactNode } from "react";

export type StatusTone = "success" | "warning" | "error" | "info";

export function StatusBanner({
  tone,
  children,
}: {
  tone: StatusTone;
  children: ReactNode;
}) {
  return (
    <div className={`status-banner status-banner-${tone}`} role="status">
      {children}
    </div>
  );
}