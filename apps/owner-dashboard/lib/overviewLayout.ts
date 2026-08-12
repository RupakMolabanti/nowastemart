export const OVERVIEW_WIDGET_IDS = [
  "savings",
  "todos",
  "expiry",
  "restock",
  "orders",
  "suggestions",
  "metrics",
] as const;

export type OverviewWidgetId = (typeof OVERVIEW_WIDGET_IDS)[number];

export type OverviewLayout = Record<OverviewWidgetId, boolean>;

export const OVERVIEW_WIDGETS: {
  id: OverviewWidgetId;
  label: string;
  hint: string;
  defaultVisible: boolean;
}[] = [
  {
    id: "savings",
    label: "Expiry savings",
    hint: "Last-30-day waste avoided banner",
    defaultVisible: true,
  },
  {
    id: "todos",
    label: "To-do list",
    hint: "Open tasks preview",
    defaultVisible: false,
  },
  {
    id: "expiry",
    label: "Expiry alerts",
    hint: "Lots expiring within 14 days",
    defaultVisible: true,
  },
  {
    id: "restock",
    label: "Low stock restock",
    hint: "Products running low and alternatives",
    defaultVisible: true,
  },
  {
    id: "orders",
    label: "Customer orders",
    hint: "Active pickup and delivery orders",
    defaultVisible: true,
  },
  {
    id: "suggestions",
    label: "Stock suggestions",
    hint: "Reorder recommendations",
    defaultVisible: true,
  },
  {
    id: "metrics",
    label: "More metrics",
    hint: "KPI tiles and action shortcuts",
    defaultVisible: true,
  },
];

export const DEFAULT_OVERVIEW_LAYOUT: OverviewLayout = Object.fromEntries(
  OVERVIEW_WIDGETS.map((w) => [w.id, w.defaultVisible])
) as OverviewLayout;

const STORAGE_KEY = "nowastemart:owner-overview-layout";

function isWidgetId(value: string): value is OverviewWidgetId {
  return (OVERVIEW_WIDGET_IDS as readonly string[]).includes(value);
}

export function loadOverviewLayout(): OverviewLayout {
  if (typeof window === "undefined") return { ...DEFAULT_OVERVIEW_LAYOUT };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_OVERVIEW_LAYOUT };
    const parsed = JSON.parse(raw) as Partial<Record<string, boolean>>;
    const next = { ...DEFAULT_OVERVIEW_LAYOUT };
    for (const id of OVERVIEW_WIDGET_IDS) {
      if (typeof parsed[id] === "boolean") next[id] = parsed[id];
    }
    return next;
  } catch {
    return { ...DEFAULT_OVERVIEW_LAYOUT };
  }
}

export function saveOverviewLayout(layout: OverviewLayout) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
}

export function toggleOverviewWidget(layout: OverviewLayout, id: OverviewWidgetId): OverviewLayout {
  if (!isWidgetId(id)) return layout;
  const next = { ...layout, [id]: !layout[id] };
  saveOverviewLayout(next);
  return next;
}
