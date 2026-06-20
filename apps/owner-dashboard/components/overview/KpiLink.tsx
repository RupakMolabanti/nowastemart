import Link from "next/link";
import type { ReactNode } from "react";

type KpiLinkProps = {
  href: string;
  icon: string;
  label: string;
  value: ReactNode;
  detail: string;
  accent?: boolean;
  disabled?: boolean;
};

export function KpiLink({ href, icon, label, value, detail, accent, disabled }: KpiLinkProps) {
  const className = `card kpi card-kpi kpi-link${accent ? " card-kpi-accent" : ""}${disabled ? " kpi-link-disabled" : ""}`;

  if (disabled) {
    return (
      <div className={className} aria-disabled="true">
        <span className="kpi-icon" aria-hidden>
          {icon}
        </span>
        <div className="muted">{label}</div>
        <div className="stat">{value}</div>
        <div className="muted">{detail}</div>
      </div>
    );
  }

  return (
    <Link href={href} className={className}>
      <span className="kpi-icon" aria-hidden>
        {icon}
      </span>
      <div className="muted">{label}</div>
      <div className="stat">{value}</div>
      <div className="muted">{detail}</div>
      <span className="kpi-link-hint">View details →</span>
    </Link>
  );
}
