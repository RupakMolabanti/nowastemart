import type { PosterDesignId } from "./types";

export type PosterDesignMeta = {
  id: PosterDesignId;
  label: string;
  subtitle: string;
};

export const POSTER_DESIGNS: PosterDesignMeta[] = [
  {
    id: "premium",
    label: "Premium Split",
    subtitle: "Copy on the left, hero product on the right",
  },
  {
    id: "classic",
    label: "Classic Retail",
    subtitle: "Bold header with centred product hero",
  },
  {
    id: "spotlight",
    label: "Spotlight",
    subtitle: "Large product focus with minimal text",
  },
];

export function getPosterDesignMeta(id: PosterDesignId): PosterDesignMeta {
  return POSTER_DESIGNS.find((d) => d.id === id) ?? POSTER_DESIGNS[0];
}
