import { discountPercentFromPrices } from "./discountPercent";
import { loadImageForCanvas, loadImageFromBlob } from "./loadImage";
import { getOfferMeta } from "./offerTypes";
import { getPosterContent } from "./posterContent";
import { mixHex, normalizeHexColor, withAlpha } from "./posterColors";
import type { PosterInput } from "./types";

const WIDTH = 1080;
const HEIGHT = 1350;
const HEADER_HEIGHT = 220;
const FOOTER_HEIGHT = 88;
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

function priceAmount(amount: number): string {
  return Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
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

function drawPremiumBackground(ctx: CanvasRenderingContext2D, primary: string, accent: string) {
  const bodyTop = HEADER_HEIGHT;

  const base = ctx.createLinearGradient(0, bodyTop, WIDTH, HEIGHT);
  base.addColorStop(0, mixHex(primary, "#000000", 0.08));
  base.addColorStop(0.45, primary);
  base.addColorStop(1, mixHex(primary, "#000000", 0.18));
  ctx.fillStyle = base;
  ctx.fillRect(0, bodyTop, WIDTH, HEIGHT - bodyTop);

  const glow = ctx.createRadialGradient(WIDTH * 0.78, bodyTop + 200, 40, WIDTH * 0.78, bodyTop + 320, 420);
  glow.addColorStop(0, withAlpha(accent, 0.1));
  glow.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, bodyTop, WIDTH, HEIGHT - bodyTop - FOOTER_HEIGHT);
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  headerTop: string,
  headerBottom: string,
  secondary: string,
  primary: string
) {
  const band = ctx.createLinearGradient(0, 0, 0, HEADER_HEIGHT);
  band.addColorStop(0, mixHex(secondary, "#ffffff", 0.12));
  band.addColorStop(1, secondary);
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, WIDTH, HEADER_HEIGHT);

  ctx.fillStyle = withAlpha(primary, 0.12);
  ctx.fillRect(0, HEADER_HEIGHT - 2, WIDTH, 2);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = mixHex(primary, "#000000", 0.15);
  ctx.font = `600 52px ${FONT}`;
  ctx.fillText(headerTop, WIDTH / 2, 78);

  ctx.fillStyle = primary;
  ctx.font = `700 64px ${FONT}`;
  ctx.fillText(headerBottom, WIDTH / 2, 152);
}

