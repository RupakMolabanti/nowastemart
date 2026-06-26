import { formatAud } from "../currency";
import { getOfferMeta } from "./offerTypes";
import { loadImageForCanvas, loadImageFromBlob } from "./loadImage";
import { mixHex, normalizeHexColor, readableTextColor, withAlpha } from "./posterColors";
import type { PosterInput } from "./types";

const WIDTH = 1080;
const HEIGHT = 1350;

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
  const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  gradient.addColorStop(0, mixHex(primary, "#000000", 0.08));
  gradient.addColorStop(0.45, primary);
  gradient.addColorStop(1, mixHex(secondary, "#ffffff", 0.12));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(WIDTH * 0.88, HEIGHT * 0.12, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-40, HEIGHT * 0.55, 280, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.08;
  for (let i = 0; i < 14; i++) {
    const x = 80 + (i % 7) * 140;
    const y = 120 + Math.floor(i / 7) * 180;
    drawRoundedRect(ctx, x, y, 90, 90, 22);
    ctx.fillStyle = i % 2 === 0 ? secondary : "#ffffff";
    ctx.fill();
  }
  ctx.restore();
}

function drawSoftShadow(
  ctx: CanvasRenderingContext2D,
  draw: () => void,
  blur = 24,
  offsetY = 10,
  color = "rgba(15, 23, 42, 0.22)"
) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = offsetY;
  draw();
  ctx.restore();
}

function drawOfferBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  primary: string,
  secondary: string
) {
  ctx.font = "bold 30px Segoe UI, Arial, sans-serif";
  const paddingX = 28;
  const badgeW = Math.min(WIDTH - 120, ctx.measureText(text).width + paddingX * 2);
  const badgeH = 72;
  const x = 56;
  const y = 56;

  drawSoftShadow(ctx, () => {
    const badgeGradient = ctx.createLinearGradient(x, y, x + badgeW, y + badgeH);
    badgeGradient.addColorStop(0, primary);
    badgeGradient.addColorStop(1, secondary);
    drawRoundedRect(ctx, x, y, badgeW, badgeH, 36);
    ctx.fillStyle = badgeGradient;
    ctx.fill();
  });

  ctx.fillStyle = readableTextColor(primary);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = "bold 30px Segoe UI, Arial, sans-serif";
  ctx.fillText(text, x + paddingX, y + badgeH / 2);
}

function drawPriceCard(
  ctx: CanvasRenderingContext2D,
  original: number,
  sale: number | null,
  primary: string,
  onSale: boolean
) {
  const cardW = 360;
  const cardH = onSale ? 156 : 112;
  const x = WIDTH - cardW - 56;
  const y = 52;

  drawSoftShadow(ctx, () => {
    drawRoundedRect(ctx, x, y, cardW, cardH, 28);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  });

  drawRoundedRect(ctx, x, y, 12, cardH, 28);
  ctx.fillStyle = primary;
  ctx.fill();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (onSale && sale !== null) {
    ctx.fillStyle = "#64748b";
    ctx.font = "26px Segoe UI, Arial, sans-serif";
    ctx.fillText(`Was ${formatAud(original)}`, x + cardW / 2 + 6, y + 48);
    ctx.fillStyle = primary;
    ctx.font = "bold 46px Segoe UI, Arial, sans-serif";
    ctx.fillText(formatAud(sale), x + cardW / 2 + 6, y + 104);

    const savings = Math.round(((original - sale) / original) * 100);
    if (savings > 0) {
      const pillW = 112;
      const pillH = 38;
      const pillX = x + cardW - pillW - 18;
      const pillY = y - 14;
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 19);
      ctx.fillStyle = mixHex(primary, "#000000", 0.12);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 20px Segoe UI, Arial, sans-serif";
      ctx.fillText(`SAVE ${savings}%`, pillX + pillW / 2, pillY + pillH / 2);
    }
  } else {
    ctx.fillStyle = primary;
    ctx.font = "bold 44px Segoe UI, Arial, sans-serif";
    ctx.fillText(formatAud(original), x + cardW / 2 + 6, y + cardH / 2);
  }
}

