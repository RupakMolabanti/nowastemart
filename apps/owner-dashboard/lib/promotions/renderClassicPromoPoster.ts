import { discountPercentFromPrices } from "./discountPercent";
import { drawFullCanvasAiBackground } from "./drawAiPosterBackground";
import { getOfferMeta } from "./offerTypes";
import { getPosterContent } from "./posterContent";
import {
  POSTER_FONT,
  POSTER_FOOTER_HEIGHT,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  canvasToPosterBlob,
  drawProductInBox,
  drawRoundedRect,
  drawStoreFooter,
  hasSalePrice,
  loadPosterProductImage,
  priceAmount,
  wrapText,
} from "./posterCanvasUtils";
import { mixHex, normalizeHexColor, withAlpha } from "./posterColors";
import type { PosterInput } from "./types";

const HEADER_HEIGHT = 200;

function drawClassicHeader(
  ctx: CanvasRenderingContext2D,
  headerTop: string,
  headerBottom: string,
  secondary: string,
  primary: string
) {
  const band = ctx.createLinearGradient(0, 0, 0, HEADER_HEIGHT);
  band.addColorStop(0, mixHex(secondary, "#ffffff", 0.15));
  band.addColorStop(1, secondary);
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, POSTER_WIDTH, HEADER_HEIGHT);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = mixHex(primary, "#000000", 0.12);
  ctx.font = `600 44px ${POSTER_FONT}`;
  ctx.fillText(headerTop, POSTER_WIDTH / 2, 68);

  ctx.fillStyle = primary;
  ctx.font = `800 72px ${POSTER_FONT}`;
  ctx.fillText(headerBottom, POSTER_WIDTH / 2, 148);
}

function drawClassicPrice(
  ctx: CanvasRenderingContext2D,
  original: number,
  sale: number | null,
  primary: string,
  accent: string,
  onSale: boolean,
  showDiscountPercent: boolean
) {
  const boxW = 360;
  const boxH = onSale ? 200 : 168;
  const x = (POSTER_WIDTH - boxW) / 2;
  const y = POSTER_HEIGHT - POSTER_FOOTER_HEIGHT - boxH - 48;

  drawRoundedRect(ctx, x, y, boxW, boxH, 24);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = withAlpha(accent, 0.4);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (onSale && sale !== null) {
    ctx.fillStyle = withAlpha("#1a1a1a", 0.5);
    ctx.font = `600 15px ${POSTER_FONT}`;
    ctx.fillText("WAS", x + boxW / 2, y + 36);
    ctx.fillStyle = withAlpha("#1a1a1a", 0.35);
    ctx.font = `600 36px ${POSTER_FONT}`;
    ctx.fillText(priceAmount(original), x + boxW / 2, y + 72);

    ctx.fillStyle = primary;
    ctx.fillRect(x, y + 104, boxW, boxH - 104);

    ctx.fillStyle = withAlpha("#ffffff", 0.85);
    ctx.font = `600 16px ${POSTER_FONT}`;
    ctx.fillText("NOW ONLY", x + boxW / 2, y + 128);
    ctx.fillStyle = accent;
    ctx.font = `800 56px ${POSTER_FONT}`;
    ctx.fillText(priceAmount(sale), x + boxW / 2, y + 168);

    if (showDiscountPercent) {
      const pct = discountPercentFromPrices(original, sale);
      if (pct > 0) {
        const pill = `-${pct}%`;
        ctx.font = `700 18px ${POSTER_FONT}`;
        const pillW = ctx.measureText(pill).width + 28;
        drawRoundedRect(ctx, x + boxW - pillW - 14, y + 14, pillW, 36, 18);
        ctx.fillStyle = primary;
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.fillText(pill, x + boxW - pillW / 2 - 14, y + 32);
      }
    }
  } else {
    ctx.fillStyle = withAlpha("#1a1a1a", 0.55);
    ctx.font = `600 15px ${POSTER_FONT}`;
    ctx.fillText("PRICE", x + boxW / 2, y + 40);
    ctx.fillStyle = primary;
    ctx.font = `800 64px ${POSTER_FONT}`;
    ctx.fillText(priceAmount(original), x + boxW / 2, y + 108);
    ctx.fillStyle = withAlpha("#1a1a1a", 0.45);
    ctx.font = `600 14px ${POSTER_FONT}`;
    ctx.fillText("Available in store", x + boxW / 2, y + 148);
  }
}

export async function renderClassicPromoPoster(input: PosterInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = POSTER_WIDTH;
  canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");

  const meta = getOfferMeta(input.offerType);
  const primary = normalizeHexColor(input.primaryColor ?? meta.primary, meta.primary);
  const secondary = normalizeHexColor(input.secondaryColor ?? meta.secondary, meta.secondary);
  const accent = secondary;
  const content = getPosterContent(input);
  const onSale = hasSalePrice(input.originalPrice, input.salePrice);

  if (input.useAiBackground && input.backgroundImageUrl) {
    await drawFullCanvasAiBackground(ctx, input.backgroundImageUrl, POSTER_WIDTH, POSTER_HEIGHT, primary, POSTER_FOOTER_HEIGHT);
  } else {
    const bodyGradient = ctx.createLinearGradient(0, HEADER_HEIGHT, 0, POSTER_HEIGHT);
    bodyGradient.addColorStop(0, mixHex(primary, "#000000", 0.06));
    bodyGradient.addColorStop(0.5, primary);
    bodyGradient.addColorStop(1, mixHex(primary, "#000000", 0.2));
    ctx.fillStyle = bodyGradient;
    ctx.fillRect(0, HEADER_HEIGHT, POSTER_WIDTH, POSTER_HEIGHT - HEADER_HEIGHT);
  }

  drawClassicHeader(ctx, content.headerTop, content.headerBottom, secondary, primary);

  const productImg = await loadPosterProductImage(input);
  const productBox = { x: 120, y: HEADER_HEIGHT + 24, w: POSTER_WIDTH - 240, h: 620 };
  drawProductInBox(ctx, productImg, productBox, accent);

  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 36px ${POSTER_FONT}`;
  const nameLines = wrapText(ctx, input.productName.toUpperCase(), POSTER_WIDTH - 120, 2);
  const nameY = productBox.y + productBox.h + 28;
  nameLines.forEach((line, i) => ctx.fillText(line, POSTER_WIDTH / 2, nameY + i * 44));

  ctx.font = `400 22px ${POSTER_FONT}`;
  ctx.fillStyle = withAlpha("#ffffff", 0.88);
  const tagline = content.tagline.length > 64 ? `${content.tagline.slice(0, 61)}…` : content.tagline;
  ctx.fillText(tagline, POSTER_WIDTH / 2, nameY + nameLines.length * 44 + 16);

  drawClassicPrice(
    ctx,
    input.originalPrice,
    input.salePrice,
    primary,
    accent,
    onSale,
    input.showDiscountPercent !== false
  );
  drawStoreFooter(ctx, input, primary, accent);

  return canvasToPosterBlob(canvas);
}
