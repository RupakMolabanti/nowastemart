import Link from "next/link";
import type { ReactNode } from "react";

type OverviewPreviewCardProps = {
  title: string;
  countLabel: string;
  href: string;
  viewMoreLabel?: string;
  emptyText: string;
  children?: ReactNode;
  loading?: boolean;
};

export function OverviewPreviewCard({
  title,
  countLabel,
  href,
  viewMoreLabel = "View more",
  emptyText,
  children,
  loading,
}: OverviewPreviewCardProps) {
  return (
    <article className="card overview-preview-card">
      <div className="overview-preview-head">
        <div>
          <h3 className="overview-preview-title">{title}</h3>
          <p className="muted overview-preview-count">{countLabel}</p>
        </div>
        <Link className="btn-secondary overview-preview-more" href={href}>
          {viewMoreLabel}
        </Link>
      </div>
      {loading ? (
        <p className="muted">Loading…</p>
      ) : children ? (
        <ul className="overview-preview-list">{children}</ul>
      ) : (
        <p className="muted" style={{ marginBottom: 0 }}>
          {emptyText}
        </p>
      )}
    </article>
  );
}
