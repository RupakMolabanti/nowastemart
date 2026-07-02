import { loadImageForCanvas } from "./loadImage";
import { mixHex, withAlpha } from "./posterColors";

export async function drawAiPosterBackground(
  ctx: CanvasRenderingContext2D,
  backgroundUrl: string,
  width: number,
  height: number,
  primary: string,
  footerHeight: number
): Promise<void> {
  const bg = await loadImageForCanvas(backgroundUrl);
  const scale = Math.max(width / bg.width, height / bg.height);
  const dw = bg.width * scale;
  const dh = bg.height * scale;
  const dx = (width - dw) / 2;
  const dy = (height - dh) / 2;

  ctx.drawImage(bg, dx, dy, dw, dh);

  const leftScrim = ctx.createLinearGradient(0, 0, width * 0.62, 0);
  leftScrim.addColorStop(0, withAlpha(primary, 0.72));
  leftScrim.addColorStop(1, withAlpha(primary, 0));
  ctx.fillStyle = leftScrim;
  ctx.fillRect(0, 0, width, height);

  const bottomScrim = ctx.createLinearGradient(0, height - footerHeight - 260, 0, height);
  bottomScrim.addColorStop(0, withAlpha("#000000", 0));
  bottomScrim.addColorStop(1, withAlpha("#000000", 0.55));
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, height - footerHeight - 260, width, footerHeight + 260);

  const topScrim = ctx.createLinearGradient(0, 0, 0, 180);
  topScrim.addColorStop(0, withAlpha("#000000", 0.28));
  topScrim.addColorStop(1, withAlpha("#000000", 0));
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, width, 180);
}

export async function drawFullCanvasAiBackground(
  ctx: CanvasRenderingContext2D,
  backgroundUrl: string,
  width: number,
  height: number,
  primary: string,
  footerHeight: number
): Promise<void> {
  await drawAiPosterBackground(ctx, backgroundUrl, width, height, primary, footerHeight);

  const wash = ctx.createLinearGradient(0, 0, width, height);
  wash.addColorStop(0, withAlpha(mixHex(primary, "#000000", 0.15), 0.18));
  wash.addColorStop(1, withAlpha(primary, 0.22));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, width, height);
}
