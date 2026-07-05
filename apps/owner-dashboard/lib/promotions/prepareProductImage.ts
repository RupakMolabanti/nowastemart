import { loadImageFromBlob } from "./loadImage";
import { fetchOpenAiProductCutout } from "./fetchOpenAiProductCutout";
import type { BgRemovalMode } from "./types";

export type CutoutStats = {
  opaquePixels: number;
  coverage: number;
  componentCount: number;
  speckleRatio: number;
};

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

  return canvasToBlob(canvas);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not process image."));
    }, "image/png");
  });
}

function analyzeMask(mask: Uint8Array, componentSizes: number[]): CutoutStats {
  const opaquePixels = mask.reduce((sum, v) => sum + v, 0);
  const total = mask.length;
  const significant = componentSizes.filter((size) => size > 0);
  const largest = significant.length ? Math.max(...significant) : 0;
  const minKeep = Math.max(24, Math.floor(largest * 0.035));
  const specklePixels = significant
    .filter((size) => size < minKeep)
    .reduce((sum, size) => sum + size, 0);

  return {
    opaquePixels,
    coverage: total > 0 ? opaquePixels / total : 0,
    componentCount: significant.length,
    speckleRatio: opaquePixels > 0 ? specklePixels / opaquePixels : 0,
  };
}

function labelConnectedComponents(mask: Uint8Array, width: number, height: number): Int32Array {
  const labels = new Int32Array(width * height);
  let currentLabel = 0;
  const stack: number[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!mask[idx] || labels[idx] !== 0) continue;

      currentLabel++;
      stack.push(idx);
      labels[idx] = currentLabel;

      while (stack.length > 0) {
        const i = stack.pop()!;
        const cx = i % width;
        const cy = (i / width) | 0;

        if (cx > 0) push(i - 1);
        if (cx < width - 1) push(i + 1);
        if (cy > 0) push(i - width);
        if (cy < height - 1) push(i + width);
      }

      function push(n: number) {
        if (mask[n] && labels[n] === 0) {
          labels[n] = currentLabel;
          stack.push(n);
        }
      }
    }
  }

  return labels;
}

function componentSizes(labels: Int32Array): number[] {
  const sizes: number[] = [];
  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    if (label === 0) continue;
    sizes[label] = (sizes[label] ?? 0) + 1;
  }
  return sizes;
}

/** Remove tiny floating AI fragments and binarize alpha. */
export function cleanCutoutImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 72
): { data: Uint8ClampedArray; stats: CutoutStats } {
  const mask = new Uint8Array(width * height);

  for (let p = 0; p < width * height; p++) {
    const alpha = data[p * 4 + 3];
    mask[p] = alpha >= alphaThreshold ? 1 : 0;
    data[p * 4 + 3] = mask[p] ? 255 : 0;
  }

  const labels = labelConnectedComponents(mask, width, height);
  const sizes = componentSizes(labels);
  const largest = sizes.length ? Math.max(...sizes.filter(Boolean)) : 0;
  const minKeep = Math.max(32, Math.floor(largest * 0.035));

  for (let p = 0; p < width * height; p++) {
    const label = labels[p];
    if (!label) continue;
    const size = sizes[label] ?? 0;
    if (size < minKeep) {
      mask[p] = 0;
      data[p * 4 + 3] = 0;
    }
  }

  const finalLabels = labelConnectedComponents(mask, width, height);
  const finalSizes = componentSizes(finalLabels);
  const stats = analyzeMask(mask, finalSizes);
  return { data, stats };
}

export function isCutoutAcceptable(stats: CutoutStats, catalogPackShot = false): boolean {
  if (stats.opaquePixels < 1200) return false;
  if (stats.coverage < 0.04 || stats.coverage > 0.88) return false;
  if (stats.componentCount > 6) return false;
  if (stats.speckleRatio > 0.04) return false;
  if (catalogPackShot) {
    if (stats.componentCount > 2) return false;
    if (stats.coverage < 0.18 || stats.coverage > 0.72) return false;
    if (stats.speckleRatio > 0.02) return false;
  }
  return true;
}

function cropCanvasToOpaqueBounds(canvas: HTMLCanvasElement, padding = 8): HTMLCanvasElement {
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return canvas;

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + padding * 2);

  const cropped = document.createElement("canvas");
  cropped.width = cropW;
  cropped.height = cropH;
  cropped.getContext("2d")?.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return cropped;
}

/** Solidify alpha, drop speckles, crop — returns null when cutout is unusable. */
export async function refineCutout(source: Blob): Promise<{ blob: Blob; stats: CutoutStats } | null> {
  const image = await loadImageFromBlob(source);
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(image, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const cleaned = cleanCutoutImageData(imageData.data, canvas.width, canvas.height);
  ctx.putImageData(new ImageData(cleaned.data, canvas.width, canvas.height), 0, 0);

  const cropped = cropCanvasToOpaqueBounds(canvas);
  const blob = await canvasToBlob(cropped);
  return { blob, stats: cleaned.stats };
}

function isMostlyOpaqueCatalogImage(img: HTMLImageElement): boolean {
  const sampleW = 48;
  const sampleH = 48;
  const canvas = document.createElement("canvas");
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return true;

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
  let opaque = 0;
  const total = sampleW * sampleH;

  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 235) opaque++;
  }

  return opaque / total > 0.78;
}

export async function prepareProductImageBlob(
  source: Blob,
  mode: BgRemovalMode,
  productName?: string
): Promise<Blob> {
  const originalImage = await loadImageFromBlob(source);
  const catalogPackShot = isMostlyOpaqueCatalogImage(originalImage);

  if (mode === "none") {
    return source;
  }

  async function finalizeCutout(cutout: Blob): Promise<Blob> {
    const refined = await refineCutout(cutout);

    if (mode === "full") {
      if (refined) return refined.blob;
      return cutout;
    }

    if (refined && isCutoutAcceptable(refined.stats, catalogPackShot)) {
      const strippedTooMuch = catalogPackShot && refined.stats.coverage < 0.14;
      if (!strippedTooMuch) {
        return refined.blob;
      }
    }

    return source;
  }

  try {
    const openAiCutout = await fetchOpenAiProductCutout(source, productName);
    if (openAiCutout) {
      const result = await finalizeCutout(openAiCutout);
      if (result !== source || mode === "full") return result;
    }
  } catch {
    // Fall through to browser removal.
  }

  try {
    const { removeProductBackgroundFromBlob } = await import("./removeBackground");
    const cutout = await removeProductBackgroundFromBlob(source);
    return finalizeCutout(cutout);
  } catch {
    // Fall through to original pack shot.
  }

  return source;
}

export async function prepareProductImageFromUrl(
  imageUrl: string,
  mode: BgRemovalMode,
  productName?: string
): Promise<Blob> {
  const proxyUrl = `${window.location.origin}/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
  const response = await fetch(proxyUrl);
  if (!response.ok) throw new Error("Could not fetch product image.");
  const source = await response.blob();
  return prepareProductImageBlob(source, mode, productName);
}
