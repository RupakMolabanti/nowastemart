export const DELIVERY_PREFERENCE_OPTIONS = [
  { value: 0, label: "Hand to me" },
  { value: 1, label: "Leave at door" },
  { value: 2, label: "Ring doorbell" },
  { value: 3, label: "Call on arrival" },
  { value: 4, label: "Custom instructions" },
] as const;

export const DELIVERY_PREFERENCE_LABELS: Record<number, string> = Object.fromEntries(
  DELIVERY_PREFERENCE_OPTIONS.map((o) => [o.value, o.label])
);

export function formatDeliveryPreference(preference?: number, note?: string) {
  if (preference == null) return undefined;
  const base = DELIVERY_PREFERENCE_LABELS[preference] ?? "Delivery";
  const trimmed = note?.trim();
  return trimmed ? `${base} — ${trimmed}` : base;
}
