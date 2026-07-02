import { apiFetch } from "../api";
import type { OfferType } from "./types";

export type PosterBackgroundResult = {
  backgroundUrl: string | null;
  cached: boolean;
  aiEnabled: boolean;
  message: string | null;
};

export async function fetchPosterBackground(input: {
  offerType: OfferType;
  primaryColor: string;
  secondaryColor: string;
  storeName: string;
  regenerate?: boolean;
}): Promise<PosterBackgroundResult> {
  const res = await apiFetch("/api/posters/background", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      offerType: input.offerType,
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      storeName: input.storeName,
      regenerate: input.regenerate ?? false,
    }),
  });

  if (!res.ok) {
    return {
      backgroundUrl: null,
      cached: false,
      aiEnabled: false,
      message: "Could not fetch AI background. Using template background instead.",
    };
  }

  const json = (await res.json()) as {
    backgroundUrl?: string | null;
    BackgroundUrl?: string | null;
    cached?: boolean;
    Cached?: boolean;
    aiEnabled?: boolean;
    AiEnabled?: boolean;
    message?: string | null;
    Message?: string | null;
  };

  return {
    backgroundUrl: json.backgroundUrl ?? json.BackgroundUrl ?? null,
    cached: json.cached ?? json.Cached ?? false,
    aiEnabled: json.aiEnabled ?? json.AiEnabled ?? false,
    message: json.message ?? json.Message ?? null,
  };
}
