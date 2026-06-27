import { renderBoldPromoPoster } from "./renderBoldPromoPoster";
import type { PosterInput } from "./types";

export async function renderPoster(input: PosterInput): Promise<Blob> {
  return renderBoldPromoPoster(input);
}
