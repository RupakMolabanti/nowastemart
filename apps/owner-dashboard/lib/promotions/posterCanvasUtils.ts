import { loadImageForCanvas, loadImageFromBlob } from "./loadImage";
import { mixHex, withAlpha } from "./posterColors";
import type { PosterInput } from "./types";

export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1350;
export const POSTER_FONT = "Segoe UI, system-ui, -apple-system, Arial, sans-serif";
export const POSTER_FOOTER_HEIGHT = 88;

export function priceAmount(amount: number): string {
  return Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
}

export function hasSalePrice(original: number, sale: number | null): sale is number {
  return sale !== null && sale > 0 && sale < original;
}

export function drawRoundedRect(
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

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    let remaining = word;
    while (remaining) {
      const test = line ? `${line} ${remaining}` : remaining;
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
        remaining = "";
      } else if (line) {
        lines.push(line);
        line = "";
        if (lines.length >= maxLines) return lines;
      } else {
        let cut = remaining.length;
        while (cut > 1 && ctx.measureText(remaining.slice(0, cut)).width > maxWidth) cut--;
        lines.push(remaining.slice(0, cut));
        remaining = remaining.slice(cut);
        if (lines.length >= maxLines) return lines;
      }
    }
  }

  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

export function isCleanCutoutForPoster(img: HTMLImageElement): boolean {
  const w = Math.min(128, img.width);
  const h = Math.min(128, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  let clear = 0;
  let fringe = 0;
  let solid = 0;
  const total = w * h;

  for (let i = 3; i < data.length; i += 4) {
    const alpha = data[i];
    if (alpha < 24) clear++;
    else if (alpha < 245) fringe++;
    else solid++;
  }

  if (clear / total < 0.08) return false;

  const painted = fringe + solid;
  if (painted > 0 && fringe / painted > 0.14) return false;

  const cornerSize = Math.max(8, Math.floor(Math.min(w, h) * 0.22));
  let cornerClear = 0;
  let cornerTotal = 0;

  for (const [ox, oy] of [
    [0, 0],
    [w - cornerSize, 0],
    [0, h - cornerSize],
    [w - cornerSize, h - cornerSize],
  ] as const) {
    for (let y = oy; y < oy + cornerSize; y++) {
      for (let x = ox; x < ox + cornerSize; x++) {
        cornerTotal++;
        if (data[(y * w + x) * 4 + 3] < 24) cornerClear++;
      }
    }
  }

  return cornerTotal > 0 && cornerClear / cornerTotal >= 0.55;
}

export async function loadPosterProductImage(input: PosterInput): Promise<HTMLImageElement | null> {
  try {
    if (input.productImageBlob) return await loadImageFromBlob(input.productImageBlob);
    if (input.productImageUrl) return await loadImageForCanvas(input.productImageUrl);
  } catch {
    return null;
  }
  return null;
}

export function canvasToPosterBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export poster."));
    }, "image/png");
  });
}

export function drawStoreFooter(
  ctx: CanvasRenderingContext2D,
  input: PosterInput,
  primary: string,
  accent: string
) {
  const y = POSTER_HEIGHT - POSTER_FOOTER_HEIGHT;

  ctx.fillStyle = mixHex(primary, "#000000", 0.35);
  ctx.fillRect(0, y, POSTER_WIDTH, POSTER_FOOTER_HEIGHT);

  ctx.fillStyle = accent;
  ctx.fillRect(0, y, POSTER_WIDTH, 2);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 18px ${POSTER_FONT}`;
  ctx.fillText(input.storeName, 48, y + POSTER_FOOTER_HEIGHT / 2 - 10);

  if (input.storeAddress?.trim()) {
    ctx.font = `400 15px ${POSTER_FONT}`;
    ctx.fillStyle = withAlpha("#ffffff", 0.75);
    const addressLine =
      wrapText(ctx, input.storeAddress.trim(), POSTER_WIDTH - 320, 1)[0] ?? input.storeAddress.trim();
    ctx.fillText(addressLine, 48, y + POSTER_FOOTER_HEIGHT / 2 + 14);
  }

  if (input.validUntil) {
    ctx.textAlign = "right";
    ctx.font = `500 16px ${POSTER_FONT}`;
    ctx.fillStyle = accent;
    ctx.fillText(`Valid until ${input.validUntil}`, POSTER_WIDTH - 48, y + POSTER_FOOTER_HEIGHT / 2);
  }
}

export function drawProductInBox(
  ctx: CanvasRenderingContext2D,
  productImg: HTMLImageElement | null,
  box: { x: number; y: number; w: number; h: number },
  accent: string
) {
  if (!productImg) {
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 24);
    ctx.fillStyle = withAlpha("#ffffff", 0.06);
    ctx.fill();
    ctx.strokeStyle = withAlpha(accent, 0.25);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = withAlpha("#ffffff", 0.6);
    ctx.font = `24px ${POSTER_FONT}`;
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
  const isCutout = isCleanCutoutForPoster(productImg);

  if (isCutout) {
    const glow = ctx.createRadialGradient(cx, dy + dh / 2, 24, cx, dy + dh / 2, Math.max(dw, dh) * 0.72);
    glow.addColorStop(0, withAlpha("#ffffff", 0.16));
    glow.addColorStop(1, withAlpha("#ffffff", 0));
    ctx.fillStyle = glow;
    ctx.fillRect(box.x, box.y, box.w, box.h);

    ctx.fillStyle = withAlpha("#000000", 0.22);
    ctx.beginPath();
    ctx.ellipse(cx, dy + dh + 14, dw * 0.4, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(productImg, dx, dy, dw, dh);
    return;
  }

  ctx.fillStyle = withAlpha("#000000", 0.1);
  drawRoundedRect(ctx, box.x + 2, box.y + 4, box.w, box.h, 20);
  ctx.fill();

  ctx.save();
  drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 20);
  ctx.clip();
  ctx.drawImage(productImg, dx, dy, dw, dh);
  ctx.restore();
}