function drawProductTitle(ctx: CanvasRenderingContext2D, productName: string, accent: string) {
  const x = 56;
  const y = HEADER_HEIGHT + 36;
  const maxW = 500;

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 34px ${FONT}`;
  const lines = wrapText(ctx, productName.toUpperCase(), maxW, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, x, y + i * 42);
  });

  const underlineY = y + lines.length * 42 + 12;
  ctx.fillStyle = accent;
  ctx.fillRect(x, underlineY, Math.min(120, ctx.measureText(lines[0]).width + 8), 2);
}

function drawRichLine(
  ctx: CanvasRenderingContext2D,
  parts: { text: string; highlight: boolean }[],
  x: number,
  y: number,
  maxWidth: number,
  accent: string
) {
  let cx = x;
  let cy = y;
  const lineHeight = 32;

  for (const part of parts) {
    const words = part.text.split(/(\s+)/);
    for (const word of words) {
      if (!word) continue;
      ctx.font = part.highlight ? `600 24px ${FONT}` : `400 24px ${FONT}`;
      ctx.fillStyle = part.highlight ? accent : withAlpha("#ffffff", 0.92);
      const w = ctx.measureText(word).width;
      if (cx + w > x + maxWidth && cx > x) {
        cx = x;
        cy += lineHeight;
      }
      ctx.fillText(word, cx, cy);
      cx += w;
    }
  }
}

function drawCheckBullet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  accent: string,
  highlightWord?: string
) {
  ctx.fillStyle = accent;
  ctx.fillRect(x, y + 10, 3, 18);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `400 22px ${FONT}`;
  let tx = x + 16;

  if (highlightWord && text.includes(highlightWord)) {
    const [before, after] = text.split(highlightWord);
    ctx.fillStyle = withAlpha("#ffffff", 0.9);
    ctx.fillText(before, tx, y + 19);
    tx += ctx.measureText(before).width;
    ctx.fillStyle = accent;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(highlightWord, tx, y + 19);
    tx += ctx.measureText(highlightWord).width;
    ctx.font = `400 22px ${FONT}`;
    ctx.fillStyle = withAlpha("#ffffff", 0.9);
    ctx.fillText(after, tx, y + 19);
  } else {
    ctx.fillStyle = withAlpha("#ffffff", 0.9);
    ctx.fillText(text, tx, y + 19);
  }
}

function drawStrikethroughPrice(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  amount: string,
  strikeColor: string
) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = mixHex("#1a1a1a", "#000000", 0.2);
  ctx.font = `600 44px ${FONT}`;
  ctx.fillText(amount, x, y);

  const w = ctx.measureText(amount).width;
  ctx.strokeStyle = strikeColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 2, y + 2);
  ctx.lineTo(x + w / 2 + 2, y - 6);
  ctx.stroke();
}

function drawPriceBox(
  ctx: CanvasRenderingContext2D,
  original: number,
  sale: number | null,
  primary: string,
  accent: string,
  onSale: boolean,
  showDiscountPercent: boolean
) {
  const box = { x: 56, y: 720, w: 320, h: 248 };

  drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 20);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = withAlpha(accent, 0.35);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const splitY = box.y + 100;
  const priceGradient = ctx.createLinearGradient(box.x, splitY, box.x, box.y + box.h);
  priceGradient.addColorStop(0, mixHex(primary, "#ffffff", 0.06));
  priceGradient.addColorStop(1, mixHex(primary, "#000000", 0.12));
  ctx.fillStyle = priceGradient;
  ctx.fillRect(box.x, splitY, box.w, box.h - 100);

  ctx.fillStyle = withAlpha("#1a1a1a", 0.55);
  ctx.font = `600 14px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("ORIGINAL PRICE", box.x + box.w / 2, box.y + 24);

  if (onSale && sale !== null) {
    drawStrikethroughPrice(ctx, box.x + box.w / 2, box.y + 62, priceAmount(original), withAlpha(primary, 0.55));

    ctx.fillStyle = withAlpha("#ffffff", 0.85);
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText("NOW ONLY", box.x + box.w / 2, splitY + 26);

    ctx.fillStyle = accent;
    ctx.font = `700 64px ${FONT}`;
    ctx.fillText(priceAmount(sale), box.x + box.w / 2, splitY + 98);

    if (showDiscountPercent) {
      const pct = discountPercentFromPrices(original, sale);
      if (pct > 0) {
        const pillText = `-${pct}%`;
        ctx.font = `600 16px ${FONT}`;
        const pillW = ctx.measureText(pillText).width + 24;
        const pillH = 32;
        const pillX = box.x + box.w - pillW - 12;
        const pillY = box.y + 12;
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 16);
        ctx.fillStyle = primary;
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2);
      }
    }
  } else {
    ctx.fillStyle = mixHex("#1a1a1a", "#000000", 0.2);
    ctx.font = `600 44px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(priceAmount(original), box.x + box.w / 2, box.y + 62);

    ctx.fillStyle = withAlpha("#ffffff", 0.85);
    ctx.font = `600 16px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText("IN STORE", box.x + box.w / 2, splitY + 26);
    ctx.fillStyle = accent;
    ctx.font = `700 48px ${FONT}`;
    ctx.fillText("TODAY", box.x + box.w / 2, splitY + 92);
  }
}

