import { discountPercentFromPrices } from "./discountPercent";
import { loadImageForCanvas, loadImageFromBlob } from "./loadImage";
import { getOfferMeta } from "./offerTypes";
import { getPosterContent, type FooterBadge } from "./posterContent";
import { mixHex, normalizeHexColor, withAlpha } from "./posterColors";
import type { PosterInput } from "./types";

const WIDTH = 1080;
const HEIGHT = 1350;
const HEADER_HEIGHT = 248;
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

function drawBrushBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  seed = 0
) {
  const bumps = 12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - 8, y + h * 0.55);
  for (let i = 0; i <= bumps; i++) {
    const t = i / bumps;
    const px = x + t * w;
    const wave = Math.sin(t * Math.PI * 3 + seed) * 10 + Math.cos(t * Math.PI * 5 + seed * 1.3) * 6;
    ctx.lineTo(px, y + wave);
  }
  ctx.lineTo(x + w + 12, y + h);
  ctx.lineTo(x + w + 6, y + h + 8);
  for (let i = bumps; i >= 0; i--) {
    const t = i / bumps;
    const px = x + t * w;
    const wave = Math.sin(t * Math.PI * 2.5 + seed + 1) * 8 + h * 0.72;
    ctx.lineTo(px, y + wave);
  }
  ctx.closePath();
  ctx.fill();
}

function drawTexturedBackground(ctx: CanvasRenderingContext2D, primary: string, cream: string) {
  ctx.fillStyle = primary;
  ctx.fillRect(0, HEADER_HEIGHT, WIDTH, HEIGHT - HEADER_HEIGHT);

  const base = ctx.createLinearGradient(0, HEADER_HEIGHT, 0, HEIGHT);
  base.addColorStop(0, mixHex(primary, "#000000", 0.12));
  base.addColorStop(0.5, primary);
  base.addColorStop(1, mixHex(primary, "#000000", 0.22));
  ctx.fillStyle = base;
  ctx.fillRect(0, HEADER_HEIGHT, WIDTH, HEIGHT - HEADER_HEIGHT);

  ctx.save();
  ctx.globalAlpha = 0.04;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  for (let i = -HEIGHT; i < WIDTH + HEIGHT; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, HEADER_HEIGHT);
    ctx.lineTo(i + HEIGHT, HEIGHT);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.moveTo(0, HEIGHT - 80);
  ctx.lineTo(WIDTH, HEIGHT - 40);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSpeedLines(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, flip = false) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  const dir = flip ? -1 : 1;
  for (let i = 0; i < 3; i++) {
    const offset = i * 14;
    ctx.beginPath();
    ctx.moveTo(cx + dir * (20 + offset), cy - 8 + i * 6);
    ctx.lineTo(cx + dir * (52 + offset), cy - 8 + i * 6);
    ctx.stroke();
  }
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  headerTop: string,
  headerBottom: string,
  secondary: string,
  primary: string
) {
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, WIDTH, HEADER_HEIGHT);

  drawBrushBand(ctx, -20, 12, WIDTH + 40, HEADER_HEIGHT - 20, secondary, 0.4);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#141414";
  ctx.font = `900 64px ${FONT}`;
  ctx.fillText(headerTop, WIDTH / 2, 88);

  ctx.fillStyle = primary;
  ctx.font = `900 76px ${FONT}`;
  ctx.strokeStyle = withAlpha("#ffffff", 0.85);
  ctx.lineWidth = 3;
  ctx.strokeText(headerBottom, WIDTH / 2, 168);
  ctx.fillText(headerBottom, WIDTH / 2, 168);

  drawSpeedLines(ctx, WIDTH / 2 - 200, 168, withAlpha("#ffffff", 0.55), true);
  drawSpeedLines(ctx, WIDTH / 2 + 200, 168, withAlpha("#ffffff", 0.55), false);

  ctx.fillStyle = primary;
  ctx.fillRect(0, HEADER_HEIGHT - 6, WIDTH, 6);
}

