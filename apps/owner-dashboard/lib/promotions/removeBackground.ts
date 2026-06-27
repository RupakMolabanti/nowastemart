import type { Config } from "@imgly/background-removal";

const REMOVAL_CONFIG: Config = {
  model: "isnet_fp16",
  output: {
    format: "image/png",
    quality: 1,
  },
};

async function loadRemoval() {
  return import("@imgly/background-removal");
}

export async function preloadBackgroundRemoval() {
  const { preload } = await loadRemoval();
  await preload(REMOVAL_CONFIG).catch(() => undefined);
}

async function fetchProxiedImageBlob(imageUrl: string): Promise<Blob> {
  const proxyUrl = `${window.location.origin}/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
  const response = await fetch(proxyUrl);
  if (!response.ok) {
    throw new Error("Could not fetch product image.");
  }
  return response.blob();
}

export async function removeProductBackgroundFromUrl(imageUrl: string): Promise<Blob> {
  const { removeBackground } = await loadRemoval();
  const imageBlob = await fetchProxiedImageBlob(imageUrl);
  return removeBackground(imageBlob, REMOVAL_CONFIG);
}

export async function removeProductBackgroundFromBlob(blob: Blob): Promise<Blob> {
  const { removeBackground } = await loadRemoval();
  return removeBackground(blob, REMOVAL_CONFIG);
}

/** @deprecated Use removeProductBackgroundFromUrl */
export async function removeProductBackground(imageUrl: string): Promise<Blob> {
  return removeProductBackgroundFromUrl(imageUrl);
}