function drawProductImage(ctx: CanvasRenderingContext2D, productImg: HTMLImageElement | null, accent: string) {
  const box = { x: 520, y: HEADER_HEIGHT + 48, w: 500, h: 660 };
  if (!productImg) {
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 24);
    ctx.fillStyle = withAlpha("#ffffff", 0.06);
    ctx.fill();
    ctx.strokeStyle = withAlpha(accent, 0.25);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = withAlpha("#ffffff", 0.6);
    ctx.font = `24px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Product image", box.x + box.w / 2, box.y + box.h / 2);
    return;
  }

  const scale = Math.min(box.w / productImg.width, box.h / productImg.height);
  const dw = productImg.width * scale;
  const dh = productImg.height * scale;
  const dx = box.x + (box.w - dw) / 2;
  const dy = box.y + (box.h - dh) / 2;
  const pad = 18;
  const card = { x: dx - pad, y: dy - pad, w: dw + pad * 2, h: dh + pad * 2 };

  ctx.fillStyle = withAlpha("#000000", 0.12);
  drawRoundedRect(ctx, card.x + 2, card.y + 6, card.w, card.h, 24);
  ctx.fill();

  drawRoundedRect(ctx, card.x, card.y, card.w, card.h, 24);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = withAlpha(accent, 0.22);
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  drawRoundedRect(ctx, card.x + 1, card.y + 1, card.w - 2, card.h - 2, 23);
  ctx.clip();
  ctx.drawImage(productImg, dx, dy, dw, dh);
  ctx.restore();
}

function drawTagline(ctx: CanvasRenderingContext2D, tagline: string, accent: string) {
  const y = HEIGHT - FOOTER_HEIGHT - 72;
  const display = tagline.length > 52 ? `${tagline.slice(0, 49)}…` : tagline;

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = `400 24px ${FONT}`;
  ctx.fillStyle = withAlpha("#ffffff", 0.88);
  ctx.fillText(display, WIDTH - 56, y);

  const textW = ctx.measureText(display).width;
  ctx.fillStyle = accent;
  ctx.fillRect(WIDTH - 56 - textW, y + 18, Math.min(textW, 80), 2);
}

function drawStoreFooter(ctx: CanvasRenderingContext2D, input: PosterInput, primary: string, accent: string) {
  const y = HEIGHT - FOOTER_HEIGHT;

  ctx.fillStyle = mixHex(primary, "#000000", 0.35);
  ctx.fillRect(0, y, WIDTH, FOOTER_HEIGHT);

  ctx.fillStyle = accent;
  ctx.fillRect(0, y, WIDTH, 2);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 18px ${FONT}`;
  ctx.fillText(input.storeName, 48, y + FOOTER_HEIGHT / 2 - 10);

  if (input.storeAddress?.trim()) {
    ctx.font = `400 15px ${FONT}`;
    ctx.fillStyle = withAlpha("#ffffff", 0.75);
    const addressLine = wrapText(ctx, input.storeAddress.trim(), WIDTH - 320, 1)[0] ?? input.storeAddress.trim();
    ctx.fillText(addressLine, 48, y + FOOTER_HEIGHT / 2 + 14);
  }

  if (input.validUntil) {
    ctx.textAlign = "right";
    ctx.font = `500 16px ${FONT}`;
    ctx.fillStyle = accent;
    ctx.fillText(`Valid until ${input.validUntil}`, WIDTH - 48, y + FOOTER_HEIGHT / 2);
  }
}

function hasSalePrice(original: number, sale: number | null): sale is number {
  return sale !== null && sale > 0 && sale < original;
}

export async function renderBoldPromoPoster(input: PosterInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported.");

  const meta = getOfferMeta(input.offerType);
  const primary = normalizeHexColor(input.primaryColor ?? meta.primary, meta.primary);
  const secondary = normalizeHexColor(input.secondaryColor ?? meta.secondary, meta.secondary);
  const accent = secondary;
  const content = getPosterContent(input);
  const onSale = hasSalePrice(input.originalPrice, input.salePrice);

  drawPremiumBackground(ctx, primary, accent);
  drawHeader(ctx, content.headerTop, content.headerBottom, secondary, primary);
  drawProductTitle(ctx, input.productName, accent);
  drawRichLine(ctx, content.subtitleParts, 56, HEADER_HEIGHT + 148, 500, accent);

  content.bullets.forEach((bullet, i) => {
    drawCheckBullet(ctx, 56, HEADER_HEIGHT + 204 + i * 46, bullet.text, accent, bullet.highlight);
  });

  drawPriceBox(
    ctx,
    input.originalPrice,
    input.salePrice,
    primary,
    accent,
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

  drawProductImage(ctx, productImg, accent);

  drawTagline(ctx, content.tagline, accent);
  drawStoreFooter(ctx, input, primary, accent);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export poster."));
    }, "image/png");
  });
}
