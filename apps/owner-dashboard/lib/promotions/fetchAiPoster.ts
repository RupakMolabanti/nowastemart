import { apiFetch } from "../api";
import type { OfferType } from "./types";

export type AiPosterInput = {
  storeId: string;
  productName: string;
  originalPrice: number;
  salePrice: number | null;
  offerType: OfferType;
  storeName: string;
  storeAddress: string;
  validUntil: string | null;
  issueDescription?: string | null;
  customMessage?: string | null;
  showDiscountPercent: boolean;
  discountPercent: number;
  regenerate?: boolean;
  productImageBlob?: Blob | null;
  format?: "social" | "app";
};

export type AiPosterResult = {
  blob: Blob | null;
  message: string | null;
  aiEnabled: boolean;
  generatedPosterId?: string | null;
  format?: string | null;
  postersRemaining?: number | null;
  postersLimit?: number | null;
  postersUsed?: number | null;
};

async function resolveProductImageBlob(blob?: Blob | null, imageUrl?: string | null): Promise<Blob | null> {
  if (blob) return blob;
  if (!imageUrl?.trim()) return null;

  const proxyUrl = `${window.location.origin}/api/image-proxy?url=${encodeURIComponent(imageUrl.trim())}`;
  const response = await fetch(proxyUrl);
  if (!response.ok) return null;
  return response.blob();
}

export async function fetchAiPoster(
  input: AiPosterInput,
  catalogImageUrl?: string | null
): Promise<AiPosterResult> {
  const imageBlob = await resolveProductImageBlob(input.productImageBlob, catalogImageUrl);

  const form = new FormData();
  form.append("productName", input.productName);
  form.append("originalPrice", String(input.originalPrice));
  if (input.salePrice !== null) form.append("salePrice", String(input.salePrice));
  form.append("offerType", input.offerType);
  form.append("storeName", input.storeName);
  form.append("storeAddress", input.storeAddress);
  if (input.validUntil) form.append("validUntil", input.validUntil);
  if (input.issueDescription) form.append("issueDescription", input.issueDescription);
  if (input.customMessage) form.append("customMessage", input.customMessage);
  form.append("showDiscountPercent", String(input.showDiscountPercent));
  if (input.discountPercent > 0) form.append("discountPercent", String(input.discountPercent));
  form.append("regenerate", String(input.regenerate ?? false));
  form.append("format", input.format ?? "social");
  if (imageBlob) form.append("image", imageBlob, "product.jpg");

  const res = await apiFetch(`/api/posters/generate?storeId=${encodeURIComponent(input.storeId)}`, {
    method: "POST",
    body: form,
  });

  const json = (await res.json().catch(() => ({}))) as {
    imageBase64?: string | null;
    ImageBase64?: string | null;
    message?: string | null;
    Message?: string | null;
    title?: string | null;
    aiEnabled?: boolean;
    AiEnabled?: boolean;
    postersRemaining?: number;
    PostersRemaining?: number;
    postersLimit?: number;
    PostersLimit?: number;
    postersUsed?: number;
    PostersUsed?: number;
    generatedPosterId?: string | null;
    GeneratedPosterId?: string | null;
    format?: string | null;
    Format?: string | null;
  };

  if (!res.ok) {
    return {
      blob: null,
      aiEnabled: false,
      message: json.title ?? json.message ?? json.Message ?? "Could not generate AI poster.",
    };
  }

  const b64 = json.imageBase64 ?? json.ImageBase64;
  if (!b64) {
    return {
      blob: null,
      aiEnabled: json.aiEnabled ?? json.AiEnabled ?? false,
      message: json.message ?? json.Message ?? "AI poster generation failed.",
      postersRemaining: json.postersRemaining ?? json.PostersRemaining ?? null,
      postersLimit: json.postersLimit ?? json.PostersLimit ?? null,
      postersUsed: json.postersUsed ?? json.PostersUsed ?? null,
      generatedPosterId: json.generatedPosterId ?? json.GeneratedPosterId ?? null,
      format: json.format ?? json.Format ?? null,
    };
  }

  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  return {
    blob: new Blob([bytes], { type: "image/png" }),
    aiEnabled: json.aiEnabled ?? json.AiEnabled ?? true,
    message: json.message ?? json.Message ?? null,
    postersRemaining: json.postersRemaining ?? json.PostersRemaining ?? null,
    postersLimit: json.postersLimit ?? json.PostersLimit ?? null,
    postersUsed: json.postersUsed ?? json.PostersUsed ?? null,
    generatedPosterId: json.generatedPosterId ?? json.GeneratedPosterId ?? null,
    format: json.format ?? json.Format ?? input.format ?? "social",
  };
}
