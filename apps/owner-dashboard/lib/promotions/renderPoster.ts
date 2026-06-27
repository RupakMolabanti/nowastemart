import { formatAud } from "../currency";
import { discountPercentFromPrices } from "./discountPercent";
import { getOfferMeta } from "./offerTypes";
import { loadImageForCanvas, loadImageFromBlob } from "./loadImage";
import { mixHex, normalizeHexColor, readableTextColor, withAlpha } from "./posterColors";
import type { PosterInput } from "./types";

const WIDTH = 1080;
const HEIGHT = 1350;
const FONT = "Segoe UI, system-ui, -apple-system, Arial, sans-serif";

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 3): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hasSalePrice(original: number, sale: number | null): sale is number {
  return sale !== null && sale > 0 && sale < original;
}

function drawBackground(ctx: CanvasRenderingContext2D, primary: string, secondary: string) {
  const base = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  base.addColorStop(0, mixHex(primary, "#000000", 0.22));
  base.addColorStop(0.55, primary);
  base.addColorStop(1, mixHex(secondary, "#000000", 0.08));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glow = ctx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.42, 40, WIDTH * 0.5, HEIGHT * 0.42, 520);
  glow.addColorStop(0, withAlpha("#ffffff", 0.2));
  glow.addColorStop(1, withAlpha("#ffffff", 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.arc(WIDTH * 0.92, HEIGHT * 0.08, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-60, HEIGHT * 0.62, 240, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHeaderBand(ctx: CanvasRenderingContext2D, primary: string, secondary: string) {
  drawRoundedRect(ctx, 40, 40, WIDTH - 80, 118, 30);
  ctx.fillStyle = withAlpha("#ffffff", 0.14);
  ctx.fill();
  ctx.strokeStyle = withAlpha("#ffffff", 0.22);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const stripe = ctx.createLinearGradient(40, 40, 40, 158);
  stripe.addColorStop(0, primary);
  stripe.addColorStop(1, secondary);
  drawRoundedRect(ctx, 40, 40, 10, 118, 30);
  ctx.fillStyle = stripe;
  ctx.fill();
}

function drawOfferBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  primary: string,
  secondary: string
) {
  ctx.font = `bold 28px ${FONT}`;
  const paddingX = 26;
  const badgeW = Math.min(420, ctx.measureText(text).width + paddingX * 2);
  const badgeH = 64;
  const x = 72;
  const y = 66;

  const badgeGradient = ctx.createLinearGradient(x, y, x + badgeW, y + badgeH);
  badgeGradient.addColorStop(0, primary);
  badgeGradient.addColorStop(1, secondary);
  drawRoundedRect(ctx, x, y, badgeW, badgeH, 32);
  ctx.fillStyle = badgeGradient;
  ctx.fill();

  ctx.fillStyle = readableTextColor(primary);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + paddingX, y + badgeH / 2);
}

function drawPriceCard(
  ctx: CanvasRenderingContext2D,
  original: number,
  sale: number | null,
  primary: string,
  onSale: boolean,
  showDiscountPercent: boolean
) {
  const cardW = 320;
  const cardH = onSale ? 118 : 92;
  const x = WIDTH - cardW - 72;
  const y = 58;

  drawRoundedRect(ctx, x, y, cardW, cardH, 24);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = withAlpha(primary, 0.2);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (onSale && sale !== null) {
    ctx.fillStyle = "#64748b";
    ctx.font = `24px ${FONT}`;
    ctx.fillText(`Was ${formatAud(original)}`, x + cardW / 2, y + 36);
    ctx.fillStyle = primary;
    ctx.font = `bold 42px ${FONT}`;
    ctx.fillText(formatAud(sale), x + cardW / 2, y + 82);

    const savings = discountPercentFromPrices(original, sale);
    if (showDiscountPercent && savings > 0) {
      const pillText = `-${savings}%`;
      ctx.font = `bold 22px ${FONT}`;
      const pillW = ctx.measureText(pillText).width + 36;
      const pillH = 40;
      const pillX = x + cardW - pillW + 8;
      const pillY = y - 18;
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 20);
      ctx.fillStyle = mixHex(primary, "#000000", 0.1);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2);
    }
  } else {
    ctx.fillStyle = primary;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(formatAud(original), x + cardW / 2, y + cardH / 2);
  }
}

