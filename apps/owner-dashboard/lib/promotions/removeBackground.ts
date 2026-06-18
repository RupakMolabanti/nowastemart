/** Returns product image bytes for poster rendering (background removal disabled for lean deploys). */
export async function removeProductBackground(imageUrl: string): Promise<Blob> {
  const proxyUrl = `/api/image-proxy?url=${encodeURIComponent(imageUrl)}`;
  const res = await fetch(proxyUrl);
  if (!res.ok) throw new Error("Could not load product image.");
  return res.blob();
}
