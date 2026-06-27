import { renderBoldPromoPoster } from "./renderBoldPromoPoster";
import { renderClassicPromoPoster } from "./renderClassicPromoPoster";
import { renderSpotlightPromoPoster } from "./renderSpotlightPromoPoster";
import type { PosterInput } from "./types";

export async function renderPoster(input: PosterInput): Promise<Blob> {
  switch (input.designId ?? "premium") {
    case "classic":
      return renderClassicPromoPoster(input);
    case "spotlight":
      return renderSpotlightPromoPoster(input);
    case "premium":
    default:
      return renderBoldPromoPoster(input);
  }
}
