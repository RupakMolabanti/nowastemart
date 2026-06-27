import { loadImageFromBlob } from "./loadImage";

/** Fallback when AI removal fails — softens near-white catalogue backgrounds. */
export async function softenLightBackground(source: Blob, threshold = 242): Promise<Blob> {
  const image = await loadImageFromBlob(source);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");

  ctx.drawImage(image, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const min = Math.min(r, g, b);
      const max = Math.max(r, g, b);
      const saturation = max - min;
      const brightness = (r + g + b) / 3;

      if (brightness >= threshold && saturation <= 28) {
        const edgeBoost =
          x < 4 || y < 4 || x >= width - 4 || y >= height - 4 ? 18 : 0;
        const fade = Math.max(0, brightness - threshold + edgeBoost);
        data[i + 3] = Math.min(data[i + 3], Math.round(255 - fade * 14));
      }
    }
  }

  ctx.putImageData(new ImageData(data, width, height), 0, 0);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not process image."));
    }, "image/png");
  });
}

export async function prepareProductImageBlob(source: Blob, useAi: boolean): Promise<Blob> {
  if (!useAi) return source;

  try {
    const { removeProductBackgroundFromBlob } = await import("./removeBackground");
    const cutout = await removeProductBackgroundFromBlob(source);
    return softenLightBackground(cutout, 250);
  } catch {
    return softenLightBackground(source);
  }
}

export async function prepareProductImageFromUrl(imageUrl: string, useAi: boolean): Promise<Blob> {
  const proxyUrl = `${window.location.origin}/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
  const response = await fetch(proxyUrl);
  if (!response.ok) throw new Error("Could not fetch product image.");
  const source = await response.blob();
  return prepareProductImageBlob(source, useAi);
}
