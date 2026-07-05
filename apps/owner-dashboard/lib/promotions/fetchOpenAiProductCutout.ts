import { apiFetch } from "../api";

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

export async function fetchOpenAiProductCutout(
  source: Blob,
  productName?: string
): Promise<Blob | null> {
  const form = new FormData();
  form.append("image", source, source.type === "image/jpeg" ? "product.jpg" : "product.png");
  if (productName?.trim()) form.append("productName", productName.trim());

  const res = await apiFetch("/api/posters/product-cutout", {
    method: "POST",
    body: form,
  });

  if (!res.ok) return null;

  const json = (await res.json()) as {
    imageBase64?: string | null;
    ImageBase64?: string | null;
    aiEnabled?: boolean;
    AiEnabled?: boolean;
  };

  const b64 = json.imageBase64 ?? json.ImageBase64;
  if (!b64) return null;

  return base64ToBlob(b64, "image/png");
}