function drawProductSpotlight(ctx: CanvasRenderingContext2D, primary: string) {
  const cx = WIDTH / 2;
  const cy = 560;
  const spotlight = ctx.createRadialGradient(cx, cy, 20, cx, cy, 420);
  spotlight.addColorStop(0, withAlpha("#ffffff", 0.34));
  spotlight.addColorStop(0.55, withAlpha("#ffffff", 0.08));
  spotlight.addColorStop(1, withAlpha("#ffffff", 0));
  ctx.fillStyle = spotlight;
  ctx.fillRect(0, 190, WIDTH, 680);

  ctx.save();
  ctx.fillStyle = withAlpha(mixHex(primary, "#000000", 0.45), 0.28);
  ctx.beginPath();
  ctx.ellipse(cx, 870, 280, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawProductImage(ctx: CanvasRenderingContext2D, productImg: HTMLImageElement | null) {
  const box = { x: 120, y: 250, w: WIDTH - 240, h: 620 };
  if (!productImg) {
    ctx.fillStyle = withAlpha("#ffffff", 0.12);
    drawRoundedRect(ctx, box.x, box.y + 180, box.w, box.h - 360, 28);
    ctx.fill();
    ctx.fillStyle = withAlpha("#ffffff", 0.85);
    ctx.font = `28px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Product image", WIDTH / 2, box.y + box.h / 2);
    return;
  }

  const scale = Math.min(box.w / productImg.width, box.h / productImg.height);
  const dw = productImg.width * scale;
  const dh = productImg.height * scale;
  const dx = box.x + (box.w - dw) / 2;
  const dy = box.y + (box.h - dh) / 2;

  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.35)";
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 18;
  ctx.drawImage(productImg, dx, dy, dw, dh);
  ctx.restore();
  ctx.drawImage(productImg, dx, dy, dw, dh);
}

function drawNamePanel(ctx: CanvasRenderingContext2D, productName: string, primary: string, secondary: string) {
  const panel = { x: 56, y: 900, w: WIDTH - 112, h: 132 };
  drawRoundedRect(ctx, panel.x, panel.y, panel.w, panel.h, 28);
  ctx.fillStyle = withAlpha("#ffffff", 0.96);
  ctx.fill();

  const accent = ctx.createLinearGradient(panel.x, panel.y, panel.x + panel.w, panel.y);
  accent.addColorStop(0, primary);
  accent.addColorStop(1, secondary);
  drawRoundedRect(ctx, panel.x, panel.y, panel.w, 8, 28);
  ctx.fillStyle = accent;
  ctx.fill();

  ctx.fillStyle = "#0f172a";
  ctx.font = `bold 42px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const nameLines = wrapText(ctx, productName.toUpperCase(), panel.w - 80, 2);
  const blockHeight = nameLines.length * 48;
  const startY = panel.y + 28 + (panel.h - 36 - blockHeight) / 2;
  nameLines.forEach((line, i) => {
    ctx.fillText(line, WIDTH / 2, startY + i * 48);
  });
}

function drawIssueCallout(ctx: CanvasRenderingContext2D, issueDescription: string, primary: string) {
  const panel = { x: 80, y: 1050, w: WIDTH - 160, h: 84 };
  drawRoundedRect(ctx, panel.x, panel.y, panel.w, panel.h, 20);
  ctx.fillStyle = withAlpha("#ffffff", 0.92);
  ctx.fill();
  ctx.strokeStyle = withAlpha(primary, 0.35);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = mixHex(primary, "#000000", 0.25);
  ctx.font = `bold 18px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("About this item", panel.x + 22, panel.y + 14);

  ctx.fillStyle = "#334155";
  ctx.font = `21px ${FONT}`;
  const lines = wrapText(ctx, issueDescription.trim(), panel.w - 44, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, panel.x + 22, panel.y + 40 + i * 26);
  });
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  input: PosterInput,
  primary: string,
  logo: HTMLImageElement | null
) {
  const footerH = 220;
  const y = HEIGHT - footerH;
  const footerGradient = ctx.createLinearGradient(0, y, 0, HEIGHT);
  footerGradient.addColorStop(0, mixHex(primary, "#000000", 0.62));
  footerGradient.addColorStop(1, mixHex(primary, "#000000", 0.88));
  ctx.fillStyle = footerGradient;
  ctx.fillRect(0, y, WIDTH, footerH);

  const textX = logo ? 164 : 56;
  if (logo) {
    drawRoundedRect(ctx, 52, y + 44, 84, 84, 18);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.drawImage(logo, 58, y + 50, 72, 72);
  }

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `bold 32px ${FONT}`;
  ctx.fillText(input.storeName, textX, y + 52);

  ctx.font = `22px ${FONT}`;
  ctx.fillStyle = "#e2e8f0";
  const addressLines = wrapText(ctx, input.storeAddress || "", WIDTH - textX - 72, 2);
  addressLines.forEach((line, i) => {
    ctx.fillText(line, textX, y + 96 + i * 28);
  });

  if (input.validUntil) {
    const pillText = `Valid until ${input.validUntil}`;
    ctx.font = `bold 20px ${FONT}`;
    const pillW = ctx.measureText(pillText).width + 36;
    const pillH = 42;
    const pillX = WIDTH - pillW - 56;
    const pillY = y + footerH - pillH - 34;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 21);
    ctx.fillStyle = withAlpha("#ffffff", 0.14);
    ctx.fill();
    ctx.strokeStyle = withAlpha("#ffffff", 0.28);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2);
  }
}

export async function renderPoster(input: PosterInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");

  const meta = getOfferMeta(input.offerType);
  const primary = normalizeHexColor(input.primaryColor ?? meta.primary, meta.primary);
  const secondary = normalizeHexColor(input.secondaryColor ?? meta.secondary, meta.secondary);
  const onSale = hasSalePrice(input.originalPrice, input.salePrice);

  drawBackground(ctx, primary, secondary);
  drawHeaderBand(ctx, primary, secondary);
  drawOfferBadge(ctx, meta.badgeText, primary, secondary);
  drawPriceCard(
    ctx,
    input.originalPrice,
    input.salePrice,
    primary,
    onSale,
    input.showDiscountPercent !== false
  );

  let productImg: HTMLImageElement | null = null;
  try {
    if (input.productImageBlob) {
      productImg = await loadImageFromBlob(input.productImageBlob);
    } else if (input.productImageUrl) {
      productImg = await loadImageForCanvas(input.productImageUrl);
    }
  } catch {
    productImg = null;
  }

  drawProductSpotlight(ctx, primary);
  drawProductImage(ctx, productImg);
  drawNamePanel(ctx, input.productName, primary, secondary);

  if (input.issueDescription?.trim()) {
    drawIssueCallout(ctx, input.issueDescription, primary);
  }

  let storeLogo: HTMLImageElement | null = null;
  if (input.storeLogoUrl) {
    try {
      storeLogo = await loadImageForCanvas(input.storeLogoUrl);
    } catch {
      storeLogo = null;
    }
  }

  drawFooter(ctx, input, primary, storeLogo);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export poster."));
    }, "image/png");
  });
}
