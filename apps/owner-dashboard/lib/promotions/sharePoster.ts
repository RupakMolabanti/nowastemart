import { formatAud } from "../currency";
import { discountPercentFromPrices } from "./discountPercent";

export function downloadPosterBlob(blob: Blob, productName: string) {
  const safeName = productName.replace(/[^\w\-]+/g, "_").slice(0, 40) || "poster";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeName}-promo.png`;
  link.click();
  URL.revokeObjectURL(url);
}

export function buildWhatsAppCaption(
  productName: string,
  originalPrice: number,
  salePrice: number | null,
  storeName: string,
  issueDescription?: string | null,
  offerHeadline?: string | null
) {
  const hasSale = salePrice !== null && salePrice > 0 && salePrice < originalPrice;
  const discount = hasSale ? discountPercentFromPrices(originalPrice, salePrice) : 0;
  const priceLine = hasSale
    ? discount > 0
      ? `Now ${formatAud(salePrice)} (was ${formatAud(originalPrice)}) — ${discount}% off`
      : `Now ${formatAud(salePrice)} (was ${formatAud(originalPrice)})`
    : formatAud(originalPrice);
  const headline = offerHeadline?.trim() ? `${offerHeadline.trim()} — ` : "";
  const issueLine = issueDescription?.trim() ? `\nIssue: ${issueDescription.trim()}` : "";
  return `${headline}${productName} — ${priceLine} at ${storeName}.${issueLine}\nVisit us today!`;
}

export async function sharePosterOnWhatsApp(
  blob: Blob,
  caption: string
): Promise<"shared" | "download_fallback"> {
  const file = new File([blob], "promo.png", { type: "image/png" });
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      const payload: ShareData = { text: caption, files: [file] };
      if (navigator.canShare?.(payload)) {
        await navigator.share(payload);
        return "shared";
      }
    } catch {
      // User cancelled or share failed — fall through.
    }
  }

  const url = `https://wa.me/?text=${encodeURIComponent(`${caption}\n\n(Attach the downloaded poster image)`)}`;
  window.open(url, "_blank", "noopener,noreferrer");
  return "download_fallback";
}
