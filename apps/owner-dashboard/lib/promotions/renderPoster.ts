import { formatAud } from "../currency";
import { getOfferMeta } from "./offerTypes";
import { loadImageForCanvas, loadImageFromBlob } from "./loadImage";
import type { PosterInput } from "./types";

const WIDTH = 1080;
const HEIGHT = 1350;

function drawSunburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  primary: string,
  secondary: string
) {
  const rays = 28;
  for (let i = 0; i < rays; i++) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, (i * 2 * Math.PI) / rays, ((i + 0.5) * 2 * Math.PI) / rays);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? primary : secondary;
    ctx.fill();
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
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
  return lines.slice(0, 3);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hasSalePrice(original: number, sale: number | null): sale is number {
  return sale !== null && sale > 0 && sale < original;
}

export async function renderPoster(input: PosterInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");

  const meta = getOfferMeta(input.offerType);
  const onSale = hasSalePrice(input.originalPrice, input.salePrice);

  drawSunburst(ctx, WIDTH / 2, HEIGHT * 0.42, HEIGHT * 0.75, meta.primary, meta.secondary);

  ctx.fillStyle = "rgba(2, 6, 23, 0.12)";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Badge
  ctx.save();
  drawRoundedRect(ctx, 48, 48, 380, 72, 16);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = meta.primary;
  ctx.font = "bold 34px Segoe UI, Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(meta.badgeText, 72, 84);
  ctx.restore();

  // Price badge top-right
  const priceBadgeW = 340;
  const priceBadgeH = onSale ? 130 : 90;
  ctx.save();
  drawRoundedRect(ctx, WIDTH - priceBadgeW - 48, 48, priceBadgeW, priceBadgeH, 16);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.textAlign = "center";
  if (onSale) {
    const sale = input.salePrice as number;
    ctx.fillStyle = "#64748b";
    ctx.font = "26px Segoe UI, Arial, sans-serif";
    ctx.fillText(`Was ${formatAud(input.originalPrice)}`, WIDTH - priceBadgeW / 2 - 48, 88);
    ctx.fillStyle = meta.primary;
    ctx.font = "bold 40px Segoe UI, Arial, sans-serif";
    ctx.fillText(`Now ${formatAud(sale)}`, WIDTH - priceBadgeW / 2 - 48, 138);
  } else {
    ctx.fillStyle = meta.primary;
    ctx.font = "bold 42px Segoe UI, Arial, sans-serif";
    ctx.fillText(formatAud(input.originalPrice), WIDTH - priceBadgeW / 2 - 48, 98);
  }
  ctx.restore();

  // Product image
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

  const imgBox = { x: 140, y: 260, w: WIDTH - 280, h: 520 };
  if (productImg) {
    const scale = Math.min(imgBox.w / productImg.width, imgBox.h / productImg.height);
    const dw = productImg.width * scale;
    const dh = productImg.height * scale;
    const dx = imgBox.x + (imgBox.w - dw) / 2;
    const dy = imgBox.y + (imgBox.h - dh) / 2;
    ctx.drawImage(productImg, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    drawRoundedRect(ctx, imgBox.x, imgBox.y + 80, imgBox.w, imgBox.h - 160, 24);
    ctx.fill();
    ctx.fillStyle = "#334155";
    ctx.font = "28px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Product image", WIDTH / 2, imgBox.y + imgBox.h / 2);
  }

  // Product name panel
  ctx.save();
  drawRoundedRect(ctx, 64, 820, WIDTH - 128, 160, 20);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fill();
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 48px Segoe UI, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const nameLines = wrapText(ctx, input.productName.toUpperCase(), WIDTH - 200);
  nameLines.forEach((line, i) => {
    ctx.fillText(line, WIDTH / 2, 860 + i * 54);
  });
  ctx.restore();

  if (input.issueDescription?.trim()) {
    ctx.save();
    drawRoundedRect(ctx, 96, 990, WIDTH - 192, 90, 16);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fill();
    ctx.fillStyle = "#475569";
    ctx.font = "22px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const issueLines = wrapText(ctx, input.issueDescription.trim(), WIDTH - 240);
    issueLines.forEach((line, i) => {
      ctx.fillText(line, WIDTH / 2, 1010 + i * 28);
    });
    ctx.restore();
  }

  // Footer
  ctx.fillStyle = "rgba(2, 6, 23, 0.88)";
  ctx.fillRect(0, HEIGHT - 220, WIDTH, 220);

  if (input.storeLogoUrl) {
    try {
      const logo = await loadImageForCanvas(input.storeLogoUrl);
      const logoSize = 72;
      ctx.drawImage(logo, 64, HEIGHT - 188, logoSize, logoSize);
    } catch {
      // Skip logo if it fails to load.
    }
  }

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.font = "bold 32px Segoe UI, Arial, sans-serif";
  ctx.fillText(input.storeName, input.storeLogoUrl ? 156 : 64, HEIGHT - 168);
  ctx.font = "24px Segoe UI, Arial, sans-serif";
  ctx.fillStyle = "#cbd5e1";
  const addressLines = wrapText(ctx, input.storeAddress || "", WIDTH - 200);
  addressLines.forEach((line, i) => {
    ctx.fillText(line, input.storeLogoUrl ? 156 : 64, HEIGHT - 124 + i * 30);
  });

  if (input.validUntil) {
    ctx.textAlign = "right";
    ctx.fillStyle = "#fde68a";
    ctx.font = "22px Segoe UI, Arial, sans-serif";
    ctx.fillText(`Valid until ${input.validUntil}`, WIDTH - 64, HEIGHT - 48);
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export poster."));
    }, "image/png");
  });
}
