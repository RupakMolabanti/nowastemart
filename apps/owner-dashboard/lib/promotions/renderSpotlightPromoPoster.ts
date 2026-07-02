import { drawFullCanvasAiBackground } from "./drawAiPosterBackground";
import { discountPercentFromPrices } from "./discountPercent";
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

export async function renderSpotlightPromoPoster(input: PosterInput): Promise<Blob> {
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
    const bg = ctx.createRadialGradient(
      POSTER_WIDTH / 2,
      POSTER_HEIGHT * 0.38,
      80,
      POSTER_WIDTH / 2,
      POSTER_HEIGHT * 0.38,
      POSTER_WIDTH * 0.85
    );
    bg.addColorStop(0, mixHex(primary, "#ffffff", 0.1));
    bg.addColorStop(0.45, primary);
    bg.addColorStop(1, mixHex(primary, "#000000", 0.28));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT);
  }

  drawRoundedRect(ctx, 48, 48, 320, 88, 16);
  ctx.fillStyle = withAlpha(secondary, 0.95);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = mixHex(primary, "#000000", 0.1);
  ctx.font = `600 22px ${POSTER_FONT}`;
  ctx.fillText(content.headerTop, 72, 78);
  ctx.fillStyle = primary;
  ctx.font = `800 34px ${POSTER_FONT}`;
  ctx.fillText(content.headerBottom, 72, 112);

  const productImg = await loadPosterProductImage(input);
  drawProductInBox(ctx, productImg, { x: 140, y: 200, w: 800, h: 720 }, accent);

  const textY = 960;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 38px ${POSTER_FONT}`;
  const nameLines = wrapText(ctx, input.productName.toUpperCase(), 520, 2);
  nameLines.forEach((line, i) => ctx.fillText(line, 56, textY + i * 46));

  ctx.font = `400 22px ${POSTER_FONT}`;
  ctx.fillStyle = withAlpha("#ffffff", 0.85);
  content.bullets.forEach((bullet, i) => {
    ctx.fillText(`• ${bullet.text}`, 56, textY + nameLines.length * 46 + 20 + i * 30);
  });

  const priceX = POSTER_WIDTH - 56;
  ctx.textAlign = "right";
  if (onSale && input.salePrice !== null) {
    ctx.fillStyle = withAlpha("#ffffff", 0.6);
    ctx.font = `600 18px ${POSTER_FONT}`;
    ctx.fillText(`Was ${priceAmount(input.originalPrice)}`, priceX, textY);
    ctx.fillStyle = accent;
    ctx.font = `800 72px ${POSTER_FONT}`;
    ctx.fillText(priceAmount(input.salePrice), priceX, textY + 36);
    if (input.showDiscountPercent !== false) {
      const pct = discountPercentFromPrices(input.originalPrice, input.salePrice);
      if (pct > 0) {
        ctx.font = `700 22px ${POSTER_FONT}`;
        ctx.fillStyle = withAlpha("#ffffff", 0.9);
        ctx.fillText(`Save ${pct}%`, priceX, textY + 120);
      }
    }
  } else {
    ctx.fillStyle = withAlpha("#ffffff", 0.7);
    ctx.font = `600 18px ${POSTER_FONT}`;
    ctx.fillText("PRICE", priceX, textY + 8);
    ctx.fillStyle = accent;
    ctx.font = `800 72px ${POSTER_FONT}`;
    ctx.fillText(priceAmount(input.originalPrice), priceX, textY + 44);
  }

  ctx.textAlign = "right";
  ctx.font = `400 20px ${POSTER_FONT}`;
  ctx.fillStyle = withAlpha("#ffffff", 0.8);
  const tagline = content.tagline.length > 48 ? `${content.tagline.slice(0, 45)}…` : content.tagline;
  ctx.fillText(tagline, POSTER_WIDTH - 56, POSTER_HEIGHT - POSTER_FOOTER_HEIGHT - 36);

  drawStoreFooter(ctx, input, primary, accent);

  return canvasToPosterBlob(canvas);
}
