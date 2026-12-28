"use client";

import { HIDDEN_MANAGER_FEATURES } from "../../lib/hiddenManagerFeatures";
import { OVERVIEW_WIDGETS, type OverviewLayout, type OverviewWidgetId } from "../../lib/overviewLayout";

export function OverviewCustomizePanel({
  open,
  layout,
  onToggle,
  onClose,
}: {
  open: boolean;
  layout: OverviewLayout;
  onToggle: (id: OverviewWidgetId) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="card overview-customize" role="dialog" aria-labelledby="overview-customize-title">
      <div className="overview-customize-head">
        <div>
          <h2 id="overview-customize-title" className="overview-customize-title">
            Customize overview
          </h2>
          <p className="muted overview-customize-sub">
            {HIDDEN_MANAGER_FEATURES.todos
              ? "Choose what appears on this page."
              : "Choose what appears on this page. To-do list is off unless you turn it on."}
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Done
        </button>
      </div>
      <ul className="overview-customize-list">
        {OVERVIEW_WIDGETS.filter((widget) => !(HIDDEN_MANAGER_FEATURES.todos && widget.id === "todos")).map((widget) => (
          <li key={widget.id}>
            <label className="overview-customize-row">
              <input
                type="checkbox"
                checked={layout[widget.id]}
                onChange={() => onToggle(widget.id)}
              />
              <span>
                <strong>{widget.label}</strong>
                <span className="muted">{widget.hint}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
