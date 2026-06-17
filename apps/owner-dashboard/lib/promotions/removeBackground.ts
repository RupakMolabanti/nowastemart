export async function removeProductBackground(imageUrl: string): Promise<Blob> {
  const { removeBackground } = await import("@imgly/background-removal");
  const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
  return removeBackground(proxyUrl, {
    output: { format: "image/png", quality: 0.9 },
  });
}