function drawProductStage(
  ctx: CanvasRenderingContext2D,
  productImg: HTMLImageElement | null,
  primary: string,
  secondary: string
) {
  const card = { x: 72, y: 250, w: WIDTH - 144, h: 560 };

  drawSoftShadow(ctx, () => {
    drawRoundedRect(ctx, card.x, card.y, card.w, card.h, 36);
    const stageGradient = ctx.createLinearGradient(card.x, card.y, card.x, card.y + card.h);
    stageGradient.addColorStop(0, "#ffffff");
    stageGradient.addColorStop(1, mixHex(secondary, "#ffffff", 0.55));
    ctx.fillStyle = stageGradient;
    ctx.fill();
  }, 28, 14);

  ctx.save();
  ctx.strokeStyle = withAlpha(primary, 0.18);
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, card.x + 2, card.y + 2, card.w - 4, card.h - 4, 34);
  ctx.stroke();
  ctx.restore();

  const inner = { x: card.x + 48, y: card.y + 48, w: card.w - 96, h: card.h - 96 };
  if (productImg) {
    const scale = Math.min(inner.w / productImg.width, inner.h / productImg.height);
    const dw = productImg.width * scale;
    const dh = productImg.height * scale;
    const dx = inner.x + (inner.w - dw) / 2;
    const dy = inner.y + (inner.h - dh) / 2;
    ctx.drawImage(productImg, dx, dy, dw, dh);
  } else {
    ctx.fillStyle = withAlpha(primary, 0.08);
    drawRoundedRect(ctx, inner.x, inner.y + 60, inner.w, inner.h - 120, 24);
    ctx.fill();
    ctx.fillStyle = "#64748b";
    ctx.font = "28px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Product image", inner.x + inner.w / 2, inner.y + inner.h / 2);
  }

  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.arc(card.x + card.w - 36, card.y + 36, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(card.x + 36, card.y + card.h - 36, 14, 0, Math.PI * 2);
  ctx.fillStyle = secondary;
  ctx.fill();
  ctx.restore();
}

function drawNamePanel(ctx: CanvasRenderingContext2D, productName: string, primary: string) {
  const panel = { x: 72, y: 850, w: WIDTH - 144, h: 150 };
  drawSoftShadow(ctx, () => {
    drawRoundedRect(ctx, panel.x, panel.y, panel.w, panel.h, 28);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }, 18, 8);

  ctx.fillStyle = primary;
  ctx.fillRect(panel.x + 28, panel.y + 24, 6, panel.h - 48);

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 44px Segoe UI, Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const nameLines = wrapText(ctx, productName.toUpperCase(), panel.w - 90, 2);
  nameLines.forEach((line, i) => {
    ctx.fillText(line, panel.x + 48, panel.y + 36 + i * 52);
  });
}

function drawIssueCallout(ctx: CanvasRenderingContext2D, issueDescription: string, primary: string) {
  const panel = { x: 96, y: 1020, w: WIDTH - 192, h: 88 };
  drawRoundedRect(ctx, panel.x, panel.y, panel.w, panel.h, 20);
  ctx.fillStyle = withAlpha(primary, 0.12);
  ctx.fill();
  ctx.strokeStyle = withAlpha(primary, 0.28);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = mixHex(primary, "#000000", 0.35);
  ctx.font = "bold 20px Segoe UI, Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText("Note", panel.x + 24, panel.y + 16);

  ctx.fillStyle = "#334155";
  ctx.font = "22px Segoe UI, Arial, sans-serif";
  const lines = wrapText(ctx, issueDescription.trim(), panel.w - 48, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, panel.x + 24, panel.y + 44 + i * 28);
  });
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  input: PosterInput,
  primary: string,
  logo: HTMLImageElement | null
) {
  const footerH = 230;
  const y = HEIGHT - footerH;
  const footerGradient = ctx.createLinearGradient(0, y, 0, HEIGHT);
  footerGradient.addColorStop(0, mixHex(primary, "#000000", 0.55));
  footerGradient.addColorStop(1, mixHex(primary, "#000000", 0.82));
  ctx.fillStyle = footerGradient;
  ctx.fillRect(0, y, WIDTH, footerH);

  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, y, WIDTH, 4);
  ctx.restore();

  const textX = logo ? 168 : 64;
  if (logo) {
    drawSoftShadow(ctx, () => {
      drawRoundedRect(ctx, 56, y + 42, 88, 88, 20);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
    }, 12, 4, "rgba(0,0,0,0.18)");
    ctx.drawImage(logo, 64, y + 50, 72, 72);
  }

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = "bold 34px Segoe UI, Arial, sans-serif";
  ctx.fillText(input.storeName, textX, y + 52);

  ctx.font = "24px Segoe UI, Arial, sans-serif";
  ctx.fillStyle = "#e2e8f0";
  const addressLines = wrapText(ctx, input.storeAddress || "", WIDTH - textX - 80, 2);
  addressLines.forEach((line, i) => {
    ctx.fillText(line, textX, y + 98 + i * 30);
  });

  if (input.validUntil) {
    const pillText = `Valid until ${input.validUntil}`;
    ctx.font = "bold 22px Segoe UI, Arial, sans-serif";
    const pillW = ctx.measureText(pillText).width + 40;
    const pillH = 46;
    const pillX = WIDTH - pillW - 56;
    const pillY = y + footerH - pillH - 36;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 23);
    ctx.fillStyle = withAlpha("#ffffff", 0.16);
    ctx.fill();
    ctx.strokeStyle = withAlpha("#ffffff", 0.35);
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
  drawOfferBadge(ctx, meta.badgeText, primary, secondary);
  drawPriceCard(ctx, input.originalPrice, input.salePrice, primary, onSale);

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

  drawProductStage(ctx, productImg, primary, secondary);
  drawNamePanel(ctx, input.productName, primary);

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
