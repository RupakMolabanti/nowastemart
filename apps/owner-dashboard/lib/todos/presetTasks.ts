export type PresetTodo = {
  id: string;
  title: string;
  notes?: string;
};

export const PRESET_TODOS: PresetTodo[] = [
  {
    id: "cleaning",
    title: "Store cleaning",
    notes: "Floors, counters, and checkout area.",
  },
  {
    id: "restocking",
    title: "Restocking",
    notes: "Top up shelves from back room and mark low items.",
  },
  {
    id: "shelf-arrangement",
    title: "Shelf arrangement",
    notes: "Face products forward and keep aisles tidy.",
  },
  {
    id: "expiry-check",
    title: "Expiry check",
    notes: "Rotate stock and pull near-expiry items.",
  },
  {
    id: "price-labels",
    title: "Price label check",
    notes: "Confirm shelf labels match POS prices.",
  },
  {
    id: "pickup-prep",
    title: "Customer pickup prep",
    notes: "Pick and stage items for scheduled in-store collections.",
  },
  {
    id: "wastage-review",
    title: "Wastage review",
    notes: "Check imperfect or near-expiry stock for markdown or disposal.",
  },
  {
    id: "delivery-receiving",
    title: "Delivery receiving",
    notes: "Receive supplier delivery and update inventory.",
  },
];