function drawProductTitle(ctx: CanvasRenderingContext2D, productName: string) {
  const x = 56;
  const y = HEADER_HEIGHT + 28;
  const maxW = 500;

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 38px ${FONT}`;
  const lines = wrapText(ctx, productName.toUpperCase(), maxW, 2);
  lines.forEach((line, i) => {
    ctx.fillText(line, x, y + i * 46);
  });

  const underlineY = y + lines.length * 46 + 10;
  ctx.fillStyle = withAlpha("#ffffff", 0.85);
  ctx.fillRect(x, underlineY, Math.min(maxW, ctx.measureText(lines[lines.length - 1]).width + 20), 4);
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
  const lineHeight = 34;

  for (const part of parts) {
    const words = part.text.split(/(\s+)/);
    for (const word of words) {
      if (!word) continue;
      ctx.font = part.highlight ? `900 26px ${FONT}` : `600 26px ${FONT}`;
      ctx.fillStyle = part.highlight ? accent : "#ffffff";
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
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x + 14, y + 14, 14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x + 7, y + 14);
  ctx.lineTo(x + 12, y + 19);
  ctx.lineTo(x + 22, y + 9);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.font = `600 24px ${FONT}`;
  let tx = x + 40;

  if (highlightWord && text.includes(highlightWord)) {
    const [before, after] = text.split(highlightWord);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(before, tx, y + 14);
    tx += ctx.measureText(before).width;
    ctx.fillStyle = accent;
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText(highlightWord, tx, y + 14);
    tx += ctx.measureText(highlightWord).width;
    ctx.font = `600 24px ${FONT}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(after, tx, y + 14);
  } else {
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, tx, y + 14);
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
  ctx.fillStyle = "#141414";
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(amount, x, y);

  const w = ctx.measureText(amount).width;
  ctx.strokeStyle = strikeColor;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 - 4, y + 4);
  ctx.lineTo(x + w / 2 + 4, y - 10);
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
  const box = { x: 56, y: 720, w: 340, h: 260 };
  drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = withAlpha("#000000", 0.12);
  ctx.lineWidth = 2;
  ctx.stroke();

  const splitY = box.y + 108;
  ctx.fillStyle = onSale ? primary : mixHex(primary, "#000000", 0.2);
  ctx.fillRect(box.x, splitY, box.w, box.h - 108);

  ctx.fillStyle = "#141414";
  ctx.font = `bold 18px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("ORIGINAL PRICE", box.x + box.w / 2, box.y + 22);

  if (onSale && sale !== null) {
    drawStrikethroughPrice(ctx, box.x + box.w / 2, box.y + 68, priceAmount(original), mixHex(primary, "#000000", 0.1));

    ctx.fillStyle = "#ffffff";
    ctx.font = `900 22px ${FONT}`;
    ctx.fillText("NOW ONLY", box.x + box.w / 2, splitY + 28);

    ctx.fillStyle = accent;
    ctx.font = `900 72px ${FONT}`;
    ctx.fillText(priceAmount(sale), box.x + box.w / 2, splitY + 108);

    if (showDiscountPercent) {
      const pct = discountPercentFromPrices(original, sale);
      if (pct > 0) {
        const pillText = `-${pct}%`;
        ctx.font = `bold 20px ${FONT}`;
        const pillW = ctx.measureText(pillText).width + 28;
        const pillH = 36;
        const pillX = box.x + box.w - pillW + 6;
        const pillY = box.y - 14;
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 18);
        ctx.fillStyle = mixHex(primary, "#000000", 0.15);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(pillText, pillX + pillW / 2, pillY + pillH / 2);
      }
    }
  } else {
    ctx.fillStyle = "#141414";
    ctx.font = `900 52px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(priceAmount(original), box.x + box.w / 2, box.y + 68);

    ctx.fillStyle = "#ffffff";
    ctx.font = `900 22px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillText("IN STORE", box.x + box.w / 2, splitY + 28);
    ctx.fillStyle = accent;
    ctx.font = `900 52px ${FONT}`;
    ctx.fillText("TODAY", box.x + box.w / 2, splitY + 100);
  }
}

function drawProductImage(ctx: CanvasRenderingContext2D, productImg: HTMLImageElement | null) {
  const box = { x: 520, y: HEADER_HEIGHT + 40, w: 500, h: 640 };
  if (!productImg) {
    ctx.fillStyle = withAlpha("#ffffff", 0.08);
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 20);
    ctx.fill();
    ctx.fillStyle = withAlpha("#ffffff", 0.7);
    ctx.font = `26px ${FONT}`;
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
  const cx = dx + dw / 2;

  const fullPhoto = isMostlyOpaqueImage(productImg);

  if (fullPhoto) {
    const pad = 14;
    const card = { x: dx - pad, y: dy - pad, w: dw + pad * 2, h: dh + pad * 2 };

    ctx.fillStyle = withAlpha("#000000", 0.18);
    drawRoundedRect(ctx, card.x + 4, card.y + 8, card.w, card.h, 20);
    ctx.fill();

    drawRoundedRect(ctx, card.x, card.y, card.w, card.h, 20);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.save();
    drawRoundedRect(ctx, card.x, card.y, card.w, card.h, 20);
    ctx.clip();
    ctx.drawImage(productImg, dx, dy, dw, dh);
    ctx.restore();
    return;
  }

  const glow = ctx.createRadialGradient(cx, dy + dh / 2, 20, cx, dy + dh / 2, Math.max(dw, dh) * 0.65);
  glow.addColorStop(0, withAlpha("#ffffff", 0.18));
  glow.addColorStop(1, withAlpha("#ffffff", 0));
  ctx.fillStyle = glow;
  ctx.fillRect(box.x, box.y, box.w, box.h);

  ctx.fillStyle = withAlpha("#000000", 0.22);
  ctx.beginPath();
  ctx.ellipse(cx, dy + dh + 14, dw * 0.38, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.drawImage(productImg, dx, dy, dw, dh);
}

function isMostlyOpaqueImage(img: HTMLImageElement): boolean {
  const sampleW = 48;
  const sampleH = 48;
  const canvas = document.createElement("canvas");
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return true;

  ctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = ctx.getImageData(0, 0, sampleW, sampleH);
  let opaque = 0;
  const total = sampleW * sampleH;

  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 235) opaque++;
  }

  return opaque / total > 0.78;
}

function drawTagline(ctx: CanvasRenderingContext2D, tagline: string, accent: string) {
  ctx.font = `italic 700 26px ${FONT}`;
  const textW = ctx.measureText(tagline).width;
  const padX = 32;
  const bandW = Math.min(WIDTH - 80, textW + padX * 2);
  const bandH = 52;
  const x = WIDTH - bandW - 40;
  const y = 1020;

  drawBrushBand(ctx, x - 12, y - 8, bandW + 24, bandH + 16, "#141414", 2.1);

  ctx.fillStyle = accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const display = tagline.length > 48 ? `${tagline.slice(0, 45)}…` : tagline;
  ctx.fillText(display, x + bandW / 2, y + bandH / 2 - 4);
}

function drawFooterIcon(ctx: CanvasRenderingContext2D, icon: FooterBadge["icon"], cx: number, cy: number) {
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";

  switch (icon) {
    case "clock":
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - 7);
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 6, cy + 2);
      ctx.stroke();
      break;
    case "store":
      ctx.strokeRect(cx - 14, cy - 4, 28, 16);
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy - 4);
      ctx.lineTo(cx, cy - 14);
      ctx.lineTo(cx + 16, cy - 4);
      ctx.stroke();
      break;
    case "star":
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? 12 : 5;
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    case "box":
      ctx.strokeRect(cx - 12, cy - 8, 24, 18);
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 2);
      ctx.lineTo(cx, cy + 4);
      ctx.lineTo(cx + 12, cy - 2);
      ctx.stroke();
      break;
    case "truck":
      ctx.strokeRect(cx - 18, cy - 10, 28, 16);
      ctx.beginPath();
      ctx.moveTo(cx + 10, cy - 10);
      ctx.lineTo(cx + 22, cy - 10);
      ctx.lineTo(cx + 22, cy + 2);
      ctx.lineTo(cx + 10, cy + 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 8, cy + 8, 5, 0, Math.PI * 2);
      ctx.arc(cx + 14, cy + 8, 5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "shield":
      ctx.beginPath();
      ctx.moveTo(cx, cy - 14);
      ctx.lineTo(cx + 16, cy - 6);
      ctx.lineTo(cx + 16, cy + 6);
      ctx.quadraticCurveTo(cx, cy + 18, cx - 16, cy + 6);
      ctx.lineTo(cx - 16, cy - 6);
      ctx.closePath();
      ctx.stroke();
      break;
    case "wheat":
      ctx.beginPath();
      ctx.moveTo(cx, cy + 12);
      ctx.lineTo(cx, cy - 12);
      ctx.stroke();
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.quadraticCurveTo(cx + i * 8, cy - 14, cx + i * 12, cy - 6);
        ctx.stroke();
      }
      break;
    case "tag":
    default:
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 10);
      ctx.lineTo(cx + 6, cy - 10);
      ctx.lineTo(cx + 14, cy - 2);
      ctx.lineTo(cx + 6, cy + 10);
      ctx.lineTo(cx - 14, cy + 10);
      ctx.closePath();
      ctx.stroke();
      break;
  }
}

function drawTrustFooter(ctx: CanvasRenderingContext2D, primary: string, badges: FooterBadge[]) {
  const footerH = 148;
  const y = HEIGHT - footerH;

  ctx.fillStyle = mixHex(primary, "#000000", 0.55);
  ctx.fillRect(0, y, WIDTH, footerH);

  const colW = WIDTH / badges.length;
  badges.forEach((badge, i) => {
    const cx = colW * i + colW / 2;
    drawFooterIcon(ctx, badge.icon, cx, y + 38);

    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    badge.label.split("\n").forEach((line, li) => {
      ctx.fillText(line, cx, y + 62 + li * 16);
    });

    if (i > 0) {
      ctx.strokeStyle = withAlpha("#ffffff", 0.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(colW * i, y + 16);
      ctx.lineTo(colW * i, y + footerH - 16);
      ctx.stroke();
    }
  });
}

function drawStoreStrip(ctx: CanvasRenderingContext2D, input: PosterInput, accent: string) {
  const stripH = input.storeAddress?.trim() ? 68 : 52;
  const y = HEIGHT - 148 - stripH;

  ctx.fillStyle = withAlpha("#000000", 0.35);
  ctx.fillRect(0, y, WIDTH, stripH);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText(input.storeName, 40, y + 12);

  if (input.storeAddress?.trim()) {
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = withAlpha("#ffffff", 0.9);
    const addressLines = wrapText(ctx, input.storeAddress.trim(), WIDTH - 280, 2);
    addressLines.forEach((line, i) => {
      ctx.fillText(line, 40, y + 36 + i * 22);
    });
  }

  if (input.validUntil) {
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = accent;
    ctx.fillText(`Valid until ${input.validUntil}`, WIDTH - 40, y + stripH / 2);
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
  const cream = mixHex(secondary, "#ffffff", 0.55);
  const content = getPosterContent(input);
  const onSale = hasSalePrice(input.originalPrice, input.salePrice);

  drawTexturedBackground(ctx, primary, cream);
  drawHeader(ctx, content.headerTop, content.headerBottom, secondary, primary);
  drawProductTitle(ctx, input.productName);
  drawRichLine(ctx, content.subtitleParts, 56, HEADER_HEIGHT + 140, 500, accent);

  content.bullets.forEach((bullet, i) => {
    drawCheckBullet(ctx, 56, HEADER_HEIGHT + 200 + i * 50, bullet.text, accent, bullet.highlight);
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

  drawProductImage(ctx, productImg);
  drawTagline(ctx, content.tagline, accent);
  drawStoreStrip(ctx, input, accent);
  drawTrustFooter(ctx, primary, content.footerBadges);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export poster."));
    }, "image/png");
  });
}
